import { jsonResponse, readJson } from "../_lib.js";
import {
  analyzePrivCheck,
  checkPrivCheckRateLimit,
  clientIp,
} from "../_privcheck.js";
import { getTerminal3Status } from "../_terminal3.js";

// Vercel serverless function (Node runtime).
// Route: POST /api/privcheck/analyze
// PrivCheck supporting demo inside AgentPay: best-effort PII redaction,
// deterministic document/resume scoring, SHA-256 audit fingerprint of
// the redacted text. Raw/redacted text is never stored or logged and
// is never sent to Terminal 3; the existing Terminal 3 backend session
// is reported only as aggregate t3Live/t3Mode/credits status (never
// DID or raw balance). No extra environment variable or secret is
// needed, and no Pi payment is created (payments_enabled:false).
// Guards: JSON content type required, body cap, 8,000-char text cap,
// best-effort 10/minute/IP rate limit per warm instance.
export default {
  async fetch(request) {
    if (request.method !== "POST") {
      return jsonResponse(405, { error: "method_not_allowed" });
    }
    if (!checkPrivCheckRateLimit(clientIp(request))) {
      return jsonResponse(429, {
        ok: false,
        error: "rate_limited",
        payments_enabled: false,
      });
    }
    // 8,000 chars of text can exceed the default 16 KiB JSON cap once
    // escaped/encoded; allow a bounded larger body, text cap still applies.
    const payload = await readJson(request, 65536);
    if (payload === null) {
      return jsonResponse(400, { ok: false, error: "invalid_json", payments_enabled: false });
    }
    const [status, result] = analyzePrivCheck(payload);
    if (status !== 200) return jsonResponse(status, result);
    const terminal3 = await getTerminal3Status();
    return jsonResponse(200, {
      ...result,
      terminal3: {
        t3Live: terminal3.t3Live === true,
        t3Mode: terminal3.t3Mode,
        credits: terminal3.credits,
      },
    });
  },
};
