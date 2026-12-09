// Pi Sandbox detection (Testnet app).
// Official docs: Pi.init({version:"2.0", sandbox:true}) runs the app in the
// Pi Sandbox (https://sandbox.minepi.com) with a configured development URL;
// sandbox:false is for the deployed frontend URL in Pi Browser.
// Bug fixed: when the development URL is this .pages.dev site, the iframe
// hostname is *.pages.dev (not *.minepi.com), so hostname-only detection
// returned false and authenticate waited for a sandbox that was not there.
// We therefore also check the embedding ancestor/referrer origin, plus an
// explicit ?sandbox=1 override for manual Sandbox testing. Direct visits
// to agentpay-for-pi.pages.dev (Pi Browser / normal browser) stay false.
(function (global) {
  "use strict";
  function hostOf(url) {
    try { return new URL(url).hostname.toLowerCase(); } catch {
      const m = /^[a-z][a-z0-9+.-]*:\/\/([^\/?#:]+)/i.exec(String(url || ""));
      return m ? m[1].toLowerCase() : "";
    }
  }
  function isSandboxHost(host) {
    return host === "sandbox.minepi.com" || host.endsWith(".minepi.com");
  }
  function detectPiSandbox(input) {
    const opts = input || {};
    const hostname = String(opts.hostname || "").toLowerCase();
    if (hostname === "localhost" || hostname === "127.0.0.1") return true;
    if (isSandboxHost(hostname)) return true;
    const ancestors = Array.isArray(opts.ancestorOrigins) ? opts.ancestorOrigins : [];
    for (const origin of ancestors) {
      if (isSandboxHost(hostOf(origin))) return true;
    }
    if (opts.referrer && isSandboxHost(hostOf(opts.referrer))) return true;
    const search = String(opts.search || "");
    if (/(?:^|[?&])(?:sandbox|pi_sandbox)=1(?:&|$)/.test(search)) return true;
    return false;
  }
  const api = { detectPiSandbox };
  global.AgentPayPiEnv = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
