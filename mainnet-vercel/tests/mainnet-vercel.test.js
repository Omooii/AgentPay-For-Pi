import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkInvoice, __resetSeenNonces, getPrices, getCandles, readJson, verifyPiToken } from "../api/_lib.js";
import invoiceCheckHandler from "../api/invoice/check.js";
const invoiceCheck = ({ request }) => invoiceCheckHandler.fetch(request);
import healthHandler from "../api/health.js";
const health = ({ request }) => healthHandler.fetch(request);
import {
  extractDid,
  getTerminal3Status,
  normalizeT3PrivateKey,
  summarizeCreditsSnapshot,
  __resetTerminal3Cache,
} from "../api/_terminal3.js";
import t3StatusHandler from "../api/terminal3/status.js";
import {
  analyzePrivCheck,
  checkPrivCheckRateLimit,
  redactPii,
  __resetPrivCheckRateLimit,
  PRIVCHECK_MAX_CHARS,
} from "../api/_privcheck.js";
import privcheckHandler from "../api/privcheck/analyze.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const appJs = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const loginSection = html.slice(html.indexOf('id="login-screen"'), html.indexOf('id="home-screen"'));
const inside = html.slice(html.indexOf('id="home-screen"'));

test("first run: loading, then login only, home hidden, no menus before login", () => {
  assert.match(html, /id="loading"/);
  assert.match(html, /id="login-screen"[^>]*hidden/);
  assert.match(html, /id="home-screen"[^>]*hidden/);
  assert.match(loginSection, /Login dengan Pi/);
  for (const banned of ["Futures", "Swap", "Earn", "NFT", "Pasar", "Dompet", "bottom-nav"]) {
    assert.ok(!loginSection.includes(banned), `menu before login: ${banned}`);
  }
});

test("inside UI matches approved Testnet structure", () => {
  for (const tab of ["beranda", "pasar", "trading", "pay", "dompet", "lainnya"]) {
    assert.match(inside, new RegExp(`data-panel="${tab}"`), `missing panel ${tab}`);
  }
  for (const label of ["Beranda", "Pasar", "Trading", "Pay", "Dompet",
    "Tambah dana", "Kirim", "Pindai", "Kartu", "Earn", "Futures", "DApp", "Lainnya",
    "Swap", "Deposit", "NFT", "Riwayat", "Terima", "Pergerakan pasar nyata"]) {
    assert.ok(inside.includes(label), `missing inside label: ${label}`);
  }
  assert.match(inside, /id="price-chart"/);
  assert.match(inside, /id="asset-list"/);
  assert.match(inside, /id="wallet-list"/);
  // coin logos: local inline SVG per listed coin, CSP-safe, letter fallback
  for (const k of ["btc","eth","sol","bnb","xrp","doge","pi","usdt","usdc"]) {
    assert.match(html, new RegExp(`id="coin-${k}"`), `missing coin logo ${k}`);
  }
  for (const k of ["nvda","aapl","msft","amzn","googl","meta","tsla"]) {
    assert.match(html, new RegExp(`id="stock-${k}"`), `missing stock logo ${k}`);
  }
  // Both collections side by side, separated: stocks added, crypto stays.
  assert.match(html, /data-cat="saham">Saham AS</);
  assert.match(html, /data-cat="crypto">Crypto</);
  assert.match(html, /Saham AS Populer/);
  assert.match(appJs, /Crypto Populer/);
  assert.match(appJs, /const STOCKS/);
  assert.match(appJs, /const CRYPTOS/);
  assert.match(appJs, /Saham AS" : " · Crypto/);
  assert.match(appJs, /Hasil pencarian saham & crypto/);
  assert.match(appJs, /coinLogoHtml/);
  assert.match(appJs, /coin-fallback/);
  assert.match(inside, /id="coin-detail-logo"/);
  assert.match(inside, /id="news-list"/);
  assert.match(inside, /Berita saham/);
  assert.match(appJs, /loadNews/);
  assert.match(inside, /id="d1ai-fab"/);
  assert.match(inside, /class="d1ai-robot"/, "robot logo on D1 AI button");
  assert.match(inside, /class="d1ai-fab-label">D1 AI</, "tiny D1 AI label");
  assert.match(inside, /D1 AI — asisten panduan AgentPay/);
  assert.match(inside, /id="d1ai-messages"/);
  assert.match(inside, /id="d1ai-input"/);
  assert.match(inside, /data-d1ai-ask="Harga BTC sekarang berapa\?"/);
  assert.match(appJs, /function d1aiReply/);
  assert.match(appJs, /d1aiPriceLine/);
  assert.ok(!/api[_-]?key/i.test(appJs), "no API key embedded in client");
});

test("every feature/balance/money card carries its own Belum aktif label", () => {
  const cards = inside.match(/<section[^>]*class="[^"]*(?:card|balance-card|promo)[^"]*"[^>]*>/g) || [];
  assert.ok(cards.length >= 10, `expected many cards, got ${cards.length}`);
  // Each card opening must be immediately followed by a tag chip.
  const labelled = inside.match(/<section[^>]*class="[^"]*(?:card|balance-card|promo)[^"]*"[^>]*><span class="tag"[^>]*>[^<]*(?:Belum aktif|belum aktif)[^<]*<\/span>/g) || [];
  assert.equal(labelled.length, cards.length,
    `unlabelled cards: ${cards.length - labelled.length} of ${cards.length}`);
  assert.ok((inside.match(/Simulasi \/ belum aktif|Simulasi \/ Belum aktif/g) || []).length >= 8);
});

