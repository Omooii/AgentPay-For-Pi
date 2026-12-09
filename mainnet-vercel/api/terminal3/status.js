import { jsonResponse } from "../_lib.js";
import { getTerminal3Status } from "../_terminal3.js";

// Vercel serverless function (Node runtime; the Terminal 3 SDK loads WASM,
// which Node supports and edge/Workers runtimes do not).
// Route: GET /api/terminal3/status
// Returns only t3Live/t3Mode + payments_enabled:false (never the full DID). The server key
// (T3N_API_KEY env) never leaves the backend. Session init is cached per
// warm instance (live 10m, failures 60s), so repeat calls do not re-handshake.
export default {
  async fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse(405, { error: "method_not_allowed" });
    }
    return jsonResponse(200, await getTerminal3Status());
  },
};
