import { checkInvoice, jsonResponse, readJson, verifyPiToken } from "../_lib.js";

// Vercel serverless function (Web-standard fetch handler).
export default {
  async fetch(request) {
    if (request.method !== "POST") {
      return jsonResponse(405, { error: "method_not_allowed" });
    }
    const payload = await readJson(request);
    if (payload === null) return jsonResponse(400, { error: "invalid_json" });
    // Bind the check to a server-verified Pi Login so unauthenticated
    // callers cannot burn/evict replay nonces. Token is never stored/logged.
    const [authStatus, auth] = await verifyPiToken(payload.access_token);
    if (!auth.authenticated) return jsonResponse(authStatus, auth);
    const [status, result] = checkInvoice(payload);
    return jsonResponse(status, result);
  },
};
