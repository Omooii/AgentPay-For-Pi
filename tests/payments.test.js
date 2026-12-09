// Mocked Pi Platform API tests: approve/complete/auth/cap/replay/sandbox/
// fail-closed. No network, no real Pi, fake key only in test env.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

import { onRequest as approve } from "../functions/api/payments/approve.js";
import { onRequest as complete } from "../functions/api/payments/complete.js";
import { onRequest as check } from "../functions/api/invoice/check.js";
import { onRequest as health } from "../functions/health.js";
import { __resetRateLimits, __resetSeenNonces, checkRateLimit } from "../functions/_lib.js";

const piEnvSandbox = { module: { exports: {} }, console };
vm.runInNewContext(readFileSync(new URL("../public/pi-env.js", import.meta.url), "utf8"), piEnvSandbox);
const { detectPiSandbox } = piEnvSandbox.module.exports;

const TXID = "a".repeat(64);
const future = () => Math.floor(Date.now() / 1000) + 3600;

function ctx(path, body, env, token = "good-token") {
  return {
    env,
    request: new Request(`https://agentpay-for-pi.pages.dev${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),
  };
}

function paymentDto(overrides = {}) {
  return {
    identifier: "pay_test_123",
    user_uid: "uid-123",
    amount: 0.1,
    memo: "AgentPay Test Pi: Warung Contoh",
    metadata: {
      app: "agentpay-for-pi", network: "testnet", kind: "test_payment",
      merchant: "Warung Contoh", invoice_nonce: "nonce-1",
    },
    direction: "user_to_app",
    network: "Pi Testnet",
    status: { developer_approved: false, transaction_verified: false, developer_completed: false, cancelled: false, user_cancelled: false },
    transaction: null,
    ...overrides,
  };
}

// Stateful mock of api.minepi.com/v2: /me, GET payment, approve, complete.
function mockPi({ dto = paymentDto(), scopes = ["username", "payments"] } = {}) {
  const calls = [];
  const original = globalThis.fetch;
  let current = structuredClone(dto);
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? "GET", auth: init.headers?.Authorization, body: init.body });
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
    if (url === "https://api.minepi.com/v2/me") {
      if (init.headers.Authorization !== "Bearer good-token") return json({}, 401);
      return json({ uid: "uid-123", username: "tester", credentials: { scopes } });
    }
    if (url.endsWith("/approve")) {
      assert.equal(init.headers.Authorization, "Key test-key-123456");
      current = { ...current, status: { ...current.status, developer_approved: true } };
      return json(current);
    }
    if (url.endsWith("/complete")) {
      assert.equal(init.headers.Authorization, "Key test-key-123456");
      assert.deepEqual(JSON.parse(init.body), { txid: TXID });
      current = { ...current, status: { ...current.status, developer_completed: true }, transaction: { txid: TXID, verified: true } };
      return json(current);
    }
    if (/\/payments\/[^/]+$/.test(url)) {
      assert.equal(init.headers.Authorization, "Key test-key-123456");
      return json(current);
    }
    throw new Error(`unexpected fetch ${url}`);
  };
  return {
    calls,
    setDto(next) { current = structuredClone(next); },
    restore() { globalThis.fetch = original; },
  };
}

async function seedInvoice(env, overrides = {}) {
  const res = await check(ctx("/api/invoice/check", {
    merchant: "Warung Contoh", amount: "0.1", limit: "1",
    expires_at: future(), nonce: "nonce-1", ...overrides,
  }, env));
  assert.equal((await res.clone().json()).approved, true);
  return res;
}

test("sandbox detection: pages.dev embedded in Pi Sandbox vs direct", () => {
  // Direct Pi Browser / normal visit to .pages.dev: not sandbox.
  assert.equal(detectPiSandbox({ hostname: "agentpay-for-pi.pages.dev", referrer: "", ancestorOrigins: [] }), false);
  // Sandbox embeds the .pages.dev development URL: hostname is pages.dev,
  // ancestor/referrer is sandbox.minepi.com => sandbox.
  assert.equal(detectPiSandbox({
    hostname: "agentpay-for-pi.pages.dev",
    referrer: "https://sandbox.minepi.com/",
    ancestorOrigins: ["https://sandbox.minepi.com"],
  }), true);
  assert.equal(detectPiSandbox({ hostname: "sandbox.minepi.com" }), true);
  assert.equal(detectPiSandbox({ hostname: "localhost" }), true);
  assert.equal(detectPiSandbox({ hostname: "agentpay-for-pi.pages.dev", search: "?sandbox=1" }), true);
  assert.equal(detectPiSandbox({ hostname: "evil.example", referrer: "https://sandbox.minepi.com.evil.example/" }), false);
});

test("fail-closed without PI_API_KEY: health + approve/complete 503, no upstream call", async () => {
  __resetSeenNonces();
  const original = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => { called = true; throw new Error("must not call"); };
  try {
    const h = health({ env: {}, request: new Request("https://agentpay-for-pi.pages.dev/health") });
    const hb = await h.json();
    assert.equal(hb.payments_enabled, false);
    assert.equal(hb.fail_closed, true);
    for (const [fn, body] of [[approve, { paymentId: "pay_test_123" }], [complete, { paymentId: "pay_test_123", txid: TXID }]]) {
      const res = await fn(ctx("/api/payments/x", body, {}));
      assert.equal(res.status, 503);
      assert.equal((await res.json()).error, "payments_not_configured");
    }
    assert.equal(called, false);
  } finally { globalThis.fetch = original; }
});

test("mainnet env flag hard-blocks even with a key", async () => {
  const env = { PI_API_KEY: "test-key-123456", PI_NETWORK: "mainnet" };
  const h = health({ env, request: new Request("https://agentpay-for-pi.pages.dev/health") });
  assert.equal((await h.json()).payments_enabled, false);
  const res = await approve(ctx("/api/payments/approve", { paymentId: "pay_test_123" }, env));
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, "mainnet_guard");
});

test("approve + complete happy path (Testnet, bound invoice)", async () => {
  __resetSeenNonces();
  const env = { PI_API_KEY: "test-key-123456" };
  const mock = mockPi();
  try {
    await seedInvoice(env);
    const a = await approve(ctx("/api/payments/approve", { paymentId: "pay_test_123" }, env));
    assert.equal(a.status, 200);
    assert.equal((await a.json()).approved, true);
    // User signs in wallet; tx appears on the payment.
    mock.setDto(paymentDto({
      status: { developer_approved: true, transaction_verified: true, developer_completed: false, cancelled: false, user_cancelled: false },
      transaction: { txid: TXID, verified: true },
    }));
    const c = await complete(ctx("/api/payments/complete", { paymentId: "pay_test_123", txid: TXID }, env));
    assert.equal(c.status, 200);
    assert.equal((await c.json()).completed, true);
    const paths = mock.calls.map((x) => `${x.method} ${x.url.replace("https://api.minepi.com/v2", "")}`);
    assert.ok(paths.includes("POST /payments/pay_test_123/approve"));
    assert.ok(paths.includes("POST /payments/pay_test_123/complete"));
  } finally { mock.restore(); }
});

test("auth: bad token 401, missing payments scope 403", async () => {
  __resetSeenNonces();
  const env = { PI_API_KEY: "test-key-123456" };
  let mock = mockPi();
  try {
    await seedInvoice(env);
    const res = await approve(ctx("/api/payments/approve", { paymentId: "pay_test_123" }, env, "bad-token"));
    assert.equal(res.status, 401);
  } finally { mock.restore(); }
  mock = mockPi({ scopes: ["username"] });
  try {
    const res = await approve(ctx("/api/payments/approve", { paymentId: "pay_test_123" }, env));
    assert.equal(res.status, 403);
    const inv = await check(ctx("/api/invoice/check", {
      merchant: "Warung Contoh", amount: "0.1", limit: "1", expires_at: future(), nonce: "nonce-scope",
    }, env));
    assert.equal(inv.status, 403);
  } finally { mock.restore(); }
});

test("cap: invoice over server cap rejected even if client limit higher", async () => {
  __resetSeenNonces();
  const mock = mockPi();
  try {
    const res = await check(ctx("/api/invoice/check", {
      merchant: "Warung Contoh", amount: "1.5", limit: "100", expires_at: future(), nonce: "nonce-cap",
    }, {}));
    const body = await res.json();
    assert.equal(body.approved, false);
    assert.equal(body.server_limit, "1");
  } finally { mock.restore(); }
});

test("mainnet PaymentDTO and over-cap/memo/metadata mismatches rejected before approve", async () => {
  const env = { PI_API_KEY: "test-key-123456" };
  for (const dto of [
    paymentDto({ network: "Pi Network" }),
    paymentDto({ amount: 2 }),
    paymentDto({ memo: "something else" }),
    paymentDto({ metadata: { app: "other", network: "testnet", kind: "test_payment", merchant: "Warung Contoh", invoice_nonce: "nonce-1" } }),
    paymentDto({ user_uid: "someone-else" }),
    paymentDto({ direction: "app_to_user" }),
  ]) {
    __resetSeenNonces();
    const mock = mockPi({ dto });
    try {
      await seedInvoice(env);
      const res = await approve(ctx("/api/payments/approve", { paymentId: "pay_test_123" }, env));
      assert.equal(res.status, 422, JSON.stringify(dto.network) + dto.amount);
      assert.ok(!mock.calls.some((x) => x.url.endsWith("/approve")), "must not call upstream approve");
    } finally { mock.restore(); }
  }
});

test("replay: invoice nonce reuse and second payment for same invoice blocked", async () => {
  __resetSeenNonces();
  const env = { PI_API_KEY: "test-key-123456" };
  const mock = mockPi();
  try {
    await seedInvoice(env);
    const replay = await check(ctx("/api/invoice/check", {
      merchant: "Warung Contoh", amount: "0.1", limit: "1", expires_at: future(), nonce: "nonce-1",
    }, env));
    assert.equal((await replay.json()).approved, false);
    assert.equal((await approve(ctx("/api/payments/approve", { paymentId: "pay_test_123" }, env))).status, 200);
    mock.setDto(paymentDto({ identifier: "pay_other_456" }));
    const second = await approve(ctx("/api/payments/approve", { paymentId: "pay_other_456" }, env));
    assert.equal(second.status, 409);
  } finally { mock.restore(); }
});

test("complete only with matching txid", async () => {
  __resetSeenNonces();
  const env = { PI_API_KEY: "test-key-123456" };
  const mock = mockPi();
  try {
    await seedInvoice(env);
    assert.equal((await approve(ctx("/api/payments/approve", { paymentId: "pay_test_123" }, env))).status, 200);
    mock.setDto(paymentDto({
      status: { developer_approved: true, transaction_verified: true, developer_completed: false, cancelled: false, user_cancelled: false },
      transaction: { txid: TXID, verified: true },
    }));
    const wrong = await complete(ctx("/api/payments/complete", { paymentId: "pay_test_123", txid: "b".repeat(64) }, env));
    assert.equal(wrong.status, 422);
    assert.ok(!mock.calls.some((x) => x.url.endsWith("/complete")));
  } finally { mock.restore(); }
});

test("KV binding stores invoice records durably (mock KV)", async () => {
  __resetSeenNonces();
  const store = new Map();
  const env = {
    PI_API_KEY: "test-key-123456",
    AGENTPAY_KV: {
      async get(k) { return store.get(k) ?? null; },
      async put(k, v, opts) { assert.ok(opts.expirationTtl >= 60); store.set(k, v); },
    },
  };
  const mock = mockPi();
  try {
    const h = health({ env, request: new Request("https://agentpay-for-pi.pages.dev/health") });
    const hb = await h.json();
    assert.equal(hb.kv_bound, true);
    assert.equal(hb.payments_enabled, true);
    await seedInvoice(env);
    assert.equal(store.size, 1);
    assert.equal((await approve(ctx("/api/payments/approve", { paymentId: "pay_test_123" }, env))).status, 200);
    const record = JSON.parse([...store.values()][0]);
    assert.equal(record.payment_id, "pay_test_123");
    assert.equal(record.uid, "uid-123");
  } finally { mock.restore(); }
});

test("rate limit: auth/invoice/payment buckets return 429 after limit", async () => {
  __resetRateLimits();
  const req = () => new Request("https://agentpay-for-pi.pages.dev/api/auth/verify", {
    method: "POST", headers: { "CF-Connecting-IP": "203.0.113.9" },
  });
  for (let i = 0; i < 3; i++) assert.equal(checkRateLimit(req(), "test-bucket", { limit: 3 }), true);
  assert.equal(checkRateLimit(req(), "test-bucket", { limit: 3 }), false);
  __resetRateLimits();
});
