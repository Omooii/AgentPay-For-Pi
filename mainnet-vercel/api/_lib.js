// AgentPay for Pi — shared logic for Vercel serverless functions
// (Mainnet candidate, simplified build). Pi Login
// verified server-side against api.minepi.com/v2/me, token never logged,
// no Pi payment created yet.
//
// Honest limitation: seen nonces live in a module-level Set, in memory
// per warm instance, so replay protection is best-effort only. Payments stay
// disabled until replay storage moves to a durable store.

const PI_ME_URL = "https://api.minepi.com/v2/me";
const seenNonces = new Set();

const CSP =
  "default-src 'self'; " +
  "script-src 'self' https://sdk.minepi.com; " +
  "style-src 'self'; " +
  "img-src 'self' data:; " +
  "connect-src 'self' https://socialchain.app; " +
  "object-src 'none'; " +
  "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com; " +
  "base-uri 'none'; form-action 'self'";

function securityHeaders(headers) {
  headers.set("Content-Security-Policy", CSP);
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cache-Control", "no-store");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return headers;
}

export function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: securityHeaders(
      new Headers({ "Content-Type": "application/json; charset=utf-8" }),
    ),
  });
}

// Mirror server.py decimal_value() with exact decimal semantics: accept
// JSON numbers and plain decimal strings only (no hex, arrays, booleans,
// Infinity/NaN), and compare via digit strings so float rounding cannot
// hide amount > limit. Returns {text, digits, exp} or null when invalid,
// where value = digits * 10^exp and digits has no leading/trailing zeros.
const DECIMAL_RE = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

function decimalValue(value) {
  let text;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    text = String(value);
  } else if (typeof value === "string") {
    text = value.trim();
  } else {
    return null;
  }
  if (text.length > 64 || !DECIMAL_RE.test(text)) return null;

  const [mantissa, expPart] = text.toLowerCase().split("e");
  const exponent = expPart === undefined ? 0 : Number(expPart);
  if (!Number.isInteger(exponent) || Math.abs(exponent) > 30) return null;
  const negative = mantissa.startsWith("-");
  const [intPart, fracPart = ""] = mantissa.replace(/^[+-]/, "").split(".");
  let digits = (intPart + fracPart).replace(/^0+/, "");
  let exp = exponent - fracPart.length;
  const trimmed = digits.replace(/0+$/, "");
  exp += digits.length - trimmed.length;
  digits = trimmed;
  if (!digits) return { text, digits: "0", exp: 0, positive: false };
  return { text, digits, exp, positive: !negative };
}

// Compare two positive parsed decimals: -1, 0, or 1.
function compareDecimal(a, b) {
  const adjA = a.exp + a.digits.length;
  const adjB = b.exp + b.digits.length;
  if (adjA !== adjB) return adjA > adjB ? 1 : -1;
  const len = Math.max(a.digits.length, b.digits.length);
  const da = a.digits.padEnd(len, "0");
  const db = b.digits.padEnd(len, "0");
  return da === db ? 0 : da > db ? 1 : -1;
}

const MAX_SEEN_NONCES = 10000;

