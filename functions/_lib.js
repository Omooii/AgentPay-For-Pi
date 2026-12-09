// AgentPay for Pi — shared logic for Cloudflare Pages Functions / Worker
// (Staging/Testnet ONLY).
//
// Official Pi sources verified 2026-12-09:
// - https://developers.minepi.com/docs/accept-payment/Payments
//   Pi.authenticate(['username','payments'], onIncompletePaymentFound);
//   Pi.createPayment({amount,memo,metadata}, callbacks); frontend forwards
//   paymentId to POST /api/payments/approve and {paymentId,txid} to
//   POST /api/payments/complete with Authorization: Bearer <accessToken>.
// - https://raw.githubusercontent.com/pi-apps/pi-platform-docs/master/platform_API.md
//   Platform API base https://api.minepi.com/v2; GET /me (Bearer user token);
//   GET /payments/{payment_id}, POST /payments/{payment_id}/approve and
//   POST /payments/{payment_id}/complete with body {"txid":"..."} use
//   Authorization: Key <Server API Key>. PaymentDTO carries identifier,
//   user_uid, amount, memo, metadata, direction, network, status, transaction.
// - SDK reference: AppNetwork = "Pi Network" | "Pi Testnet";
//   Direction = "user_to_app" | "app_to_user".
//
// Hard Testnet guard: this code only approves/completes a PaymentDTO whose
// network is exactly "Pi Testnet", amount <= 1 Test Pi, memo/metadata match
// an invoice previously checked for the same verified Pi uid. PI_API_KEY is
// read only from the server env (Cloudflare secret set by Tatang himself);
// it is never logged, returned, or sent to the client. Missing key or a
// Mainnet-looking env flag => fail closed (503), no upstream payment call.
//
// Replay/invoice store: if env.AGENTPAY_KV (Cloudflare KV binding) exists,
// invoice records are stored there (durable across isolates, TTL-bound).
// KV get/put is not atomic, so this is durable but not a strict
// compare-and-swap; a Durable Object would be needed for atomicity.
// Without the binding we fall back to an in-memory Map per isolate and
// health reports kv_bound:false honestly. See DEPLOY.md for the exact
// binding steps Tatang must do in Cloudflare (no account action in code).

const PI_API_BASE = "https://api.minepi.com/v2";
const PI_ME_URL = `${PI_API_BASE}/me`;
export const MAX_TEST_PI_AMOUNT = "1";
export const TEST_PAYMENT_MEMO_PREFIX = "AgentPay Test Pi: ";
const PAYMENT_ID_RE = /^[A-Za-z0-9_-]{8,128}$/;
const TXID_RE = /^[A-Za-z0-9_-]{16,128}$/;

const CSP =
  "default-src 'self'; " +
  "script-src 'self' https://sdk.minepi.com; " +
  "style-src 'self'; " +
  "img-src 'self' data:; " +
  "connect-src 'self' https://socialchain.app; " +
  "object-src 'none'; " +
  "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com; " +
  "base-uri 'none'; form-action 'self'";

export function securityHeaders(headers) {
  headers.set("Content-Security-Policy", CSP);
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cache-Control", "no-store");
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

export function paymentConfig(env) {
  const declared = [env?.PI_NETWORK, env?.PI_APP_NETWORK, env?.AGENTPAY_NETWORK, env?.PI_ENVIRONMENT]
    .filter((v) => typeof v === "string" && v.trim())
    .map((v) => v.trim().toLowerCase());
  const mainnetFlag =
    declared.some((v) => !["testnet", "pi testnet", "sandbox", "test"].includes(v)) ||
    ["1", "true", "yes"].includes(String(env?.PI_MAINNET ?? "").trim().toLowerCase());
  const key = typeof env?.PI_API_KEY === "string" ? env.PI_API_KEY.trim() : "";
  return {
    enabled: !mainnetFlag && key.length >= 8,
    mainnetFlag,
    hasKey: key.length >= 8,
    kvBound: Boolean(env?.AGENTPAY_KV?.get && env?.AGENTPAY_KV?.put),
  };
}

export function healthPayload(env) {
  const cfg = paymentConfig(env);
  return {
    ok: true,
    network: "testnet",
    payment_network: "Pi Testnet",
    payments_enabled: cfg.enabled,
    max_test_pi_amount: MAX_TEST_PI_AMOUNT,
    kv_bound: cfg.kvBound,
    fail_closed: !cfg.enabled,
  };
}

// Best-effort per-isolate rate limit (auth/invoice/payments). Cloudflare
// edge/KV counters are not atomic; this bounds abuse per isolate and is
// honest about that limit. Keyed by CF-Connecting-IP when present.
const rateBuckets = new Map();
export function checkRateLimit(request, bucket, { limit = 60, windowMs = 60000 } = {}) {
  const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() || "unknown";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const hits = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) { rateBuckets.set(key, hits); return false; }
  hits.push(now);
  if (rateBuckets.size > 10000) rateBuckets.clear();
  rateBuckets.set(key, hits);
  return true;
}
export function __resetRateLimits() { rateBuckets.clear(); }

