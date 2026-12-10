# Audit — AgentPay Pi Mainnet Candidate (9 Dec 2026)

AI-assisted self-audit by Boone, **not** an independent third-party audit.
Original scope was the local candidate; the 9 Dec 2026 re-audit addendum
below covers the deployed Vercel Mainnet candidate. Nothing was submitted,
funded, or payment-activated during these audits.

## Verdict (updated 9 Dec 2026 re-audit)

- **GO** for Pi Next mid-term submission as an honest Mainnet
  candidate: domain ownership verified, Pi Browser login succeeded,
  Terminal 3 sandbox session live, payments inactive.
- **NO-GO** for real Pi payments / production-ready claims until:
  app-wallet decision made, merchant-signed invoices, durable
  anti-replay storage, rate limiting, and a real-merchant test.

## Checked and passing

- **Pi Login**: SDK `authenticate(["username"])`; access token verified
  server-side against `api.minepi.com/v2/me` with 15s timeout, length
  cap, UID required; token never stored or logged; username rendered
  via `textContent`. Login screen only before auth (no menus/balances).
- **No payments/balance claims**: no `Pi.createPayment`, no
  local/session storage, `/health` reports `payments_enabled: false`,
  money actions disabled, no balance/position/NFT/point presented as
  real, Pay merchant labelled simulation.
- **Per-card labels**: every feature/balance/money card carries its own
  "Belum aktif" / "Simulasi / Belum aktif" tag (test-enforced); coin
  rows also say "Belum aktif". The Info & kontak panel is contact info,
  not a money feature, so it carries no such tag.
- **Invoice check**: exact decimal comparison (float trap
  0.30000000000000004 > 0.3 correctly rejected), amount/limit > 0,
  hex/negative rejected, expiry must be future and within 24h, nonce
  length-capped, replay rejected. Merchant/amount are user-typed
  simulation input, not a merchant-signed invoice — UI says so.
- **XSS/CSP/headers**: CSP `default-src 'self'`, scripts only self +
  `sdk.minepi.com`, `object-src 'none'`, `base-uri 'none'`,
  frame-ancestors limited to self/PiNet/Pi domains; Referrer-Policy
  no-referrer, nosniff, Permissions-Policy camera/mic/geo off.
  User-derived strings reach the DOM via `textContent`; `innerHTML`
  is used only with static coin data and validated numbers.
- **Contacts/links**: email `mailto:`, X link with
  `rel="noopener noreferrer"`, Discord username copy-only (no invented
  URL), all only after login, with never-send-passphrase warning.
- **Price honesty**: Coinbase reference prices/candles server-side,
  USDC + Pi from CoinGecko (Coinbase has no USDC-USD product and does
  not list Pi; fixed 10 Dec 2026 after USDC was silently absent and
  every payload was stale); upstream failure returns stale/empty,
  never invented. Client validates numeric price fields before render.
- **Privacy/Terms**: honest candidate status, no payments, no balance,
  token verification-only, nonce memory disclosed, no passphrase asked.
- **Validation key**: full Production key installed at
  `validation-key.txt`; Pi domain ownership verified and Pi Browser
  login succeeded on the deployed Mainnet domain.

## Findings fixed in this audit

1. **Invented USDC peg price/candles** — USDC was hardcoded $1 with
   synthetic flat candles while UI claimed real Coinbase prices. Now
   USDC is fetched from CoinGecko (`usd-coin`, with Pi `pi-network`)
   and is absent/stale-marked on upstream failure. Partial/failed price and candle results are
   briefly cached so upstream failure is not hammered.
2. **Unauthenticated invoice endpoint** — anyone could burn/evict
   replay nonces. The endpoint now requires the Pi access token and
   re-verifies it server-side (token held in page memory only, never
   stored/logged).
3. **Simple cross-origin posts** — JSON handlers now require
   `Content-Type: application/json`, so form-style cross-origin posts
   cannot trigger auth/invoice handlers without a CORS preflight
   (which is never granted).
4. **Privacy/Terms inline style** — `style="…"` was blocked by the
   site's own CSP (`style-src 'self'`). Replaced with a `.legal` class.
5. **Permissions-Policy** added to static `_headers` and API responses.
6. Tests added for all of the above (8 → 11 tests).

## Remaining limitations (accepted for candidate preview)

- Replay nonces live in server memory per isolate (10k cap, oldest
  evicted) and the client generates a fresh nonce per check, so this
  is a demonstration guard, not production anti-replay. Before real
  payments: merchant-signed invoices + KV/Durable Object nonce store.