test("contact info appears only after login with safe public links", () => {
  assert.ok(!loginSection.includes("yahikoshi9@gmail.com"));
  assert.ok(!loginSection.includes("boone_tatang"));
  assert.ok(!loginSection.includes("abitatang"));
  assert.match(inside, /Info &amp; kontak/);
  assert.match(inside, /href="mailto:yahikoshi9@gmail\.com"/);
  assert.match(
    inside,
    /href="https:\/\/x\.com\/boone_tatang" target="_blank" rel="noopener noreferrer"/
  );
  assert.match(inside, /<code id="discord-username">abitatang<\/code>/);
  assert.match(inside, /id="copy-discord"[^>]*>Salin<\/button>/);
  assert.ok(!/discord(?:app)?\.com\//i.test(inside), "do not invent a Discord URL");
  assert.match(appJs, /navigator\.clipboard\.writeText\(username\)/);
});

test("FAQ and 2026 copyright live in Lainnya, inside only, honest status", () => {
  const lainnya = inside.slice(inside.indexOf('data-panel="lainnya"'));
  assert.ok(!loginSection.includes("faq-title"));
  assert.match(lainnya, /id="faq-title">FAQ<\/h2>/);
  assert.match(lainnya, /Apakah pembayaran Pi sudah aktif\?/);
  assert.match(lainnya, /pembayaran Pi asli[\s\S]*belum aktif/);
  assert.match(lainnya, /© 2026 AgentPay\. Hak cipta dilindungi\./);
});

test("Lainnya packages separated: grid menu, one panel at a time, Terminal 3 direct", () => {
  const lainnya = inside.slice(inside.indexOf('data-panel="lainnya"'),
    inside.indexOf('id="d1ai-fab"'));
  assert.match(lainnya, /id="lainnya-menu"/);
  assert.match(lainnya, /class="lainnya-grid"/);
  assert.match(lainnya, /id="lainnya-back"[^>]*hidden/);
  for (const pkg of ["earn", "deposit", "nft", "riwayat",
    "terminal3", "privcheck", "kontak", "faq"]) {
    assert.match(lainnya, new RegExp(`data-lainnya-open="${pkg}"`), `menu ${pkg}`);
    assert.match(lainnya, new RegExp(`data-lainnya-panel="${pkg}" hidden`), `panel ${pkg} starts hidden`);
  }
  // No stacked always-visible Terminal 3 / PrivCheck / contact / FAQ sections.
  assert.ok(!/data-lainnya-tab/.test(lainnya), "old subtab stack removed");
  assert.match(appJs, /LAINNYA_PACKAGES/);
  assert.match(appJs, /showLainnya\(btn\.dataset\.lainnyaOpen\)/);
  assert.match(appJs, /showLainnya\(null\)/);
});

test("honest mainnet: no fake balances/positions/points, money actions disabled", () => {
  assert.match(html, /Mainnet Candidate/);
  assert.match(html, /Pembayaran belum aktif/);
  assert.match(inside, /Saldo Pi tidak ditampilkan/);
  assert.match(inside, /Saldo tidak ditampilkan/);
  for (const fake of ["100.00", "Test Pi", "SIM", "APY", "PnL asli yang", "0 fees"]) {
    assert.ok(!inside.includes(fake), `fake/claim text present: ${fake}`);
  }
  assert.ok(!/\.createPayment\s*\(/.test(appJs), "must not create payments");
  // localStorage only for notif read timestamp + language + chart pref, never balances.
  const lsUses = appJs.match(/localStorage\.\w+\([^)]*\)/g) || [];
  assert.ok(lsUses.length > 0 && lsUses.every((u) => u.includes("NOTIF_READ_KEY") || u.includes("agentpay-lang") || u.includes("agentpay-chart-pref")),
    "localStorage only for notif/lang/chart state: " + lsUses.join(","));
  // Swap/Futures/Earn/Deposit/NFT/Terima-Kirim buttons are disabled.
  const disabled = inside.match(/<button[^>]*disabled[^>]*>[^<]*(?:belum aktif|Belum aktif)/g) || [];
  assert.ok(disabled.length >= 6, `expected >=6 disabled money actions, got ${disabled.length}`);
});

test("health reports mainnet-candidate with payments disabled", async () => {
  const res = health({ request: new Request("https://example.test/health") });
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.network, "mainnet-candidate");
  assert.equal(body.payments_enabled, false);
  assert.equal(typeof body.terminal3_configured, "boolean");
  assert.equal(body.privcheck, "supporting-demo");
});

