// AgentPay for Pi — Cloudflare Worker (Staging/Testnet).
//
// Faithful port of ../server.py. Pi Login is verified server-side against
// the Pi Platform API /me endpoint. No Pi payment is created yet, and the
// access token is never logged.
//
// Honest limitation: seen nonces live in a module-level Set, i.e. in memory
// per Worker isolate. Isolates are recycled and requests may land on
// different isolates, so replay protection is best-effort only. That is
// acceptable for this staging prototype; production must move nonce storage
// to KV or a Durable Object (atomic check-and-set) before real payments.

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
  return headers;
}

function jsonResponse(status, payload) {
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
      uid: data.uid,
      username: typeof data.username === "string" ? data.username : null,
    },
  ];
}

async function readJson(request) {
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (Number.isFinite(declared) && declared > 16384) return null;
  let text;
  try {
    text = await request.text();
  } catch {
    return null;
  }
  if (!text || new TextEncoder().encode(text).length > 16384) return null;
  try {
    const payload = JSON.parse(text);
    return payload && typeof payload === "object" && !Array.isArray(payload)
      ? payload
      : null;
  } catch {
    return null;
  }
}

// Static routes mirrored from server.py; everything else under public/ is
// served by the ASSETS binding as-is.
const STATIC_REWRITES = new Map([
  ["/", "/index.html"],
  ["/privacy", "/privacy.html"],
  ["/terms", "/terms.html"],
]);

async function serveStatic(request, env, pathname) {
  if (!env?.ASSETS?.fetch) return jsonResponse(404, { error: "not_found" });
  const target = new URL(request.url);
  target.pathname = STATIC_REWRITES.get(pathname) ?? pathname;
  const assetHeaders = new Headers(request.headers);
  assetHeaders.delete("Cookie");
  assetHeaders.delete("Authorization");
  const assetResponse = await env.ASSETS.fetch(
    new Request(target, { method: request.method, headers: assetHeaders }),
  );
  const headers = securityHeaders(new Headers(assetResponse.headers));
  return new Response(assetResponse.body, {
    status: assetResponse.status,
    headers,
  });
}

export async function handleRequest(request, env) {
  const { pathname } = new URL(request.url);

  if (request.method === "GET" || request.method === "HEAD") {
    if (pathname === "/api/prices") {
      return jsonResponse(200, await getPrices());
    }
    if (pathname === "/api/candles") {
      const payload = await getCandles(new URL(request.url).searchParams.get("symbol"));
      return payload ? jsonResponse(200, payload) : jsonResponse(400, { error: "unknown_symbol" });
    }
    if (pathname.startsWith("/api/")) {
      return jsonResponse(404, { error: "not_found" });
    }
    if (pathname === "/health") {
      return jsonResponse(200, {
        ok: true,
        network: "testnet",
        payments_enabled: false,
      });
    }
    return serveStatic(request, env, pathname);
  }

  if (request.method === "POST") {
    const payload = await readJson(request);
    if (payload === null) return jsonResponse(400, { error: "invalid_json" });
    if (pathname === "/api/auth/verify") {
      const [status, result] = await verifyPiToken(payload.access_token);
      return jsonResponse(status, result);
    }
    if (pathname === "/api/invoice/check") {
      const [status, result] = checkInvoice(payload);
      return jsonResponse(status, result);
    }
    return jsonResponse(404, { error: "not_found" });
  }

  return jsonResponse(405, { error: "method_not_allowed" });
}


