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
  const merchant =
    typeof payload.merchant === "string" ? payload.merchant.trim() : "";
  const nonce = typeof payload.nonce === "string" ? payload.nonce.trim() : "";
  const amount = decimalValue(payload.amount);
  const limit = decimalValue(payload.limit);
  const expiresAt = payload.expires_at;
  const now = Date.now() / 1000;

  if (!merchant || merchant.length > 80) {
    return [400, { approved: false, reason: "Merchant tidak valid." }];
  }
  if (amount === null || !amount.positive) {
    return [400, { approved: false, reason: "Jumlah harus lebih dari 0." }];
  }
  if (limit === null || !limit.positive) {
    return [400, { approved: false, reason: "Batas belanja harus lebih dari 0." }];
  }
  if (compareDecimal(amount, limit) > 0) {
    return [200, { approved: false, reason: "Jumlah melebihi batas belanja." }];
  }
  // JSON.parse turns 1e999 into Infinity; require a finite, sane expiry.
  if (typeof expiresAt !== "number" || !Number.isFinite(expiresAt) || expiresAt <= now) {
    return [200, { approved: false, reason: "Invoice sudah kedaluwarsa." }];
  }
  if (expiresAt > now + 86400) {
    return [200, { approved: false, reason: "Masa berlaku invoice tidak valid." }];
  }
  if (!nonce || nonce.length > 128) {
    return [400, { approved: false, reason: "Nonce invoice tidak valid." }];
  }
  if (seenNonces.has(nonce)) {
    return [200, { approved: false, reason: "Invoice terdeteksi replay." }];
  }

  // Bound memory: evict oldest nonces (insertion order) past the cap.
  if (seenNonces.size >= MAX_SEEN_NONCES) {
    seenNonces.delete(seenNonces.values().next().value);
  }
  seenNonces.add(nonce);
  return [
    200,
    {
      approved: true,
      reason: "Invoice lolos pemeriksaan awal. Pembayaran belum dibuat.",
      merchant,
      amount: amount.text,
      limit: limit.text,
    },
  ];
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
  const ids = Object.values(COINGECKO_IDS).join(",");
  const { url, headers } = coingeckoRequest(
    `/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true`);
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("coingecko upstream");
  const d = await res.json();
  const out = {};
  for (const [key, id] of Object.entries(COINGECKO_IDS)) {
    const usd = Number(d?.[id]?.usd);
    const change24h = Number(d?.[id]?.usd_24h_change);
    if (Number.isFinite(usd) && usd > 0) {
      const updated = Number(d?.[id]?.last_updated_at);
      out[key] = { usd, change24h: Number.isFinite(change24h) ? change24h : 0, source: "coingecko",
        asOf: Number.isFinite(updated) && updated > 0 ? new Date(updated * 1000).toISOString() : null };
    }
  }
  if (!Object.keys(out).length) throw new Error("coingecko bad price");
  return out;
}

async function getStockPrices() {
  const entries = await Promise.all(Object.entries(STOCK_SYMBOLS).map(async ([key, sym]) => {
   for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`https://api.nasdaq.com/api/quote/${sym}/info?assetclass=stocks`,
        { headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 AgentPayWallet/0.2" },
          signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error("nasdaq upstream");
      const d = await res.json();
      const pd = d?.data?.primaryData;
      const usd = Number(String(pd?.lastSalePrice || "").replace(/[^0-9.]/g, ""));
      const change24h = Number(String(pd?.percentageChange || "").replace(/[^0-9.+-]/g, ""));
      if (!Number.isFinite(usd) || usd <= 0) throw new Error("nasdaq bad price");
      let marketCap = null, volume = null;
      try {
        const sr = await fetch(`https://api.nasdaq.com/api/quote/${sym}/summary?assetclass=stocks`,
          { headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 AgentPayWallet/0.2" },
            signal: AbortSignal.timeout(8000) });
        if (sr.ok) {
          const sd = (await sr.json())?.data?.summaryData;
          const mc = Number(String(sd?.MarketCap?.value || "").replace(/[^0-9.]/g, ""));
          const vol = Number(String(sd?.ShareVolume?.value || "").replace(/[^0-9.]/g, ""));
          if (Number.isFinite(mc) && mc > 0) marketCap = mc;
          if (Number.isFinite(vol) && vol > 0) volume = vol;
        }
      } catch {}
      return [key, { usd, change24h: Number.isFinite(change24h) ? change24h : 0,
        source: "nasdaq", asOf: pd?.lastTradeTimestamp || null,
        realtime: pd?.isRealTime === true, marketCap, volume }];
    } catch { if (attempt === 1) return [key, null]; }
   }
   return [key, null];
  }));
  return Object.fromEntries(entries.filter(([, v]) => v !== null));
}

