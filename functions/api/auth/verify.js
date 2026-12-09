import { checkRateLimit, jsonResponse, readJson, verifyPiToken } from "../../_lib.js";

export async function onRequest({ request }) {
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "method_not_allowed" });
  }
  if (!checkRateLimit(request, "auth-verify")) return jsonResponse(429, { error: "rate_limited" });
  const payload = await readJson(request);
  if (payload === null) return jsonResponse(400, { error: "invalid_json" });
  const [status, result] = await verifyPiToken(payload.access_token);
  return jsonResponse(status, result);
}