test("invoice check approves within limit, blocks over limit and replay", () => {
  __resetSeenNonces();
  const base = {
    merchant: "Warung Contoh",
    amount: "1",
    limit: "2",
    nonce: "test-nonce-1",
    expires_at: Math.floor(Date.now() / 1000) + 600,
  };
  const [, ok] = checkInvoice(base);
  assert.equal(ok.approved, true);
  const [, replay] = checkInvoice(base);
  assert.equal(replay.approved, false);
  const [, over] = checkInvoice({ ...base, nonce: "test-nonce-2", amount: "3" });
  assert.equal(over.approved, false);
});

test("market reference: real stocks from Nasdaq, USDC+Pi CoinGecko, nothing invented", async () => {
  assert.equal(typeof getPrices, "function");
  assert.equal(typeof getCandles, "function");
  assert.equal(await getCandles("XXXX"), null, "unknown symbol has no candles");
  const lib = readFileSync(new URL("../api/_lib.js", import.meta.url), "utf8");
  assert.ok(!lib.includes('"peg"'), "no invented USDC peg price/candles");
  assert.match(lib, /usdc: "usd-coin"/, "USDC price comes from CoinGecko");
  assert.match(lib, /pi: "pi-network"/, "Pi price comes from CoinGecko");
  assert.match(lib, /bnb: "binancecoin"/, "BNB price comes from CoinGecko");
  assert.match(lib, /PRICE_SYMBOLS = \{ btc: "BTC", eth: "ETH", sol: "SOL", xrp: "XRP", doge: "DOGE", usdt: "USDT" \}/,
    "crypto prices from Coinbase products");
  assert.ok(!/btc: \{ usd:/.test(lib), "no hardcoded crypto price");
  assert.ok(!/usdc: "USDC"/.test(lib), "Coinbase has no USDC-USD product");
  const appJs = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.ok(!appJs.includes("Harga belum tersedia"), "Pi price is not hardcoded unavailable");
  assert.match(lib, /STOCK_SYMBOLS = \{ nvda: "NVDA"/, "real stock tickers");
  assert.match(lib, /api\.nasdaq\.com\/api\/quote/, "stock prices from Nasdaq");
  assert.match(lib, /asOf: pd\?\.lastTradeTimestamp/, "quote timestamp kept");
  assert.match(appJs, /Quote Nasdaq terakhir/);
  assert.ok(!/nvda: \{ usd:/.test(lib), "no hardcoded stock price");
  assert.match(lib, /cnbc\.com\/id\/100003114/, "stock news CNBC RSS");
  assert.match(lib, /cointelegraph\.com\/rss/, "BTC news Cointelegraph RSS");
});

test("readJson requires JSON content type (no simple cross-origin posts)", async () => {
  const form = new Request("https://example.test/x", {
    method: "POST", headers: { "Content-Type": "text/plain" }, body: "{}",
  });
  assert.equal(await readJson(form), null);
  const json = new Request("https://example.test/x", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
  });
  assert.deepEqual(await readJson(json), {});
});

test("invoice endpoint requires server-verified Pi login", async () => {
  __resetSeenNonces();
  const payload = {
    merchant: "Warung Contoh", amount: "1", limit: "2",
    nonce: "auth-test-1", expires_at: Math.floor(Date.now() / 1000) + 600,
  };
  const noToken = await invoiceCheck({ request: new Request("https://example.test/api/invoice/check", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })});
  assert.equal(noToken.status, 400);
  assert.equal((await noToken.json()).authenticated, false);

  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify({ uid: "uid-1", username: "tester" }),
    { status: 200, headers: { "Content-Type": "application/json" } });
  try {
    const ok = await invoiceCheck({ request: new Request("https://example.test/api/invoice/check", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, access_token: "test-token" }),
    })});
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).approved, true);
  } finally { globalThis.fetch = realFetch; }
});

test("privacy/terms have no inline style blocked by CSP", () => {
  for (const name of ["privacy.html", "terms.html"]) {
    const page = readFileSync(new URL("../" + name, import.meta.url), "utf8");
    assert.ok(!page.includes('style="'), name + " inline style");
    assert.match(page, /payments are not enabled/i);
  }
});

test("vercel.json: security headers, clean urls, /health rewrite, no env needed", () => {
  const cfg = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal(cfg.cleanUrls, true);
  assert.deepEqual(cfg.rewrites, [{ source: "/health", destination: "/api/health" }]);
  const headers = Object.fromEntries(cfg.headers[0].headers.map((h) => [h.key, h.value]));
  assert.match(headers["Content-Security-Policy"], /default-src 'self'/);
  assert.match(headers["Content-Security-Policy"], /script-src 'self' https:\/\/sdk\.minepi\.com/);
  assert.match(headers["Content-Security-Policy"], /frame-ancestors 'self' https:\/\/\*\.pinet\.com/);
  assert.equal(headers["Referrer-Policy"], "no-referrer");
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.match(headers["Permissions-Policy"], /camera=\(\)/);
  assert.ok(!("env" in cfg) && !("buildCommand" in cfg), "no env/build config needed");
});

test("api handlers reject wrong methods", async () => {
  const post = await healthHandler.fetch(new Request("https://example.test/health", { method: "POST" }));
  assert.equal(post.status, 405);
  const get = await invoiceCheckHandler.fetch(new Request("https://example.test/api/invoice/check"));
  assert.equal(get.status, 405);
  const t3Post = await t3StatusHandler.fetch(
    new Request("https://example.test/api/terminal3/status", { method: "POST" })
  );
  assert.equal(t3Post.status, 405);
});

