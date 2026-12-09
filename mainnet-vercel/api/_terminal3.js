// Terminal 3 privacy-session status — backend only (Vercel Node runtime).
//
// The account owner's key is read ONLY from the Vercel environment variable
// T3N_API_KEY. It is never sent to the browser, stored in code, or logged.
// Fail closed: with no env var, a malformed key, or any SDK/session failure
// this returns t3Live:false and the UI keeps its "Belum aktif" label. A live
// claim (t3Live:true) is made only after the SDK handshake + authenticate
// actually succeed on the server. This never enables Pi payments.
//
// After authenticate, a read-only credits snapshot is taken with the SDK
// 5.45 self-only sealed reads getBalance() (BalanceRow) and
// getUsage({limit:1}) (UsagePage), verified against the installed SDK
// types. Only an aggregate verdict leaves the server
// (credits.status measured/unavailable/not-measured): never the DID, raw
// balance, raw usage entries, or secrets. These reads measure a snapshot;
// they do not by themselves prove credits were consumed, so
// credits.consumption is always "not-claimed" here. Consumption would
// need charge-delta evidence around a real metered operation.
// Snapshot failure does NOT invalidate an authenticated session:
// t3Live stays true and credits.status is honestly "unavailable".
// No execute() product operation is wired: SDK 5.45 types name no
// invoice-privacy-proof contract/function or args schema, and metered
// actions bill credits, so an invented payload could charge the account
// without proving anything. See AUDIT.md for the exact operation needed.
//
// Pattern adapted from the PrivCheck Terminal 3 service, where the same SDK
// session flow is proven on Node.js (it cannot run on Cloudflare Workers
// because the SDK loads WASM dynamically; Vercel functions run Node).

const FAILED_TTL_MS = 60_000;
const LIVE_TTL_MS = 10 * 60_000;
const SESSION_TIMEOUT_MS = 20_000;

let cached = null;
let cachedAt = 0;
let inFlight = null;

