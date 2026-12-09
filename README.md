# AgentPay Wallet — Edisi Pi (Testnet)

**AgentPay Wallet** adalah prototipe wallet multi-aset dengan agent yang
memeriksa invoice merchant dan batas belanja sebelum pembayaran dibuat.
Edisi ini adalah **Edisi Pi — Staging/Testnet** untuk Pi Network.

**Demo live:** https://agentpay-for-pi.pages.dev/

**Video demo:** https://youtube.com/shorts/uzjL_9FPeas
(AgentPay Wallet + Bond Gold, Pi Testnet)

**Demo mid-term Pi Next (Facebook Reel):**
https://facebook.com/reel/4514565745477778/

**Demo mid-term Pi Next (YouTube):**
https://youtube.com/shorts/SmbR5FDCfWc
(kandidat Mainnet; belum ada saldo aktif/pembayaran Pi aktif)

> **Status jujur (9 Desember 2026):** ini prototipe **Testnet**.
> Pembayaran uji **Test Pi** (maks 1 Test Pi) terimplementasi dan
> **fail-closed**: `payments_enabled:false` sampai Tatang sendiri
> memasang secret `PI_API_KEY` (app Testnet) di Cloudflare. Pi
> asli/Mainnet **tidak aktif** dan ditolak server (`network` harus
> persis `Pi Testnet`).
> Saldo, posisi, NFT, dan poin di aplikasi adalah saldo testnet lokal
> di browser — **bukan dana asli**, tidak punya nilai uang, dan tidak
> dijamin bisa ditukar menjadi Pi atau aset apa pun. Harga pasar yang
> ditampilkan adalah harga nyata sebagai referensi. Layanan merchant
> yang disebut (mis. Alipay, ShopeePay, Amazon, listrik, pulsa) adalah
> contoh alur testnet, **bukan integrasi asli dan bukan kemitraan**.
> Jangan kirim aset atau uang asli ke alamat mana pun dari aplikasi ini.

## Fitur

- **Beranda** — dasbor rekening testnet, grid menu (Tambah dana, Kirim,
  Pindai kamera, Kartu, Earn, Futures, DApp, Lainnya), banner testnet,
  dan berita pasar yang diturunkan dari data harga nyata (tanpa berita
  palsu atas nama media).
- **Pasar** — kartu Kripto dengan gauge sentimen dari perubahan BTC/ETH
  nyata, grafik candle mini bergerak, chip kategori
  Kripto/Saham/Perpetual/Prediksi, dan daftar Kripto Populer dengan
  harga, perubahan 24 jam, dan volume nyata. Indeks saham tidak
  ditampilkan karena tidak ada sumber data nyata gratis di sini —
  angkanya tidak dipalsukan.
- **Harga real** — `GET /api/prices`: harga pasar nyata
  USDT/USDC/BTC/ETH/ZEC/BNB/SOL/XRP dari Coinbase Exchange public API
  (tanpa API key), cache 60 detik, fallback berlabel `stale` bila gagal.
  USDC memakai peg $1 sebagai referensi.
- **Candle nyata** — `GET /api/candles?symbol=BTC`: candle per jam nyata
  Coinbase Exchange (48 titik OHLCV) untuk grafik besar dan sparkline.
- **Trading — Swap** — tab Swap/Limit, kartu token dari/ke (termasuk
  USDC), tombol Maks dan flip, tombol Trading; eksekusi terhadap saldo
  testnet lokal dengan harga pasar nyata sebagai referensi.
- **Trading — Futures** — panel terpisah dari Swap: chart candlestick
  nyata, order book contoh dari harga real, long/short, leverage
  1–20x, margin USDT testnet, estimasi likuidasi, posisi dan PnL
  testnet mengikuti harga real. Bukan trading asli.