test("terminal3 card is inside-only, labelled Belum aktif, payments stay off", () => {
  assert.match(loginSection,/Login hanya memakai Pi SDK/); assert.match(loginSection,/sandbox Terminal 3 terpisah dan bukan login/);
  assert.match(inside, /Privasi Terminal 3/);
  assert.match(inside, /id="t3-tag">Belum aktif<\/span>/);
  assert.match(inside, /pembayaran Pi tetap/);
  assert.match(appJs, /fetch\("\/api\/terminal3\/status"\)/);
  assert.match(appJs, /data\.t3Live === true/);
  assert.ok(!appJs.includes("T3N_API_KEY"), "secret name/value never in browser code");
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.dependencies["@terminal3/t3n-sdk"], "^5.45.0");
});

test("terminal3 fail-closed: no env or bad key never claims live, SDK untouched", async () => {
  __resetTerminal3Cache();
  let imports = 0;
  const importSdk = async () => { imports += 1; throw new Error("must not load"); };
  const noEnv = await getTerminal3Status({}, importSdk);
  assert.equal(noEnv.t3Live, false);
  assert.equal(noEnv.t3Mode, "belum-aktif");
  assert.equal(noEnv.payments_enabled, false);
  assert.deepEqual(noEnv.credits, { status: "not-measured", consumption: "not-claimed" });
  assert.equal(imports, 0, "no SDK/WASM load without env key");

  __resetTerminal3Cache();
  const badKey = await getTerminal3Status({ T3N_API_KEY: "not-a-key" }, importSdk);
  assert.equal(badKey.t3Live, false);
  assert.equal(badKey.stage, "key-format");
  assert.equal(imports, 0);
  assert.ok(!JSON.stringify(badKey).includes("not-a-key"), "key material never echoed");

  assert.equal(normalizeT3PrivateKey("  " + "ab".repeat(32) + " "), "0x" + "ab".repeat(32));
  assert.equal(normalizeT3PrivateKey("0x" + "AB".repeat(32)), "0x" + "ab".repeat(32));
  assert.equal(normalizeT3PrivateKey("xyz"), null);
  assert.equal(normalizeT3PrivateKey(undefined), null);
});

test("terminal3 live only after mocked handshake+authenticate returns DID", async () => {
  __resetTerminal3Cache();
  const fakeSdk = {
    setEnvironment() {},
    loadWasmComponent: async () => ({}),
    fetchTrustedManifest: async () => ({}),
    eth_get_address: () => "0x0000000000000000000000000000000000000001",
    metamask_sign: () => async () => "sig",
    createEthAuthInput: (address) => ({ address }),
    T3nClient: class {
      async handshake() {}
      // Real SDK 5.45 shape: Did object { value, toString() }, not { did }.
      async authenticate() {
        return {
          value: "did:t3n:test-only",
          toString() { return this.value; },
        };
      }
      // SDK 5.45 BalanceRow / UsagePage shapes; raw values must not leak.
      async getBalance() {
        return { available: 987654321, reserved: 12345, last_settled_seq_no: 7, version: 3, credit_exhausted: false };
      }
      async getUsage(opts) {
        assert.deepEqual(opts, { limit: 1 });
        return {
          balance: { available: 987654321, reserved: 12345, last_settled_seq_no: 7, version: 3, credit_exhausted: false },
          entries: [{ seq_no: 7, kind: "mint", amount: 987654321, timestamp_ms: 1, direction: "in", counterparty: "did:t3n:counterparty-secret", note: "secret-note" }],
          next_cursor: null,
        };
      }
    },
  };
  const live = await getTerminal3Status(
    { T3N_API_KEY: "cd".repeat(32) },
    async () => fakeSdk
  );
  assert.equal(live.t3Live, true);
  assert.equal(live.t3Mode, "t3-live-sandbox");
  assert.ok(!("t3Did" in live), "public status must not expose full DID");
  assert.ok(!JSON.stringify(live).includes("did:t3n:test-only"));
  assert.equal(live.payments_enabled, false);
  assert.deepEqual(live.credits, {
    status: "measured", source: "getBalance+getUsage", consumption: "not-claimed",
  });
  for (const leaked of ["987654321", "12345", "counterparty-secret", "secret-note", "available", "entries"]) {
    assert.ok(!JSON.stringify(live).includes(leaked), `credits snapshot leak: ${leaked}`);
  }

  // Robust fallbacks: raw 40-hex value and client.getDid().value.
  assert.equal(
    extractDid({ value: "AB".repeat(20), toString() { return this.value; } }, null),
    "did:t3n:" + "ab".repeat(20)
  );
  assert.equal(
    extractDid({}, { getDid: () => ({ value: "did:t3n:from-client" }) }),
    "did:t3n:from-client"
  );
  assert.equal(extractDid({ value: "[object Object]" }, null), null);

  __resetTerminal3Cache();
  const failingSdk = {
    ...fakeSdk,
    T3nClient: class {
      async handshake() { throw new Error("internal detail must not leak"); }
      async authenticate() { return { did: "did:t3n:never" }; }
    },
  };
  const failed = await getTerminal3Status(
    { T3N_API_KEY: "cd".repeat(32) },
    async () => failingSdk
  );
  assert.equal(failed.t3Live, false);
  assert.equal(failed.stage, "handshake");
  assert.ok(!JSON.stringify(failed).includes("internal detail"));
  __resetTerminal3Cache();
});

