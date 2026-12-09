import { healthPayload, jsonResponse } from "./_lib.js";

export function onRequest({ request, env }) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse(405, { error: "method_not_allowed" });
  }
  // payments_enabled is true only when PI_API_KEY is configured server-side
  // and no Mainnet flag is present; otherwise fail-closed. No secret values.
  return jsonResponse(200, healthPayload(env));
}
