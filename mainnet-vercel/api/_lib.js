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

// Market reference prices/candles (Coinbase Exchange public API, no key),
// reused from the approved Testnet build. Reference only: these are not
// user balances or tradable Mainnet products. On upstream failure we
// return stale/empty data instead of inventing prices.
const PRICE_SYMBOLS = { usdt: "USDT", usdc: "USDC", btc: "BTC", eth: "ETH", zec: "ZEC", bnb: "BNB", sol: "SOL", xrp: "XRP" };
let priceCache = null;
const candleCache = new Map();

export async function getPrices() {
  if (priceCache && Date.now() - priceCache.at < 60000) return priceCache.payload;
  let anyStale = false;
  const entries = await Promise.all(Object.entries(PRICE_SYMBOLS).map(async ([key, sym]) => {
    try {
      const res = await fetch(`https://api.exchange.coinbase.com/products/${sym}-USD/stats`,
        { headers: { Accept: "application/json", "User-Agent": "AgentPayWallet/0.2" }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error("upstream");
      const d = await res.json();
      const usd = Number(d.last), open = Number(d.open);
      if (!Number.isFinite(usd) || usd <= 0) throw new Error("bad price");
      return [key, { usd, change24h: open > 0 ? (usd / open - 1) * 100 : 0 }];
    } catch { anyStale = true; return [key, null]; }
  }));
  const prices = Object.fromEntries(entries.filter(([, v]) => v !== null));
  // No invented peg price: USDC comes from Coinbase like every symbol,
  // and is simply absent when upstream fails.
  const payload = { ok: true, source: "coinbase", stale: anyStale, updated_at: new Date().toISOString(), prices };
  // Cache even partial results briefly so upstream failure is not hammered.
  priceCache = { at: Date.now(), payload };
  return payload;
}

export async function getCandles(symbolRaw) {
  const symbol = String(symbolRaw || "").toUpperCase();
  const key = symbol.toLowerCase();
  if (!PRICE_SYMBOLS[key]) return null;
  const cached = candleCache.get(key);
  if (cached && Date.now() - cached.at < 60000) return cached.payload;
  try {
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
