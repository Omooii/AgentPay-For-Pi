# AgentPay Wallet — Pi Mainnet Candidate (Vercel build)

Vercel adaptation of the audited Pi Mainnet candidate, prepared 9 Dec 2026
for the Pi Next mid-term submission (deadline 16 Dec 2026 14:59 WIB).
This folder lives on the `mainnet-vercel` branch; the `main` branch
(Staging/Testnet app) is untouched.

**Mid-term demo (Facebook Reel):**
https://facebook.com/reel/4514565745477778/

**Mid-term demo (YouTube):**
https://youtube.com/shorts/SmbR5FDCfWc
(no active balance or Pi payments in this session)

## Honest Mainnet status

- Flow: brief loading → single **Login dengan Pi** screen (no menus or
  balances before login) → inside UI like the approved Testnet build
  (Beranda / Pasar / Trading / Pay / Dompet / Lainnya).
- Labelled **Pi Mainnet Candidate · Pembayaran belum aktif**; every
  feature/balance/money card carries its own **Belum aktif** /
  **Simulasi / Belum aktif** tag. Money actions are disabled, no
  balance is shown, no `Pi.createPayment` call exists, `/health`
  reports `payments_enabled: false`, no funds move.
- Pi Login access token is verified server-side against
  `api.minepi.com/v2/me` and never stored or logged. The invoice
  safety check (merchant, amount, spending limit, expiry, replay
  nonce) requires that verified login.
- Market prices/candles are real public reference data (Coinbase,
  server-side `/api/prices` + `/api/candles`); upstream failure
  returns stale/empty instead of invented prices. Pi price is shown
  as unavailable, never invented.
- Terminal 3 privacy session is **backend-only and fail-closed**:
  `GET /api/terminal3/status` reads the key only from the Vercel
  environment variable `T3N_API_KEY` (set by the account owner in
  Vercel, never in code/chat/browser). With no env var or any session
  failure it returns `t3Live: false` and the Lainnya card stays
  **Belum aktif**. `t3Live: true` is claimed only after the SDK
  handshake + authenticate succeed on the server (sandbox by default;
  `T3N_ENV=production` is explicit opt-in). Terminal 3 is identity/
  privacy only — it never enables Pi payments.
- Known limitation: replay nonces live in server memory per warm
  instance. Before real payments: durable nonce store, merchant-signed
  invoices, app-wallet decision, real-merchant test. See `AUDIT.md`
  (AI-assisted self-audit, not an independent audit).

## Layout (this folder is the Vercel root)

- `index.html`, `app.js`, `styles.css`, `privacy.html`, `terms.html`
  — static site served from the folder root. No `validation-key.txt`
  yet: the Production key must come from the Pi portal for the
  Mainnet app (do not reuse the Testnet key); when issued it goes in
  this folder root so it is served at `/validation-key.txt`.
- `api/` — Vercel serverless functions (Web-standard fetch handlers):
  `health.js` (`/health` rewrites here), `prices.js`, `candles.js`,
  `auth/verify.js`, `invoice/check.js`, `terminal3/status.js`,
  shared `_lib.js` + `_terminal3.js`.
- `vercel.json` — security headers (CSP, Referrer-Policy, nosniff,
  Permissions-Policy), `cleanUrls` (`/privacy`, `/terms`), and the
  `/health` rewrite. No build command. The only environment variable
  is `T3N_API_KEY` (Terminal 3, optional/fail-closed; see below).
- `tests/` — `npm test` (16 tests: per-card Belum aktif labels,
  honest-status checks, invoice/auth guards, Vercel config,
  Terminal 3 fail-closed/live-mock checks).

## Vercel import settings

- Repository: `Omooii/AgentPay-For-Pi`, branch: **`mainnet-vercel`**
  (not `main` — that is the Testnet app).
- Project Name: `agentpay-for-pi-mainnet`
- Root Directory: **`mainnet-vercel`**
- Application Preset: **Other**
- Build Command: leave empty / default. Output Directory: leave
  empty / default. Install Command: leave default (installs the
  `@terminal3/t3n-sdk` dependency from `package.json`).
- Environment Variables: account owner adds **`T3N_API_KEY`** in
  Vercel (Production) himself — never paste it in chat or code.
  Optional `T3N_ENV` defaults to sandbox. Without `T3N_API_KEY`
  the app still runs and Terminal 3 stays Belum aktif.

After deploy, verify `/` (loading → Pi Login only), `/health`
(`payments_enabled: false`, `terminal3_configured` reflects the env
var), `/api/terminal3/status` (`t3Live: true` only after the owner
adds `T3N_API_KEY` and redeploys; otherwise `t3Live: false`),
`/privacy`, `/terms` return 200 with
security headers. Pi Login in Mainnet mode will only succeed once
the deployed URL is registered as the Production Public URL in the
Pi portal and ownership is verified with the Production validation
key. Payments stay inactive; app-wallet/funding is a separate
explicit decision.
