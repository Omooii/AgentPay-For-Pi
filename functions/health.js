import { jsonResponse } from "./_lib.js";

export function onRequest({ request }) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse(405, { error: "method_not_allowed" });
  }
  return jsonResponse(200, {
    ok: true,
    network: "testnet",
    payments_enabled: false,
  });
}
