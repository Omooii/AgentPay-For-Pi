import { approvePayment, bearerToken, checkRateLimit, jsonResponse, readJson } from "../../_lib.js";

// POST /api/payments/approve  { paymentId }  Authorization: Bearer <Pi token>
// Testnet only; fail-closed without PI_API_KEY. See functions/_lib.js.
export async function onRequest({ request, env }) {
  if (request.method !== "POST") return jsonResponse(405, { error: "method_not_allowed" });
  if (!checkRateLimit(request, "payments-approve")) return jsonResponse(429, { ok: false, error: "rate_limited" });
  const payload = await readJson(request);
  if (payload === null) return jsonResponse(400, { error: "invalid_json" });
  const [status, result] = await approvePayment({
    env,
    accessToken: bearerToken(request),
    paymentId: payload.paymentId ?? payload.payment_id,
  });
  return jsonResponse(status, result);
}
