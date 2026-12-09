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
  `auth/verify.js`, `invoice/check.js`, shared `_lib.js`.
- `vercel.json` — security headers (CSP, Referrer-Policy, nosniff,
  Permissions-Policy), `cleanUrls` (`/privacy`, `/terms`), and the
  `/health` rewrite. No build command, no environment variables,
  no secrets.
- `tests/` — `npm test` (13 tests: per-card Belum aktif labels,
  honest-status checks, invoice/auth guards, Vercel config).

## Vercel import settings

- Repository: `Omooii/AgentPay-For-Pi`, branch: **`mainnet-vercel`**
  (not `main` — that is the Testnet app).
- Project Name: `agentpay-for-pi-mainnet`
- Root Directory: **`mainnet-vercel`**
- Application Preset: **Other**
- Build Command: leave empty / default. Output Directory: leave
  empty / default. Install Command: leave default (no dependencies).
- Environment Variables: **none**. No secrets needed.

After deploy, verify `/` (loading → Pi Login only), `/health`
(`payments_enabled: false`), `/privacy`, `/terms` return 200 with
security headers. Pi Login in Mainnet mode will only succeed once
the deployed URL is registered as the Production Public URL in the
Pi portal and ownership is verified with the Production validation
key. Payments stay inactive; app-wallet/funding is a separate
explicit decision.