// SDK expects an Ethereum private key as 0x-prefixed hex. Accept the same
// key pasted without the prefix or with surrounding whitespace/quotes
// (common when copying into a dashboard env field). Anything that is not
// exactly 32 bytes of hex is rejected; the value is never logged.
export function normalizeT3PrivateKey(raw) {
  if (typeof raw !== "string" || !raw) return null;
  const cleaned = raw.trim().replace(/^["']|["']$/g, "").trim();
  const hex =
    cleaned.startsWith("0x") || cleaned.startsWith("0X")
      ? cleaned.slice(2)
      : cleaned;
  return /^[0-9a-fA-F]{64}$/.test(hex) ? `0x${hex.toLowerCase()}` : null;
}

// SDK 5.45 authenticate() resolves a Did object ({ value, toString() }),
// not { did }. Accept that real shape plus defensive fallbacks so a minor
// SDK shape change cannot silently mark a verified session inactive.
export function extractDid(authResult, client) {
  const candidates = [
    authResult,
    authResult && typeof authResult === "object" ? authResult.value : null,
    authResult && typeof authResult === "object" ? authResult.did : null,
  ];
  try {
    const fromClient =
      client && typeof client.getDid === "function" ? client.getDid() : null;
    candidates.push(
      fromClient,
      fromClient && typeof fromClient === "object" ? fromClient.value : null,
      fromClient && typeof fromClient === "object" ? fromClient.did : null
    );
  } catch {
    // Fall through to the authenticate() result candidates.
  }
  for (const candidate of candidates) {
    const raw =
      typeof candidate === "string"
        ? candidate.trim()
        : candidate && typeof candidate.toString === "function"
          ? String(candidate).trim()
          : "";
    if (/^[0-9a-fA-F]{40}$/.test(raw)) return `did:t3n:${raw.toLowerCase()}`;
    if (raw.startsWith("did:") && raw.length > 4 && !raw.includes("[object")) {
      return raw;
    }
  }
  return null;
}

function inactive(reason, stage) {
  return {
    ok: true,
    t3Live: false,
    t3Mode: "belum-aktif",
    payments_enabled: false,
    credits: { status: "not-measured", consumption: "not-claimed" },
    reason,
    ...(stage ? { stage } : {}),
  };
}

function isBalanceRow(row) {
  return Boolean(
    row &&
      typeof row === "object" &&
      Number.isFinite(row.available) && row.available >= 0 &&
      Number.isFinite(row.reserved) && row.reserved >= 0 &&
      Number.isFinite(row.last_settled_seq_no) && row.last_settled_seq_no >= 0 &&
      Number.isFinite(row.version) && row.version >= 0 &&
      typeof row.credit_exhausted === "boolean"
  );
}

// Aggregate-only summary of a getBalance()+getUsage() snapshot. Raw
// amounts/entries are validated for shape, then discarded.
export function summarizeCreditsSnapshot(balance, usage) {
  const usageOk = Boolean(
    usage &&
      typeof usage === "object" &&
      isBalanceRow(usage.balance) &&
      Array.isArray(usage.entries) &&
      usage.entries.every(
        (entry) =>
          entry &&
          typeof entry === "object" &&
          Number.isFinite(entry.amount) &&
          typeof entry.kind === "string"
      )
  );
  return isBalanceRow(balance) && usageOk
    ? { status: "measured", source: "getBalance+getUsage", consumption: "not-claimed" }
    : { status: "unavailable", source: "getBalance+getUsage", consumption: "not-claimed" };
}

async function creditsSnapshot(client) {
  try {
    if (
      typeof client.getBalance !== "function" ||
      typeof client.getUsage !== "function"
    ) {
      throw new Error("credits snapshot reads unavailable in SDK client");
    }
    // Sequential on the one authenticated session; limit:1 keeps the
    // internally-read usage feed minimal (it is never returned).
    const balance = await client.getBalance();
    const usage = await client.getUsage({ limit: 1 });
    return summarizeCreditsSnapshot(balance, usage);
  } catch (err) {
    console.error(
      "Terminal 3 credits snapshot failed:",
      err instanceof Error ? err.name : "unknown error"
    );
    return { status: "unavailable", source: "getBalance+getUsage", consumption: "not-claimed" };
  }
}

async function initSession(env, importSdk) {
  const rawKey = env.T3N_API_KEY;
  if (!rawKey) {
    return inactive(
      "Terminal 3 belum aktif: T3N_API_KEY belum diatur di environment server."
    );
  }
  const privateKey = normalizeT3PrivateKey(rawKey);
  if (!privateKey) {
    return inactive(
      "Terminal 3 belum aktif: format kunci server tidak valid.",
      "key-format"
    );
  }
  // "sandbox" is the public test network; production is explicit opt-in.
  const envName = env.T3N_ENV === "production" ? "production" : "sandbox";

  // Safe diagnostic: only the failing stage name is ever surfaced, never
  // SDK error text, URLs, or key material.
  let stage = "sdk-import";
  try {
    const sdk = await importSdk();
    const {
      T3nClient,
      loadWasmComponent,
      createEthAuthInput,
      eth_get_address,
      metamask_sign,
      fetchTrustedManifest,
      setEnvironment,
    } = sdk;
    setEnvironment(envName);
    stage = "wasm-load";
    const wasmComponent = await loadWasmComponent();
    stage = "manifest-fetch";
    const trustAnchor = await fetchTrustedManifest(envName);
    stage = "key-address";
    const address = eth_get_address(privateKey);
    const client = new T3nClient({
      trustAnchor,
      wasmComponent,
      handlers: { EthSign: metamask_sign(address, undefined, privateKey) },
    });
    stage = "handshake";
    await client.handshake();
    stage = "authenticate";
    const authResult = await client.authenticate(createEthAuthInput(address));
    // DID is validated internally but never returned by the public status route.
    const did = extractDid(authResult, client);
    if (!did) {
      return inactive(
        "Terminal 3 belum aktif: sesi tidak mengembalikan DID.",
        "authenticate"
      );
    }
    const credits = await creditsSnapshot(client);
    return {
      ok: true,
      t3Live: true,
      t3Mode: envName === "production" ? "t3-live-production" : "t3-live-sandbox",
      payments_enabled: false,
      credits,
      reason:
        "Sesi privasi Terminal 3 terverifikasi di server. Pembayaran Pi tetap belum aktif.",
    };
  } catch (err) {
    console.error(
      "Terminal 3 session init failed at stage:",
      stage,
      err instanceof Error ? err.name : "unknown error"
    );
    return inactive(
      "Terminal 3 belum aktif: sesi server belum berhasil dibuat.",
      stage
    );
  }
}

// env/importSdk are injectable for tests; production defaults read the real
// Vercel environment and dynamically import the SDK only when a key exists,
// so the no-key path never loads WASM or touches the network.
export async function getTerminal3Status(
  env = process.env,
  importSdk = () => import("@terminal3/t3n-sdk")
) {
  const cacheTtl = cached?.t3Live ? LIVE_TTL_MS : FAILED_TTL_MS;
  if (cached && Date.now() - cachedAt < cacheTtl) {
    return cached;
  }
  if (inFlight) return inFlight;
  inFlight = (async () => {
    let timer;
    try {
      const result = await Promise.race([
        initSession(env, importSdk),
        new Promise((resolve) => {
          timer = setTimeout(
            () =>
              resolve(
                inactive(
                  "Terminal 3 belum aktif: sesi server melewati batas waktu.",
                  "timeout"
                )
              ),
            SESSION_TIMEOUT_MS
          );
        }),
      ]);
      cached = result;
      cachedAt = Date.now();
      return result;
    } finally {
      clearTimeout(timer);
      inFlight = null;
    }
  })();
  return inFlight;
}

// Test-only helper so node --test can isolate cache cases.
export function __resetTerminal3Cache() {
  cached = null;
  cachedAt = 0;
  inFlight = null;
}