// Real market reference prices (CoinGecko public API, no key). Balances
// remain testnet; only the price reference is real. Cached 60s per
// isolate; on upstream failure serve last known / fallback with stale.
const PRICE_IDS = { usdc: "usd-coin", usdt: "tether", btc: "bitcoin", eth: "ethereum", zec: "zcash", bnb: "binancecoin", sol: "solana", xrp: "ripple" };
const PRICE_FALLBACK = {
  usdc: { usd: 1.0, change24h: 0.0 }, usdt: { usd: 0.9993, change24h: 0.02 }, btc: { usd: 46671, change24h: 6.54 },
  eth: { usd: 1444.65, change24h: 7.65 }, zec: { usd: 823.39, change24h: -3.93 },
  bnb: { usd: 462.11, change24h: 7.5 }, sol: { usd: 61.91, change24h: 8.43 },
  xrp: { usd: 0.7758, change24h: 4.55 },
};
let priceCache = null;
export async function getPrices() {
  if (priceCache && Date.now() - priceCache.at < 60000) return priceCache.payload;
  try {
    // Coinbase Exchange public stats (no key); CoinGecko as backup.
    const symbols = { usdt: "USDT", btc: "BTC", eth: "ETH", zec: "ZEC", bnb: "BNB", sol: "SOL", xrp: "XRP" };
    let anyStale = false;
    const entries = await Promise.all(Object.entries(symbols).map(async ([key, sym]) => {
      try {
        const res = await fetch(`https://api.exchange.coinbase.com/products/${sym}-USD/stats`,
          { headers: { Accept: "application/json", "User-Agent": "AgentPayWallet/0.1" }, signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error("upstream");
        const d = await res.json();
        const usd = Number(d.last), open = Number(d.open);
        if (!Number.isFinite(usd) || usd <= 0) throw new Error("bad price");
        return [key, { usd, change24h: open > 0 ? (usd / open - 1) * 100 : 0, volume24h: Number.isFinite(Number(d.volume)) ? Number(d.volume) : null }];
      } catch { anyStale = true; return [key, PRICE_FALLBACK[key]]; }
    }));
    const prices = Object.fromEntries(entries);
    prices.usdc = { usd: 1, change24h: 0 }; // USDC peg $1 reference (no Coinbase USDC-USD pair)
    const payload = { ok: true, source: "coinbase", stale: anyStale, updated_at: new Date().toISOString(), prices };
    priceCache = { at: Date.now(), payload };
    return payload;
  } catch {
    if (priceCache) return { ...priceCache.payload, stale: true };
    return { ok: true, source: "fallback", stale: true, updated_at: null, prices: PRICE_FALLBACK };
  }
}


// Real historical candles (Coinbase Exchange public API, no key):
// hourly OHLCV, last 48 points ascending. Cached 60s per symbol; on
// upstream failure serve last known with stale:true (empty if none).
const CANDLE_SYMBOLS = { usdt: "USDT", btc: "BTC", eth: "ETH", zec: "ZEC", bnb: "BNB", sol: "SOL", xrp: "XRP" };
const candleCache = new Map();
export async function getCandles(symbolRaw) {
  const symbol = String(symbolRaw || "").toUpperCase();
  const key = symbol.toLowerCase();
  if (key === "usdc") {
    // No Coinbase USDC-USD pair; honest flat $1 peg reference.
    const now = Math.floor(Date.now() / 3600000) * 3600;
    const candles = Array.from({ length: 48 }, (_, i) => ({ t: now - (47 - i) * 3600, o: 1, h: 1, l: 1, c: 1, v: 0 }));
    return { ok: true, symbol: "USDC", source: "peg", stale: false, granularity: 3600, candles };
  }
  if (!CANDLE_SYMBOLS[key]) return null;
  const cached = candleCache.get(key);
  if (cached && Date.now() - cached.at < 60000) return cached.payload;
  try {
    const res = await fetch(`https://api.exchange.coinbase.com/products/${CANDLE_SYMBOLS[key]}-USD/candles?granularity=3600`,
      { headers: { Accept: "application/json", "User-Agent": "AgentPayWallet/0.1" }, signal: AbortSignal.timeout(8000) });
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
    if (cached) return { ...cached.payload, stale: true };
    return { ok: true, symbol, source: "fallback", stale: true, granularity: 3600, updated_at: null, candles: [] };
  }
}

// Test-only helper so node --test can isolate replay cases.
export function __resetSeenNonces() {
  seenNonces.clear();
}

export default {
  fetch(request, env) {
    return handleRequest(request, env);
  },
};
