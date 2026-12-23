# Agentic Wallet — Full Audit (23 Dec 2026)

Prototype in AgentPay (Pi), Binance-style shape, Pi-safe. Live build is
**simulation only**: `payments_enabled:false`, no Pi moves, no balance shown.

## Design (vs Binance Agentic Wallet / Agent OS)
- Isolated budget envelope: per-tx + daily Pi sub-limits, approval
  threshold, merchant allowlist, and a **USD daily limit defaulting to
  $10/day** (Tatang 23 Dec). USD value uses the app Pi/USD reference
  price; missing price fails closed. The user may raise above $10 only
  after an explicit risk-approval warning (`approveHigherDailyLimitUsd`);
  without it the raise is held at $10 and audited. Agent actor cannot
  raise limits (policy_set is user-only). $1,000/day typo guard.
- Agent only **proposes** intents (10-min expiry). User rules + approval.
- **No withdrawal scope** — WD/send-out blocked for every actor, forever.
- Rules are user-only: agent actor cannot set policy/allowlist, approve,
  or emergency-stop (enforced in `runTool` scopes, tested).
- Emergency stop cancels pending intents and disables the agent.
- Full audit log (policy, propose, approve/reject, blocked tools, Pro).
- Non-custodial: no seed/private key/API key asked, held, or stored.
  No `createPayment` anywhere in client code (test-enforced).

## Tools service (13 tools, scoped)
read: policy_read, audit_export, risk_check, invoice_parse, split_bill.
propose: payment_propose, recurring_template (Pro, reminder only, no
auto-debit). user_only: policy_set, allowlist_set, intent_decide,
emergency_stop. forbidden: withdraw, key_export.

## Paid with Pi — U2A design (simulation until active)
Free: limits, allowlist, proposals, risk check, audit.
Agentic Pro: **15 Pi / 30 days**. Flow once Pi payments are active:
user pays Pi **to the app (U2A)** in Pi Wallet → server approves +
completes + verifies → `grantPro()` opens Pro. Revenue is the app's;
no WD, no liquidity promised, no custody of merchant funds.
Current build: labelled simulation preview, grant hook only.

## Audit checks performed
- 47/47 node tests pass, incl. off-by-default, limits, allowlist, WD
  block, expiry, emergency stop, ceilings, tool scopes, Pro grant,
  default $10/day, raise-with-approval, missing-price fail-closed.
- Grep: no secrets/keys in agentic code; no innerHTML with user text
  (textContent only); CSP unchanged (`script-src 'self'` + Pi SDK).
- localStorage holds policy/intents/audit/Pro-simulation only — no
  balances, no keys. Test allowlist updated explicitly.

## Residual risks / not yet done
- Client-side policy only: before real payments, policy + spent-today +
  anti-replay must move server-side with verified Pi login, otherwise a
  tampered client could bypass limits. Real payment still needs user
  confirmation in Pi Wallet (U2A), which is the final guard.
- Allowlist is name-based; real merchant identity needs verified
  merchant IDs/invoice signing.
- No A2U/outgoing wallet: deliberately out of scope until internal
  audit + Pi approval. Do not add without Tatang approval.
- Pi listing unchanged (In Review); sandbox sign-in is separate.
