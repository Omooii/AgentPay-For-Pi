# Audit paket deploy AgentPay for Pi — 6 Desember 2026

Ini **audit AI-assisted self-audit** oleh agent pembangunnya sendiri,
**BUKAN audit independen** pihak ketiga. Cakupan: `worker/src/index.js`,
`wrangler.toml`, `DEPLOY.md`, `public/*`, dibandingkan baris demi baris
dengan `server.py`, sebelum push GitHub publik dan deploy Cloudflare
Workers. Tidak ada deploy/akun/repo/push yang dilakukan dalam audit ini.

> **Pembaruan status (6 Desember 2026, setelah audit):** paket sudah
> ter-push ke GitHub dan API ter-deploy di Cloudflare Pages —
> `https://agentpay-for-pi.pages.dev/health` live 200 OK,
> `payments_enabled: false`. Homepage masih 404 pada cek terakhir
> karena Build output directory belum `public`. Perbaikan teknis
> lanjutan (README, package.json, LICENSE, tautan footer
> privacy/terms, sinkronisasi validasi `server.py`) diterapkan
> setelah audit ini; pembayaran tetap belum aktif.

## Hasil tes persis

- `node --test worker/test/worker.test.js` — **13 pass, 0 fail**
  (8 tes awal + 5 tes regresi audit).
- `python3 -m unittest discover -s tests` — **4 tests, OK**.
- `node --check` worker dan `public/app.js` — lolos.
- Pemindaian pola secret (api key/password/private key/seed/token) di
  seluruh folder: tidak ada kredensial; hanya kata-kata di Privacy/Terms
  dan DEPLOY.md.

## Temuan dan perbaikan

### Sedang (diperbaiki)
1. **Expiry Infinity lolos.** `JSON.parse` mengubah `1e999` menjadi
   `Infinity`, dan pemeriksaan lama `expiresAt <= now` bernilai false
   untuk Infinity, jadi invoice tidak pernah kedaluwarsa. Sekarang wajib
   finite dan maksimal 1 hari ke depan.
2. **Aset statis bisa bypass header keamanan.** Tanpa
   `run_worker_first`, Cloudflare melayani file yang cocok di `public/`
   (mis. `/app.js`, `/index.html`) langsung tanpa CSP/header dari Worker.
   `wrangler.toml` kini `run_worker_first = true`.
3. **Parsing amount tidak setia Decimal.** `Number()` menerima hex
   (`"0x10"`), array (`[5]`), dan perbandingan float bisa menyembunyikan
   amount sedikit di atas limit. Sekarang hanya angka JSON/string desimal
   polos, dibandingkan eksak per digit (setara `Decimal` di server.py).

### Rendah (diperbaiki)
4. Merchant/nonce/access_token non-string diterima lewat `String(...)`
   (objek menjadi `"[object Object]"` dan dikirim ke Pi). Sekarang wajib
   string.
5. Fetch verifikasi token ke `api.minepi.com/v2/me` tanpa timeout
   (server.py 15 detik). Sekarang `AbortSignal.timeout(15000)`.
6. Set nonce in-memory tanpa batas (pertumbuhan memori oleh nonce unik).
   Sekarang dibatasi 10.000, eviksi tertua.
7. Batas body 16 KB dihitung per karakter UTF-16, bukan byte. Sekarang
   dihitung byte UTF-8. (Body tetap dibaca penuh dulu; batas platform
   Cloudflare berlaku.)
8. Method selain GET/HEAD/POST kini 405; GET `/api/*` 404 eksplisit.
9. Cookie/Authorization tidak lagi diteruskan ke binding ASSETS.
10. CSP ditambah `object-src 'none'`.
11. `public/app.js`: handler cek invoice kini menangani kegagalan fetch
    dan `reason` kosong.
12. `.gitignore` dibuat: `node_modules/`, `.wrangler/`, `.dev.vars*`,
    `__pycache__/`, dan `.pi-onboard.json`. Isi `.pi-onboard.json` hanya
    app_id/slug/nama/network — bukan kredensial — tetapi state internal,
    jadi tidak ikut repo publik.

## Terverifikasi bersih

- Token Pi hanya dikirim sebagai Bearer ke `https://api.minepi.com/v2/me`,
  tidak di-log, tidak disimpan, tidak dikirim ke pihak lain. Respons
  hanya uid/username. Scope login hanya `username`, `sandbox: true`.
- Tidak ada secret/API key/kredensial di file yang akan ter-push.
  `PLAN.md` memuat app ID dan username Pi (bukan kredensial) — sadari
  itu ikut publik bila file ini di-push; hapus dari commit bila tidak mau.
- XSS: semua output dinamis di `app.js` memakai `textContent`; merchant
  yang dipantulkan ada di JSON `application/json` + `nosniff`.
- Path traversal: rute statis hanya rewrite tetap `/`, `/privacy`,
  `/terms`; sisanya diteruskan ke binding ASSETS (URL dinormalisasi
  runtime, tidak ada akses filesystem).
- Klaim jujur: badge Staging/Test Pi, katalog berlabel simulasi,
  "pembayaran belum diaktifkan", `payments_enabled: false`, Privacy dan
  Terms menyatakan prototipe testnet, tidak ada janji konversi
  poin/Credits ke Pi. Disclaimer simulasi ada di halaman utama.
- `wrangler.toml` benar untuk Workers Static Assets (name, main,
  compatibility_date, assets directory + binding ASSETS). Langkah
  DEPLOY.md akurat; jumlah tes diperbarui 13/13.

## Sisa risiko (jujur, belum teratasi)

- **Replay nonce hanya best-effort**: in-memory per isolate, hilang saat
  isolate didaur ulang dan tidak dibagi antar-isolate; eviksi 10.000 juga
  membuka replay nonce lama. Cukup untuk staging tanpa pembayaran;
  produksi wajib KV/Durable Object atomik sebelum pembayaran nyata.
- **Tidak ada rate limiting** pada `/api/auth/verify` dan
  `/api/invoice/check` (kuota gratis Cloudflare adalah rem kasarnya).
  Pertimbangkan aturan rate-limit Cloudflare sebelum trafik publik besar.
- Invoice belum ditandatangani merchant; pemeriksaan ini hanya validasi
  bentuk/batas, bukan bukti merchant/jumlah asli. Pembayaran belum aktif,
  jadi belum ada dana yang bisa hilang dari celah ini.
- Audit ini self-audit AI-assisted, bukan audit independen; perilaku
  nyata Cloudflare/Pi Sandbox baru terbukti setelah deploy dan tes login
  dari Pi Browser.