test("terminal3 credits snapshot failure keeps session live, honestly unavailable", async () => {
  const baseSdk = {
    setEnvironment() {},
    loadWasmComponent: async () => ({}),
    fetchTrustedManifest: async () => ({}),
    eth_get_address: () => "0x0000000000000000000000000000000000000001",
    metamask_sign: () => async () => "sig",
    createEthAuthInput: (address) => ({ address }),
  };
  const authResult = () => ({ value: "did:t3n:test-only", toString() { return this.value; } });
  // Snapshot read throws: session still live, no consumption claimed.
  __resetTerminal3Cache();
  const throwing = await getTerminal3Status(
    { T3N_API_KEY: "cd".repeat(32) },
    async () => ({ ...baseSdk, T3nClient: class {
      async handshake() {}
      async authenticate() { return authResult(); }
      async getBalance() { throw new Error("internal balance detail must not leak"); }
      async getUsage() { throw new Error("must not be reached with raw detail"); }
    } })
  );
  assert.equal(throwing.t3Live, true);
  assert.equal(throwing.t3Mode, "t3-live-sandbox");
  assert.deepEqual(throwing.credits, {
    status: "unavailable", source: "getBalance+getUsage", consumption: "not-claimed",
  });
  assert.equal(throwing.payments_enabled, false);
  assert.ok(!JSON.stringify(throwing).includes("internal balance detail"));
  assert.ok(!JSON.stringify(throwing).includes("did:t3n:test-only"));

  // Missing snapshot methods (older SDK shape): same honest verdict.
  __resetTerminal3Cache();
  const missing = await getTerminal3Status(
    { T3N_API_KEY: "cd".repeat(32) },
    async () => ({ ...baseSdk, T3nClient: class {
      async handshake() {}
      async authenticate() { return authResult(); }
    } })
  );
  assert.equal(missing.t3Live, true);
  assert.equal(missing.credits.status, "unavailable");
  assert.equal(missing.payments_enabled, false);

  // Malformed snapshot shapes never count as measured.
  assert.equal(summarizeCreditsSnapshot(null, null).status, "unavailable");
  assert.equal(summarizeCreditsSnapshot(
    { available: -1, reserved: 0, last_settled_seq_no: 0, version: 0, credit_exhausted: false },
    { balance: { available: 0, reserved: 0, last_settled_seq_no: 0, version: 0, credit_exhausted: true }, entries: [] }
  ).status, "unavailable");
  assert.equal(summarizeCreditsSnapshot(
    { available: 0, reserved: 0, last_settled_seq_no: 0, version: 0, credit_exhausted: true },
    { balance: { available: 0, reserved: 0, last_settled_seq_no: 0, version: 0, credit_exhausted: true }, entries: [] }
  ).status, "measured");
  __resetTerminal3Cache();
});

test("auth response does not return UID to browser", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify({ uid: "secret-uid", username: "tester" }),
    { status: 200, headers: { "Content-Type": "application/json" } });
  try {
    const [status, result] = await verifyPiToken("test-token");
    assert.equal(status, 200);
    assert.equal(result.authenticated, true);
    assert.equal(result.username, "tester");
    assert.ok(!("uid" in result));
    assert.ok(!JSON.stringify(result).includes("secret-uid"));
  } finally { globalThis.fetch = realFetch; }
  assert.ok(!appJs.includes("result.uid"));
});

test("home invoice button and asset search navigate usefully", () => {
  assert.match(inside, /<button type="button" class="promo-badge" data-goto="pay">Cek/);
  assert.match(appJs, /asset-search.*addEventListener\("input"/s);
  assert.match(appJs, /data-panel="pasar"/);
  assert.match(appJs, /showTab\("pasar"\)/);
  assert.ok(!appJs.includes("data.t3Did"), "UI must not display full DID");
});

test("docs and legal pages reflect verified live honest status", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const audit = readFileSync(new URL("../AUDIT.md", import.meta.url), "utf8");
  const midterm = readFileSync(new URL("../MIDTERM-DEMO.md", import.meta.url), "utf8");
  const privacy = readFileSync(new URL("../privacy.html", import.meta.url), "utf8");
  const terms = readFileSync(new URL("../terms.html", import.meta.url), "utf8");
  for (const doc of [readme, audit, midterm]) {
    assert.match(doc, /domain.*verified|domain terverifikasi/i);
    assert.match(doc, /Pi Browser login succeeded|login Pi Browser berhasil/i);
    assert.match(doc, /Terminal 3.*sandbox/i);
    assert.match(doc, /payments remain inactive|pembayaran Pi tetap belum aktif/i);
  }
  assert.ok(!readme.includes("No `validation-key.txt` yet"));
  assert.match(privacy, /sandbox/);
  assert.match(privacy, /does not return the full Terminal 3 DID/);
  assert.match(privacy, /hosted on Vercel/);
  assert.match(privacy, /yahikoshi9@gmail\.com/);
  assert.match(terms, /Terminal 3.*sandbox/);
});

