import { bearerToken, checkInvoice, checkRateLimit, jsonResponse, readJson, verifyPiToken } from "../../_lib.js";

// Invoice check is bound to a verified Pi session (payments scope) and a
// server-side cap (1 Test Pi); the client-supplied limit can only lower it.
export async function onRequest({ request, env }) {
  if (request.method !== "POST") return jsonResponse(405, { error: "method_not_allowed" });
  if (!checkRateLimit(request, "invoice-check")) return jsonResponse(429, { approved: false, error: "rate_limited" });
  const payload = await readJson(request);
  if (payload === null) return jsonResponse(400, { error: "invalid_json" });
  const [authStatus, auth] = await verifyPiToken(bearerToken(request), { requirePayments: true });
  if (authStatus !== 200) {
    return jsonResponse(authStatus, { approved: false, reason: auth.reason });
  }
  const [status, result] = await checkInvoice(payload, { env, uid: auth.uid });
  return jsonResponse(status, result);
}
