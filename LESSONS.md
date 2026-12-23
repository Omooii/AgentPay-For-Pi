# Lessons — Pi Mainnet Candidate

- A hardcoded "$1 peg" price is still an invented price. If the UI
  says real market data, every symbol must come from the real source
  or be shown unavailable — including stablecoins.
- An unauthenticated safety-check endpoint is itself an attack
  surface: nonce stores can be burned/evicted by strangers. Bind
  checks to the verified login even when no money moves yet.
- Require `Content-Type: application/json` on JSON handlers so
  cross-origin "simple" form posts cannot trigger them.
- Inline `style="…"` silently breaks under a strict CSP. Audit legal
  pages too, not just the app shell.
- Never ship a placeholder validation key. Absent is honest; a fake
  key only creates a confusing failed verification.
- Direct-upload deploys must include `functions/`; uploading only
  `public/` produces a pretty page with dead login/invoice APIs.
- "Belum aktif" labels are a feature, not a weakness: per-card tags
  keep a Mainnet candidate honest while payments, balances, and
  anti-replay storage are still being built for long-term operation.
