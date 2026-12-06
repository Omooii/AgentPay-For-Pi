# AgentPay Wallet

**AgentPay Wallet** adalah produk wallet multi-aset dan multi-mata uang
(agent memeriksa invoice dan batas belanja sebelum pembayaran). Edisi
saat ini adalah **Edisi Pi** — prototipe **Staging/Testnet** untuk Pi Network:
agent memeriksa invoice merchant dan batas belanja pengguna sebelum
pembayaran Test Pi dibuat, supaya pembayaran yang melebihi batas atau
invoice yang sudah kedaluwarsa/replay bisa diblokir lebih dulu.

> **Status jujur (6 Desember 2026):** pembayaran **belum aktif**
> (`payments_enabled: false`). Yang sudah berjalan adalah login Pi
> (verifikasi token di server) dan validasi invoice. Katalog merchant
> (bayar listrik, pulsa/data, barcode minimarket, top up) adalah
> **simulasi testnet**, bukan pemenuhan layanan asli. Ini hanya
> simulasi dan hiburan; poin/saldo simulasi tidak punya nilai uang dan
> tidak dijamin bisa ditukar menjadi Pi.

## Status live

- `GET https://agentpay-for-pi.pages.dev/health` — **live, 200 OK**:
  `{"ok":true,"network":"testnet","payments_enabled":false}`
- Homepage `https://agentpay-for-pi.pages.dev/` — **live, 200 OK**
  (juga `/privacy` dan `/terms`), tampilan wallet simulasi: saldo
  Test Pi simulasi lokal, swap simulasi, stake simulasi, merchant
  simulasi, dan riwayat lokal. Semua berlabel simulasi/testnet;
  poin tidak dijanjikan bisa ditukar Pi.
- Pi Developers: `frontend_url`, `privacy_policy_url`, dan
  `terms_of_service_url` masih harus diisi manual di Developer
  Portal (helper MCP belum mengizinkan `update_app`):
  frontend `https://agentpay-for-pi.pages.dev`,
  privacy `https://agentpay-for-pi.pages.dev/privacy`,
  terms `https://agentpay-for-pi.pages.dev/terms`.
  Login Pi memakai `sandbox: true` hanya di Pi Sandbox/localhost;
  di frontend ter-deploy sandbox dimatikan sesuai dokumentasi Pi.

## Arsitektur

- `public/` — frontend statis: `index.html` (katalog merchant simulasi
  + form cek invoice), `app.js` (Pi SDK, scope hanya `username`),
  `privacy.html`, `terms.html`, dan `_headers` (CSP dan header
  keamanan untuk Cloudflare Pages).
- `functions/` — Cloudflare Pages Functions:
  - `functions/health.js` — `GET /health`
  - `functions/api/auth/verify.js` — verifikasi access token Pi ke
    `https://api.minepi.com/v2/me` di server; token tidak di-log dan
    tidak disimpan.
  - `functions/api/invoice/check.js` — validasi invoice: merchant,
    jumlah positif (parsing desimal eksak), batas belanja, masa
    berlaku (finite, maks 1 hari), dan nonce anti-replay.
  - `functions/_lib.js` — logika bersama ketiganya.
- `worker/src/index.js` + `wrangler.toml` — alternatif Cloudflare
  Workers dengan logika yang sama.
- `server.py` — server lokal Python (stdlib saja) dengan logika yang
  sama untuk pengembangan di mesin sendiri.

Batasan yang diketahui (belum untuk dana asli):

- Nonce anti-replay disimpan in-memory per isolate (dibatasi 10.000),
  jadi best-effort; produksi wajib KV/Durable Object.
- Invoice belum terikat sesi login dan belum bertanda tangan merchant.
- Belum ada rate limiting pada endpoint API.
- CSP `connect-src` saat ini hanya `'self' https://socialchain.app`.
  Perlu diuji langsung di Pi Browser/Sandbox apakah Pi SDK butuh
  domain tambahan (mis. `*.minepi.com`/`*.pinet.com`) sebelum
  dilonggarkan — jangan dilonggarkan membabi buta.

## Menjalankan lokal

```sh
python3 server.py          # http://127.0.0.1:3000
```

Rute lokal: `/`, `/privacy`, `/terms`, `/health`,
`POST /api/auth/verify`, `POST /api/invoice/check`.

## Tes

```sh
npm test                                   # Node: Pages Functions + Worker
python3 -m unittest discover -s tests      # Python: server.py
```

## Deploy

Lihat `DEPLOY.md` (Cloudflare Pages, gratis) dan `AUDIT-DEPLOY.md`
(audit AI-assisted self-audit, bukan audit independen).

## Lisensi

MIT — lihat `LICENSE`.
