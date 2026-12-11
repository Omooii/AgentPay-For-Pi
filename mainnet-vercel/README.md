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

Verified live 9 Dec 2026 at https://agent-pay-mainnet.vercel.app/ :
Pi domain ownership verified, Pi Browser login succeeded, and the
Terminal 3 backend session is live in **sandbox** mode
(`t3Live: true`, `t3Mode: "t3-live-sandbox"`). Pi payments remain inactive and the Pi app wallet has not been activated/funded.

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
- Market (Pasar) has two separated collections side by side, as in the
  submitted demo: Crypto (BTC, ETH, SOL, BNB, XRP, DOGE, USDC, USDT,
  Pi) and an added real-US-stock collection (NVDA, AAPL, MSFT, AMZN,
  GOOGL, META, TSLA), each with local inline-SVG logos; search covers
  both with per-row category labels. Stock prices/candles are real
  Nasdaq quotes fetched server-side (`/api/prices` + `/api/candles`,
  quote timestamp shown in UI; market closed = last close). Crypto
  prices are real Coinbase (BTC/ETH/SOL/XRP/DOGE/USDT) and CoinGecko
  (BNB/USDC/Pi) quotes with source/timestamp. Trading both collections
  is Simulasi / belum aktif: no ownership, custody, or real orders.
  Upstream failure returns stale/empty or "harga referensi belum
  tersedia" instead of invented prices.
- Beranda shows real stock/BTC headlines (CNBC Markets + Cointelegraph
  RSS, server-side). The small round **D1 AI** robot button above the
  bottom nav opens a chat panel: a local smart assistant answering in
  Indonesian from real app data (prices, news, invoice/feature status)
  with quick-question chips. No API key is embedded in client or repo
  and no live-LLM claim is made.
- Terminal 3 privacy session is **backend-only and fail-closed**:
  `GET /api/terminal3/status` reads the key only from the Vercel
  environment variable `T3N_API_KEY` (set by the account owner in
  Vercel, never in code/chat/browser). The verified live session is
  sandbox mode. With any session failure it returns `t3Live: false`
  and the Lainnya card stays **Belum aktif**. `t3Live: true` is claimed
  only after the SDK handshake + authenticate succeed on the server
  (sandbox by default; `T3N_ENV=production` is explicit opt-in).
  The public status route never returns the full DID. After
  authenticate it also takes a read-only credits snapshot via the SDK
  5.45 self-only sealed reads `getBalance()` + `getUsage({limit:1})`,
  but returns only an aggregate verdict
  (`credits: {status: "measured"|"unavailable"|"not-measured",
  consumption: "not-claimed"}`) — never the raw balance or usage feed.
  A snapshot measures credits; it does not prove consumption, which
  would need charge-delta evidence around a real metered operation.
  If the snapshot fails, the authenticated session stays live and
  `credits.status` is honestly `"unavailable"`. Terminal 3 is
  identity/privacy only — it never enables Pi payments.
- PrivCheck supporting demo inside AgentPay (Lainnya card +
  `POST /api/privcheck/analyze`): best-effort PII/secret redaction,
  deterministic document/resume scoring, and a SHA-256 fingerprint
  of the redacted text, adapted from the standalone PrivCheck logic
  after its separate Vercel deployment repeatedly failed at GitHub
  clone. Analysis runs in the AgentPay server function — text is
  **not** sent to Terminal 3, **not** processed in a Terminal 3
  enclave, and never stored or logged; the existing Terminal 3
  session is reported only as aggregate live/mode/credits status.
  Guards: JSON content type, 64 KiB body cap, 8,000-char text cap,
  best-effort 10/minute/IP rate limit. No extra environment
  variable or secret is needed, and Pi payments remain inactive.
- Known limitation: replay nonces live in server memory per warm
  instance. Before real payments: durable nonce store, merchant-signed
  invoices, app-wallet decision, real-merchant test. See `AUDIT.md`
  (AI-assisted self-audit, not an independent audit).

## Layout (this folder is the Vercel root)

- `index.html`, `app.js`, `styles.css`, `privacy.html`, `terms.html`
  — static site served from the folder root, plus
  `validation-key.txt` (full Production key from the Pi portal,
  served at `/validation-key.txt`; domain ownership verified).
- `api/` — Vercel serverless functions (Web-standard fetch handlers):
  `health.js` (`/health` rewrites here), `prices.js`, `candles.js`,
  `auth/verify.js`, `invoice/check.js`, `terminal3/status.js`,
  `privcheck/analyze.js`, shared `_lib.js` + `_terminal3.js` +
  `_privcheck.js`.
- `vercel.json` — security headers (CSP, Referrer-Policy, nosniff,
  Permissions-Policy), `cleanUrls` (`/privacy`, `/terms`), and the
  `/health` rewrite. No build command. The only environment variable
  is `T3N_API_KEY` (Terminal 3, optional/fail-closed; see below).
- `tests/` — `npm test` (24 tests: per-card Belum aktif labels,
  honest-status checks, invoice/auth guards, Vercel config,
  Terminal 3 fail-closed/live-mock checks, PrivCheck
  redaction/caps/rate-limit/no-leak checks).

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

Live verification: `/` shows loading → Pi Login only before auth,
`/health` reports `payments_enabled: false` and
`privcheck: "supporting-demo"`, `/api/terminal3/status`
reports the sandbox session and aggregate credits verdict without
exposing the full DID, raw balance, or usage feed,
`POST /api/privcheck/analyze` redacts/scores dummy text without
storing it or sending it to Terminal 3, and
`/privacy` + `/terms` return 200 with security headers. The deployed
URL is registered in the Pi portal, domain ownership is verified,
and Pi Browser login has succeeded. Payments stay inactive;
app-wallet activation/funding is a separate explicit decision.
