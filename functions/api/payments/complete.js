import { bearerToken, completePayment, checkRateLimit, jsonResponse, readJson } from "../../_lib.js";

// POST /api/payments/complete  { paymentId, txid }  Authorization: Bearer <Pi token>
// Testnet only; fail-closed without PI_API_KEY. See functions/_lib.js.
export async function onRequest({ request, env }) {
  if (request.method !== "POST") return jsonResponse(405, { error: "method_not_allowed" });
  if (!checkRateLimit(request, "payments-complete")) return jsonResponse(429, { ok: false, error: "rate_limited" });
  const payload = await readJson(request);
  if (payload === null) return jsonResponse(400, { error: "invalid_json" });
  const [status, result] = await completePayment({
    env,
    accessToken: bearerToken(request),
    paymentId: payload.paymentId ?? payload.payment_id,
    txid: payload.txid,
  });
  return jsonResponse(status, result);
}
