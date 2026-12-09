// AgentPay for Pi — Cloudflare Worker alternative (Staging/Testnet ONLY).
// Shares the exact audited logic in ../../functions/_lib.js (Pi /me verify,
// invoice cap/replay, Testnet-only payments approve/complete, fail-closed
// without PI_API_KEY) so Pages and Worker cannot drift.
import {
  __resetSeenNonces,
  approvePayment,
  bearerToken,
  checkInvoice,
  checkRateLimit,
  completePayment,
  getCandles,
  getPrices,
  healthPayload,
  jsonResponse,
  readJson,
  securityHeaders,
  verifyPiToken,
} from "../../functions/_lib.js";

export { __resetSeenNonces };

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
  return new Response(assetResponse.body, { status: assetResponse.status, headers });
}

export async function handleRequest(request, env) {
  const { pathname } = new URL(request.url);
  if (request.method === "GET" || request.method === "HEAD") {
    if (pathname === "/api/prices") return jsonResponse(200, await getPrices());
    if (pathname === "/api/candles") {
      const payload = await getCandles(new URL(request.url).searchParams.get("symbol"));
      return payload ? jsonResponse(200, payload) : jsonResponse(400, { error: "unknown_symbol" });
    }
    if (pathname.startsWith("/api/")) return jsonResponse(404, { error: "not_found" });
    if (pathname === "/health") return jsonResponse(200, healthPayload(env));
    return serveStatic(request, env, pathname);
  }
  if (request.method === "POST") {
    if (!checkRateLimit(request, pathname)) return jsonResponse(429, { error: "rate_limited" });
    const payload = await readJson(request);
    if (payload === null) return jsonResponse(400, { error: "invalid_json" });
    if (pathname === "/api/auth/verify") {
      const [status, result] = await verifyPiToken(payload.access_token);
      return jsonResponse(status, result);
    }
    if (pathname === "/api/invoice/check") {
      const [authStatus, auth] = await verifyPiToken(bearerToken(request), { requirePayments: true });
      if (authStatus !== 200) return jsonResponse(authStatus, { approved: false, reason: auth.reason });
      const [status, result] = await checkInvoice(payload, { env, uid: auth.uid });
      return jsonResponse(status, result);
    }
    if (pathname === "/api/payments/approve") {
      const [status, result] = await approvePayment({
        env, accessToken: bearerToken(request),
        paymentId: payload.paymentId ?? payload.payment_id,
      });
      return jsonResponse(status, result);
    }
    if (pathname === "/api/payments/complete") {
      const [status, result] = await completePayment({
        env, accessToken: bearerToken(request),
        paymentId: payload.paymentId ?? payload.payment_id, txid: payload.txid,
      });
      return jsonResponse(status, result);
    }
    return jsonResponse(404, { error: "not_found" });
  }
  return jsonResponse(405, { error: "method_not_allowed" });
}

export default {
  fetch(request, env) {
    return handleRequest(request, env);
  },
};