export function checkInvoice(payload) {
  const merchant = typeof payload.merchant === "string" ? payload.merchant.trim() : "";
  const nonce = typeof payload.nonce === "string" ? payload.nonce.trim() : "";
  const amount = decimalValue(payload.amount);
  const limit = decimalValue(payload.limit);
  const expiresAt = payload.expires_at;
  const now = Date.now() / 1000;
  const checks = [];
  const add = (key, label, passed, reason) => checks.push({key,label,passed,reason});
  const finish = (status, approved, code, reason, extra={}) => [status, {
    approved, decision: approved ? "approved_for_payment" : "rejected", code, reason, checks,
    payment_created: false, payments_enabled: false,
    exception_review: approved ? {eligible:false, guidance:"Tidak perlu pengecualian."} : {
      eligible:true, recurring_order:true,
      guidance:"Merchant dapat meninjau pengecualian pesanan berulang, tetapi penolakan kedaluwarsa/duplikat tidak dapat diubah menjadi pembayaran; buat invoice baru atau sesuaikan batas lalu periksa ulang."},
    ...extra}];

  const merchantOk = !!merchant && merchant.length <= 80;
  add("merchant","Merchant",merchantOk,merchantOk?"Nama merchant terbaca.":"Merchant kosong atau terlalu panjang.");
  if (!merchantOk) return finish(400,false,"invalid_merchant","Merchant tidak valid.");
  const amountOk = amount !== null && amount.positive;
  add("amount","Jumlah",amountOk,amountOk?"Jumlah lebih dari 0.":"Jumlah harus lebih dari 0.");
  if (!amountOk) return finish(400,false,"invalid_amount","Jumlah harus lebih dari 0.");
  const limitOk = limit !== null && limit.positive;
  add("limit_present","Batas belanja",limitOk,limitOk?"Batas belanja terbaca.":"Batas belanja harus lebih dari 0.");
  if (!limitOk) return finish(400,false,"invalid_limit","Batas belanja harus lebih dari 0.");
  const within = compareDecimal(amount, limit) <= 0;
  add("within_limit","Dalam batas",within,within?`Jumlah ${amount.text} Pi tidak melebihi batas ${limit.text} Pi.`:`Jumlah ${amount.text} Pi melebihi batas ${limit.text} Pi.`);
  if (!within) return finish(200,false,"over_limit","Jumlah melebihi batas belanja.");
  const expiryValid = typeof expiresAt === "number" && Number.isFinite(expiresAt) && expiresAt <= now + 86400;
  const notExpired = expiryValid && expiresAt > now;
  add("expiry","Masa berlaku",notExpired,!expiryValid?"Masa berlaku invoice tidak valid.":notExpired?"Invoice belum kedaluwarsa.":"Invoice sudah kedaluwarsa.");
  if (!expiryValid) return finish(200,false,"invalid_expiry","Masa berlaku invoice tidak valid.");
  if (!notExpired) return finish(200,false,"expired","Invoice sudah kedaluwarsa.");
  const nonceOk = !!nonce && nonce.length <= 128;
  add("nonce","Kode invoice",nonceOk,nonceOk?"Kode invoice terbaca.":"Nonce invoice tidak valid.");
  if (!nonceOk) return finish(400,false,"invalid_nonce","Nonce invoice tidak valid.");
  const duplicate = seenNonces.has(nonce);
  add("duplicate","Anti-duplikat",!duplicate,duplicate?"Invoice duplikat/replay terdeteksi dan ditolak.":"Invoice belum pernah dipakai.");
  if (duplicate) return finish(200,false,"duplicate","Invoice duplikat/replay ditolak.");
  if (seenNonces.size >= MAX_SEEN_NONCES) seenNonces.delete(seenNonces.values().next().value);
  seenNonces.add(nonce);
  return finish(200,true,"approved","Invoice lolos semua pemeriksaan. Pembayaran belum dibuat karena pembayaran Pi belum aktif.",{merchant,amount:amount.text,limit:limit.text});
}

export async function verifyPiToken(accessToken) {
  if (typeof accessToken !== "string" || !accessToken || accessToken.length > 4096) {
    return [400, { authenticated: false, reason: "Access token tidak valid." }];
  }
  let data;
  try {
    const response = await fetch(PI_ME_URL, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      return [
        response.status === 401 ? 401 : 502,
        {
          authenticated: false,
          reason: "Pi menolak atau gagal memverifikasi token.",
        },
      ];
    }
    data = await response.json();
  } catch {
    return [
      502,
      { authenticated: false, reason: "Verifikasi Pi tidak dapat dihubungi." },
    ];
  }

  if (typeof data?.uid !== "string" || !data.uid) {
    return [
      502,
      { authenticated: false, reason: "Respons Pi tidak memuat UID." },
    ];
  }
  return [
    200,
    {
      authenticated: true,
      username: typeof data.username === "string" ? data.username : null,
    },
  ];
}

export async function readJson(request, maxBytes = 16384) {
  // Require JSON so cross-origin "simple" form posts cannot trigger
  // auth/invoice handlers without a CORS preflight (which we never grant).
  const type = (request.headers.get("Content-Type") || "").toLowerCase();
  if (!type.startsWith("application/json")) return null;
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  let text;
  try {
    text = await request.text();
  } catch {
    return null;
  }
  if (!text || new TextEncoder().encode(text).length > maxBytes) return null;
  try {
    const payload = JSON.parse(text);
    return payload && typeof payload === "object" && !Array.isArray(payload)
      ? payload
      : null;
  } catch {
    return null;
  }
}

// Test-only helper so node --test can isolate replay cases.
export function __resetSeenNonces() {
  seenNonces.clear();
}

// Market reference prices/candles. Reference only: these are not user
// balances or tradable Mainnet products. On upstream failure we return
// stale/empty data instead of inventing prices.
//
// Coinbase Exchange has no USDC-USD product (USDC was silently absent and
// every payload was stale), and it does not list Pi. USDC + Pi therefore
// come from CoinGecko (ids usd-coin / pi-network); the rest stay Coinbase.
// CoinGecko is called keyless (cached 120s to respect the shared-IP limit);
// if COINGECKO_API_KEY is set in the deployment env it is sent server-side
// as a Pro/Analyst key and never reaches the browser.
// Crypto is its own Pasar category (separate from real US stocks, as in
// the submitted demo). Coinbase Exchange products for these; BNB has no
// Coinbase USD product, so BNB joins USDC + Pi on CoinGecko.
const PRICE_SYMBOLS = { btc: "BTC", eth: "ETH", sol: "SOL", xrp: "XRP", doge: "DOGE", usdt: "USDT" };
// Real US stocks (saham asli), reference prices from Nasdaq public quote API.
// Stooq CSV was checked 11 Dec 2026 and returned 404/403, so it is not used.
const STOCK_SYMBOLS = { nvda: "NVDA", aapl: "AAPL", msft: "MSFT", amzn: "AMZN", googl: "GOOGL", meta: "META", tsla: "TSLA" };
const COINGECKO_IDS = { bnb: "binancecoin", usdc: "usd-coin", pi: "pi-network" };
// Market-cap / 24h-volume stats for every crypto (Kap. pasar, Total 24j).
const COINGECKO_STAT_IDS = { btc: "bitcoin", eth: "ethereum", sol: "solana",
  xrp: "ripple", doge: "dogecoin", usdt: "tether", ...COINGECKO_IDS };
