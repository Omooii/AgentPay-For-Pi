# Agentic Wallet — Server-Side Plan (no payment activation)

Status 23 Dec 2026: simulation only, `payments_enabled:false`. This plan
does NOT activate payments, create A2U/outgoing wallet, or change Pi
listing. Activation needs Tatang explicit approval + Pi approval +
internal audit pass.

## Residual risks noted (from AGENTIC-WALLET-AUDIT.md, Tatang 23 Dec)
1. Policy client-side: policy, spent-today, anti-replay in localStorage.
   Tampered client could bypass limits. Must move server-side with
   verified Pi login before real Pi payments. Final guard remains user
   confirmation in Pi Wallet (U2A).
2. Allowlist name-based: no verified merchant ID / invoice signing.
3. No A2U/outgoing wallet: deliberate, out of scope until audit + Pi
   approval. No WD, no liquidity promise, no custody.

## Server design (when approved)
- Auth: Pi SDK login only; server verifies Pi access token via Pi
  Platform API (server key in Vercel env secret, never client/chat).
  Session = short-lived signed cookie bound to Pi uid.
- Store (server DB, e.g. Vercel Postgres/KV): users(uid), policies
  (per-tx, daily Pi, daily USD default $10, raise-approval flag,
  threshold, emergency stop), allowlist(merchant_id verified),
  intents(id, uid, merchant_id, amount, currency, invoice_hash,
  nonce, expiry 10m, status), spent_today(uid,date,pi,usd),
  audit_log(append-only), pro_entitlements(uid,expires,pi_payment_id).
- Anti-replay: invoice_hash + nonce unique constraint; intent decide
  is atomic compare-and-set (pending->approved/rejected once);
  Pi payment_id unique; completion idempotent.
- Policy enforcement server-side on propose AND approve: limits,
  allowlist by merchant_id, USD price from server reference (fail
  closed if missing), WD tool absent server-side (not just hidden).
- Merchant identity: verified merchant registry (uid + signing key);
  invoices signed by merchant, server verifies signature + amount +
  expiry before intent creation. Name is display only.
- U2A Pro (15 Pi/30d): create payment server-side, approve/complete
  via Pi Platform API, verify amount/memo/uid, then grant entitlement.
  No A2U, no outgoing wallet, no refunds promised beyond Pi rules.
- Audit: every policy change/propose/decide/block logged server-side
  with uid, timestamp, actor (user/agent), reason; export for user.
- Rate limits, input validation, CSP unchanged, no secrets client.

## Migration steps
1. Add server API behind flag `payments_enabled:false` (dry-run).
2. Mirror client policy to server on login; server becomes source.
3. Tests: tampered client cannot raise limit/spend; replay intent/
   payment rejected; expired/duplicate invoice rejected; WD absent.
4. Internal audit + Tatang approval, then Pi payment activation.
