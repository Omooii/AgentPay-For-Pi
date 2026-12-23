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
      // Cheap config flag only (no session init on health). Live status is
      // verified separately at /api/terminal3/status (t3Live).
      terminal3_configured: Boolean(process.env.T3N_API_KEY),
      // PrivCheck supporting demo runs in this same deployment
      // (POST /api/privcheck/analyze); no extra env/secret needed.
      privcheck: "supporting-demo",
    });
  },
};