let priceCache = null;
let lastGoodPrices = {};
const candleCache = new Map();

function coingeckoRequest(path) {
  const key = typeof process !== "undefined" ? process.env?.COINGECKO_API_KEY : null;
  return key
    ? { url: `https://pro-api.coingecko.com/api/v3${path}`,
        headers: { Accept: "application/json", "x-cg-pro-api-key": key } }
    : { url: `https://api.coingecko.com/api/v3${path}`,
        headers: { Accept: "application/json", "User-Agent": "AgentPayWallet/0.2" } };
}

async function getCoinGeckoPrices() {
  const ids = Object.values(COINGECKO_STAT_IDS).join(",");
  const { url, headers } = coingeckoRequest(
    `/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true&include_market_cap=true&include_24hr_vol=true`);
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("coingecko upstream");
  const d = await res.json();
  const out = {}, stats = {};
  for (const [key, id] of Object.entries(COINGECKO_STAT_IDS)) {
    const marketCap = Number(d?.[id]?.usd_market_cap);
    const volume24Usd = Number(d?.[id]?.usd_24h_vol);
    if (Number.isFinite(marketCap) && marketCap > 0 || Number.isFinite(volume24Usd) && volume24Usd > 0) {
      stats[key] = { marketCap: Number.isFinite(marketCap) && marketCap > 0 ? marketCap : null,
        volume24Usd: Number.isFinite(volume24Usd) && volume24Usd > 0 ? volume24Usd : null };
    }
    if (!COINGECKO_IDS[key]) continue; // Coinbase stays price source for these
    const usd = Number(d?.[id]?.usd);
    const change24h = Number(d?.[id]?.usd_24h_change);
    if (Number.isFinite(usd) && usd > 0) {
      const updated = Number(d?.[id]?.last_updated_at);
      out[key] = { usd, change24h: Number.isFinite(change24h) ? change24h : 0, source: "coingecko",
        asOf: Number.isFinite(updated) && updated > 0 ? new Date(updated * 1000).toISOString() : null,
        ...(stats[key] || {}) };
    }
  }
  if (!Object.keys(out).length) throw new Error("coingecko bad price");
  // high_24h/low_24h for Kap. pasar row (Pi/BNB/USDC have no Coinbase stats).
  try {
    const m = coingeckoRequest(`/coins/markets?vs_currency=usd&ids=${ids}`);
    const mr = await fetch(m.url, { headers: m.headers, signal: AbortSignal.timeout(8000) });
    if (mr.ok) {
      const rows = await mr.json();
      const byId = Object.fromEntries(Object.entries(COINGECKO_STAT_IDS).map(([k, v]) => [v, k]));
      for (const row of Array.isArray(rows) ? rows : []) {
        const key = byId[row?.id];
        if (!key) continue;
        const high24 = Number(row.high_24h), low24 = Number(row.low_24h);
        stats[key] = { ...(stats[key] || {}),
          high24: Number.isFinite(high24) && high24 > 0 ? high24 : null,
          low24: Number.isFinite(low24) && low24 > 0 ? low24 : null };
        if (out[key]) out[key] = { ...out[key], ...stats[key] };
      }
    }
  } catch {}
  return { prices: out, stats };
}