test("privcheck card is inside-only, honest, payments stay off", () => {
  assert.ok(!loginSection.includes("PrivCheck"), "no PrivCheck before login");
  assert.match(inside, /PrivCheck — cek dokumen privat/);
  assert.match(inside, /Demo pendukung · Pembayaran belum aktif/);
  assert.match(inside, /tidak disimpan/);
  assert.match(inside, /tidak dikirim ke Terminal 3/);
  assert.match(inside, /id="privcheck-text"[^>]*maxlength="8000"/);
  assert.match(appJs, /fetch\("\/api\/privcheck\/analyze"/);
  assert.match(appJs, /resultEl\.textContent = lines\.join/);
  assert.ok(!/privcheck-result[^;]*innerHTML/.test(appJs), "no innerHTML for pasted text");
  assert.ok(!appJs.includes("T3N_API_KEY"), "secret never in browser code");
});

test("privcheck redacts PII/secrets, scores, hashes redacted text only", () => {
  const secret = "sk-" + "a".repeat(24);
  const [status, body] = analyzePrivCheck({
    docType: "document",
    text:
      "Agreement between client and vendor. Payment invoice due in 14 days. " +
      "Confidential liability applies. Contact dummy@example.com or 0812-0000-0000. " +
      "Key " + secret + " and token=abc123secret.",
  });
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.product, "AgentPay");
  assert.equal(body.stored, false);
  assert.equal(body.sent_to_terminal3, false);
  assert.equal(body.payments_enabled, false);
  assert.ok(body.totalRedacted >= 3);
  for (const leaked of ["dummy@example.com", "0812-0000-0000", secret, "abc123secret"]) {
    assert.ok(!body.redactedText.includes(leaked), `redaction leak: ${leaked}`);
    assert.ok(!JSON.stringify(body).includes(leaked), `response leak: ${leaked}`);
  }
  assert.match(body.auditHash, /^[0-9a-f]{64}$/);
  assert.ok(body.analysis.score >= 0 && body.analysis.score <= 100);
  assert.equal(body.analysis.docType, "document");
  // Deterministic: same input, same hash/score.
  const [, again] = analyzePrivCheck({
    docType: "document",
    text:
      "Agreement between client and vendor. Payment invoice due in 14 days. " +
      "Confidential liability applies. Contact dummy@example.com or 0812-0000-0000. " +
      "Key " + secret + " and token=abc123secret.",
  });
  assert.equal(again.auditHash, body.auditHash);
  assert.equal(redactPii("year 2024 only").totalRedacted, 0);
});

test("privcheck input caps and rate limit fail closed", async () => {
  assert.equal(analyzePrivCheck({ text: "   " })[0], 400);
  assert.equal(analyzePrivCheck({})[0], 400);
  const [tooLongStatus, tooLong] = analyzePrivCheck({
    text: "x".repeat(PRIVCHECK_MAX_CHARS + 1),
  });
  assert.equal(tooLongStatus, 413);
  assert.equal(tooLong.max_chars, PRIVCHECK_MAX_CHARS);
  assert.equal(tooLong.payments_enabled, false);

  __resetPrivCheckRateLimit();
  const now = 1_700_000_000_000;
  for (let i = 0; i < 10; i += 1) {
    assert.equal(checkPrivCheckRateLimit("203.0.113.7", now + i), true);
  }
  assert.equal(checkPrivCheckRateLimit("203.0.113.7", now + 11), false);
  assert.equal(checkPrivCheckRateLimit("203.0.113.8", now + 11), true);
  assert.equal(checkPrivCheckRateLimit("203.0.113.7", now + 61_000), true);
  __resetPrivCheckRateLimit();

  const get = await privcheckHandler.fetch(
    new Request("https://example.test/api/privcheck/analyze")
  );
  assert.equal(get.status, 405);
  const form = await privcheckHandler.fetch(new Request(
    "https://example.test/api/privcheck/analyze",
    { method: "POST", headers: { "Content-Type": "text/plain" }, body: "{}" }
  ));
  assert.equal(form.status, 400);
  __resetPrivCheckRateLimit();
});

test("privcheck endpoint adds aggregate terminal3 only, no DID/balance", async () => {
  __resetPrivCheckRateLimit();
  __resetTerminal3Cache();
  const savedKey = process.env.T3N_API_KEY;
  delete process.env.T3N_API_KEY; // fail-closed path: no SDK load, t3Live false
  try {
    const res = await privcheckHandler.fetch(new Request(
      "https://example.test/api/privcheck/analyze",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.9" },
        body: JSON.stringify({
          docType: "resume",
          text: "Experience: built TypeScript project, reduced latency by 35%, skills sql react. Contact dummy@example.com",
        }),
      }
    ));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.payments_enabled, false);
    assert.equal(body.terminal3.t3Live, false);
    assert.equal(body.terminal3.t3Mode, "belum-aktif");
    assert.deepEqual(body.terminal3.credits, {
      status: "not-measured", consumption: "not-claimed",
    });
    assert.ok(!JSON.stringify(body).includes("dummy@example.com"));
    assert.ok(!("t3Did" in body.terminal3));
    assert.ok(!JSON.stringify(body).includes("did:t3n:"));
  } finally {
    if (savedKey === undefined) delete process.env.T3N_API_KEY;
    else process.env.T3N_API_KEY = savedKey;
    __resetTerminal3Cache();
    __resetPrivCheckRateLimit();
  }
});