- No rate limiting on auth/invoice/price endpoints beyond body-size
  caps, JSON content-type, and brief upstream caching. Add Cloudflare
  rate-limit rules if the preview gets real traffic.
- Pi SDK script has no SRI hash (Pi's official snippet ships none;
  the SDK is versioned by Pi). CSP limits scripts to self + Pi SDK.
- Sandbox flag is on only for localhost/`*.minepi.com`; on the new
  `pages.dev` domain Pi Login runs in Mainnet mode, so it will only
  succeed once that URL is registered in the Pi portal.
- App wallet "Not set up" decision is still open. Do not fund or
  activate payments just to pass a form.

## Deployment status (9 Dec 2026)

Deployed on Vercel at https://agent-pay-mainnet.vercel.app/ from branch
`mainnet-vercel`, root directory `mainnet-vercel`. Production Public URL
registered in the Pi portal, domain ownership verified with the full
Production validation key, and Pi Browser login succeeded. Pi payments
remain inactive and the app wallet has not been activated/funded.
Mid-term submission remains Tatang's explicit action.

## Vercel adaptation note (9 Dec 2026)

The same audited candidate was adapted for Vercel in this
`mainnet-vercel/` folder: static files at folder root, Cloudflare
Pages Functions converted to Vercel serverless fetch handlers under
`api/` with identical logic, `_headers` converted to `vercel.json`
headers, `/health` rewrite, `cleanUrls` for `/privacy` and `/terms`.
No logic, labels, or honest-status wording changed. Tests: 13/13
pass (`npm test`), including Vercel config and handler method checks.
That verdict was superseded by the 9 Dec 2026 re-audit above after
domain verification, successful Pi Browser login, and Terminal 3
sandbox session verification.

## Terminal 3 backend integration (9 Dec 2026)

AI-assisted self-audit addendum, not an independent audit. Tatang
approved activating Terminal 3 in the Pi Mainnet web; this change only
prepares the backend. Nothing deployed, submitted, funded, or
payment-activated by this change, and no secret was requested, seen,
or stored.

- `api/_terminal3.js` + `api/terminal3/status.js`: Vercel Node
  endpoint `GET /api/terminal3/status`. Key read only from
  `T3N_API_KEY` env; SDK (`@terminal3/t3n-sdk` ^5.45.0, same version
  as PrivCheck) dynamically imported only when a key exists, so the
  no-key path loads no WASM and touches no network.
- Fail closed: missing/malformed key, SDK import/WASM/manifest/
  handshake/authenticate failure, missing DID, or 20s timeout all
  return `t3Live: false`, `t3Mode: "belum-aktif"`,
  `payments_enabled: false`. Only the failing stage name is surfaced;
  SDK error text and key material are never returned or logged.
- `t3Live: true` only after server handshake + authenticate return a
  `did:` identifier. Sandbox by default; production only via explicit
  `T3N_ENV=production`. Session result cached per warm instance
  (live 10 minutes, failures 60s) to avoid repeat handshakes from the
  public status route; response contains only live/mode/payments flag
  and never the full DID.
- UI: Lainnya card "Privasi Terminal 3" starts **Belum aktif**
  (test-enforced per-card label), checked only after Pi login, and
  even when live reads "Sesi privasi aktif · Pembayaran belum aktif".
  No Pi token/document/personal data is sent to Terminal 3.
- `/health` stays cheap: adds `terminal3_configured` boolean only,
  no session init. Pi payments remain inactive; CSP/security headers
  unchanged (status fetch is same-origin).
- Verified 9 Dec 2026: owner added `T3N_API_KEY` in Vercel himself;
  `/api/terminal3/status` shows `t3Live: true`,
  `t3Mode: "t3-live-sandbox"`, `payments_enabled: false`. This is a
  sandbox identity/privacy session, not production Terminal 3 and not
  Pi payment activation.

## Terminal 3 credits snapshot (9 Dec 2026)

- After handshake + authenticate, `api/_terminal3.js` calls the SDK
  5.45 (`@terminal3/t3n-sdk` ^5.45.0, types verified from the published
  package) self-only sealed reads `getBalance(): BalanceRow` and
  `getUsage({limit:1}): UsagePage`, sequentially on the authenticated
  session. Shapes are validated internally, then raw amounts/entries
  are discarded. Public status returns only
  `credits: {status, source?, consumption: "not-claimed"}` with
  `status` one of `measured` (both reads returned valid shapes),
  `unavailable` (live session, snapshot read missing/failed/malformed),
  or `not-measured` (no live session). Never the DID, raw balance, raw
  usage entries/counterparties/notes, or secrets.