async function getStockPrices() {
  const entries = await Promise.all(Object.entries(STOCK_SYMBOLS).map(async ([key, sym]) => {
   for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const nasdaqHeaders = { Accept: "application/json", "User-Agent": "Mozilla/5.0 AgentPayWallet/0.2" };
      const [res, sr] = await Promise.all([
        fetch(`https://api.nasdaq.com/api/quote/${sym}/info?assetclass=stocks`,
          { headers: nasdaqHeaders, signal: AbortSignal.timeout(5000) }),
        fetch(`https://api.nasdaq.com/api/quote/${sym}/summary?assetclass=stocks`,
          { headers: nasdaqHeaders, signal: AbortSignal.timeout(5000) }).catch(() => null),
      ]);
      if (!res.ok) throw new Error("nasdaq upstream");
      const d = await res.json();
      const pd = d?.data?.primaryData;
      const usd = Number(String(pd?.lastSalePrice || "").replace(/[^0-9.]/g, ""));
      const change24h = Number(String(pd?.percentageChange || "").replace(/[^0-9.+-]/g, ""));
      if (!Number.isFinite(usd) || usd <= 0) throw new Error("nasdaq bad price");
      let marketCap = null, volume = null, high24 = null, low24 = null;
      try {
        if (sr && sr.ok) {
          const sd = (await sr.json())?.data?.summaryData;
          const mc = Number(String(sd?.MarketCap?.value || "").replace(/[^0-9.]/g, ""));
          const vol = Number(String(sd?.ShareVolume?.value || "").replace(/[^0-9.]/g, ""));
          if (Number.isFinite(mc) && mc > 0) marketCap = mc;
          if (Number.isFinite(vol) && vol > 0) volume = vol;
          const hl = String(sd?.TodayHighLow?.value || "").split("/").map((v) => Number(v.replace(/[^0-9.]/g, "")));
          if (hl.length === 2 && hl[0] > 0 && hl[1] > 0) { high24 = hl[0]; low24 = hl[1]; }
        }
      } catch {}
      return [key, { usd, change24h: Number.isFinite(change24h) ? change24h : 0,
        source: "nasdaq", asOf: pd?.lastTradeTimestamp || null,
        realtime: pd?.isRealTime === true, marketCap, volume, high24, low24,
        volume24Usd: volume && usd ? volume * usd : null }];
    } catch { if (attempt === 1) return [key, null]; }
   }
   return [key, null];
  }));
  return Object.fromEntries(entries.filter(([, v]) => v !== null));
}

export async function getPrices() {
  if (priceCache && Date.now() - priceCache.at < priceCache.ttl) return priceCache.payload;
  let anyStale = false;
  const [coinbaseEntries, coingecko, stocks] = await Promise.all([
    Promise.all(Object.entries(PRICE_SYMBOLS).map(async ([key, sym]) => {
     for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(`https://api.exchange.coinbase.com/products/${sym}-USD/stats`,
          { headers: { Accept: "application/json", "User-Agent": "AgentPayWallet/0.2" }, signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error("upstream");
        const d = await res.json();
        const usd = Number(d.last), open = Number(d.open);
        if (!Number.isFinite(usd) || usd <= 0) throw new Error("bad price");
        const high24 = Number(d.high), low24 = Number(d.low);
        return [key, { usd, change24h: open > 0 ? (usd / open - 1) * 100 : 0, source: "coinbase",
          asOf: new Date().toISOString(),
          high24: Number.isFinite(high24) && high24 > 0 ? high24 : null,
          low24: Number.isFinite(low24) && low24 > 0 ? low24 : null }];
      } catch { if (attempt === 1) { anyStale = true; return [key, null]; } }
     }
     return [key, null];
    })),
    getCoinGeckoPrices().catch(() => { anyStale = true; return { prices: {}, stats: {} }; }),
    getStockPrices().catch(() => { anyStale = true; return {}; }),
  ]);
  const fresh = {
    ...Object.fromEntries(coinbaseEntries.filter(([, v]) => v !== null)),
    ...coingecko.prices,
    ...stocks,
  };
  // Kap. pasar / Total 24j (CoinGecko) merged onto Coinbase-priced coins.
  for (const [key, st] of Object.entries(coingecko.stats || {})) {
    if (fresh[key]) fresh[key] = { ...st, ...fresh[key],
      marketCap: st.marketCap ?? fresh[key].marketCap ?? null,
      volume24Usd: st.volume24Usd ?? fresh[key].volume24Usd ?? null };
  }
  // Fill gaps from the last good values (marked stale) rather than dropping
  // a symbol or inventing a peg price.
  const prices = { ...lastGoodPrices, ...fresh };
  if (Object.keys(fresh).length < Object.keys(PRICE_SYMBOLS).length + Object.keys(COINGECKO_IDS).length + Object.keys(STOCK_SYMBOLS).length) {
    anyStale = true;
  }
  lastGoodPrices = prices;
  let usdIdr = null, usdIdrDate = null;
  try {
    const fr = await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=IDR",
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6000) });
    if (fr.ok) { const fd = await fr.json();
      if (Number.isFinite(fd?.rates?.IDR) && fd.rates.IDR > 0) { usdIdr = fd.rates.IDR; usdIdrDate = fd.date || null; } }
  } catch {}
  const payload = { ok: true, source: "nasdaq+coinbase+coingecko", stale: anyStale, updated_at: new Date().toISOString(), prices, usdIdr, usdIdrDate };
  // Complete payloads cache 60s; partial/empty only 8s so real stats
  // replace the honest loading state as soon as upstream recovers.
  priceCache = { at: Date.now(), payload, ttl: anyStale ? 8000 : 60000 };
  return payload;
}

