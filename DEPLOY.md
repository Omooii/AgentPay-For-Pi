# Deploy AgentPay Wallet (Edisi Pi) ke Cloudflare Pages (gratis)

Status (6 Desember 2026): **live** — homepage, `/health`,
`/privacy`, dan `/terms` di `https://agentpay-for-pi.pages.dev`
semua 200 OK, `payments_enabled: false`, Build output directory
`public` (huruf kecil). Langkah tersisa di Pi Developers (manual,
helper MCP belum mengizinkan `update_app`): isi frontend URL
`https://agentpay-for-pi.pages.dev`, privacy
`https://agentpay-for-pi.pages.dev/privacy`, terms
`https://agentpay-for-pi.pages.dev/terms`, lalu verifikasi
kepemilikan URL bila diminta portal.
App tetap Staging/Testnet, pembayaran belum aktif. Jalur utama yang
dipakai: **Cloudflare Pages** dari repo GitHub `Omooii/AgentPay-For-Pi`,
project `agentpay-for-pi`, URL hasil `https://agentpay-for-pi.pages.dev`.

Isi paket:

- `public/` — frontend statis (index, app.js, styles, privacy, terms)
  plus `public/_headers` berisi CSP (frame-ancestors pinet/minepi,
  object-src 'none'), Referrer-Policy, dan X-Content-Type-Options.
  Rute bersih Pages: `/` → index.html, `/privacy` → privacy.html,
  `/terms` → terms.html.
- `functions/` — Pages Functions setara Worker hasil audit:
  `functions/health.js` (GET /health),
  `functions/api/auth/verify.js` (verifikasi token Pi ke
  `api.minepi.com/v2/me`, token tidak di-log),
  `functions/api/invoice/check.js` (cek invoice), logika bersama di
  `functions/_lib.js`.
- `tests/pages-functions.test.js` — tes lokal `node --test` dengan mock
  fetch `/me` (8/8 lolos; bersama tes Worker 13/13 dan Python 4/4).
- `worker/src/index.js` + `wrangler.toml` — alternatif Cloudflare
  Workers bila suatu saat pindah jalur (lihat bagian bawah).

Catatan jujur: nonce anti-replay disimpan in-memory per isolate, jadi
tidak persisten antar-request/isolate. Untuk staging ini cukup;
produksi wajib pindah ke KV atau Durable Object sebelum pembayaran nyata.

## Langkah deploy Pages (yang sedang dipakai Tatang)

1. Di Cloudflare Dashboard: Workers & Pages → Create → Pages →
   Connect to Git → pilih repo `Omooii/AgentPay-For-Pi`.
2. Project name: `agentpay-for-pi` (URL `agentpay-for-pi.pages.dev`).
3. Production branch: `main`.
4. Build settings:
   - Framework preset: **None**
   - Build command: **kosong**
   - Build output directory: **`public`**
5. ⭐ Save and Deploy (Tatang yang menekan, di akun Cloudflare miliknya;
   paket Pages Free tidak perlu kartu kredit, kuota habis = berhenti
   sementara, bukan tagihan — tetap periksa syarat paket gratis).
6. Verifikasi setelah deploy:
   - `https://agentpay-for-pi.pages.dev/health` harus
     `{"ok":true,"network":"testnet","payments_enabled":false}`
   - `/privacy` dan `/terms` terbuka.
   - Tes login dari Pi Sandbox.

## Setelah URL publik aktif (butuh persetujuan Tatang ⭐)

Isi di Pi Developers untuk app AgentPay for Pi (nama terdaftar di Pi Developers, Staging):

- Frontend URL: `https://agentpay-for-pi.pages.dev`
- Privacy Policy URL: `https://agentpay-for-pi.pages.dev/privacy`
- Terms of Service URL: `https://agentpay-for-pi.pages.dev/terms`

Jangan aktifkan wallet app / API key pembayaran / app Mainnet tanpa
keputusan terpisah dari Tatang. Pi Next mungkin mewajibkan app Mainnet
terpisah untuk submission — itu keputusan lain, bukan bagian paket ini.

## Alternatif: Cloudflare Workers

`wrangler.toml` + `worker/src/index.js` tetap disertakan. Deploy via
`wrangler login` lalu `wrangler deploy` dari folder ini menghasilkan URL
`https://agentpay-for-pi.<nama-subdomain-akun>.workers.dev` dengan rute
yang sama. Pilih satu jalur saja agar URL yang didaftarkan ke Pi
Developers tidak membingungkan.

## Catatan CSP

`connect-src` saat ini hanya `'self' https://socialchain.app`. Uji
langsung di Pi Browser/Sandbox apakah Pi SDK membutuhkan domain
tambahan (mis. `*.minepi.com`/`*.pinet.com`) sebelum melonggarkannya;
jangan longgarkan membabi buta.


## Pembayaran Test Pi (Testnet) — langkah manual Tatang (9 Des 2026)

Kode sudah fail-closed: tanpa secret, `/health` menampilkan
`payments_enabled:false, fail_closed:true` dan endpoint pembayaran
menjawab 503 tanpa memanggil Pi. **Jangan kirim API key lewat chat.**

1. Di Pi Developer Portal (Pi Browser), buka app **Testnet** AgentPay,
   pastikan App Network = Pi Testnet, app wallet Testnet terhubung,
   lalu generate/copy **Server API Key** app Testnet itu.
2. Cloudflare Dashboard → Workers & Pages → `agentpay-for-pi` →
   Settings → Variables and Secrets → Add → type **Secret**,
   name `PI_API_KEY`, value = key Testnet dari langkah 1, environment
   **Production**. Save, lalu redeploy (Deployments → Retry/Redeploy
   deployment terakhir, atau push commit baru).
3. (Disarankan) KV: Settings → Functions → KV namespace bindings →
   Add binding → Variable name `AGENTPAY_KV` → buat/pilih namespace
   (mis. `agentpay-for-pi-testnet`) → Save → redeploy. Tanpa ini
   replay store fallback in-memory per isolate.
4. Verifikasi: `GET /health` harus `payments_enabled:true`,
   `payment_network:"Pi Testnet"`, `kv_bound:true` (bila langkah 3).
5. Uji kecil di Pi Browser/Sandbox: Login Pi (setujui scope
   `payments`) → Pay → jumlah 0.1 Test Pi → Periksa invoice →
   Bayar Test Pi → selesaikan di wallet Testnet. Jangan pakai Pi asli.
6. Jangan pasang key app Mainnet di project ini; server menolak
   pembayaran `Pi Network` dan flag network Mainnet.