test("D1 AI smarter: long TP, liquidation, security, liquidity, clarifying fallback", () => {
  assert.match(appJs, /d1aiTradingReply/);
  assert.match(appJs, /tidak ada yang bisa " \+\s*"menjamin harga/);
  assert.match(appJs, /profit = margin × leverage/);
  assert.match(appJs, /risiko likuidasi nyata/);
  assert.match(appJs, /bukan saran " \+\s*"keuangan|bukan saran keuangan/);
  assert.match(appJs, /honeypot/);
  assert.match(appJs, /Jangan pernah bagikan seed phrase/);
  assert.match(appJs, /Biar saya jawab tepat, maksudmu yang mana/);
  assert.ok(!/Saya belum paham pertanyaan itu/.test(appJs), "no dead-end fallback");
  assert.match(inside, /data-d1ai-ask="Kalau long take profit 50rb apa bisa naik sekarang\?"/);
});

test("notification bell + risk warnings, honest in-app only", () => {
  assert.match(inside, /id="notif-bell"/);
  assert.match(inside, /id="notif-badge"/);
  assert.match(inside, /id="notif-panel"[^>]*hidden/);
  assert.match(inside, /bukan push notification/);
  assert.match(appJs, /buildNotifications/);
  assert.match(appJs, /change24h\) >= 2/);
  assert.match(inside, /Peringatan risiko:<\/strong> harga saham\/crypto bisa bergerak tajam/);
  assert.match(inside, /Risiko likuidasi:<\/strong> leverage memperbesar/);
  assert.match(inside, /id="coin-risk-note"/);
  assert.match(inside, /Keamanan &amp; peringatan risiko/);
  assert.match(appJs, /Risiko crypto: volatilitas tinggi, likuiditas/);
});

test("language ID/EN toggle + compact notification bell", () => {
  assert.match(html, /data-lang-toggle/);
  assert.match(appJs, /agentpay-lang/);
  assert.match(appJs, /Payments not active yet/);
  assert.match(appJs, /Hello! I am D1 AI/);
  assert.match(css, /\.notif-bell\{[^}]*width:32px;height:32px;min-height:32px;font-size:14px/);
  // Regression: generic button{width:100%} must not stretch the EN toggle.
  assert.match(css, /\.lang-toggle\{[^}]*width:44px;min-width:44px;max-width:44px;[^}]*flex:0 0 44px/);
  assert.match(css, /html,body\{[^}]*overflow-x:hidden/);
  assert.match(css, /\.topbar\{[^}]*width:100%;min-width:0/);
  assert.match(css, /\.search-box\{[^}]*flex:1 1 auto;min-width:0/);
});

test("stock detail Bitget-style layout, simulation honest", () => {
  for (const label of ["Beli","Jual","Jenis order","Alokasikan (USD)","Estimasi menerima",
    "Biaya layanan","Order Terbuka","Kepemilikan","Strategi","Tidak ada order"]) {
    assert.ok(inside.includes(label), `missing stock detail label: ${label}`);
  }
  assert.match(inside, /id="stock-cta"[^>]*disabled/);
  assert.match(inside, /Beli — Simulasi \/ belum aktif/);
  assert.match(appJs, /marketCap/);
  assert.match(appJs, /usdIdr/);
  assert.match(appJs, /updateStockEstimate/);
  assert.ok(!/TSLAon|tokenisasi.*Beli/i.test(inside), "no tokenized stock claim");
});

test("futures perpetual layout, simulation honest, no fake funding", () => {
  for (const label of ["BTCUSDT Perp","Buka","Tutup","Cross","Leverage (simulasi)",
    "Limit Order","TP/SL (simulasi)","Posisi (0)","Order terbuka (0)","Tidak ada posisi",
    "Long — Simulasi / belum aktif","Risiko likuidasi"]) {
    assert.ok(inside.includes(label), `missing futures label: ${label}`);
  }
  assert.match(inside, /Funding tidak ditampilkan/);
  assert.match(appJs, /updateFutures/);
});

test("lintas swap replaces prediksi, simulation honest", () => {
  assert.match(inside, /data-cat="lintas">Lintas Swap/);
  assert.ok(!inside.includes('data-cat="prediksi"'), "prediksi menu removed");
  for (const label of ["Dari koin","Ke koin","Chain asal","Chain tujuan","Kurs (harga nyata)",
    "Lintas Swap — Simulasi / belum aktif"]) {
    assert.ok(inside.includes(label), `missing lintas label: ${label}`);
  }
  assert.match(appJs, /updateLintas/);
  assert.match(appJs, /lintasChains/);
});

