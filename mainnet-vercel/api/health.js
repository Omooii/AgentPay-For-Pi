import { jsonResponse } from "./_lib.js";

// Vercel serverless function (Web-standard fetch handler).
// Public route: /api/health, rewritten from /health in vercel.json.
export default {
  fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse(405, { error: "method_not_allowed" });
    }
    return jsonResponse(200, {
      ok: true,
      network: "mainnet-candidate",
      payments_enabled: false,
    });
  },
};
