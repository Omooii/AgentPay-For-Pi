// Tests for the Cloudflare Pages Functions port (mock fetch, no network).
import assert from "node:assert/strict";
import test from "node:test";

import { onRequest as health } from "../functions/health.js";
import { onRequest as verify } from "../functions/api/auth/verify.js";
import { onRequest as check } from "../functions/api/invoice/check.js";
import { __resetSeenNonces } from "../functions/_lib.js";

function ctx(method, path, body, env = {}) {
  return {
    env,
    request: new Request(`https://agentpay-for-pi.pages.dev${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: "Bearer good-token" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  };
}
// Mock Pi /me with payments scope for invoice checks.
function mockMe() {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.equal(url, "https://api.minepi.com/v2/me");
    return new Response(JSON.stringify({
      uid: "uid-123", username: "tester",
      credentials: { scopes: ["username", "payments"] },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  return () => { globalThis.fetch = original; };
}

const future = () => Math.floor(Date.now() / 1000) + 3600;

test("health returns testnet, payments disabled, security headers", async () => {
  const res = health(ctx("GET", "/health"));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    ok: true,
    network: "testnet",
    payment_network: "Pi Testnet",
    payments_enabled: false,
    max_test_pi_amount: "1",
    kv_bound: false,
    fail_closed: true,
  });
  assert.match(res.headers.get("Content-Security-Policy"), /object-src 'none'/);
  assert.match(
    res.headers.get("Content-Security-Policy"),
    /frame-ancestors 'self' https:\/\/\*\.pinet\.com https:\/\/\*\.minepi\.com/,
  );
  assert.equal(res.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
});

test("health rejects POST with 405", async () => {
  assert.equal(health(ctx("POST", "/health", {})).status, 405);
});

test("invoice valid approves, replay rejected", async () => {
  const restore = mockMe();
  try {
  __resetSeenNonces();
  const payload = {
    merchant: "Toko Uji",
    amount: "0.5",
    limit: "1",
    expires_at: future(),
    nonce: "pages-nonce-1",
  };
  const first = await check(ctx("POST", "/api/invoice/check", payload));
  assert.equal(first.status, 200);
  assert.equal((await first.json()).approved, true);
  const replay = await check(ctx("POST", "/api/invoice/check", payload));
  assert.equal((await replay.json()).approved, false);
  } finally { restore(); }
});

test("invoice over limit, expired, infinite expiry rejected", async () => {
  const restore = mockMe();
  try {
  __resetSeenNonces();
  const base = { merchant: "Toko Uji", limit: "1", nonce: "pages-nonce-2" };
  let res = await check(
    ctx("POST", "/api/invoice/check", {
      ...base,
      amount: "2",
      expires_at: future(),
    }),
  );
  assert.equal((await res.json()).approved, false);
  res = await check(
    ctx("POST", "/api/invoice/check", {
      ...base,
      amount: "0.5",
      expires_at: Math.floor(Date.now() / 1000) - 10,
    }),
  );
  assert.equal((await res.json()).approved, false);
  // 1e999 parses to Infinity in JSON; send raw body.
  const raw = await check({
    env: {},
    request: new Request(
      "https://agentpay-for-pi.pages.dev/api/invoice/check",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer good-token" },
        body: `{"merchant":"Toko Uji","amount":"0.5","limit":"1","expires_at":1e999,"nonce":"pages-nonce-3"}`,
      },
    ),
  });
  assert.equal((await raw.json()).approved, false);
  } finally { restore(); }
});

test("invoice GET rejected with 405", async () => {
  assert.equal((await check(ctx("GET", "/api/invoice/check"))).status, 405);
});

test("verify rejects invalid token via mocked Pi /me 401", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "https://api.minepi.com/v2/me");
    assert.equal(init.headers.Authorization, "Bearer bad-token");
    return new Response("{}", { status: 401 });
  };
  try {
    const res = await verify(
      ctx("POST", "/api/auth/verify", { access_token: "bad-token" }),
    );
    assert.equal(res.status, 401);
    assert.equal((await res.json()).authenticated, false);
  } finally {
    globalThis.fetch = original;
  }
});

test("verify accepts valid token via mocked Pi /me", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ uid: "uid-123", username: "tester" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  try {
    const res = await verify(
      ctx("POST", "/api/auth/verify", { access_token: "good-token" }),
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.authenticated, true);
    assert.equal(body.uid, "uid-123");
    assert.equal(body.username, "tester");
  } finally {
    globalThis.fetch = original;
  }
});

test("verify rejects missing token without calling Pi", async () => {
  const res = await verify(ctx("POST", "/api/auth/verify", {}));
  assert.equal(res.status, 400);
});

import { onRequest as prices } from "../functions/api/prices.js";
test("prices returns real market shape, fallback stale on upstream fail", async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("down"); };
  try {
    const res = await prices(ctx("GET", "/api/prices"));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.stale, true);
    for (const k of ["usdt","btc","eth","zec","bnb","sol","xrp"]) assert.equal(body.prices[k].usd, null, k); // no fabricated stale fallback
    assert.equal(body.prices.usdc.usd, 1);
  } finally { globalThis.fetch = orig; }
  assert.equal((await prices(ctx("POST", "/api/prices", {}))).status, 405);
});

import { onRequest as candles } from "../functions/api/candles.js";
test("candles returns real OHLCV shape ascending, unknown symbol 400, stale fallback", async () => {
  const orig = globalThis.fetch;
  const rows = [[2000, 9, 12, 10, 11, 5], [1000, 8, 11, 9, 10, 4]];
  globalThis.fetch = async () => new Response(JSON.stringify(rows), { status: 200 });
  try {
    const res = await candles(ctx("GET", "/api/candles?symbol=BTC"));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.source, "coinbase");
    assert.equal(body.stale, false);
    assert.deepEqual(body.candles.map((c) => c.t), [1000, 2000]);
    assert.equal(body.candles[1].c, 11);
  } finally { globalThis.fetch = orig; }
  assert.equal((await candles(ctx("GET", "/api/candles?symbol=NOPE"))).status, 400);
  assert.equal((await candles(ctx("POST", "/api/candles?symbol=BTC", {}))).status, 405);
});
