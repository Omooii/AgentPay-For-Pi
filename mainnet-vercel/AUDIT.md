# Audit — AgentPay Pi Mainnet Candidate (9 Dec 2026)

AI-assisted self-audit by Boone, **not** an independent third-party audit.
Scope: local candidate only. Nothing deployed, submitted, funded, or
activated during this audit. Tests after fixes: **11/11 pass**
(`npm test`).

## Verdict

- **GO** for deploying this candidate to a separate free Cloudflare
  Pages web domain as an honest Mainnet-candidate preview.
- **NO-GO** for Pi portal Production submission and for real Pi
  payments until: Production validation key placed and ownership
  verified, Production Public URL registered, Pi Login tested in Pi
  Browser on the deployed domain, app-wallet decision made, and
  replay storage moved to KV/Durable Object.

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
- **Price honesty**: Coinbase reference prices/candles server-side;
  upstream failure returns stale/empty, never invented; Pi price shown
  as unavailable. Client validates numeric price fields before render.
- **Privacy/Terms**: honest candidate status, no payments, no balance,
  token verification-only, nonce memory disclosed, no passphrase asked.
- **Validation key**: `public/validation-key.txt` intentionally absent.
  No placeholder/fake key was created; the Production key must come
  from the Pi portal (never reuse the Testnet key).

## Findings fixed in this audit

1. **Invented USDC peg price/candles** — USDC was hardcoded $1 with
   synthetic flat candles while UI claimed real Coinbase prices. Now
   USDC is fetched from Coinbase like every symbol and is absent on
   upstream failure. Partial/failed price and candle results are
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

## Exact next deploy steps (need Tatang approval/action)

1. Tatang approves creating a second free Cloudflare Pages project,
   suggested name `agentpay-for-pi-mainnet` (separate `pages.dev`
   domain; Testnet app untouched). Candidate is not in a Git repo, so
   deploy by direct upload from this folder so `functions/` is
   included, e.g. `npx wrangler pages deploy public
   --project-name agentpay-for-pi-mainnet` run from
   `mainnet-candidate/` after Tatang logs in to Cloudflare himself.
   Dashboard drag-and-drop of `public/` alone would lose the API
   functions — do not use it.
2. Verify on the new domain: `/` shows loading → Pi Login only,
   `/health` returns `payments_enabled: false`, `/privacy` and
   `/terms` return 200, security headers present.
3. Tatang copies the Production validation key from the Pi portal;
   place it as `public/validation-key.txt`, redeploy, verify
   `GET /validation-key.txt` = 200 and ownership in the portal.
4. Set the Production Public URL in the Pi portal to the new domain,
   then Tatang tests Pi Login in Pi Browser on that domain.
5. Only then submit the Pi Next mid-term form (deadline
   16 Dec 2026 14:59 WIB) with the demo video. Payments stay inactive;
   app-wallet/funding is a separate explicit decision.

## Vercel adaptation note (9 Dec 2026)

The same audited candidate was adapted for Vercel in this
`mainnet-vercel/` folder: static files at folder root, Cloudflare
Pages Functions converted to Vercel serverless fetch handlers under
`api/` with identical logic, `_headers` converted to `vercel.json`
headers, `/health` rewrite, `cleanUrls` for `/privacy` and `/terms`.
No logic, labels, or honest-status wording changed. Tests: 13/13
pass (`npm test`), including Vercel config and handler method checks.
Verdict unchanged: GO for web preview deploy, NO-GO for Production
submission / real payments until validation key, portal URL, and
Pi Browser login test are done.