- **Pay** — chip eSIM/top up seluler/transfer bank/belanja, banner
  belanja dengan Pi testnet, dan katalog merchant testnet (listrik,
  pulsa/data, barcode minimarket, top up) dengan cek invoice dan batas
  belanja oleh agent sebelum pembayaran testnet dibuat.
- **Dompet** — khusus koin: rekening, saldo, dan daftar aset
  kepemilikan testnet dengan harga pasar nyata. Setiap koin bisa
  diklik untuk detail **Terima/Kirim menurut jaringan testnet
  masing-masing** (Test Pi → Pi Testnet, ETH → Ethereum Sepolia,
  BTC → Bitcoin Testnet, USDT/USDC → ERC20 Sepolia / BNB Testnet,
  SOL → Solana Devnet, XRP → XRP Testnet, ZEC → Zcash Testnet,
  BNB → BNB Testnet). Alamat terima adalah alamat testnet contoh;
  kirim dieksekusi lokal testnet dan tercatat di Riwayat.
- **Lainnya** — Earn (stake USDT, Pi/Test Pi, BTC, ETH, Solana/SOL
  testnet; APY contoh testnet USDT 8,00%, Test Pi 12,00%, BTC 3,00%,
  ETH 5,00%, SOL 7,00% — bukan janji hasil uang asli; APY tampil di
  pilihan, hasil stake, dan Riwayat),
  Deposit & withdraw testnet lokal, NFT testnet (mint dan koleksi
  lokal, bukan NFT asli/bernilai), dan Riwayat.
- **Login Pi** — Pi SDK scope `username` + `payments`; access token
  diverifikasi di server ke `https://api.minepi.com/v2/me`, token
  tidak di-log dan tidak disimpan. Sandbox terdeteksi dari ancestor/referrer `sandbox.minepi.com`
  (termasuk saat Sandbox membungkus URL `.pages.dev`), localhost,
  atau `?sandbox=1`; kunjungan langsung `.pages.dev` bukan sandbox.
- **Profil** — drawer profil setelah login menampilkan username dan
  **UID Pi**, tombol Beralih dan Salin UID, menu Kelola / Profil saya /
  Notifikasi / Referral / Favorit Saya / Terakhir digunakan /
  Pengaturan / Dukungan, serta hubungan sosial media X dan Discord
  (username tersimpan lokal; setelah disimpan form hilang dan hanya
  username tampil, belum terhubung resmi).
- **Notifikasi** — menyala untuk semua koin dan berita pasar dari data
  harga nyata hari ini (mis. BTC/ETH naik hari ini). Notifikasi dalam
  aplikasi, bukan push asli.
- **Pengaturan** — Keamanan dan izin, Buku alamat lokal, Notifikasi,
  Preferensi (bahasa dan mata uang tampilan), **Node & rute jaringan**
  (daftar node testnet tiap jaringan dengan status testing contoh
  lokal dan pilihan rute), dan Tentang. Tanpa ikat akun exchange.
- **Alamat deposit hanya testnet** — keterangan ini tampil di panel
  Deposit, Terima koin, dan Kartu/Virtual Account Pi: jangan kirim
  aset asli.
- **Asisten AI pemandu** — tombol menonjol + tombol melayang membuka
  panel chat pemandu **lokal berbasis aturan** (`public/assistant.js`)
  dalam bahasa Indonesia sederhana untuk pemula: menjelaskan
  Beranda/Pasar/Trading (Swap–Futures)/Pay/Dompet/Earn/Deposit/NFT,
  cara login Pi, saldo testnet, dan harga koin dari data harga yang
  sudah dimuat aplikasi, lengkap dengan pertanyaan cepat dan tombol
  buka menu terkait. **Bukan AI eksternal/live**: tanpa API key, tanpa
  biaya, pertanyaan tidak dikirim ke server mana pun, dan selalu
  mengingatkan testnet bukan uang asli — jangan kirim aset asli.
- Bahasa antarmuka: Indonesia (default), English, 中文, 日本語.

## Status live