// Chart timeframes Tatang can switch (candle interval). Real data only:
// Coinbase granularities + aggregation, CoinGecko market_chart buckets,
// Nasdaq intraday points (15m/1H/4H) and Nasdaq historical OHLC (1D/1W).
// If a timeframe is unavailable upstream we return the closest real series
// with fallback:true so the UI labels it honestly instead of faking candles.
export const CHART_TIMEFRAMES = { "5m": 300, "15m": 900, "1j": 3600, "4j": 14400,
  "1H": 86400, "1M": 2592000, "1h": 3600, "4h": 14400, "1d": 86400, "1w": 604800 };
function aggregateCandles(candles, seconds, limit = 60) {
  const buckets = new Map();
  for (const c of [...candles].sort((a, b) => a.t - b.t)) {
    const t = Math.floor(c.t / seconds) * seconds;
    const b = buckets.get(t);
    if (!b) buckets.set(t, { t, o: c.o, h: c.h, l: c.l, c: c.c, v: c.v || 0 });
    else { b.h = Math.max(b.h, c.h); b.l = Math.min(b.l, c.l); b.c = c.c; b.v += c.v || 0; }
  }
  return [...buckets.values()].slice(-limit);
}
function pointsToCandles(points, seconds) {
  return aggregateCandles(points.map((pt) => ({ t: pt.t, o: pt.c, h: pt.c, l: pt.c, c: pt.c, v: 0 })), seconds);
}

