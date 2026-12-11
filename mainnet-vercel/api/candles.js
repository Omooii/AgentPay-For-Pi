import { jsonResponse, getCandles } from "./_lib.js";

// Vercel serverless function (Web-standard fetch handler).
export default {
  async fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse(405, { error: "method_not_allowed" });
    }
    const payload = await getCandles(new URL(request.url).searchParams.get("symbol"),
      new URL(request.url).searchParams.get("tf"));
    return payload ? jsonResponse(200, payload) : jsonResponse(400, { error: "unknown_symbol" });
  },
};