test("crypto token tap opens overlay detail with actions", () => {
  for (const label of ["Deposit","Transfer","Trading","Riwayat transaksi","Info token","Belum ada transaksi"]) {
    assert.ok(inside.includes(label), `missing crypto detail label: ${label}`);
  }
  assert.match(readFileSync(new URL("../styles.css", import.meta.url), "utf8"), /#coin-detail\{position:fixed/);
  assert.match(appJs, /data-crypto-action/);
  assert.match(appJs, /from\.value=detailCoin\.key/);
});

test("chart controls: timeframe + candle/line on every chart, persisted", () => {
  for (const cid of ["price-chart", "coin-chart", "fut-chart"]) {
    assert.match(inside, new RegExp(`data-chart-controls="${cid}"`), `controls for ${cid}`);
    assert.match(inside, new RegExp(`id="${cid}-note"`), `note for ${cid}`);
  }
  for (const tf of ["5m", "15m", "1j", "4j", "1H", "1M"]) {
    assert.equal(inside.split(`data-chart-tf="${tf}"`).length - 1, 3, `tf ${tf} on 3 charts`);
  }
  assert.equal(inside.split('data-chart-type="candle"').length - 1, 3);
  assert.equal(inside.split('data-chart-type="line"').length - 1, 3);
  assert.match(appJs, /agentpay-chart-pref/);
  assert.match(appJs, /type === "candle"/);
  assert.match(appJs, /fillRect/); // real OHLC candle bodies
  assert.match(appJs, /timeframe ini belum tersedia/); // honest fallback label
  assert.match(css, /\.chart-btn\{width:auto/); // never full-width (EN toggle lesson)
});

test("candles API timeframes: real sources, aggregation, honest fallback", async () => {
  const lib = readFileSync(new URL("../api/_lib.js", import.meta.url), "utf8");
  assert.match(lib, /CHART_TIMEFRAMES/);
  assert.match(lib, /aggregateCandles/);
  assert.match(lib, /fallback: false/);
  assert.match(lib, /actualTimeframe/);
  assert.equal(await getCandles("XXXX", "4h"), null);
  const bad = await getCandles("BTC", "bogus-tf").catch(() => null);
  if (bad) assert.equal(bad.timeframe, "1j", "unknown tf defaults to 1j");
});

test("Bitget-style candle menu: 4 real stats, indicators, Beli/Jual simulation", () => {
  for (const label of ["Kap. pasar", "Total 24j", "Tertinggi 24j", "Terendah 24j"]) {
    assert.match(appJs, new RegExp(label.replace(".", "\\.")));
  }
  assert.match(appJs, /Memuat data nyata/); // honest loading, no placeholder numbers
  assert.match(appJs, /renderDetailStats/);
  const lib = readFileSync(new URL("../api/_lib.js", import.meta.url), "utf8");
  assert.match(lib, /include_market_cap=true&include_24hr_vol=true/);
  assert.match(lib, /TodayHighLow/); // Nasdaq real high/low
  assert.match(lib, /high24/);
  for (const ind of ["EMA", "MA", "BOLL", "VWAP", "SAR", "MACD", "RSI", "VOL", "KDJ"]) {
    assert.match(inside, new RegExp(`data-ind="${ind}"`), `indicator ${ind}`);
  }
  for (const fn of ["emaSeries", "smaSeries", "rsiSeries", "macdSeries",
    "bollSeries", "vwapSeries", "sarSeries", "kdjSeries"]) {
    assert.match(appJs, new RegExp(`function ${fn}`), fn);
  }
  assert.match(appJs, /data belum cukup/); // insufficient-data label
  assert.match(inside, /Beli — Simulasi/);
  assert.match(inside, /Jual — Simulasi/);
  assert.match(css, /\.sd-stats\{grid-template-columns:repeat\(4,1fr\)/);
  assert.match(css, /\.ind-btn\{width:auto/); // never full-width
});

test("Pi midpoint feedback: original logo, invoice reasons, expired/duplicate, exception review",()=>{
 assert.match(html,/id="agentpay-logo"/); assert.ok(!/<div class="logo[^"]*"[^>]*>π<\/div>/.test(html));
 assert.match(inside,/AgentPay Invoice Guard/); assert.match(inside,/Bukan Pi Wallet/);
 assert.match(inside,/id="check-scenarios"/); assert.match(inside,/Review pengecualian merchant/);
 __resetSeenNonces(); const base={merchant:"Toko",amount:"1",limit:"2",nonce:"fb-1",expires_at:Math.floor(Date.now()/1000)+600};
 const [,ok]=checkInvoice(base); assert.equal(ok.code,"approved"); assert.ok(ok.checks.every(c=>c.passed)); assert.equal(ok.payment_created,false);
 const [,dup]=checkInvoice(base); assert.equal(dup.code,"duplicate"); assert.equal(dup.exception_review.eligible,true);
 const [,exp]=checkInvoice({...base,nonce:"fb-2",expires_at:Math.floor(Date.now()/1000)-1}); assert.equal(exp.code,"expired");
 assert.match(appJs,/2 Kedaluwarsa/); assert.match(appJs,/3 Duplikat/);
});