- Homepage: https://agentpay-for-pi.pages.dev/ — live
- `GET /health` → `{"ok":true,"network":"testnet","payment_network":"Pi Testnet","payments_enabled":false,"max_test_pi_amount":"1","kv_bound":false,"fail_closed":true}` (tanpa secret/KV)
- `GET /api/prices` dan `GET /api/candles?symbol=BTC` — harga/candle nyata
- `/privacy` dan `/terms` — live
- Belum terdaftar di Pi Directory; akses lewat URL langsung.

## Arsitektur

- `public/` — frontend statis: `index.html`, `app.js`, `assistant.js`
  (Asisten AI pemandu lokal rule-based), `i18n.js`,
  `styles.css`, `privacy.html`, `terms.html`, `_headers` (CSP dan
  header keamanan Cloudflare Pages), `validation-key.txt` (verifikasi
  domain Pi Developers).
- `functions/` — Cloudflare Pages Functions:
  - `functions/health.js` — `GET /health`
  - `functions/api/auth/verify.js` — verifikasi token Pi di server
  - `functions/api/payments/approve.js` + `complete.js` — approve/complete
    Test Pi via Pi Platform API (server key dari env, Testnet-only guard)
  - `functions/api/invoice/check.js` — validasi invoice terikat sesi Pi: merchant,
    jumlah positif (parsing desimal eksak), batas belanja, masa
    berlaku, nonce anti-replay
  - `functions/api/prices.js` — harga pasar nyata (Coinbase, server-side)
  - `functions/api/candles.js` — candle nyata (Coinbase, server-side)
  - `functions/_lib.js` — logika bersama
- `worker/src/index.js` + `wrangler.toml` — alternatif Cloudflare
  Workers dengan logika yang sama.
- `server.py` — server lokal Python (stdlib saja) dengan logika yang sama.

Batasan yang diketahui (belum untuk dana asli):

- Pembayaran Test Pi fail-closed sampai Tatang memasang secret
  `PI_API_KEY` Testnet sendiri di Cloudflare; jangan kirim key lewat chat.
- Invoice terikat sesi Pi terverifikasi (scope `payments`) + batas
  server 1 Test Pi. Record invoice/replay di Cloudflare KV bila binding
  `AGENTPAY_KV` dipasang Tatang; tanpa binding fallback in-memory per
  isolate (`kv_bound:false` di `/health`). KV get/put tidak atomik;
  Durable Object diperlukan untuk compare-and-swap ketat. Invoice
  belum bertanda tangan merchant.
- Rate limiting best-effort per isolate pada auth/invoice/payments.
- `server.py` hanya dev lokal (127.0.0.1), bukan server pembayaran.
- Saldo wallet testnet tetap lokal di browser (localStorage), tanpa
  secret/seed; tidak dipindah ke server.
- Saldo/posisi/NFT testnet tersimpan lokal di browser (localStorage).

## Menjalankan lokal

```sh
python3 server.py          # http://127.0.0.1:3000
```

Rute lokal: `/`, `/privacy`, `/terms`, `/health`, `/api/prices`,
`/api/candles?symbol=BTC`, `POST /api/auth/verify`,
`POST /api/invoice/check`.

## Tes

```sh
npm test                                   # Node: Pages Functions + Worker
python3 -m unittest discover -s tests      # Python: server.py
```

## Deploy

Lihat `DEPLOY.md` (Cloudflare Pages) dan `AUDIT-DEPLOY.md`
(audit AI-assisted self-audit, bukan audit independen).

## Disclaimer

Prototipe Staging/Testnet untuk pembelajaran dan hackathon. Bukan
produk keuangan, bukan nasihat investasi, dan tidak terafiliasi
dengan Pi Network, Coinbase, atau merchant yang disebut sebagai
contoh. Semua saldo testnet tidak bernilai dan tidak dapat ditukar.

## Lisensi

MIT — lihat `LICENSE`.
