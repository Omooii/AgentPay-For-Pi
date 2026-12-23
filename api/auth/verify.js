import { jsonResponse, readJson, verifyPiToken } from "../_lib.js";

// Vercel serverless function (Web-standard fetch handler).
// Pi access token is verified server-side and never stored or logged.
export default {
  async fetch(request) {
    if (request.method !== "POST") {
      return jsonResponse(405, { error: "method_not_allowed" });
    }
    const payload = await readJson(request);
    if (payload === null) return jsonResponse(400, { error: "invalid_json" });
    const [status, result] = await verifyPiToken(payload.access_token);
    return jsonResponse(status, result);
  },
};