export function bearerToken(request) {
  const header = request.headers.get("Authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

// Exact decimal parsing (no float rounding): value = digits * 10^exp.
const DECIMAL_RE = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;
function decimalValue(value) {
  let text;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    text = String(value);
  } else if (typeof value === "string") {
    text = value.trim();
  } else return null;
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
function compareDecimal(a, b) {
  const adjA = a.exp + a.digits.length;
  const adjB = b.exp + b.digits.length;
  if (adjA !== adjB) return adjA > adjB ? 1 : -1;
  const len = Math.max(a.digits.length, b.digits.length);
  const da = a.digits.padEnd(len, "0");
  const db = b.digits.padEnd(len, "0");
  return da === db ? 0 : da > db ? 1 : -1;
}

// ---- invoice / replay store (KV-ready, honest memory fallback) ----
const memoryRecords = new Map();
const MAX_MEMORY_RECORDS = 10000;
async function recordKey(uid, nonce) {
  const data = new TextEncoder().encode(`${uid}\n${nonce}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `invoice:v1:${hex}`;
}
async function getRecord(env, key) {
  if (env?.AGENTPAY_KV?.get) {
    const raw = await env.AGENTPAY_KV.get(key);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  }
  const rec = memoryRecords.get(key);
  if (rec && rec.expires_at + 86400 < Date.now() / 1000) { memoryRecords.delete(key); return null; }
  return rec ?? null;
}
async function putRecord(env, key, record) {
  if (env?.AGENTPAY_KV?.put) {
    const ttl = Math.max(60, Math.ceil(record.expires_at + 86400 - Date.now() / 1000));
    await env.AGENTPAY_KV.put(key, JSON.stringify(record), { expirationTtl: ttl });
    return;
  }
  if (memoryRecords.size >= MAX_MEMORY_RECORDS) {
    memoryRecords.delete(memoryRecords.keys().next().value);
  }
  memoryRecords.set(key, record);
}

export async function checkInvoice(payload, { env, uid } = {}) {
  if (!uid) return [401, { approved: false, reason: "Login Pi terverifikasi diperlukan." }];
  const merchant = typeof payload.merchant === "string" ? payload.merchant.trim() : "";
  const nonce = typeof payload.nonce === "string" ? payload.nonce.trim() : "";
  const amount = decimalValue(payload.amount);
  const limit = decimalValue(payload.limit);
  const serverCap = decimalValue(MAX_TEST_PI_AMOUNT);
  const expiresAt = payload.expires_at;
  const now = Date.now() / 1000;
  if (!merchant || merchant.length > 80) return [400, { approved: false, reason: "Merchant tidak valid." }];
  if (amount === null || !amount.positive) return [400, { approved: false, reason: "Jumlah harus lebih dari 0." }];
  if (limit === null || !limit.positive) return [400, { approved: false, reason: "Batas belanja harus lebih dari 0." }];
  const effectiveLimit = compareDecimal(limit, serverCap) > 0 ? serverCap : limit;
  if (compareDecimal(amount, effectiveLimit) > 0) {
    return [200, { approved: false, reason: `Jumlah melebihi batas belanja server (maks ${MAX_TEST_PI_AMOUNT} Test Pi).`, server_limit: MAX_TEST_PI_AMOUNT }];
  }
  if (typeof expiresAt !== "number" || !Number.isFinite(expiresAt) || expiresAt <= now) {
    return [200, { approved: false, reason: "Invoice sudah kedaluwarsa." }];
  }
  if (expiresAt > now + 86400) return [200, { approved: false, reason: "Masa berlaku invoice tidak valid." }];
  if (!nonce || nonce.length > 128) return [400, { approved: false, reason: "Nonce invoice tidak valid." }];
  const key = await recordKey(uid, nonce);
  if (await getRecord(env, key)) return [200, { approved: false, reason: "Invoice terdeteksi replay." }];
  const record = {
    uid, merchant, amount: amount.text, limit: effectiveLimit.text,
    expires_at: expiresAt, payment_id: null, completed: false, created_at: Math.floor(now),
  };
  await putRecord(env, key, record);
  return [200, {
    approved: true,
    reason: "Invoice lolos pemeriksaan. Lanjut bayar Test Pi (Testnet) bila siap.",
    merchant, amount: amount.text, limit: effectiveLimit.text,
    server_limit: MAX_TEST_PI_AMOUNT, network: "testnet",
  }];
}

export async function verifyPiToken(accessToken, { requirePayments = false } = {}) {
  if (typeof accessToken !== "string" || !accessToken || accessToken.length > 4096) {
    return [400, { authenticated: false, reason: "Access token tidak valid." }];
  }
  let data;
  try {
    const response = await fetch(PI_ME_URL, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      return [response.status === 401 ? 401 : 502, { authenticated: false, reason: "Pi menolak atau gagal memverifikasi token." }];
    }
    data = await response.json();
  } catch {
    return [502, { authenticated: false, reason: "Verifikasi Pi tidak dapat dihubungi." }];
  }
  if (typeof data?.uid !== "string" || !data.uid) {
    return [502, { authenticated: false, reason: "Respons Pi tidak memuat UID." }];
  }
  const scopes = Array.isArray(data?.credentials?.scopes) ? data.credentials.scopes.filter((s) => typeof s === "string") : null;
  if (requirePayments && !(scopes ?? []).includes("payments")) {
    return [403, { authenticated: false, reason: "Scope payments Pi belum diberikan. Login ulang dan setujui payments (Testnet)." }];
  }
  return [200, {
    authenticated: true, uid: data.uid,
    username: typeof data.username === "string" ? data.username : null,
    scopes,
  }];
}

async function piApi(env, path, init = {}) {
  // Server API Key only here, server-side; never logged or returned.
  const response = await fetch(`${PI_API_BASE}${path}`, {
    ...init,
    headers: { Authorization: `Key ${env.PI_API_KEY.trim()}`, Accept: "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(15000),
  });
  let data = null;
  try { data = await response.json(); } catch { data = null; }
  return [response.status, data];
}

function validatePaymentDto(dto, { uid, paymentId }) {
  if (!dto || typeof dto !== "object") return "Respons pembayaran Pi tidak valid.";
  if (dto.identifier !== paymentId) return "Payment ID tidak cocok.";
  if (dto.network !== "Pi Testnet") return "Ditolak: hanya Pi Testnet (Test Pi), bukan Mainnet.";
  if (dto.direction !== "user_to_app") return "Arah pembayaran tidak valid.";
  if (dto.user_uid !== uid) return "Pembayaran bukan milik akun Pi terverifikasi ini.";
  const amount = decimalValue(dto.amount);
  if (amount === null || !amount.positive || compareDecimal(amount, decimalValue(MAX_TEST_PI_AMOUNT)) > 0) {
    return `Jumlah melebihi batas server ${MAX_TEST_PI_AMOUNT} Test Pi.`;
  }
  const meta = dto.metadata;
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return "Metadata pembayaran tidak valid.";
  if (meta.app !== "agentpay-for-pi" || meta.network !== "testnet" || meta.kind !== "test_payment") {
    return "Metadata pembayaran bukan pembayaran uji AgentPay Testnet.";
  }
  if (typeof meta.merchant !== "string" || !meta.merchant.trim() || meta.merchant.length > 80) return "Merchant metadata tidak valid.";
  if (typeof meta.invoice_nonce !== "string" || !meta.invoice_nonce || meta.invoice_nonce.length > 128) return "Nonce invoice metadata tidak valid.";
  if (dto.memo !== `${TEST_PAYMENT_MEMO_PREFIX}${meta.merchant}`) return "Memo pembayaran tidak cocok.";
  if (dto.status?.cancelled || dto.status?.user_cancelled) return "Pembayaran sudah dibatalkan.";
  return null;
}

async function loadBoundInvoice(env, uid, dto) {
  const key = await recordKey(uid, dto.metadata.invoice_nonce);
  const record = await getRecord(env, key);
  if (!record || record.uid !== uid) return [null, null, "Invoice belum diperiksa server untuk akun ini."];
  if (record.expires_at <= Date.now() / 1000 && !record.payment_id) return [null, null, "Invoice sudah kedaluwarsa."];
  if (record.merchant !== dto.metadata.merchant) return [null, null, "Merchant tidak cocok dengan invoice terperiksa."];
  const dtoAmount = decimalValue(dto.amount);
  if (compareDecimal(dtoAmount, decimalValue(record.amount)) !== 0) return [null, null, "Jumlah tidak cocok dengan invoice terperiksa."];
  if (compareDecimal(dtoAmount, decimalValue(record.limit)) > 0) return [null, null, "Jumlah melebihi batas invoice terperiksa."];
  return [key, record, null];
}

async function paymentGate(env, accessToken, paymentId) {
  const cfg = paymentConfig(env);
  if (!cfg.enabled) {
    return [503, { ok: false, error: cfg.mainnetFlag ? "mainnet_guard" : "payments_not_configured", reason: "Pembayaran Test Pi belum dikonfigurasi di server (fail-closed)." }];
  }
  if (typeof paymentId !== "string" || !PAYMENT_ID_RE.test(paymentId)) {
    return [400, { ok: false, error: "invalid_payment_id" }];
  }
  const [authStatus, auth] = await verifyPiToken(accessToken, { requirePayments: true });
  if (authStatus !== 200) return [authStatus, { ok: false, error: "unauthorized", reason: auth.reason }];
  let status, dto;
  try { [status, dto] = await piApi(env, `/payments/${encodeURIComponent(paymentId)}`, { method: "GET" }); }
  catch { return [502, { ok: false, error: "pi_unreachable" }]; }
  if (status === 404) return [404, { ok: false, error: "payment_not_found" }];
  if (status < 200 || status >= 300) return [502, { ok: false, error: "pi_payment_lookup_failed" }];
  const invalid = validatePaymentDto(dto, { uid: auth.uid, paymentId });
  if (invalid) return [422, { ok: false, error: "payment_rejected", reason: invalid }];
  const [key, record, bindError] = await loadBoundInvoice(env, auth.uid, dto);
  if (bindError) return [422, { ok: false, error: "invoice_not_bound", reason: bindError }];
  if (record.payment_id && record.payment_id !== paymentId) {
    return [409, { ok: false, error: "invoice_replay", reason: "Invoice sudah dipakai pembayaran lain." }];
  }
  return [200, { auth, dto, key, record }];
}

export async function approvePayment({ env, accessToken, paymentId }) {
  const [status, ctx] = await paymentGate(env, accessToken, paymentId);
  if (status !== 200) return [status, ctx];
  const { dto, key, record } = ctx;
  if (dto.status?.developer_completed) return [409, { ok: false, error: "already_completed" }];
  // Bind invoice->payment before upstream approve so the nonce cannot be
  // reused for a different payment even if approve needs a retry.
  if (!record.payment_id) { record.payment_id = paymentId; await putRecord(env, key, record); }
  if (dto.status?.developer_approved) {
    return [200, { ok: true, approved: true, idempotent: true, network: "Pi Testnet", payment_id: paymentId }];
  }
  let upStatus, upDto;
  try { [upStatus, upDto] = await piApi(env, `/payments/${encodeURIComponent(paymentId)}/approve`, { method: "POST" }); }
  catch { return [502, { ok: false, error: "pi_unreachable" }]; }
  if (upStatus < 200 || upStatus >= 300) return [502, { ok: false, error: "pi_approve_failed" }];
  const invalid = validatePaymentDto(upDto, { uid: ctx.auth.uid, paymentId });
  if (invalid || upDto.status?.developer_approved !== true) return [502, { ok: false, error: "pi_approve_unverified" }];
  return [200, { ok: true, approved: true, network: "Pi Testnet", payment_id: paymentId, amount: String(upDto.amount) }];
}

export async function completePayment({ env, accessToken, paymentId, txid }) {
  if (typeof txid !== "string" || !TXID_RE.test(txid)) return [400, { ok: false, error: "invalid_txid" }];
  const [status, ctx] = await paymentGate(env, accessToken, paymentId);
  if (status !== 200) return [status, ctx];
  const { dto, key, record } = ctx;
  if (!record.payment_id) return [409, { ok: false, error: "payment_not_approved_by_server" }];
  if (dto.transaction?.txid !== txid) return [422, { ok: false, error: "txid_mismatch", reason: "Txid tidak cocok dengan pembayaran ini." }];
  if (dto.transaction?.verified === false) return [422, { ok: false, error: "tx_unverified" }];
  if (dto.status?.developer_completed) {
    if (!record.completed) { record.completed = true; await putRecord(env, key, record); }
    return [200, { ok: true, completed: true, idempotent: true, network: "Pi Testnet", payment_id: paymentId, txid }];
  }
  if (dto.status?.developer_approved !== true) return [409, { ok: false, error: "payment_not_approved" }];
  let upStatus, upDto;
  try {
    [upStatus, upDto] = await piApi(env, `/payments/${encodeURIComponent(paymentId)}/complete`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ txid }),
    });
  } catch { return [502, { ok: false, error: "pi_unreachable" }]; }
  if (upStatus < 200 || upStatus >= 300) return [502, { ok: false, error: "pi_complete_failed" }];
  const invalid = validatePaymentDto(upDto, { uid: ctx.auth.uid, paymentId });
  if (invalid || upDto.status?.developer_completed !== true || upDto.transaction?.txid !== txid) {
    return [502, { ok: false, error: "pi_complete_unverified" }];
  }
  record.completed = true;
  await putRecord(env, key, record);
  return [200, { ok: true, completed: true, network: "Pi Testnet", payment_id: paymentId, txid, amount: String(upDto.amount) }];
}

export async function readJson(request) {
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (Number.isFinite(declared) && declared > 16384) return null;
  let text;
  try { text = await request.text(); } catch { return null; }
  if (!text || new TextEncoder().encode(text).length > 16384) return null;
  try {
    const payload = JSON.parse(text);
    return payload && typeof payload === "object" && !Array.isArray(payload) ? payload : null;
  } catch { return null; }
}

// Real market reference prices (Coinbase Exchange public API, no key). Balances
// remain testnet; only the price reference is real. Cached 60s per
// isolate; on upstream failure serve last known / fallback with stale.
// No fabricated/stale numeric fallback: on upstream failure prices are
// null (stale:true) except the USDC $1 peg reference, so UI keeps its
// last known values instead of showing invented market prices.
const PRICE_FALLBACK = {
  usdc: { usd: 1.0, change24h: 0.0 }, usdt: { usd: null, change24h: null },
  btc: { usd: null, change24h: null }, eth: { usd: null, change24h: null },
  zec: { usd: null, change24h: null }, bnb: { usd: null, change24h: null },
  sol: { usd: null, change24h: null }, xrp: { usd: null, change24h: null },
};
let priceCache = null;
export async function getPrices() {
  if (priceCache && Date.now() - priceCache.at < 60000) return priceCache.payload;
  try {
    // Coinbase Exchange public stats (no key).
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
  memoryRecords.clear();
}