export async function getCandles(symbolRaw, timeframeRaw) {
  const symbol = String(symbolRaw || "").toUpperCase();
  const key = symbol.toLowerCase();
  const rawTf = String(timeframeRaw || "");
  const timeframe = CHART_TIMEFRAMES[rawTf] ? rawTf
    : CHART_TIMEFRAMES[rawTf.toLowerCase()] ? rawTf.toLowerCase() : "1j";
  const seconds = CHART_TIMEFRAMES[timeframe];
  if (!PRICE_SYMBOLS[key] && !COINGECKO_IDS[key] && !STOCK_SYMBOLS[key]) return null;
  const cacheKey = key + ":" + timeframe;
  const cached = candleCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 60000) return cached.payload;
  const finish = (payload) => { candleCache.set(cacheKey, { at: Date.now(), payload }); return payload; };
  try {
    if (STOCK_SYMBOLS[key]) {
      const headers = { Accept: "application/json", "User-Agent": "Mozilla/5.0 AgentPayWallet/0.2" };
      if (timeframe === "1H" || timeframe === "1M" || timeframe === "1d" || timeframe === "1w") {
        try {
          const from = new Date(Date.now() - (seconds >= 604800 ? 1825 : 120) * 86400000)
            .toISOString().slice(0, 10);
          const res = await fetch(
            `https://api.nasdaq.com/api/quote/${STOCK_SYMBOLS[key]}/historical?assetclass=stocks&fromdate=${from}&limit=9999`,
            { headers, signal: AbortSignal.timeout(8000) });
          if (!res.ok) throw new Error("nasdaq historical upstream");
          const d = await res.json();
          const rows = Array.isArray(d?.data?.tradesTable?.rows) ? d.data.tradesTable.rows : [];
          const num = (v) => Number(String(v || "").replace(/[^0-9.]/g, ""));
          const daily = rows.map((r) => {
            const t = Date.parse(String(r?.date || ""));
            const c = { t: Math.floor(t / 1000), o: num(r?.open), h: num(r?.high),
              l: num(r?.low), c: num(r?.close), v: num(r?.volume) };
            return c;
          }).filter((c) => Number.isFinite(c.t) && c.c > 0 && c.o > 0 && c.h > 0 && c.l > 0);
          const candles = aggregateCandles(daily, seconds);
          if (candles.length < 2) throw new Error("nasdaq bad historical");
          return finish({ ok: true, symbol, source: "nasdaq", stale: false,
            timeframe, granularity: seconds, fallback: false,
            updated_at: new Date().toISOString(), candles });
        } catch { /* fall through to intraday fallback below, labelled */ }
      }
      const res = await fetch(`https://api.nasdaq.com/api/quote/${STOCK_SYMBOLS[key]}/chart?assetclass=stocks`,
        { headers, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error("nasdaq upstream");
      const d = await res.json();
      const rows = Array.isArray(d?.data?.chart) ? d.data.chart : [];
      const points = rows.filter((r) => Number.isFinite(Number(r?.x)) && Number(r?.y) > 0)
        .map((r) => ({ t: Math.floor(Number(r.x) / 1000), c: Number(r.y) }));
      const fallback = seconds >= 86400;
      const candles = pointsToCandles(points, fallback ? 3600 : seconds);
      if (candles.length < 2) throw new Error("nasdaq bad candles");
      return finish({ ok: true, symbol, source: "nasdaq", stale: false,
        timeframe, granularity: fallback ? 3600 : seconds, fallback,
        actualTimeframe: fallback ? "1j-intraday" : timeframe,
        updated_at: new Date().toISOString(), asOf: d?.data?.timeAsOf || null, candles });
    }
    if (COINGECKO_IDS[key]) {
      const days = { "5m": 1, "15m": 1, "1j": 2, "4j": 14, "1H": 120, "1M": 365,
        "1h": 2, "4h": 14, "1d": 120, "1w": 365 }[timeframe] || 2;
      const { url, headers } = coingeckoRequest(
        `/coins/${COINGECKO_IDS[key]}/market_chart?vs_currency=usd&days=${days}`);
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error("coingecko upstream");
      const d = await res.json();
      const points = (Array.isArray(d?.prices) ? d.prices : [])
        .filter((r) => Array.isArray(r) && Number.isFinite(Number(r[0])) && Number(r[1]) > 0)
        .map((r) => ({ t: Math.floor(Number(r[0]) / 1000), c: Number(r[1]) }));
      const candles = pointsToCandles(points, seconds);
      // total_volumes is a rolling-24h snapshot, not per-candle volume:
      // leave v=0 so the VOL panel labels itself unavailable, never faked.
      if (candles.length < 2) throw new Error("coingecko bad candles");
      return finish({ ok: true, symbol, source: "coingecko", stale: false,
        timeframe, granularity: seconds, fallback: false,
        updated_at: new Date().toISOString(), candles });
    }
    const granularity = { "5m": 300, "15m": 900, "1j": 3600, "4j": 3600, "1H": 86400,
      "1M": 86400, "1h": 3600, "4h": 3600, "1d": 86400, "1w": 86400 }[timeframe] || 3600;
    const res = await fetch(`https://api.exchange.coinbase.com/products/${PRICE_SYMBOLS[key]}-USD/candles?granularity=${granularity}`,
      { headers: { Accept: "application/json", "User-Agent": "AgentPayWallet/0.2" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error("upstream");
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) throw new Error("bad candles");
    const raw = rows
      .filter((r) => Array.isArray(r) && r.length >= 6 && r.every((n) => Number.isFinite(Number(n))))
      .map((r) => ({ t: Number(r[0]), l: Number(r[1]), h: Number(r[2]), o: Number(r[3]), c: Number(r[4]), v: Number(r[5]) }))
      .filter((c) => c.c > 0);
    const candles = aggregateCandles(raw, seconds);
    if (candles.length < 2) throw new Error("bad candles");
    return finish({ ok: true, symbol, source: "coinbase", stale: false,
      timeframe, granularity: seconds, fallback: false,
      updated_at: new Date().toISOString(), candles });
  } catch {
    if (cached && cached.payload.candles.length) return { ...cached.payload, stale: true };
    return finish({ ok: true, symbol, source: "unavailable", stale: true,
      timeframe, granularity: seconds, fallback: false, updated_at: null, candles: [] });
  }
}

// ---------- News (real headlines, server-side RSS) ----------
// Stocks: CNBC Markets RSS. BTC: Cointelegraph RSS (Bitcoin-filtered).
// CoinDesk RSS returned a bot challenge (429) when checked 11 Dec 2026.
// Headlines are never invented: upstream failure returns empty/stale.
const NEWS_FEEDS = [
  { category: "saham", source: "CNBC Markets",
    url: "https://www.cnbc.com/id/100003114/device/rss/rss.html" },
  { category: "btc", source: "Cointelegraph",
    url: "https://cointelegraph.com/rss" },
];
let newsCache = null;
let lastGoodNews = [];

function decodeXml(text) {
  return String(text || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ").trim();
}
function parseRss(xml, feed) {
  const items = [];
  for (const m of String(xml).matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)) {
    const block = m[1];
    const pick = (tag) => {
      const mm = block.match(new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag + ">"));
      return mm ? decodeXml(mm[1]) : "";
    };
    const title = pick("title"), link = pick("link");
    const pub = pick("pubDate") || pick("dc:date");
    const ts = pub ? Date.parse(pub) : NaN;
    if (!title || !/^https:\/\//.test(link)) continue;
    items.push({ title: title.slice(0, 220), link, source: feed.source,
      category: feed.category,
      published_at: Number.isFinite(ts) ? new Date(ts).toISOString() : null,
      _hay: (title + " " + pick("description")).toLowerCase() });
    if (items.length >= 30) break;
  }
  return items;
}
export async function getNews() {
  if (newsCache && Date.now() - newsCache.at < 600000) return newsCache.payload;
  const results = await Promise.all(NEWS_FEEDS.map(async (feed) => {
    try {
      const res = await fetch(feed.url, {
        headers: { Accept: "application/rss+xml, application/xml, text/xml",
          "User-Agent": "Mozilla/5.0 AgentPayWallet/0.2" },
        signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error("rss upstream");
      return parseRss(await res.text(), feed);
    } catch { return []; }
  }));
  const stocks = results[0].slice(0, 4);
  const btcAll = results[1];
  const btc = btcAll.filter((i) => /bitcoin|\bbtc\b/.test(i._hay)).slice(0, 4);
  const fresh = [...stocks, ...(btc.length ? btc : btcAll.slice(0, 4))]
    .map(({ _hay, ...rest }) => rest)
    .sort((a, b) => String(b.published_at || "").localeCompare(String(a.published_at || "")));
  const stale = fresh.length === 0;
  const items = stale ? lastGoodNews : fresh;
  if (!stale) lastGoodNews = fresh;
  const payload = { ok: true, source: "cnbc+cointelegraph-rss", stale,
    updated_at: new Date().toISOString(), items };
  newsCache = { at: Date.now(), payload };
  return payload;
}

// ---------- Testnet / futures / Polymarket (real public data, read-only) ----------
// Pi Testnet Horizon (api.testnet.minepi.com) is a public read API: given a
// PUBLIC testnet address (G..., never a seed/passphrase) it returns that
// account's TESTNET balance + transaction history. Test Pi has no cash
// value; nothing here creates a payment or touches Mainnet.
// Futures data: OKX public SWAP API (funding, mark/index via premium,
// open interest, 24h volume) — Binance fapi is geo-blocked from many
// regions, OKX public endpoints answered live when checked 23 Dec 2026.
// Polymarket: Gamma public API (active markets, Yes/No prices = implied
// probability, volume/liquidity). Read-only reference; no trading here.
const FUTURES_SYMBOLS = { btc:"BTC", eth:"ETH", sol:"SOL", xrp:"XRP", doge:"DOGE", bnb:"BNB" };
let polymarketCache = null; const futuresCache = new Map(); let piLedgerCache = null;

export function isPiTestnetAccount(v){ return typeof v==="string" && /^G[A-Z2-7]{55}$/.test(v.trim()); }
export function parsePiTestnetTx(r){
  if(!r || typeof r.hash!=="string") return null;
  return { hash:r.hash, ledger:Number(r.ledger)||null,
    created_at:r.created_at||null, successful:r.successful===true,
    fee_charged:r.fee_charged??null, operation_count:Number(r.operation_count)||null,
    memo_type:r.memo_type||null };
}
export async function getPiTestnet(accountRaw){
  const account = typeof accountRaw==="string" ? accountRaw.trim() : "";
  const base = { ok:true, network:"pi-testnet", source:"api.testnet.minepi.com",
    payments_enabled:false, updated_at:new Date().toISOString() };
  if(account && !isPiTestnetAccount(account))
    return { ...base, ok:false, error:"invalid_account",
      note:"Alamat publik Pi Testnet harus diawali G dan 56 karakter. Jangan masukkan seed/passphrase." };
  try{
    if(!account){
      if(piLedgerCache && Date.now()-piLedgerCache.at<30000) return piLedgerCache.payload;
      const res = await fetch("https://api.testnet.minepi.com/ledgers?limit=1&order=desc",
        { headers:{Accept:"application/json"}, signal:AbortSignal.timeout(8000) });
      if(!res.ok) throw new Error("horizon");
      const rec = (await res.json())?._embedded?.records?.[0];
      const payload = { ...base, account:null, balances:[], transactions:[],
        latest_ledger: rec ? { sequence:Number(rec.sequence)||null, closed_at:rec.closed_at||null,
          transaction_count:Number(rec.successful_transaction_count)||0 } : null,
        note:"Masukkan alamat publik Pi Testnet (G...) untuk riwayat transaksi testnet. Test Pi tidak bernilai uang." };
      piLedgerCache = { at:Date.now(), payload }; return payload;
    }
    const [accRes, txRes] = await Promise.all([
      fetch(`https://api.testnet.minepi.com/accounts/${account}`,
        { headers:{Accept:"application/json"}, signal:AbortSignal.timeout(8000) }),
      fetch(`https://api.testnet.minepi.com/accounts/${account}/transactions?limit=10&order=desc`,
        { headers:{Accept:"application/json"}, signal:AbortSignal.timeout(8000) }),
    ]);
    if(accRes.status===404) return { ...base, account, found:false, balances:[], transactions:[],
      note:"Akun tidak ditemukan di Pi Testnet (belum terdanai testnet). Bukan saldo Mainnet." };
    if(!accRes.ok || !txRes.ok) throw new Error("horizon");
    const acc = await accRes.json(); const tx = await txRes.json();
    const balances = (Array.isArray(acc.balances)?acc.balances:[]).map(b=>({
      asset: b.asset_type==="native" ? "Test Pi" : (b.asset_code||b.asset_type||"?"),
      balance: String(b.balance??"0") }));
    const transactions = (tx?._embedded?.records||[]).map(parsePiTestnetTx).filter(Boolean);
    return { ...base, account, found:true, balances, transactions,
      note:"Saldo & riwayat Pi TESTNET saja — Test Pi tidak bernilai uang, bukan saldo Mainnet." };
  }catch{
    return { ...base, ok:false, stale:true, account:account||null, balances:[], transactions:[],
      note:"Pi Testnet API tidak dapat dihubungi saat ini. Tidak ada data yang dikarang." };
  }
}

export function parseOkxFutures(symbol, ticker, funding, oi){
  const t=ticker?.data?.[0], f=funding?.data?.[0], o=oi?.data?.[0];
  if(!t) return null;
  const num=(v)=>{ const n=Number(v); return Number.isFinite(n)?n:null; };
  return { symbol, instId:`${symbol}-USDT-SWAP`, source:"okx",
    last:num(t.last), bid:num(t.bidPx), ask:num(t.askPx),
    high24h:num(t.high24h), low24h:num(t.low24h),
    change24h: num(t.open24h)>0 && num(t.last) ? (num(t.last)/num(t.open24h)-1)*100 : null,
    volume24hUsd: num(t.volCcy24h) && num(t.last) ? num(t.volCcy24h)*num(t.last) : null,
    fundingRate: f?num(f.fundingRate):null,
    nextFundingTime: f&&num(f.nextFundingTime)?new Date(num(f.nextFundingTime)).toISOString():null,
    premium: f?num(f.premium):null,
    openInterestUsd: o?num(o.oiUsd):null, openInterestCoin: o?num(o.oiCcy):null };
}
export async function getFutures(symbolRaw){
  const key=String(symbolRaw||"btc").toLowerCase(); const symbol=FUTURES_SYMBOLS[key];
  if(!symbol) return { ok:true, source:"okx", stale:true, futures:null,
    note:"Futures data nyata hanya untuk crypto (BTC/ETH/SOL/XRP/DOGE/BNB). Saham: referensi Nasdaq saja." };
  const cached=futuresCache.get(key);
  if(cached && Date.now()-cached.at<30000) return cached.payload;
  try{
    const inst=`${symbol}-USDT-SWAP`;
    const get=async(u)=>{ const r=await fetch(u,{headers:{Accept:"application/json","User-Agent":"AgentPayWallet/0.3"},signal:AbortSignal.timeout(8000)}); if(!r.ok) throw new Error("okx"); return r.json(); };
    const [ticker,funding,oi]=await Promise.all([
      get(`https://www.okx.com/api/v5/market/ticker?instId=${inst}`),
      get(`https://www.okx.com/api/v5/public/funding-rate?instId=${inst}`).catch(()=>null),
      get(`https://www.okx.com/api/v5/public/open-interest?instId=${inst}`).catch(()=>null)]);
    const futures=parseOkxFutures(symbol,ticker,funding,oi);
    if(!futures) throw new Error("okx bad");
    const payload={ ok:true, source:"okx", stale:false, updated_at:new Date().toISOString(), futures,
      note:"Data futures nyata OKX (referensi). Trading di AgentPay tetap Simulasi / belum aktif." };
    futuresCache.set(key,{at:Date.now(),payload}); return payload;
  }catch{
    if(cached) return { ...cached.payload, stale:true };
    return { ok:true, source:"okx", stale:true, futures:null,
      note:"Data futures OKX tidak dapat dimuat saat ini. Tidak dikarang." };
  }
}

export function parsePolymarket(rows){
  const parseArr=(v)=>{ try{ const a=typeof v==="string"?JSON.parse(v):v; return Array.isArray(a)?a:[]; }catch{ return []; } };
  return (Array.isArray(rows)?rows:[]).map(m=>{
    const outcomes=parseArr(m.outcomes), prices=parseArr(m.outcomePrices).map(Number);
    if(!m.question || !outcomes.length) return null;
    return { id:String(m.id||""), question:String(m.question).slice(0,200),
      slug:m.slug||null, endDate:m.endDate||null,
      outcomes:outcomes.map((o,i)=>({ name:String(o), price:Number.isFinite(prices[i])?prices[i]:null })),
      volume24hr:Number(m.volume24hr)||null, liquidity:Number(m.liquidity)||null };
  }).filter(Boolean);
}
export async function getPolymarket(){
  if(polymarketCache && Date.now()-polymarketCache.at<120000) return polymarketCache.payload;
  try{
    const res=await fetch("https://gamma-api.polymarket.com/markets?limit=8&active=true&closed=false&order=volume24hr&ascending=false",
      { headers:{Accept:"application/json","User-Agent":"AgentPayWallet/0.3"}, signal:AbortSignal.timeout(8000) });
    if(!res.ok) throw new Error("gamma");
    const markets=parsePolymarket(await res.json());
    if(!markets.length) throw new Error("gamma empty");
    const payload={ ok:true, source:"polymarket-gamma", stale:false,
      updated_at:new Date().toISOString(), markets,
      note:"Harga Polymarket = probabilitas tersirat pasar prediksi (referensi). Bukan saran, tidak ada trading di sini." };
    polymarketCache={at:Date.now(),payload}; return payload;
  }catch{
    if(polymarketCache) return { ...polymarketCache.payload, stale:true };
    return { ok:true, source:"polymarket-gamma", stale:true, markets:[],
      note:"Polymarket tidak dapat dimuat saat ini. Tidak dikarang." };
  }
}
