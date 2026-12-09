// Local tests for the AgentPay for Pi Worker — no wrangler login needed.
// Run from ~/workspace/hackathons/pi-next:
//   node --test worker/test/worker.test.js
import { test, beforeEach } from "node:test";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

import worker, { __resetSeenNonces } from "../src/index.js";

// Mock Workers Static Assets binding: serves a marker body per path.
const env = {
  ASSETS: {
    async fetch(request) {
      const { pathname } = new URL(request.url);
      const known = new Set([
        "/index.html",
        "/app.js",
        "/styles.css",
        "/privacy.html",
        "/terms.html",
      ]);
      if (!known.has(pathname)) return new Response("not found", { status: 404 });
      return new Response(`asset:${pathname}`, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    },
  },
};

function req(path, init) {
  return new Request(`https://agentpay-for-pi.example.workers.dev${path}`, init);
}

function postJson(path, payload) {
  return req(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer good-token" },
    body: JSON.stringify(payload),
  });
}
// Default mock: Pi /me with payments scope (invoice checks require it).
// Tests that stub fetch themselves override this.
function mockMe() {
  globalThis.fetch = async () => new Response(JSON.stringify({
    uid: "uid-123", username: "tester",
    credentials: { scopes: ["username", "payments"] },
  }), { status: 200, headers: { "Content-Type": "application/json" } });
}

function invoice(overrides = {}) {
  return {
    merchant: "Minimarket Simulasi",
    amount: "0.5",
    limit: "1",
    expires_at: Math.floor(Date.now() / 1000) + 300,
    nonce: randomUUID(),
    ...overrides,
  };
}

beforeEach(() => { __resetSeenNonces(); mockMe(); });

test("GET /health reports testnet with payments disabled", async () => {
  const res = await worker.fetch(req("/health"), env);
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
  assert.match(res.headers.get("Content-Security-Policy"), /frame-ancestors 'self' https:\/\/\*\.pinet\.com https:\/\/\*\.minepi\.com/);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(res.headers.get("Referrer-Policy"), "no-referrer");
});

test("static routes /, /privacy, /terms serve public assets", async () => {
  for (const [path, asset] of [
    ["/", "/index.html"],
    ["/privacy", "/privacy.html"],
    ["/terms", "/terms.html"],
  ]) {
    const res = await worker.fetch(req(path), env);
    assert.equal(res.status, 200, path);
    assert.equal(await res.text(), `asset:${asset}`);
    assert.ok(res.headers.get("Content-Security-Policy"));
  }
});

test("valid invoice is approved", async () => {
  const res = await worker.fetch(postJson("/api/invoice/check", invoice()), env);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.approved, true);
  assert.equal(body.merchant, "Minimarket Simulasi");
  assert.equal(body.amount, "0.5");
  assert.equal(body.limit, "1");
});

test("invoice over the spending limit is blocked", async () => {
  const res = await worker.fetch(
    postJson("/api/invoice/check", invoice({ amount: "3", limit: "2" })),
    env,
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.approved, false);
  assert.match(body.reason, /melebihi batas/);
});

test("expired invoice is blocked", async () => {
  const res = await worker.fetch(
    postJson(
      "/api/invoice/check",
      invoice({ expires_at: Math.floor(Date.now() / 1000) - 10 }),
    ),
    env,
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.approved, false);
  assert.match(body.reason, /kedaluwarsa/);
});

test("replayed nonce is blocked on second use", async () => {
  const payload = invoice();
  const first = await worker.fetch(postJson("/api/invoice/check", payload), env);
  assert.equal((await first.json()).approved, true);
  const second = await worker.fetch(postJson("/api/invoice/check", payload), env);
  assert.equal(second.status, 200);
  const body = await second.json();
  assert.equal(body.approved, false);
  assert.match(body.reason, /replay/);
});

test("invalid Pi access token is rejected (mock /me 401)", async () => {
  const originalFetch = globalThis.fetch;
  let seenAuth = null;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "https://api.minepi.com/v2/me");
    seenAuth = init.headers.Authorization;
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const res = await worker.fetch(
      postJson("/api/auth/verify", { access_token: "bogus-token" }),
      env,
    );
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.authenticated, false);
    assert.equal(seenAuth, "Bearer bogus-token");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("valid Pi access token returns uid/username (mock /me 200)", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ uid: "uid-123", username: "Tatang1124" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  try {
    const res = await worker.fetch(
      postJson("/api/auth/verify", { access_token: "good-token" }),
      env,
    );
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {
      authenticated: true,
      uid: "uid-123",
      username: "Tatang1124",
      scopes: null,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("hex, array, and boolean amounts are rejected", async () => {
  for (const amount of ["0x10", [5], true, "Infinity", "NaN", "-1", "0"]) {
    const res = await worker.fetch(
      postJson("/api/invoice/check", invoice({ amount })),
      env,
    );
    assert.equal(res.status, 400, JSON.stringify(amount));
    assert.equal((await res.json()).approved, false);
  }
});

test("amount infinitesimally over limit is blocked (exact decimal)", async () => {
  const res = await worker.fetch(
    postJson(
      "/api/invoice/check",
      invoice({ amount: "1.0000000000000001", limit: "1" }),
    ),
    env,
  );
  assert.equal(res.status, 200);
  assert.equal((await res.json()).approved, false);
});

test("infinite and far-future expiry are blocked", async () => {
  const raw = req("/api/invoice/check", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer good-token" },
    body: `{"merchant":"M","amount":"1","limit":"1","expires_at":1e999,"nonce":"n-inf"}`,
  });
  const resInf = await worker.fetch(raw, env);
  assert.equal((await resInf.json()).approved, false);

  const resFar = await worker.fetch(
    postJson(
      "/api/invoice/check",
      invoice({ expires_at: Math.floor(Date.now() / 1000) + 10 * 86400 }),
    ),
    env,
  );
  assert.equal((await resFar.json()).approved, false);
});

test("non-string merchant and token are rejected", async () => {
  const res = await worker.fetch(
    postJson("/api/invoice/check", invoice({ merchant: { x: 1 } })),
    env,
  );
  assert.equal(res.status, 400);
  const resTok = await worker.fetch(
    postJson("/api/auth/verify", { access_token: { x: 1 } }),
    env,
  );
  assert.equal(resTok.status, 400);
});

test("unsupported method returns 405, GET /api returns 404", async () => {
  const res = await worker.fetch(req("/health", { method: "PUT" }), env);
  assert.equal(res.status, 405);
  const resApi = await worker.fetch(req("/api/invoice/check"), env);
  assert.equal(resApi.status, 404);
});

test("candles endpoint returns OHLCV shape, unknown symbol 400", async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify([[2000, 9, 12, 10, 11, 5], [1000, 8, 11, 9, 10, 4]]), { status: 200 });
  try {
    const res = await worker.fetch(req("/api/candles?symbol=ETH"), env);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.symbol, "ETH");
    assert.deepEqual(body.candles.map((c) => c.c), [10, 11]);
  } finally { globalThis.fetch = orig; }
  assert.equal((await worker.fetch(req("/api/candles?symbol=NOPE"), env)).status, 400);
});