export async function getPrices() {
  if (priceCache && Date.now() - priceCache.at < 60000) return priceCache.payload;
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
        return [key, { usd, change24h: open > 0 ? (usd / open - 1) * 100 : 0, source: "coinbase",
          asOf: new Date().toISOString() }];
      } catch { if (attempt === 1) { anyStale = true; return [key, null]; } }
     }
     return [key, null];
    })),
    getCoinGeckoPrices().catch(() => { anyStale = true; return {}; }),
    getStockPrices().catch(() => { anyStale = true; return {}; }),
  ]);
  const fresh = {
    ...Object.fromEntries(coinbaseEntries.filter(([, v]) => v !== null)),
    ...coingecko,
    ...stocks,
  };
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
  // Cache even partial results briefly so upstream failure is not hammered.
  priceCache = { at: Date.now(), payload };
  return payload;
}

export async function getCandles(symbolRaw) {
  const symbol = String(symbolRaw || "").toUpperCase();
  const key = symbol.toLowerCase();
  if (!PRICE_SYMBOLS[key] && !COINGECKO_IDS[key] && !STOCK_SYMBOLS[key]) return null;
  const cached = candleCache.get(key);
  if (cached && Date.now() - cached.at < 60000) return cached.payload;
  try {
    if (STOCK_SYMBOLS[key]) {
      const res = await fetch(`https://api.nasdaq.com/api/quote/${STOCK_SYMBOLS[key]}/chart?assetclass=stocks`,
        { headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 AgentPayWallet/0.2" },
          signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error("nasdaq upstream");
      const d = await res.json();
      const rows = Array.isArray(d?.data?.chart) ? d.data.chart : [];
      const points = rows.filter((r) => Number.isFinite(Number(r?.x)) && Number(r?.y) > 0)
        .map((r) => ({ t: Math.floor(Number(r.x) / 1000), c: Number(r.y) }));
      const step = Math.max(1, Math.floor(points.length / 48));
      const candles = points.filter((_, i) => i % step === 0).slice(-48)
        .map((pt) => ({ t: pt.t, l: pt.c, h: pt.c, o: pt.c, c: pt.c, v: 0 }));
      if (candles.length < 2) throw new Error("nasdaq bad candles");
      const payload = { ok: true, symbol, source: "nasdaq", stale: false, granularity: 60,
        updated_at: new Date().toISOString(), asOf: d?.data?.timeAsOf || null, candles };
      candleCache.set(key, { at: Date.now(), payload });
      return payload;
    }
    if (COINGECKO_IDS[key]) {
      const { url, headers } = coingeckoRequest(
        `/coins/${COINGECKO_IDS[key]}/market_chart?vs_currency=usd&days=2`);
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error("coingecko upstream");
      const d = await res.json();
      const points = (Array.isArray(d?.prices) ? d.prices : [])
        .filter((r) => Array.isArray(r) && Number.isFinite(Number(r[0])) && Number(r[1]) > 0)
        .map((r) => ({ t: Math.floor(Number(r[0]) / 1000), c: Number(r[1]) }));
      // Down-sample to roughly hourly points for the 48h chart.
      const step = Math.max(1, Math.floor(points.length / 48));
      const candles = points.filter((_, i) => i % step === 0).slice(-48)
        .map((pt) => ({ t: pt.t, l: pt.c, h: pt.c, o: pt.c, c: pt.c, v: 0 }));
      if (candles.length < 2) throw new Error("coingecko bad candles");
      const payload = { ok: true, symbol, source: "coingecko", stale: false, granularity: 3600, updated_at: new Date().toISOString(), candles };
      candleCache.set(key, { at: Date.now(), payload });
      return payload;
    }
    const res = await fetch(`https://api.exchange.coinbase.com/products/${PRICE_SYMBOLS[key]}-USD/candles?granularity=3600`,
      { headers: { Accept: "application/json", "User-Agent": "AgentPayWallet/0.2" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error("upstream");
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) throw new Error("bad candles");
    const candles = rows
      .filter((r) => Array.isArray(r) && r.length >= 6 && r.every((n) => Number.isFinite(Number(n))))
      .map((r) => ({ t: Number(r[0]), l: Number(r[1]), h: Number(r[2]), o: Number(r[3]), c: Number(r[4]), v: Number(r[5]) }))
      .filter((c) => c.c > 0)
      .sort((a, b) => a.t - b.t)
      .slice(-48);
    if (candles.length < 2) throw new Error("bad candles");
    const payload = { ok: true, symbol, source: "coinbase", stale: false, granularity: 3600, updated_at: new Date().toISOString(), candles };
    candleCache.set(key, { at: Date.now(), payload });
    return payload;
  } catch {
    if (cached && cached.payload.candles.length) return { ...cached.payload, stale: true };
    const payload = { ok: true, symbol, source: "unavailable", stale: true, granularity: 3600, updated_at: null, candles: [] };
    candleCache.set(key, { at: Date.now(), payload }); // negative-cache briefly
    return payload;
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
