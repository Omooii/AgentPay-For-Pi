# Deploy AgentPay for Pi ke Cloudflare Workers (gratis)

Status: **paket siap, BELUM ter-deploy.** Tidak ada akun Cloudflare yang
dibuat, tidak ada kredensial yang diminta/diisi, dan tidak ada URL publik
yang aktif saat dokumen ini ditulis. App tetap Staging/Testnet, pembayaran
belum aktif (`payments_enabled: false`).

Isi paket:

- `worker/src/index.js` — Cloudflare Worker, port setia dari `server.py`
  (health, verifikasi token Pi ke `api.minepi.com/v2/me`, cek invoice).
- `wrangler.toml` — nama `agentpay-for-pi`, aset statis dari `public/`
  lewat binding `ASSETS` dengan `run_worker_first = true` agar header keamanan berlaku juga untuk aset statis. Tanpa secrets.
- `worker/test/worker.test.js` — tes lokal `node --test` dengan mock
  binding ASSETS dan mock fetch `/me` (13/13 lolos setelah audit deploy 6 Des 2026; lihat AUDIT-DEPLOY.md).

Catatan jujur: nonce anti-replay disimpan in-memory per isolate Worker,
jadi tidak persisten antar-request/isolate. Untuk staging ini cukup;
produksi wajib pindah ke KV atau Durable Object sebelum pembayaran nyata.

## Langkah deploy (butuh persetujuan Tatang di tiap langkah bertanda ⭐)

1. ⭐ Tatang membuat akun Cloudflare gratis sendiri di
   <https://dash.cloudflare.com/sign-up> (email + password milik Tatang;
   jangan kirim password ke chat). Paket Workers Free tidak perlu kartu
   kredit; kuota harian habis = layanan berhenti sementara, bukan tagihan.
   Tetap periksa syarat paket gratis saat mendaftar.
2. Di komputer yang menjalankan deploy, pasang Wrangler bila belum ada:
   `npm install -g wrangler` (atau pakai `npx wrangler ...`).
3. ⭐ Login Wrangler ke akun Tatang: `wrangler login`
   (membuka browser untuk otorisasi; Tatang yang menyetujui).
4. Dari folder ini (`~/workspace/hackathons/pi-next`), jalankan tes dulu:
   `node --test worker/test/worker.test.js`
5. ⭐ Deploy: `wrangler deploy`
6. URL hasil berbentuk:
   `https://agentpay-for-pi.<nama-subdomain-akun>.workers.dev`
   dengan halaman turunan:
   - `https://agentpay-for-pi.<nama-subdomain-akun>.workers.dev/privacy`
   - `https://agentpay-for-pi.<nama-subdomain-akun>.workers.dev/terms`
   - `https://agentpay-for-pi.<nama-subdomain-akun>.workers.dev/health`
7. Verifikasi setelah deploy: buka `/health` (harus
   `{"ok":true,"network":"testnet","payments_enabled":false}`), lalu tes
   login dari Pi Sandbox.

## Setelah URL publik aktif (butuh persetujuan Tatang ⭐)

Isi di Pi Developers untuk app AgentPay for Pi (Staging):

- Frontend URL: URL workers.dev di atas.
- Privacy Policy URL: URL `/privacy`.
- Terms of Service URL: URL `/terms`.

Jangan aktifkan wallet app / API key pembayaran / app Mainnet tanpa
keputusan terpisah dari Tatang. Pi Next mungkin mewajibkan app Mainnet
terpisah untuk submission — itu keputusan lain, bukan bagian paket ini.