- Honest semantics: `getBalance`/`getUsage` are reads. A measured
  snapshot is not credits consumed; consumption is never claimed from
  a snapshot alone. Proving consumption requires a real metered
  operation plus before/after charge evidence (e.g. a new `charge`
  usage entry / balance delta attributable to that operation).
- Failure choice: snapshot failure does not invalidate an
  authenticated session, so `t3Live` can stay `true` (sandbox) with
  `credits.status: "unavailable"`. Session/auth failure still fails
  closed (`t3Live: false`). `payments_enabled` stays `false` in every
  branch; health stays a cheap config flag with no session init.
- `execute()` product operation assessed, NOT implemented: SDK 5.45
  types expose only a generic `execute(payload: unknown)` and name no
  invoice-privacy-proof contract, function, or args schema; metered
  actions bill the caller's credits (charge reasons include invocation
  fuel/host calls), and nothing in the types proves a sandbox execute
  is free, safe, or idempotent. Inventing a payload could charge the
  account and would not record a verifiable proof. Exact operation
  needed before wiring: a named registered Terminal 3 contract +
  function that records a hash-only invoice privacy proof, its args
  schema and authorisation/delegation requirements, sandbox metering
  terms, and idempotency/replay behaviour — then implement behind
  verified Pi login with before/after `getUsage` charge-delta checks.
  No fake consumption counter is used.

## Re-audit fixes (9 Dec 2026)

- Stale README/AUDIT/MIDTERM status updated to the verified live state.
- Public Terminal 3 status no longer returns the full DID; live cache
  now expires after 10 minutes instead of lasting for the warm instance.
- Pi auth response no longer returns the UID to the browser.
- Privacy/Terms now disclose Terminal 3 sandbox mode, Vercel hosting,
  data sent/not sent, nonce memory, and privacy contact.
- Home "Cek invoice" is a real button to Pay; asset search opens Pasar
  and filters the market list.
- Remaining NO-GO for real payments: app wallet not activated,
  merchant-signed invoices absent, anti-replay not durable, no dedicated
  rate limiting, and no real-merchant payment test.

## PrivCheck supporting demo inside AgentPay (9 Dec 2026)

- Reason: the standalone PrivCheck Vercel deployment repeatedly failed
  at GitHub clone ("permanent problem cloning the repo") despite the
  GitHub App repository selection including `Omooii/privcheck-t3`, so
  the supporting demo was integrated into this already-deployed
  AgentPay project instead of requiring more phone/dashboard steps.
  AgentPay remains the product; PrivCheck is a supporting demo.
- Surface: Lainnya card "PrivCheck — cek dokumen privat" (inside-only,
  after Pi login) plus `POST /api/privcheck/analyze`. Logic in
  `api/_privcheck.js` adapted from the standalone PrivCheck
  redaction/scoring code: best-effort PII/secret redaction,
  deterministic document/resume scoring, SHA-256 fingerprint of the
  redacted text. No extra environment variable or secret; the
  existing `T3N_API_KEY` Terminal 3 backend session is reused only as
  aggregate `t3Live`/`t3Mode`/`credits` status in the response.
- Honest limits: analysis runs in the AgentPay server function, NOT
  inside a Terminal 3 enclave; submitted text is never sent to
  Terminal 3, never stored, and never logged by this code. Redaction
  is pattern-based best-effort, not a guarantee, and the UI warns
  against pasting passphrases/private keys/seed phrases or sensitive
  originals. No ledger/traction/unique-DID/credit-consumption claim
  is made from this demo; `payments_enabled` stays `false` and no Pi
  payment is created.
- Guards: JSON content type required, 64 KiB body cap, 8,000-char
  text cap, best-effort 10/minute/IP rate limit per warm instance,
  result rendered in the browser with `textContent` only (no
  `innerHTML` of pasted text), aggregate-only Terminal 3 fields
  (never DID or raw balance). `/health` reports
  `privcheck: "supporting-demo"`.
- Tests: suite extended to 24 tests covering inside-only honest
  card, redaction/no-leak, deterministic hash, input caps, rate
  limit, method/content-type rejection, and aggregate-only
  Terminal 3 fields on the endpoint.
