"use strict";

// AgentPay Wallet — Pi Mainnet candidate.
// First run: brief loading -> single Pi Login screen only.
// After server-verified login, the inside UI matches the approved Testnet
// AgentPay Wallet structure (Beranda/Pasar/Trading/Pay/Dompet + Lainnya),
// Mainnet-honest: every feature/balance/money card is labelled
// "Belum aktif / Simulasi", money actions are disabled, no balance is
// shown, and no Pi payment is created in this build.

const loadingEl = document.querySelector("#loading");
const loginScreen = document.querySelector("#login-screen");
const homeScreen = document.querySelector("#home-screen");
const loginButton = document.querySelector("#login");
const authStatus = document.querySelector("#auth-status");
const checkStatus = document.querySelector("#check-status");
const priceStatus = document.querySelector("#price-status");

// ---------- Language ID/EN (persisted, honest labels both languages) ----------
const I18N_EN = {
"Bayar dengan Pi, diperiksa agent dulu.":"Pay with Pi, checked by the agent first.",
"Pi Mainnet Candidate · Pembayaran belum aktif":"Pi Mainnet Candidate · Payments not active yet",
"Login dengan Pi":"Login with Pi",
"Buka di Pi Browser, lalu tekan Login.":"Open in Pi Browser, then tap Login.",
"Agent tidak pernah meminta passphrase, private key, atau seed phrase.":"The agent never asks for your passphrase, private key, or seed phrase.",
"Tidak ada saldo ditampilkan dan tidak ada dana bergerak pada tahap ini.":"No balance is shown and no funds move at this stage.",
"Pengguna Pi":"Pi User","Notifikasi":"Notifications","Tandai dibaca":"Mark read",
"Notifikasi dalam aplikasi · Belum aktif":"In-app notifications · Not active yet",
"Memuat notifikasi dari data nyata…":"Loading notifications from real data…",
"Notifikasi dalam aplikasi dari harga & berita nyata — bukan push notification. Pembayaran Pi belum aktif.":"In-app notifications from real prices & news — not push notifications. Pi payments are not active yet.",
"AgentPay Wallet · Pi Mainnet Candidate · Pembayaran belum aktif":"AgentPay Wallet · Pi Mainnet Candidate · Payments not active yet",
"Belum aktif":"Not active yet","Rekening AgentPay":"AgentPay Account","Halo,":"Hello,",
"Saldo Pi tidak ditampilkan":"Pi balance not shown",
"Pembayaran Mainnet belum aktif. Tidak ada saldo, posisi, poin,":"Mainnet payments are not active yet. No balance, positions, points,",
"atau merchant asli yang ditampilkan pada tahap kandidat ini.":"or real merchants are shown at this candidate stage.",
"Tambah dana":"Add funds","Kirim":"Send","Pindai":"Scan","Kartu":"Card","Lainnya":"More",
"Agent penjaga pembayaran":"Payment guard agent",
"Merchant, jumlah, batas belanja, kedaluwarsa, dan replay diperiksa":"Merchant, amount, spending limit, expiry, and replay are checked",
"sebelum pembayaran Pi dibuat.":"before a Pi payment is created.","Cek":"Check","invoice":"invoice",
"Harga referensi · Belum aktif":"Reference prices · Not active yet","Pergerakan pasar nyata":"Real market movement",
"Memuat harga pasar nyata…":"Loading real market prices…",
"Harga pasar nyata hanya referensi. Bukan saldo atau aset milikmu.":"Real market prices are reference only. Not your balance or assets.",
"Keamanan · Belum aktif":"Security · Not active yet","🛡️ Keamanan & peringatan risiko":"🛡️ Security & risk warnings",
"Jangan pernah":"Never","bagikan seed phrase, passphrase, private key, atau kode OTP — ke siapa pun, termasuk yang mengaku admin.":"share your seed phrase, passphrase, private key, or OTP code — with anyone, including claimed admins.",
"Verifikasi merchant & invoice sebelum bayar; waspada link/connect wallet palsu dan janji profit pasti.":"Verify merchant & invoice before paying; beware fake links/wallet connects and guaranteed-profit promises.",
"Likuiditas tipis = harga mudah dimainkan, slippage besar, rawan honeypot/rug.":"Thin liquidity = prices easily manipulated, large slippage, honeypot/rug risk.",
"Privasi Terminal 3":"Terminal 3 Privacy","Berita nyata · Belum aktif":"Real news · Not active yet",
"Berita saham & BTC":"Stock & BTC news","Memuat berita…":"Loading news…",
"Sumber: CNBC Markets (saham) dan Cointelegraph (BTC).":"Sources: CNBC Markets (stocks) and Cointelegraph (BTC).",
"Simulasi / Belum aktif":"Simulation / Not active yet","Simulasi / belum aktif":"Simulation / not active yet",
"Pasar, aset & produk":"Market, assets & products",
"Harga pasar nyata sebagai referensi. Produk di bawah ini":"Real market prices as reference. Products below are",
"untuk Mainnet.":"for Mainnet.","Saham AS":"US Stocks","Lintas Swap":"Cross Swap","Dari koin":"From coin","Ke koin":"To coin","Chain asal":"Source chain","Chain tujuan":"Destination chain","Kurs (harga nyata)":"Rate (real prices)","Biaya jaringan":"Network fee",
"Saham AS Populer":"Popular US Stocks","Tutup":"Close","Detail saham":"Stock detail",
"Saldo tidak ditampilkan.":"Balance not shown.","Bursa / status":"Exchange / status","Terima":"Receive",
"Beranda":"Home","Pasar":"Market","Dompet":"Wallet",
"Dari":"From","Jumlah":"Amount","Ke":"To",
"Pay — Periksa invoice":"Pay — Check invoice","Periksa invoice":"Check invoice",
"Merchant (contoh simulasi)":"Merchant (simulation example)","Jumlah (Pi)":"Amount (Pi)",
"Batas belanja saya (Pi)":"My spending limit (Pi)",
"Pemeriksaan saja — pembayaran tidak dibuat.":"Check only — no payment is created.",
"Cara kerja":"How it works","Riwayat":"History","Belum ada transaksi":"No transactions yet",
"Deposit & withdraw":"Deposit & withdraw","Info & kontak":"Info & contact",
"Pertanyaan umum":"Common questions","← Semua paket":"← All packages",
"D1 AI — asisten panduan AgentPay. Saya menjawab":"D1 AI — AgentPay guide assistant. I answer",
"dari data nyata aplikasi ini (harga saham/crypto, berita, fitur).":"from this app's real data (stock/crypto prices, news, features).",
"Pembayaran Pi masih belum aktif.":"Pi payments are still not active yet.",
"Harga BTC?":"BTC price?","Saham NVDA?":"NVDA stock?","Berita terbaru":"Latest news",
"Cek invoice":"Check invoice","Pembayaran aktif?":"Payments active?","Long TP 50rb?":"Long TP 50k?",
"Risiko likuidasi":"Liquidation risk","Keamanan":"Security","Agent tidak pernah meminta passphrase, private key, atau":"The agent never asks for your passphrase, private key, or",
"seed phrase. Tidak ada saldo ditampilkan dan tidak ada":"seed phrase. No balance is shown and no",
"dana bergerak pada tahap ini.":"funds move at this stage.",
"Ke Pay":"To Pay","Ke Pasar":"To Market","Ke Beranda":"To Home",
"Beli":"Buy","Jual":"Sell","Jenis order":"Order type","Pasar":"Market",
"Alokasikan (USD) — simulasi":"Allocate (USD) — simulation","Nilai (Rp)":"Value (Rp)",
"Tersedia":"Available","Saldo tidak ditampilkan":"Balance not shown",
"Estimasi menerima":"Estimated receive","Biaya layanan":"Service fee","Rute":"Route",
"Order Terbuka":"Open Orders","Kepemilikan":"Holdings","Strategi":"Strategy",
"Kapitalisasi Pasar":"Market Cap","Volume":"Volume","Bursa":"Exchange",
"Buka":"Open","Tutup":"Close","Leverage (simulasi)":"Leverage (simulation)",
"Harga (USD) — referensi":"Price (USD) — reference","Jumlah (USD) — simulasi":"Amount (USD) — simulation",
"Garis":"Line","Saldo":"Balance","Posisi (0)":"Positions (0)","Order terbuka (0)":"Open orders (0)","Aset":"Assets"
};
let appLang = "id";
try { appLang = localStorage.getItem("agentpay-lang") === "en" ? "en" : "id"; } catch (e) {}
const i18nOriginals = new WeakMap();
function applyLang(lang) {
  appLang = lang === "en" ? "en" : "id";
  try { localStorage.setItem("agentpay-lang", appLang); } catch (e) {}
  document.documentElement.lang = appLang;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    if (!i18nOriginals.has(node)) i18nOriginals.set(node, node.nodeValue);
    const orig = i18nOriginals.get(node);
    const key = orig.trim();
    node.nodeValue = appLang === "en" && I18N_EN[key]
      ? orig.replace(key, I18N_EN[key]) : orig;
  }
  document.querySelectorAll("[data-lang-toggle]").forEach((b) => {
    b.textContent = appLang === "en" ? "EN" : "ID";
    b.setAttribute("aria-label", appLang === "en" ? "Language: English. Switch to Indonesian" : "Bahasa: Indonesia. Ganti ke English");
  });
  const search = document.querySelector("#asset-search");
  if (search) search.placeholder = appLang === "en" ? "Search stocks / crypto (NVDA, BTC…)" : "Cari saham / crypto (NVDA, BTC…)";
  const d1Input = document.querySelector("#d1ai-input");
  if (d1Input) d1Input.placeholder = appLang === "en" ? "Ask D1 AI… e.g. ETH price" : "Tanya D1 AI… mis. harga ETH";
}
document.querySelectorAll("[data-lang-toggle]").forEach((b) =>
  b.addEventListener("click", () => applyLang(appLang === "en" ? "id" : "en")));
applyLang(appLang);

const inSandbox =
  location.hostname === "localhost" ||
  location.hostname === "127.0.0.1" ||
  location.hostname.endsWith(".minepi.com");

function onIncompletePaymentFound(payment) {
  const id = payment && payment.identifier ? String(payment.identifier) : "";
  authStatus.textContent =
    "Pembayaran belum selesai ditemukan" + (id ? " (" + id + ")" : "") +
    ". Jangan membayar ulang.";
}

if (window.Pi) {
  window.Pi.init({ version: "2.0", sandbox: inSandbox });
}

function withTimeout(promise, ms, message) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms)),
  ]);
}

// ---------- Inside navigation (same structure as Testnet) ----------
const TABS = ["beranda", "pasar", "trading", "pay", "dompet", "lainnya"];
function showTab(name) {
  for (const panel of TABS) {
    document.querySelector('[data-panel="' + panel + '"]').hidden = panel !== name;
  }
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === name);
  });
  window.scrollTo({ top: 0 });
}
function showTrading(mode) {
  document.querySelector("#trading-swap-panel").hidden = mode !== "swap";
  document.querySelector("#trading-futures-panel").hidden = mode !== "futures";
  document.querySelectorAll("[data-trading-tab]").forEach((btn) => {
    const active = btn.dataset.tradingTab === mode;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  if (mode === "futures") { updateFutures();
    chartSlots["fut-chart"].key = futKey(); renderChart("fut-chart"); }
}
// Lainnya packages are separated: menu grid first, one panel at a time,
// so Terminal 3 / PrivCheck open directly without long scrolling.
const LAINNYA_PACKAGES = ["earn", "deposit", "nft", "riwayat",
  "terminal3", "privcheck", "kontak", "faq"];
function showLainnya(mode) {
  const open = LAINNYA_PACKAGES.includes(mode) ? mode : null;
  document.querySelector("#lainnya-menu").hidden = open !== null;
  document.querySelector("#lainnya-back").hidden = open === null;
  document.querySelectorAll("[data-lainnya-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.lainnyaPanel !== open;
  });
}
document.querySelectorAll("[data-tab]").forEach((btn) => {
  btn.addEventListener("click", () => showTab(btn.dataset.tab));
});
document.querySelectorAll("[data-goto]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.dataset.tradingMode) showTrading(btn.dataset.tradingMode);
    if (btn.dataset.goto === "lainnya") showLainnya(btn.dataset.lainnyaMode || null);
    showTab(btn.dataset.goto);
  });
});
document.querySelectorAll("[data-trading-tab]").forEach((btn) => {
  btn.addEventListener("click", () => showTrading(btn.dataset.tradingTab));
});
document.querySelectorAll("[data-lainnya-open]").forEach((btn) => {
  btn.addEventListener("click", () => {
    showLainnya(btn.dataset.lainnyaOpen);
    window.scrollTo({ top: 0 });
  });
});
document.querySelector("#lainnya-back").addEventListener("click", () => {
  showLainnya(null);
  window.scrollTo({ top: 0 });
});
const d1aiFab = document.querySelector("#d1ai-fab");
const d1aiPanel = document.querySelector("#d1ai-panel");
function setD1ai(open) {
  if (!d1aiFab || !d1aiPanel) return;
  d1aiPanel.hidden = !open;
  d1aiFab.setAttribute("aria-expanded", String(open));
}
if (d1aiFab) d1aiFab.addEventListener("click", () => setD1ai(d1aiPanel.hidden));
const d1aiClose = document.querySelector("#d1ai-close");
if (d1aiClose) d1aiClose.addEventListener("click", () => setD1ai(false));
if (d1aiPanel) d1aiPanel.querySelectorAll("[data-goto]").forEach((btn) =>
  btn.addEventListener("click", () => setD1ai(false)));

// ---------- D1 AI chat (local smart assistant, no API key) ----------
// Answers conversationally in Indonesian from real app data only: live
// stock/crypto prices, loaded news headlines, and honest feature status.
// No key is embedded; no live-LLM claim is made.
let newsItems = [];
let d1aiGreeted = false;
function d1aiAddMsg(text, who) {
  const box = document.querySelector("#d1ai-messages");
  if (!box) return null;
  const el = document.createElement("div");
  el.className = "d1ai-msg " + who;
  el.textContent = text;
  box.appendChild(el);
  box.scrollTop = box.scrollHeight;
  return el;
}
function d1aiPriceLine(coin) {
  const p = prices[coin.key];
  const kind = STOCKS.includes(coin) ? "saham asli AS" : "crypto";
  if (!p) return coin.sym + " (" + coin.name + ", " + kind + "): harga referensi " +
    "belum tersedia saat ini. Coba lagi sebentar, atau lihat di menu Pasar.";
  const src = STOCKS.includes(coin) ? "Nasdaq"
    : (p.source === "coingecko" ? "CoinGecko" : "Coinbase");
  const when = p.asOf && !STOCKS.includes(coin)
    ? " per " + new Date(p.asOf).toLocaleString("id-ID",
        { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }) + " WIB"
    : (p.asOf ? " (quote " + p.asOf + ")" : "");
  return coin.sym + " (" + coin.name + ", " + kind + ") sekarang " + fmtUsd(p.usd) +
    ", " + (p.change24h >= 0 ? "naik +" : "turun ") + p.change24h.toFixed(2) +
    "% dalam 24 jam. Sumber " + src + when +
    ". Ini harga referensi nyata — trading masih Simulasi / belum aktif.";
}
function d1aiFindCoins(text) {
  const t = " " + text.toLowerCase().replace(/[^a-z0-9 ]/g, " ") + " ";
  return COINS.filter((c) =>
    t.includes(" " + c.sym.toLowerCase() + " ") ||
    t.includes(" " + c.name.toLowerCase() + " ") ||
    (c.key === "pi" && /\bpi network\b/.test(t)) ||
    (c.key === "googl" && /\bgoogle\b/.test(t)) ||
    (c.key === "meta" && /\bfacebook\b/.test(t)));
}

function d1aiParseAmount(t) {
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*(rb|ribu|jt|juta|k)\b/);
  if (!m) return null;
  const n = parseFloat(m[1].replace(",", "."));
  const mult = /jt|juta/.test(m[2]) ? 1000000 : 1000;
  return Math.round(n * mult);
}
function fmtRp(v) { return "Rp" + v.toLocaleString("id-ID"); }
function d1aiTradingReply(t, coins) {
  const coin = coins[0] || COINS.find((c) => c.key === "btc");
  const p = prices[coin.key];
  const tpM = t.match(/(?:take profit|tp|profit|untung)\s*(\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta|k)\b)/);
  const tp = tpM ? d1aiParseAmount(tpM[1]) : (/modal|margin/.test(t) ? null : d1aiParseAmount(t));
  const marginM = t.match(/(?:modal|margin)\s*(\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta|k)\b)/);
  const margin = marginM ? d1aiParseAmount(marginM[1]) : 100000;
  const levM = t.match(/leverage\s*(\d+)|\b(\d+)\s*x\b/);
  const lev = levM ? parseInt(levM[1] || levM[2], 10) : null;
  const dir = /\bshort\b/.test(t) ? "short" : "long";
  const priceBit = p ? " Harga " + coin.sym + " sekarang " + fmtUsd(p.usd) +
    " (" + (p.change24h >= 0 ? "+" : "") + p.change24h.toFixed(2) + "% 24 jam)." : "";
  let math = "";
  if (tp) {
    math = " Take profit " + fmtRp(tp) + " itu tergantung modal (margin) dan leverage: " +
      "profit = margin × leverage × gerakan harga %. Dengan margin " + fmtRp(margin) + ": " +
      "tanpa leverage perlu naik " + (tp / margin * 100).toFixed(1) + "%, leverage 5x perlu " +
      (tp / margin * 20).toFixed(1) + "%, leverage 10x perlu " + (tp / margin * 10).toFixed(1) +
      "%. Makin besar leverage, makin kecil gerakan yang dibutuhkan — tapi makin dekat likuidasi.";
  }
  if (lev) {
    math += " Leverage " + lev + "x: gerakan berlawanan sekitar " + (100 / lev).toFixed(1) +
      "% saja bisa melikuidasi marginmu (belum termasuk fee).";
  }
  return "Soal " + dir + (tp ? " take profit " + fmtRp(tp) : "") + ": tidak ada yang bisa " +
    "menjamin harga " + coin.sym + " naik sekarang — pasar bisa berbalik kapan saja." +
    priceBit + math +
    " ⚠️ Peringatan risiko: leverage memperbesar rugi sama besarnya dengan untung, " +
    "risiko likuidasi nyata, dan likuiditas tipis bikin slippage. Ini bukan saran " +
    "keuangan. Di AgentPay trading masih Simulasi / belum aktif, jadi tidak ada " +
    "posisi asli yang dibuka di sini. Mau saya hitungkan dengan modal dan leverage " +
    "tertentu? Sebutkan saja, mis. 'modal 200rb leverage 5x TP 50rb'.";
}
function d1aiReply(raw, history) {
  const text = String(raw || "").trim();
  const t = text.toLowerCase();
  const coins = d1aiFindCoins(text);
  // General-assistant topics (jualan, hitung, caption, scam link, kredit…)
  // win over the trading/market intents below.
  const ctx = window.D1AI ? window.D1AI.resolveContext(history || [], text) : null;
  const followUp = !!(ctx && ctx.topic && ctx.followUp);
  if (window.D1AI && (followUp || /caption|ide (bisnis|usaha)|peluang (usaha|bisnis)|usaha apa|bisnis apa|jualan apa|usaha sampingan|usaha modal|rencana bisnis|business plan|proposal usaha|strategi jualan|laporan penjualan|rekap penjualan|surat lamaran|resep|masak|belajar|pelajaran|motivasi|semangat|menyerah|hitung|https?:\/\/|www\.|kredit|premium|langganan|harga jual|untung berapa|bikin untung|selain itu|yang lain|yang mana|maksudnya|tanya apa|bisa apa aja|airdrop|potensial|potential|tugas harian|quest|garapan|testnet|faucet|puisi|pantun|coding|terjemah|kenapa|mengapa|bagaimana|siapa|kapan|cuaca|sakit|obat/.test(t))) {
    const brain = window.D1AI.brainReply(text, history || []);
    if (brain) return brain;
  }
  // Continuation of a business thread ("modal 500rb", "di kampung")
  // must never fall into the trading/BTC branch below.
  if (window.D1AI && ctx && ctx.topic === "usaha" && !coins.length &&
      !/\blong\b|\bshort\b|leverage|futures|take profit/.test(t)) {
    const brain = window.D1AI.brainReply(text, history || []);
    if (brain) return brain;
  }
  if (/^(halo|hai|hei|hello|hi|assalamualaikum|pagi|siang|sore|malam)\b/.test(t) && !coins.length) {
    return "Halo! Saya D1 AI 🤖 Tanya saja, misalnya: \"harga BTC berapa\", " +
      "\"saham NVDA\", \"berita terbaru\", atau \"cara cek invoice\". " +
      "Saya jawab pakai data nyata aplikasi ini.";
  }
  if (/terima kasih|makasih|thanks|mantap|sip\b/.test(t)) {
    return "Sama-sama! Kalau mau cek harga saham/crypto lain atau berita, tanya saja ya.";
  }
  if (/apa kabar|gimana kabar|siapa kamu|kamu siapa|jam berapa/.test(t)) {
    return "Kabar baik, siap membantu 🤖 Saya D1 AI, asisten panduan AgentPay. " +
      "Tanya harga saham/crypto, berita, risiko trading, keamanan, atau cara cek invoice ya.";
  }
  if (/long|short|take profit|\btp\b|stop loss|\bsl\b|leverage|likuidasi|liquid|margin|futures|perpetual/.test(t) || (/modal/.test(t) && coins.length)) {
    return d1aiTradingReply(t, coins);
  }
  if (/tren|trending|topik.*(ramai|naik|hangat)|bakal ramai|prediksi topik/.test(t) && window.D1AI) {
    const items = COINS.filter((c) => prices[c.key]).map((c) => ({
      sym: c.sym, name: c.name, change24h: prices[c.key].change24h,
      newsMentions: newsItems.filter((n) =>
        (n.title || "").toLowerCase().includes(c.sym.toLowerCase()) ||
        (n.title || "").toLowerCase().includes(c.name.toLowerCase())).length
    }));
    return window.D1AI.trendReply(items);
  }
  if (/(naik|turun|bullish|bearish).*(besok|nanti|sekarang|bakal|akan|bisa)|bakal (naik|turun)|prediksi|ramalan|target harga/.test(t)) {
    const coin = coins[0];
    if (!coin && ctx && ctx.topic && ctx.topic !== "harga" && ctx.topic !== "trading") {
      const brain = window.D1AI.brainReply(text, history || []);
      if (brain) return brain;
    }
    const base = coin ? d1aiPriceLine(coin) :
      "Sebutkan asetnya ya (mis. BTC, ETH, saham NVDA), saya cek harganya dari data nyata di Pasar.";
    return base + " Soal bakal naik atau turun: tidak ada yang bisa menjamin — " +
      "harga digerakkan berita, likuiditas, dan sentimen, bisa berbalik cepat. " +
      "⚠️ Jangan pakai leverage besar mengejar prediksi; risiko likuidasi nyata. " +
      "Ini bukan saran keuangan, dan trading di AgentPay Simulasi / belum aktif.";
  }
  if (/likuiditas|slippage|honeypot|rug|volume tipis|tipis/.test(t)) {
    return "Likuiditas = seberapa mudah aset dijual tanpa menggerakkan harga. " +
      "Likuiditas tipis berbahaya: slippage besar (harga eksekusi jauh dari " +
      "tampilan), harga mudah dimainkan bandar, dan token baru bisa honeypot " +
      "(bisa beli, tidak bisa jual) atau rug pull. Cek volume, pool, dan " +
      "kontraknya dulu sebelum masuk. Di AgentPay ini hanya harga referensi, " +
      "trading Simulasi / belum aktif.";
  }
  if (/keamanan|aman|seed|passphrase|private key|otp|scam|penipuan|phishing|connect wallet|drainer|hacker|diretas/.test(t)) {
    return "🛡️ Keamanan: (1) Jangan pernah bagikan seed phrase, passphrase, " +
      "private key, atau kode OTP — admin asli tidak akan memintanya. " +
      "(2) Waspada link palsu, connect wallet sembarangan, dan janji profit pasti. " +
      "(3) Verifikasi merchant & invoice sebelum bayar (menu Pay). " +
      "(4) Lapisan privasi ada di Lainnya → Privasi Terminal 3 dan PrivCheck. " +
      "Pembayaran Pi di sini belum aktif, jangan kirim dana asli ke alamat dari aplikasi ini.";
  }
  if (/vault|dompet|wallet|simpan/.test(t) && !/harga/.test(t)) {
    return "Dompet (vault) ada di menu Dompet: Pi, USDC, USDT dengan harga nyata, " +
      "tapi saldo tidak ditampilkan dan Terima/Kirim Simulasi / belum aktif. " +
      "Jangan kirim dana asli ke alamat mana pun dari kandidat ini, dan jangan " +
      "pernah bagikan seed phrase dompet aslimu.";
  }
  if (coins.length >= 2 && /banding|vs|versus|dibanding|mana/.test(t)) {
    return "Perbandingan harga nyata: " + coins.slice(0, 3).map(d1aiPriceLine).join("\n") +
      "\nHarga lebih tinggi bukan berarti lebih bagus — cek juga gerakan 24 jam, " +
      "likuiditas, dan risikonya. Bukan saran keuangan.";
  }
  if (/berita|news|headline/.test(t)) {
    if (!newsItems.length) return "Berita sedang dimuat dari CNBC Markets (saham) " +
      "dan Cointelegraph (BTC). Coba tanya lagi sebentar, atau lihat langsung di Beranda.";
    const top = newsItems.slice(0, 3).map((n, i) =>
      (i + 1) + ". [" + (n.category === "btc" ? "BTC" : "Saham") + "] " + n.title +
      " (" + n.source + ")").join("\n");
    return "Ini berita terbarunya:\n" + top +
      "\nJudul lengkap + link aslinya ada di Beranda, tinggal ketuk.";
  }
  if (/invoice|cek bayar|periksa bayar|pay\b/.test(t)) {
    return "Cek invoice ada di menu Pay: isi merchant, jumlah Pi, dan batas " +
      "belanjamu, lalu tekan \"Periksa invoice\". Agent memeriksa merchant, " +
      "nominal, batas, masa berlaku, dan replay sebelum pembayaran. " +
      "Ini pemeriksaan keamanan saja — pembayaran Pi belum aktif, jadi " +
      "tidak ada dana yang bergerak.";
  }
  if (/aktif|bisa bayar|pembayaran|mainnet|saldo/.test(t) && !/harga|berapa/.test(t)) {
    return "Pembayaran Pi di AgentPay masih belum aktif (kandidat Mainnet). " +
      "Yang sudah jalan: login Pi, cek invoice, harga saham/crypto nyata, " +
      "dan berita. Saldo tidak ditampilkan dan jangan kirim dana asli ke " +
      "alamat mana pun dari aplikasi ini.";
  }
  if (/terminal 3|privcheck|privasi|did/.test(t)) {
    return "Terminal 3 adalah lapisan identitas/privasi (DID) di backend " +
      "AgentPay, ada di Lainnya → Privasi Terminal 3. PrivCheck untuk cek " +
      "dokumen privat ada di Lainnya → PrivCheck; teks contoh tidak " +
      "disimpan dan tidak dikirim ke Terminal 3. Keduanya bukan pembayaran.";
  }
  if (/earn|deposit|nft|stake|staking/.test(t)) {
    return "Earn, Deposit, dan NFT ada di menu Lainnya, formatnya pisah-pisah " +
      "per paket. Semuanya masih Simulasi / belum aktif — tidak ada stake, " +
      "imbal hasil, atau deposit asli yang dijanjikan.";
  }
  if (/beda|saham.*crypto|crypto.*saham/.test(t)) {
    return "Di Pasar ada dua koleksi terpisah: Saham AS (NVDA, AAPL, MSFT, " +
      "AMZN, GOOGL, META, TSLA — saham asli, harga Nasdaq) dan Crypto " +
      "(BTC, ETH, SOL, BNB, XRP, DOGE, USDC, USDT, Pi — harga " +
      "Coinbase/CoinGecko). BTC/ETH itu crypto, bukan saham. " +
      "Trading keduanya Simulasi / belum aktif.";
  }
  if (/naik|turun|tertinggi|terendah|paling/.test(t) && /saham|crypto|pasar|semua/.test(t)) {
    const pool = /crypto/.test(t) ? CRYPTOS : (/saham/.test(t) ? STOCKS : COINS);
    const withP = pool.filter((c) => prices[c.key]);
    if (!withP.length) return "Harga sedang dimuat. Coba tanya lagi sebentar ya.";
    const sorted = [...withP].sort((a, b) => prices[b.key].change24h - prices[a.key].change24h);
    const hi = sorted[0], lo = sorted[sorted.length - 1];
    return "Dalam 24 jam: paling naik " + hi.sym + " (" +
      (prices[hi.key].change24h >= 0 ? "+" : "") + prices[hi.key].change24h.toFixed(2) +
      "%, " + fmtUsd(prices[hi.key].usd) + "), paling turun " + lo.sym + " (" +
      prices[lo.key].change24h.toFixed(2) + "%, " + fmtUsd(prices[lo.key].usd) +
      "). Harga referensi nyata, trading Simulasi / belum aktif.";
  }
  if (coins.length) {
    return coins.slice(0, 3).map(d1aiPriceLine).join("\n");
  }
  if (/harga|berapa|kurs/.test(t)) {
    return "Mau harga yang mana? Saham: NVDA, AAPL, MSFT, AMZN, GOOGL, META, " +
      "TSLA. Crypto: BTC, ETH, SOL, BNB, XRP, DOGE, USDC, USDT, Pi. " +
      "Contoh: \"harga ETH berapa\".";
  }
  if (/menu|fitur|bisa apa|fungsi|aplikasi ini/.test(t)) {
    return "AgentPay: Beranda (berita saham & BTC), Pasar (saham asli + " +
      "crypto, harga nyata), Trading (swap/futures simulasi), Pay (cek " +
      "invoice), Dompet (Pi/USDC/USDT, belum aktif), Lainnya (Earn, " +
      "Deposit, NFT, Riwayat, Terminal 3, PrivCheck, kontak, FAQ). " +
      "Semua produk uang Simulasi / belum aktif.";
  }
  if (/kontak|hubungi|email|discord/.test(t)) {
    return "Kontak pengembang ada di Lainnya → Info & kontak (email, X, " +
      "Discord). Ingat: jangan pernah kirim passphrase, private key, " +
      "atau seed phrase ke siapa pun.";
  }
  if (window.D1AI) {
    const brain = window.D1AI.brainReply(text, history || []);
    if (brain) return brain;
  }
  if (ctx && ctx.topic === "usaha") {
    return "Kita sedang membahas peluang usaha. Mau lanjut yang mana: " +
      "\"selain itu usaha apa lagi\", \"modal 500rb cocoknya apa\", atau " +
      "sebutkan lokasimu (dekat sekolah/kantor/kampung)? Saya jawab " +
      "nyambung dari obrolan usaha tadi.";
  }
  return "Biar saya jawab tepat, maksudmu yang mana? Contoh: \"peluang usaha modal kecil\" " +
    "(harga crypto), \"saham NVDA\" (saham asli), \"long TP 50rb modal 100rb " +
    "leverage 5x\" (hitung risiko trading), \"berita terbaru\", \"tips keamanan\", " +
    "atau \"cara cek invoice\". Ketik salah satunya, atau sebut nama asetnya ya.";
}
// ---------- D1 AI credits / premium (local state, honest simulation) ----------
// Credits live on this device only until Pi payments + server accounts are
// active. Buy/Premium grants below are labelled simulation preview: no Pi
// moves. The same grant hooks will run after a verified Pi U2A payment.
const D1AI_STORE_KEY = "agentpay-d1ai-v1";
let d1aiState = window.D1AI ? window.D1AI.createState() : null;
try {
  const saved = JSON.parse(localStorage.getItem(D1AI_STORE_KEY) || "null");
  if (saved && window.D1AI) d1aiState = window.D1AI.normalizeState(saved);
} catch { /* private mode: keep in-memory state */ }
function d1aiSave() {
  try { localStorage.setItem(D1AI_STORE_KEY, JSON.stringify(d1aiState)); } catch {}
}
function d1aiRenderCredits(statusText) {
  if (!d1aiState || !window.D1AI) return;
  const bal = document.querySelector("#d1ai-credit-balance");
  if (bal) bal.textContent = d1aiState.credits.toLocaleString("id-ID");
  const premium = window.D1AI.isPremium(d1aiState);
  const badge = document.querySelector("#d1ai-premium-badge");
  if (badge) {
    badge.hidden = !premium;
    if (premium) badge.textContent = "⭐ Premium s.d. " +
      new Date(d1aiState.premiumUntil).toLocaleDateString("id-ID",
        { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
  }
  const claim = document.querySelector("#d1ai-claim");
  if (claim) {
    const can = window.D1AI.canClaim(d1aiState);
    claim.disabled = !can;
    claim.textContent = can ? "Klaim gratis +20" : "Sudah diklaim hari ini";
  }
  const hist = document.querySelector("#d1ai-history");
  if (hist) hist.replaceChildren(...[...d1aiState.history].reverse().slice(0, 10)
    .map((h) => {
      const li = document.createElement("li");
      li.textContent = new Date(h.at).toLocaleDateString("id-ID",
        { day: "numeric", month: "short", timeZone: "Asia/Jakarta" }) +
        " — " + h.note + (h.credits ? " (+" + h.credits + ")" : "");
      return li;
    }));
  if (statusText !== undefined) {
    const st = document.querySelector("#d1ai-credit-status");
    if (st) st.textContent = statusText;
  }
}
const d1aiClaimBtn = document.querySelector("#d1ai-claim");
if (d1aiClaimBtn) d1aiClaimBtn.addEventListener("click", () => {
  const r = window.D1AI.claimFree(d1aiState);
  d1aiSave();
  d1aiRenderCredits(r.ok
    ? "✅ +" + r.granted + " kredit gratis masuk. Saldo " + r.credits + " kredit."
    : r.reason);
  if (r.ok) d1aiAddMsg("Kredit gratis +" + r.granted + " masuk 🪙 Saldo sekarang " +
    r.credits + " kredit. Silakan tanya apa saja!", "bot");
});
document.querySelectorAll("[data-d1ai-pack]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const pack = window.D1AI.PACKS.find((p) => p.id === btn.dataset.d1aiPack);
    if (!pack) return;
    if (!window.confirm("Simulasi pratinjau: beli " + pack.label + " seharga " +
        pack.pricePi + " Pi?\n\nPembayaran Pi belum aktif, jadi tidak ada Pi " +
        "yang berpindah. Kredit simulasi akan masuk untuk mencoba fitur.")) return;
    const r = window.D1AI.grantPack(d1aiState, pack.id, { simulated: true });
    d1aiSave();
    d1aiRenderCredits(r.ok
      ? "🧪 Simulasi: +" + pack.credits + " kredit masuk (Pi belum berpindah). Saldo " + r.credits + "."
      : r.reason);
  });
});
const d1aiPremiumBtn = document.querySelector("#d1ai-premium-buy");
if (d1aiPremiumBtn) d1aiPremiumBtn.addEventListener("click", () => {
  if (!window.confirm("Simulasi pratinjau: Premium 30 hari seharga 25 Pi?\n\n" +
      "Pembayaran Pi belum aktif, jadi tidak ada Pi yang berpindah. Premium " +
      "simulasi aktif 30 hari: chat tanpa batas + jawaban mendalam.")) return;
  const r = window.D1AI.grantPremium(d1aiState, { simulated: true });
  d1aiSave();
  d1aiRenderCredits("🧪 Simulasi: Premium aktif s.d. " +
    new Date(r.premiumUntil).toLocaleDateString("id-ID",
      { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }) +
    " (Pi belum berpindah). Chat tanpa batas!");
  d1aiAddMsg("⭐ Premium (simulasi) aktif! Chat tanpa batas + jawaban mendalam. Tanya apa saja.", "bot");
});
const d1aiOpenHome = document.querySelector("#d1ai-open-home");
if (d1aiOpenHome) d1aiOpenHome.addEventListener("click", () => {
  setD1ai(true);
  d1aiRenderCredits();
});
d1aiRenderCredits();

function d1aiAsk(text) {
  const clean = String(text || "").trim().slice(0, 300);
  if (!clean) return;
  d1aiAddMsg(clean, "user");
  const history = (d1aiState && Array.isArray(d1aiState.chat))
    ? d1aiState.chat.slice(-24) : [];
  if (d1aiState && window.D1AI) {
    const spend = window.D1AI.spendForChat(d1aiState, clean, Date.now(), history);
    if (!spend.ok) {
      d1aiSave(); d1aiRenderCredits(spend.reason);
      d1aiAddMsg("🪙 " + spend.reason, "bot");
      return;
    }
    d1aiSave();
    d1aiRenderCredits(spend.premium
      ? "⭐ Premium: pertanyaan ini tanpa potong kredit."
      : "Terpakai " + spend.cost + " kredit. Sisa " + d1aiState.credits + " kredit.");
  }
  // Think/search first, then answer one by one (airdrop list = one
  // bubble per project). Credit was already deducted once above.
  const steps = (window.D1AI && window.D1AI.isAirdropPotentialQuery(clean.toLowerCase()))
    ? window.D1AI.airdropHotSteps()
    : ["🤔 Berpikir… 🔎 memeriksa data aplikasi…", d1aiReply(clean, history)];
  if (d1aiState) {
    if (!Array.isArray(d1aiState.chat)) d1aiState.chat = [];
    d1aiState.chat.push({ role: "user", text: clean });
    d1aiState.chat.push({ role: "bot", text: String(steps[steps.length - 1] || "").slice(0, 1200) });
    d1aiState.chat = d1aiState.chat.slice(-24);
    d1aiSave();
  }
  let i = 0;
  const nextStep = () => {
    if (i >= steps.length) return;
    const typing = d1aiAddMsg("D1 AI mengetik…", "bot typing");
    setTimeout(() => {
      if (typing) typing.remove();
      d1aiAddMsg(steps[i], "bot");
      i += 1;
      if (i < steps.length) setTimeout(nextStep, 550);
    }, i === 0 ? 500 : 650);
  };
  nextStep();
}
if (d1aiFab) d1aiFab.addEventListener("click", () => {
  if (!d1aiPanel.hidden && !d1aiGreeted) {
    d1aiGreeted = true;
    d1aiRenderCredits();
    d1aiAddMsg(appLang === "en" ? "Hello! I am D1 AI 🤖 Ask me anything: prices, selling captions, profit math, business ideas, scam-link checks. Claim free credits daily above. Pi payments are not active yet." : "Halo! Saya D1 AI 🤖 Bisa tanya apa saja: harga nyata, " +
      "caption jualan, hitung untung, ide usaha, cek link penipuan, belajar, " +
      "resep. Klaim kredit gratis +20 tiap hari di panel atas ya.", "bot");
  }
});
const d1aiForm = document.querySelector("#d1ai-form");
if (d1aiForm) d1aiForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#d1ai-input");
  d1aiAsk(input.value);
  input.value = "";
});
document.querySelectorAll("[data-d1ai-ask]").forEach((btn) => {
  btn.addEventListener("click", () => d1aiAsk(btn.dataset.d1aiAsk));
});

// Pasar categories stay separated: real US stocks vs crypto (as in the
// submitted demo), never mixed into one list. Search covers both.
let pasarCat = "saham";
document.querySelectorAll("[data-cat]").forEach((btn) => {
  btn.addEventListener("click", () => {
    pasarCat = btn.dataset.cat;
    document.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("active", b === btn));
    renderCoins();
  });
});
document.querySelectorAll("[data-coin-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-coin-mode]").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelector("#coin-mode-note").textContent =
      (btn.dataset.coinMode === "receive" ? "Terima" : "Kirim") +
      ": Simulasi / belum aktif — alamat dan pengiriman asli belum tersedia di kandidat Mainnet ini.";
  });
});

// ---------- Market reference (real prices, not user assets) ----------
// Real US stocks (saham asli) with company logos; reference prices only,
// trading is Simulasi / belum aktif. Wallet coins stay in wallet context.
const STOCKS = [
  { key: "nvda", sym: "NVDA", name: "NVIDIA", logo: "stock-nvda", networks: ["NASDAQ · saham asli AS · referensi saja (belum aktif)"] },
  { key: "aapl", sym: "AAPL", name: "Apple", logo: "stock-aapl", networks: ["NASDAQ · saham asli AS · referensi saja (belum aktif)"] },
  { key: "msft", sym: "MSFT", name: "Microsoft", logo: "stock-msft", networks: ["NASDAQ · saham asli AS · referensi saja (belum aktif)"] },
  { key: "amzn", sym: "AMZN", name: "Amazon", logo: "stock-amzn", networks: ["NASDAQ · saham asli AS · referensi saja (belum aktif)"] },
  { key: "googl", sym: "GOOGL", name: "Alphabet (Google)", logo: "stock-googl", networks: ["NASDAQ · saham asli AS · referensi saja (belum aktif)"] },
  { key: "meta", sym: "META", name: "Meta Platforms", logo: "stock-meta", networks: ["NASDAQ · saham asli AS · referensi saja (belum aktif)"] },
  { key: "tsla", sym: "TSLA", name: "Tesla", logo: "stock-tsla", networks: ["NASDAQ · saham asli AS · referensi saja (belum aktif)"] },
];
const CRYPTOS = [
  { key: "btc", sym: "BTC", name: "Bitcoin", logo: "coin-btc", networks: ["Bitcoin (belum aktif)"] },
  { key: "eth", sym: "ETH", name: "Ethereum", logo: "coin-eth", networks: ["Ethereum (belum aktif)"] },
  { key: "sol", sym: "SOL", name: "Solana", logo: "coin-sol", networks: ["Solana (belum aktif)"] },
  { key: "bnb", sym: "BNB", name: "BNB Chain", logo: "coin-bnb", networks: ["BNB Chain (belum aktif)"] },
  { key: "xrp", sym: "XRP", name: "XRP", logo: "coin-xrp", networks: ["XRPL (belum aktif)"] },
  { key: "doge", sym: "DOGE", name: "Dogecoin", logo: "coin-doge", networks: ["Dogecoin (belum aktif)"] },
  { key: "usdc", sym: "USDC", name: "USD Coin", logo: "coin-usdc", networks: ["Ethereum (belum aktif)"] },
  { key: "usdt", sym: "USDT", name: "Tether USD", logo: "coin-usdt", networks: ["Ethereum (belum aktif)", "BNB Chain (belum aktif)"] },
  { key: "pi", sym: "Pi", name: "Pi Network", logo: "coin-pi", networks: ["Pi Mainnet (belum aktif)"] },
];
const WALLET_COINS = CRYPTOS.filter((c) => ["pi", "usdc", "usdt"].includes(c.key));
const COINS = [...STOCKS, ...CRYPTOS];
let prices = {};
let usdIdr = null;
let detailCoin = null;
let stockSide = "buy";
let accessToken = null; // memory only, never stored
const candleCache = {};
// Chart controls (Tatang 11 Dec 21:39 "Candle grapik nya bisa ganti"):
// timeframe 15m/1H/4H/1D/1W + Candle/Garis toggle on every chart
// (Beranda NVDA, token/stock detail, futures). One shared preference,
// persisted; real data only via /api/candles?tf= with honest fallback label.
// Bitget-style menu (Tatang screenshot 11 Dec 22:42): 5m 15m 1j(jam) 4j
// 1H(hari) 1M(bulan). Old saved prefs migrate (1h->1j, 4h->4j, 1d->1H, 1w->1M).
const CHART_TFS = ["5m", "15m", "1j", "4j", "1H", "1M"];
const INDICATORS = ["EMA", "MA", "BOLL", "VWAP", "SAR", "MACD", "RSI", "VOL", "KDJ"];
let chartPref = { tf: "1j", type: "candle", inds: ["EMA", "VOL", "RSI"] };
try {
  const saved = JSON.parse(localStorage.getItem("agentpay-chart-pref") || "{}");
  const migrated = { "1h": "1j", "4h": "4j", "1d": "1H", "1w": "1M" }[saved.tf] || saved.tf;
  if (CHART_TFS.includes(migrated)) chartPref.tf = migrated;
  if (saved.type === "line" || saved.type === "candle") chartPref.type = saved.type;
  if (Array.isArray(saved.inds)) chartPref.inds = saved.inds.filter((i) => INDICATORS.includes(i));
} catch (e) {}
const chartSlots = {
  "price-chart": { key: "nvda" },
  "coin-chart": { key: null },
  "fut-chart": { key: "btc" },
};
function syncChartControls() {
  document.querySelectorAll("[data-chart-tf]").forEach((b) => {
    const active = b.dataset.chartTf === chartPref.tf;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
  });
  document.querySelectorAll("[data-chart-type]").forEach((b) => {
    const active = b.dataset.chartType === chartPref.type;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
  });
  document.querySelectorAll("[data-ind]").forEach((b) => {
    const active = chartPref.inds.includes(b.dataset.ind);
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
  });
}
function setChartPref(patch) {
  chartPref = { ...chartPref, ...patch };
  try { localStorage.setItem("agentpay-chart-pref", JSON.stringify(chartPref)); } catch (e) {}
  syncChartControls();
  for (const id of Object.keys(chartSlots)) renderChart(id);
}
document.querySelectorAll("[data-chart-tf]").forEach((b) =>
  b.addEventListener("click", () => setChartPref({ tf: b.dataset.chartTf })));
document.querySelectorAll("[data-chart-type]").forEach((b) =>
  b.addEventListener("click", () => setChartPref({ type: b.dataset.chartType })));
document.querySelectorAll("[data-ind]").forEach((b) =>
  b.addEventListener("click", () => {
    const ind = b.dataset.ind;
    const inds = chartPref.inds.includes(ind)
      ? chartPref.inds.filter((i) => i !== ind) : [...chartPref.inds, ind];
    setChartPref({ inds });
  }));
syncChartControls();
async function renderChart(canvasId) {
  const slot = chartSlots[canvasId];
  const canvas = document.querySelector("#" + canvasId);
  if (!slot || !canvas || !slot.key) return;
  const key = slot.key, tf = chartPref.tf;
  const note0 = document.querySelector("#" + canvasId + "-note");
  if (note0 && !candleCache[key + ":" + tf]) note0.textContent = "Memuat data nyata…";
  const data = await loadCandles(key, tf);
  if (slot.key !== key || chartPref.tf !== tf) return; // superseded
  drawChart(canvas, data.candles, chartPref.type,
    canvasId === "coin-chart" ? chartPref.inds : []);
  if (canvasId === "coin-chart") renderIndLegend(data.candles);
  const note = document.querySelector("#" + canvasId + "-note");
  if (note) {
    const src = { coinbase: "Coinbase", coingecko: "CoinGecko", nasdaq: "Nasdaq" }[data.source] || "";
    note.textContent = !data.candles.length
      ? "Grafik " + tf.toUpperCase() + " belum tersedia dari sumber nyata saat ini."
      : (chartPref.type === "candle" ? "Candle " : "Garis ") + tf +
        (src ? " · " + src : "") +
        (data.fallback ? " · timeframe ini belum tersedia untuk aset ini, ditampilkan " +
          String(data.actualTimeframe || "intraday").toUpperCase() + " nyata" : "") +
        (data.stale ? " · data terakhir (stale)" : "") +
        (data.candles.length ? (() => { const c = data.candles[data.candles.length-1];
          return " · O " + fmtInd(c.o) + " H " + fmtInd(c.h) + " L " + fmtInd(c.l) + " C " + fmtInd(c.c); })() : "");
  }
}

function fmtUsd(v) {
  if (!Number.isFinite(v)) return "—";
  return "$" + v.toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 4 : 2 });
}
function coinLogoHtml(coin) {
  return '<span class="coin-badge" aria-hidden="true"><span class="coin-fallback">' +
    coin.sym.slice(0, 2) + '</span><svg class="coin-logo" focusable="false"><use href="#' +
    (coin.logo || ("coin-" + coin.key)) + '"></use></svg></span>';
}
function coinRow(coin, walletMode) {
  const p = prices[coin.key];
  const priceHtml = p
      ? "<strong>" + fmtUsd(p.usd) + "</strong><small class=\"" + (p.change24h >= 0 ? "up" : "down") + "\">" +
        (p.change24h >= 0 ? "+" : "") + p.change24h.toFixed(2) + "% 24j</small>"
      : "<strong>—</strong><small>Harga referensi belum tersedia</small>";
  const sub = walletMode ? "Saldo tidak ditampilkan · Belum aktif"
    : coin.name + (STOCKS.includes(coin) ? " · Saham AS" : " · Crypto") + " · Simulasi / belum aktif";
  return '<button type="button" class="asset-row" data-coin="' + coin.key + '">' +
    coinLogoHtml(coin) +
    '<span class="asset-main"><strong>' + coin.sym + "</strong><small>" + sub + "</small></span>" +
    '<span class="asset-price">' + priceHtml + "</span></button>";
}
function renderCoins() {
  const q = (document.querySelector("#asset-search").value || "").trim().toLowerCase();
  const match = (c) => !q || c.sym.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
  const title = document.querySelector("#pasar-list-title");
  const listNote = document.querySelector("#pasar-list-note");
  const catNote = document.querySelector("#pasar-cat-note");
  let list;
  if (q) {
    // Search covers both categories; each row is labelled Saham AS/Crypto.
    list = COINS.filter(match);
    title.textContent = "Hasil pencarian saham & crypto";
    listNote.innerHTML = "Saham asli AS (Nasdaq) dan crypto (Coinbase/CoinGecko) " +
      "terpisah kategorinya. Trading <strong>Simulasi / belum aktif</strong>.";
    catNote.hidden = true;
  } else if (pasarCat === "crypto") {
    list = CRYPTOS;
    title.textContent = "Crypto Populer";
    listNote.innerHTML = "Crypto asli, harga referensi nyata dari Coinbase/CoinGecko. " +
      "Bukan saham. Trading crypto <strong>Simulasi / belum aktif</strong> — " +
      "tidak ada kepemilikan, custody, atau order asli.";
    catNote.hidden = true;
  } else if (pasarCat === "saham") {
    list = STOCKS;
    title.textContent = "Saham AS Populer";
    listNote.innerHTML = "Saham asli AS, harga referensi nyata dari Nasdaq. Bukan token kripto " +
      "dan bukan saham tokenisasi. Trading saham <strong>Simulasi / belum aktif</strong> — " +
      "tidak ada kepemilikan, custody, atau order asli.";
    catNote.hidden = true;
  } else if (pasarCat === "polymarket") {
    list = [];
    title.textContent = "Polymarket — Pasar Prediksi";
    listNote.innerHTML = "Data nyata Polymarket (probabilitas tersirat). <strong>Referensi saja</strong> — tidak ada trading di AgentPay.";
    catNote.hidden = true;
  } else if (pasarCat === "lintas") {
    list = [];
    title.textContent = "Lintas Swap Crypto";
    listNote.innerHTML = "Tukar berbagai koin crypto lintas chain. Kurs dari harga nyata. <strong>Simulasi / belum aktif</strong> — tidak ada swap atau bridge asli.";
    catNote.hidden = true;
  } else {
    list = [];
    title.textContent = "Perpetual";
    listNote.innerHTML = "Kategori ini <strong>Simulasi / belum aktif</strong> " +
      "di kandidat Mainnet ini.";
    catNote.hidden = false;
    catNote.textContent = "Belum ada produk " + title.textContent +
      " asli yang ditampilkan. Lihat Saham AS atau Crypto untuk harga referensi nyata.";
  }
  document.querySelector("#lintas-swap").hidden = !(pasarCat === "lintas" && !q);
  if (pasarCat === "lintas") updateLintas();
  const polyPanel = document.querySelector("#polymarket-panel");
  if (polyPanel) polyPanel.hidden = !(pasarCat === "polymarket" && !q);
  if (pasarCat === "polymarket" && !q) loadPolymarket();
  document.querySelector("#asset-list").innerHTML =
    list.map((c) => coinRow(c, false)).join("") ||
    (q ? '<p class="warn">Tidak ada saham/crypto yang cocok.</p>' : "");
  document.querySelector("#wallet-list").innerHTML = WALLET_COINS.map((c) => coinRow(c, true)).join("");
  document.querySelector("#market-summary").innerHTML =
    STOCKS.filter((c) => ["nvda", "aapl", "msft"].includes(c.key)).map((c) => coinRow(c, false)).join("");
  document.querySelectorAll("[data-coin]").forEach((row) => {
    row.addEventListener("click", () => openCoin(row.dataset.coin));
  });
}
document.querySelector("#asset-search").addEventListener("input", (event) => {
  renderCoins();
  if (event.target.value.trim() &&
      document.querySelector('[data-panel="pasar"]').hidden) {
    showTab("pasar");
  }
});


function fmtBig(v){ if(!Number.isFinite(v)) return "—";
  if(v>=1e12) return "$"+(v/1e12).toFixed(2)+"T";
  if(v>=1e9) return "$"+(v/1e9).toFixed(2)+"B";
  if(v>=1e6) return "$"+(v/1e6).toFixed(2)+"M";
  return "$"+v.toLocaleString("en-US"); }
function fmtIdr(v){ return Number.isFinite(v) ? "Rp"+Math.round(v).toLocaleString("id-ID") : "—"; }
function updateStockEstimate(){
  if(!detailCoin) return;
  const q = prices[detailCoin.key];
  const amt = Number(document.querySelector("#stock-amount").value);
  const est = document.querySelector("#stock-estimate");
  const idrEl = document.querySelector("#stock-idr");
  if(q && Number.isFinite(amt) && amt>0){
    est.textContent = "≈ " + (amt/q.usd).toFixed(6) + " " + detailCoin.sym + " (simulasi)";
    idrEl.textContent = usdIdr ? fmtIdr(amt*usdIdr) : "—";
  } else { est.textContent = "—"; idrEl.textContent = "—"; }
  document.querySelector("#stock-cta").textContent =
    (stockSide==="buy" ? (appLang==="en"?"Buy ":"Beli ") : (appLang==="en"?"Sell ":"Jual ")) +
    detailCoin.sym + " — " + (appLang==="en"?"Simulation / not active yet":"Simulasi / belum aktif");
}
document.querySelectorAll("[data-stock-side]").forEach((b)=>b.addEventListener("click",()=>{
  stockSide=b.dataset.stockSide;
  document.querySelectorAll("[data-stock-side]").forEach((x)=>x.classList.toggle("active",x===b));
  updateStockEstimate();
}));
document.querySelectorAll("[data-stock-tab]").forEach((b)=>b.addEventListener("click",()=>{
  document.querySelectorAll("[data-stock-tab]").forEach((x)=>x.classList.toggle("active",x===b));
  document.querySelector("#stock-tab-empty").textContent =
    b.dataset.stockTab==="holdings" ? "Tidak ada kepemilikan. Trading Simulasi / belum aktif — tidak ada saham asli yang dimiliki."
    : b.dataset.stockTab==="strategy" ? "Tidak ada strategi aktif. Simulasi / belum aktif."
    : "Tidak ada order. Trading Simulasi / belum aktif — tidak ada kepemilikan atau order asli.";
}));
document.querySelector("#stock-amount").addEventListener("input",updateStockEstimate);
document.querySelector("#stock-slider").addEventListener("input",(e)=>{
  document.querySelector("#stock-amount").value = String(Number(e.target.value)*4);
  updateStockEstimate();
});


// ---------- Lintas swap crypto (simulation, real-price quote) ----------
function lintasChains(coin){
  const map={btc:["Bitcoin"],eth:["Ethereum","Base","Arbitrum"],sol:["Solana"],
    bnb:["BNB Chain"],xrp:["XRPL"],doge:["Dogecoin"],
    usdc:["Ethereum","Base","Solana","Arbitrum"],usdt:["Ethereum","BNB Chain","Solana"],
    pi:["Pi Mainnet"]};
  return map[coin.key]||["—"];
}
function fillLintas(){
  const opts=CRYPTOS.map(c=>'<option value="'+c.key+'">'+c.sym+" · "+c.name+"</option>").join("");
  const from=document.querySelector("#lintas-from"), to=document.querySelector("#lintas-to");
  from.innerHTML=opts; to.innerHTML=opts; from.value="btc"; to.value="usdt";
  fillLintasChains();
}
function fillLintasChains(){
  const f=CRYPTOS.find(c=>c.key===document.querySelector("#lintas-from").value);
  const t=CRYPTOS.find(c=>c.key===document.querySelector("#lintas-to").value);
  document.querySelector("#lintas-from-chain").innerHTML=
    lintasChains(f).map(n=>"<option>"+n+" (simulasi)</option>").join("");
  document.querySelector("#lintas-to-chain").innerHTML=
    lintasChains(t).map(n=>"<option>"+n+" (simulasi)</option>").join("");
}
function updateLintas(){
  const f=CRYPTOS.find(c=>c.key===document.querySelector("#lintas-from").value);
  const t=CRYPTOS.find(c=>c.key===document.querySelector("#lintas-to").value);
  if(!f||!t) return;
  const pf=prices[f.key], pt=prices[t.key];
  const amt=Number(document.querySelector("#lintas-amount").value);
  const rateEl=document.querySelector("#lintas-rate"), estEl=document.querySelector("#lintas-estimate");
  if(pf&&pt){
    rateEl.textContent="1 "+f.sym+" ≈ "+(pf.usd/pt.usd).toLocaleString("en-US",{maximumFractionDigits:6})+" "+t.sym;
    estEl.textContent=Number.isFinite(amt)&&amt>0 ?
      "≈ "+(amt*pf.usd/pt.usd).toLocaleString("en-US",{maximumFractionDigits:6})+" "+t.sym+" (simulasi)" : "—";
  } else { rateEl.textContent="—"; estEl.textContent="—"; }
  document.querySelector("#lintas-route").textContent =
    document.querySelector("#lintas-from-chain").value.replace(" (simulasi)","")+" → "+
    document.querySelector("#lintas-to-chain").value.replace(" (simulasi)","")+" (simulasi)";
}
["#lintas-from","#lintas-to"].forEach(sel=>document.querySelector(sel).addEventListener("change",()=>{
  fillLintasChains(); updateLintas();
}));
["#lintas-from-chain","#lintas-to-chain","#lintas-amount"].forEach(sel=>
  document.querySelector(sel).addEventListener("input",updateLintas));
document.querySelector("#lintas-flip").addEventListener("click",()=>{
  const from=document.querySelector("#lintas-from"), to=document.querySelector("#lintas-to");
  const tmp=from.value; from.value=to.value; to.value=tmp;
  fillLintasChains(); updateLintas();
});
fillLintas();

// Prominent 4-stat row under the price (Bitget-style, Tatang 22:42):
// Kap. pasar / Total 24j / Tertinggi 24j / Terendah 24j — real data only
// (CoinGecko market cap+volume, Coinbase/Nasdaq 24h high-low). Until the
// real quote arrives it says "Memuat data nyata…", never placeholder numbers.
function renderDetailStats(coin, dq) {
  const isStock = STOCKS.includes(coin);
  const priceEl = document.querySelector("#coin-detail-price");
  const changeEl = document.querySelector("#coin-detail-change");
  const idrEl = document.querySelector("#coin-detail-idr");
  priceEl.textContent = dq ? fmtUsd(dq.usd) : "Memuat data nyata…";
  priceEl.className = dq ? (dq.change24h >= 0 ? "up" : "down") : "loading-note";
  if (idrEl) idrEl.textContent = dq && usdIdr ? fmtIdr(dq.usd * usdIdr) : "";
  changeEl.textContent = dq
    ? (dq.change24h >= 0 ? "+" : "") + dq.change24h.toFixed(2) + "%" + (isStock ? "" : " 24j")
    : "";
  changeEl.className = dq ? (dq.change24h >= 0 ? "up" : "down") : "";
  const stat = (label, val) =>
    '<div class="sd-stat"><span>' + label + "</span><strong>" +
    (dq ? val : "Memuat…") + "</strong></div>";
  document.querySelector("#coin-detail-stats").innerHTML =
    stat("Kap. pasar", Number.isFinite(dq?.marketCap) ? fmtBig(dq.marketCap) : "—") +
    stat("Total 24j", Number.isFinite(dq?.volume24Usd) ? fmtBig(dq.volume24Usd) : "—") +
    stat("Tertinggi 24j", Number.isFinite(dq?.high24) ? fmtUsd(dq.high24) : "—") +
    stat("Terendah 24j", Number.isFinite(dq?.low24) ? fmtUsd(dq.low24) : "—");
}
async function openCoin(key) {
  const coin = COINS.find((c) => c.key === key);
  if (!coin) return;
  showTab("pasar");
  const detail = document.querySelector("#coin-detail");
  detail.hidden = false;
  document.querySelector("#coin-detail-logo").innerHTML =
    '<span class="coin-fallback">' + coin.sym.slice(0, 2) + '</span>' +
    '<svg class="coin-logo" focusable="false" aria-hidden="true"><use href="#' + (coin.logo || ("coin-" + coin.key)) + '"></use></svg>';
  detailCoin = coin;
  const isStock = STOCKS.includes(coin);
  document.querySelector("#stock-trade").hidden = !isStock;
  document.querySelector("#crypto-detail").hidden = isStock;
  document.querySelector("#coin-detail-title").textContent = coin.sym;
  document.querySelector("#coin-detail-company").textContent =
    coin.name + (isStock ? " · NASDAQ · saham asli AS" : " · Crypto");
  const dq = prices[coin.key];
  renderDetailStats(coin, dq);
  document.querySelector("#stock-footer").textContent = coin.sym + " Grafik · " +
    (dq && usdIdr ? fmtIdr(dq.usd*usdIdr) + " · " : "") +
    (isStock ? "referensi Nasdaq" : "harga nyata Coinbase/CoinGecko") +
    (dq && dq.asOf ? " · " + dq.asOf : "") + " · Simulasi / belum aktif";
  const ct=document.querySelector("#crypto-tab-empty");
  if(ct) ct.textContent="Belum ada transaksi "+coin.sym+". Saldo tidak ditampilkan — Simulasi / belum aktif.";
  document.querySelectorAll("[data-crypto-tab]").forEach((b)=>b.classList.toggle("active",b.dataset.cryptoTab==="history"));
  updateStockEstimate();
  const quote = prices[coin.key];
  const quoteWhen = quote && quote.asOf
    ? " (" + new Date(quote.asOf).toLocaleString("id-ID",
        { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }) + " WIB)"
    : "";
  document.querySelector("#coin-detail-note").textContent = STOCKS.includes(coin)
    ? "Saham asli AS, harga sesuai quote Nasdaq" +
      (quote && quote.asOf ? " (" + quote.asOf + ")" : "") +
      ". Trading Simulasi / belum aktif — tidak ada kepemilikan atau order asli."
    : "Crypto asli, harga nyata dari " +
      (quote && quote.source === "coingecko" ? "CoinGecko" : "Coinbase") + quoteWhen +
      ". Saldo tidak ditampilkan. Terima/Kirim Simulasi / belum aktif.";
  document.querySelector("#coin-risk-note").textContent = STOCKS.includes(coin)
    ? "⚠️ Risiko saham: volatilitas & jam bursa — di luar jam Nasdaq harga adalah penutupan terakhir. Bukan saran keuangan."
    : "⚠️ Risiko crypto: volatilitas tinggi, likuiditas & slippage, token tipis rawan honeypot. Bukan saran keuangan.";
  const select = document.querySelector("#coin-network");
  select.innerHTML = coin.networks.map((n) => "<option>" + n + "</option>").join("");
  detail.scrollTop=0;
  chartSlots["coin-chart"].key = key;
  renderChart("coin-chart");
}
document.querySelector("#coin-detail-close").addEventListener("click", () => {
  document.querySelector("#coin-detail").hidden = true;
});
document.querySelectorAll("[data-crypto-action]").forEach((b)=>b.addEventListener("click",()=>{
  if(!detailCoin) return;
  if(b.dataset.cryptoAction==="trading"){
    document.querySelector("#coin-detail").hidden=true;
    pasarCat="lintas";
    document.querySelectorAll("[data-cat]").forEach((x)=>x.classList.toggle("active",x.dataset.cat==="lintas"));
    const from=document.querySelector("#lintas-from");
    if(from){ from.value=detailCoin.key; fillLintasChains(); }
    showTab("pasar"); renderCoins(); updateLintas();
  } else {
    document.querySelector("#coin-mode-note").textContent =
      (b.dataset.cryptoAction==="deposit"?"Deposit ":"Transfer ")+detailCoin.sym+
      ": Simulasi / belum aktif — alamat dan pengiriman asli belum tersedia di kandidat Mainnet ini.";
  }
}));
document.querySelectorAll("[data-crypto-tab]").forEach((b)=>b.addEventListener("click",()=>{
  document.querySelectorAll("[data-crypto-tab]").forEach((x)=>x.classList.toggle("active",x===b));
  const el=document.querySelector("#crypto-tab-empty");
  if(!detailCoin||!el) return;
  el.textContent = b.dataset.cryptoTab==="info"
    ? detailCoin.name+" ("+detailCoin.sym+") · Crypto · chain: "+detailCoin.networks.join(", ")+
      ". Harga referensi nyata, saldo tidak ditampilkan, Simulasi / belum aktif."
    : "Belum ada transaksi "+detailCoin.sym+". Saldo tidak ditampilkan — Simulasi / belum aktif.";
}));

// Indicators computed from real candles only; insufficient data -> null
// series and an honest legend label, never invented values.
function emaSeries(values, period) {
  if (values.length < period) return null;
  const k = 2 / (period + 1), out = new Array(values.length).fill(null);
  let ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) { ema = values[i] * k + ema * (1 - k); out[i] = ema; }
  return out;
}
function smaSeries(values, period) {
  if (values.length < period) return null;
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}
function rsiSeries(closes, period = 14) {
  if (closes.length < period + 1) return null;
  const out = new Array(closes.length).fill(null);
  let gain = 0, loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) gain += d; else loss -= d;
  }
  gain /= period; loss /= period;
  out[period] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}
function macdSeries(closes) {
  const fast = emaSeries(closes, 12), slow = emaSeries(closes, 26);
  if (!fast || !slow) return null;
  const macd = closes.map((_, i) => fast[i] !== null && slow[i] !== null ? fast[i] - slow[i] : null);
  const vals = macd.filter((v) => v !== null);
  const sig = emaSeries(vals, 9);
  if (!sig) return null;
  const signal = new Array(closes.length).fill(null);
  let j = 0;
  macd.forEach((v, i) => { if (v !== null) signal[i] = sig[j++]; });
  return { macd, signal };
}
function bollSeries(closes, period = 20, mult = 2) {
  const mid = smaSeries(closes, period);
  if (!mid) return null;
  const upper = new Array(closes.length).fill(null), lower = new Array(closes.length).fill(null);
  for (let i = period - 1; i < closes.length; i++) {
    const slice = closes.slice(i - period + 1, i + 1);
    const sd = Math.sqrt(slice.reduce((a, v) => a + (v - mid[i]) ** 2, 0) / period);
    upper[i] = mid[i] + mult * sd; lower[i] = mid[i] - mult * sd;
  }
  return { mid, upper, lower };
}
function vwapSeries(candles) {
  if (!candles.some((c) => c.v > 0)) return null;
  let pv = 0, vol = 0;
  return candles.map((c) => {
    const typical = ((Number.isFinite(c.h) ? c.h : c.c) + (Number.isFinite(c.l) ? c.l : c.c) + c.c) / 3;
    pv += typical * (c.v || 0); vol += c.v || 0;
    return vol > 0 ? pv / vol : null;
  });
}
function sarSeries(candles) {
  if (candles.length < 5) return null;
  const out = new Array(candles.length).fill(null);
  let up = candles[1].c >= candles[0].c, af = 0.02;
  let ep = up ? candles[0].h : candles[0].l, sar = up ? candles[0].l : candles[0].h;
  for (let i = 1; i < candles.length; i++) {
    sar = sar + af * (ep - sar);
    const c = candles[i];
    if (up) {
      if (c.l < sar) { up = false; sar = ep; ep = c.l; af = 0.02; }
      else if (c.h > ep) { ep = c.h; af = Math.min(af + 0.02, 0.2); }
    } else {
      if (c.h > sar) { up = true; sar = ep; ep = c.h; af = 0.02; }
      else if (c.l < ep) { ep = c.l; af = Math.min(af + 0.02, 0.2); }
    }
    out[i] = sar;
  }
  return out;
}
function kdjSeries(candles, period = 9) {
  if (candles.length < period) return null;
  const K = new Array(candles.length).fill(null), D = new Array(candles.length).fill(null),
    J = new Array(candles.length).fill(null);
  let k = 50, d = 50;
  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1);
    const hi = Math.max(...slice.map((c) => Number.isFinite(c.h) ? c.h : c.c));
    const lo = Math.min(...slice.map((c) => Number.isFinite(c.l) ? c.l : c.c));
    const rsv = hi === lo ? 50 : (candles[i].c - lo) / (hi - lo) * 100;
    k = 2 / 3 * k + 1 / 3 * rsv; d = 2 / 3 * d + 1 / 3 * k;
    K[i] = k; D[i] = d; J[i] = 3 * k - 2 * d;
  }
  return { K, D, J };
}
function lastVal(series) {
  if (!series) return null;
  for (let i = series.length - 1; i >= 0; i--) if (series[i] !== null) return series[i];
  return null;
}
function fmtInd(v) {
  return v === null || !Number.isFinite(v) ? "data belum cukup"
    : v.toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 4 : 2 });
}
function renderIndLegend(candles) {
  const el = document.querySelector("#coin-ind-legend");
  if (!el) return;
  if (!candles || candles.length < 2) { el.textContent = "Memuat data nyata…"; return; }
  const closes = candles.map((c) => c.c), vols = candles.map((c) => c.v || 0);
  const parts = [], missing = [];
  const add = (label, val, color) => {
    if (val === null) missing.push(label);
    else parts.push('<span style="color:' + color + '">' + label + ":" + fmtInd(val) + "</span>");
  };
  if (chartPref.inds.includes("EMA")) {
    add("EMA5", lastVal(emaSeries(closes, 5)), "#f5c542");
    add("EMA10", lastVal(emaSeries(closes, 10)), "#f472b6");
    add("EMA20", lastVal(emaSeries(closes, 20)), "#38bdf8");
  }
  if (chartPref.inds.includes("MA")) {
    add("MA5", lastVal(smaSeries(closes, 5)), "#f5c542");
    add("MA10", lastVal(smaSeries(closes, 10)), "#f472b6");
    add("MA20", lastVal(smaSeries(closes, 20)), "#38bdf8");
  }
  if (chartPref.inds.includes("VOL")) {
    if (vols.some((v) => v > 0)) {
      add("VOL", vols[vols.length - 1], "#c9bfe8");
      add("MA5", lastVal(smaSeries(vols, 5)), "#f5c542");
      add("MA10", lastVal(smaSeries(vols, 10)), "#f472b6");
    } else missing.push("VOL (volume per candle tidak tersedia dari sumber ini)");
  }
  if (chartPref.inds.includes("RSI")) add("RSI(14)", lastVal(rsiSeries(closes)), "#f5c542");
  if (chartPref.inds.includes("MACD")) {
    const m = macdSeries(closes);
    add("MACD", m ? lastVal(m.macd) : null, "#38bdf8");
    if (m) add("Signal", lastVal(m.signal), "#f472b6");
  }
  if (chartPref.inds.includes("KDJ")) {
    const kdj = kdjSeries(candles);
    add("K", kdj ? lastVal(kdj.K) : null, "#f5c542");
    if (kdj) { add("D", lastVal(kdj.D), "#38bdf8"); add("J", lastVal(kdj.J), "#f472b6"); }
  }
  if (chartPref.inds.includes("BOLL")) {
    const b = bollSeries(closes);
    add("BOLL atas", b ? lastVal(b.upper) : null, "#38bdf8");
    if (b) add("BOLL bawah", lastVal(b.lower), "#f472b6");
  }
  if (chartPref.inds.includes("VWAP")) add("VWAP", lastVal(vwapSeries(candles)), "#a78bfa");
  if (chartPref.inds.includes("SAR")) add("SAR", lastVal(sarSeries(candles)), "#34d399");
  el.innerHTML = parts.join(" ") +
    (missing.length ? ' <span class="ind-missing">' + missing.join(", ") +
      ": data belum cukup di timeframe ini</span>" : "");
}

function drawChart(canvas, candles, type, inds = []) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  if (!candles || candles.length < 2) {
    ctx.fillStyle = "#c9bfe8";
    ctx.font = "600 22px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("Memuat data nyata…", W / 2, H / 2);
    return;
  }
  const closes = candles.map((c) => c.c);
  const highs = candles.map((c) => Number.isFinite(c.h) ? c.h : c.c);
  const lows = candles.map((c) => Number.isFinite(c.l) ? c.l : c.c);
  const vols = candles.map((c) => c.v || 0);
  const hasVol = vols.some((v) => v > 0);
  // Sub-panels (Bitget-style): VOL / RSI / MACD / KDJ under the price panel.
  const panels = [];
  if (inds.includes("VOL") && hasVol) panels.push("VOL");
  if (inds.includes("RSI") && rsiSeries(closes)) panels.push("RSI");
  if (inds.includes("MACD") && macdSeries(closes)) panels.push("MACD");
  if (inds.includes("KDJ") && kdjSeries(candles)) panels.push("KDJ");
  const panelH = panels.length ? Math.floor(H * 0.16) : 0;
  const priceH = H - panelH * panels.length;
  const min = Math.min(...lows), max = Math.max(...highs);
  const pad = (max - min) * 0.08 || max * 0.01 || 1;
  const y = (v) => priceH - 12 - ((v - (min - pad)) / ((max + pad) - (min - pad))) * (priceH - 24);
  const stepX = (W - 16) / candles.length;
  const xAt = (i) => 8 + stepX * (i + 0.5);
  ctx.strokeStyle = "#3d2f63"; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(0, (priceH / 4) * i); ctx.lineTo(W, (priceH / 4) * i); ctx.stroke();
  }
  // Price axis labels (real max/min/last).
  ctx.fillStyle = "#9d8fc7"; ctx.font = "600 17px system-ui"; ctx.textAlign = "right";
  ctx.fillText(fmtInd(max), W - 4, 20);
  ctx.fillText(fmtInd(min), W - 4, priceH - 6);
  const drawLine = (series, color, width = 2, yFn = y) => {
    if (!series) return;
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = "round";
    ctx.beginPath(); let started = false;
    series.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) return;
      if (!started) { ctx.moveTo(xAt(i), yFn(v)); started = true; }
      else ctx.lineTo(xAt(i), yFn(v));
    });
    ctx.stroke();
  };
  if (type === "candle") {
    const bodyW = Math.max(2, Math.min(14, stepX * 0.62));
    candles.forEach((c, i) => {
      const x = xAt(i);
      const o = Number.isFinite(c.o) ? c.o : c.c;
      const upCandle = c.c >= o;
      ctx.strokeStyle = upCandle ? "#22d3ee" : "#f472b6";
      ctx.fillStyle = upCandle ? "#22d3ee" : "#f472b6";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, y(highs[i])); ctx.lineTo(x, y(lows[i])); ctx.stroke();
      const top = y(Math.max(o, c.c)), bottom = y(Math.min(o, c.c));
      ctx.fillRect(x - bodyW / 2, top, bodyW, Math.max(2, bottom - top));
    });
  } else {
    const up = closes[closes.length - 1] >= closes[0];
    drawLine(closes, up ? "#34d399" : "#fb7185", 3);
  }
  // Overlays computed from the same real candles.
  if (inds.includes("EMA")) {
    drawLine(emaSeries(closes, 5), "#f5c542");
    drawLine(emaSeries(closes, 10), "#f472b6");
    drawLine(emaSeries(closes, 20), "#38bdf8");
  }
  if (inds.includes("MA")) {
    drawLine(smaSeries(closes, 5), "#f5c542");
    drawLine(smaSeries(closes, 10), "#f472b6");
    drawLine(smaSeries(closes, 20), "#38bdf8");
  }
  if (inds.includes("BOLL")) {
    const b = bollSeries(closes);
    if (b) { drawLine(b.upper, "#38bdf8", 1.5); drawLine(b.mid, "#c9bfe8", 1.5); drawLine(b.lower, "#f472b6", 1.5); }
  }
  if (inds.includes("VWAP")) drawLine(vwapSeries(candles), "#a78bfa", 2);
  if (inds.includes("SAR")) {
    const sar = sarSeries(candles);
    if (sar) {
      ctx.fillStyle = "#34d399";
      sar.forEach((v, i) => { if (v !== null) { ctx.beginPath(); ctx.arc(xAt(i), y(v), 2.2, 0, 7); ctx.fill(); } });
    }
  }
  // Sub-panels.
  panels.forEach((name, pi) => {
    const top = priceH + pi * panelH, bottom = top + panelH - 6;
    ctx.strokeStyle = "#3d2f63"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); ctx.stroke();
    ctx.fillStyle = "#9d8fc7"; ctx.font = "700 16px system-ui"; ctx.textAlign = "left";
    ctx.fillText(name === "RSI" ? "RSI(14)" : name, 6, top + 18);
    const scale = (vals, lo, hi) => (v) =>
      bottom - ((v - lo) / ((hi - lo) || 1)) * (bottom - top - 22);
    if (name === "VOL") {
      const vmax = Math.max(...vols) || 1;
      const yv = scale(vols, 0, vmax);
      const bodyW = Math.max(2, Math.min(14, stepX * 0.62));
      candles.forEach((c, i) => {
        const o = Number.isFinite(c.o) ? c.o : c.c;
        ctx.fillStyle = c.c >= o ? "rgba(34,211,238,.55)" : "rgba(244,114,182,.55)";
        ctx.fillRect(xAt(i) - bodyW / 2, yv(vols[i]), bodyW, Math.max(1, bottom - yv(vols[i])));
      });
      drawLine(smaSeries(vols, 5), "#f5c542", 1.5, yv);
      drawLine(smaSeries(vols, 10), "#f472b6", 1.5, yv);
    } else if (name === "RSI") {
      const rsi = rsiSeries(closes), yr = scale(rsi, 0, 100);
      ctx.strokeStyle = "#3d2f63";
      [30, 70].forEach((lv) => { ctx.beginPath(); ctx.moveTo(0, yr(lv)); ctx.lineTo(W, yr(lv)); ctx.stroke(); });
      drawLine(rsi, "#f5c542", 2, yr);
    } else if (name === "MACD") {
      const m = macdSeries(closes);
      const vals = [...m.macd, ...m.signal].filter((v) => v !== null);
      const ym = scale(vals, Math.min(...vals, 0), Math.max(...vals, 0));
      ctx.strokeStyle = "#3d2f63";
      ctx.beginPath(); ctx.moveTo(0, ym(0)); ctx.lineTo(W, ym(0)); ctx.stroke();
      const bodyW = Math.max(2, Math.min(10, stepX * 0.5));
      m.macd.forEach((v, i) => {
        if (v === null || m.signal[i] === null) return;
        const hist = v - m.signal[i];
        ctx.fillStyle = hist >= 0 ? "rgba(52,211,153,.6)" : "rgba(251,113,133,.6)";
        ctx.fillRect(xAt(i) - bodyW / 2, Math.min(ym(0), ym(hist)), bodyW,
          Math.max(1, Math.abs(ym(hist) - ym(0))));
      });
      drawLine(m.macd, "#38bdf8", 2, ym);
      drawLine(m.signal, "#f472b6", 2, ym);
    } else if (name === "KDJ") {
      const kdj = kdjSeries(candles), yk = scale(kdj.K, 0, 100);
      drawLine(kdj.K, "#f5c542", 2, yk);
      drawLine(kdj.D, "#38bdf8", 2, yk);
      drawLine(kdj.J, "#f472b6", 1.5, yk);
    }
  });
}

async function loadCandles(key, tf) {
  const cacheKey = key + ":" + (tf || chartPref.tf);
  if (candleCache[cacheKey]) return candleCache[cacheKey];
  try {
    const res = await fetch("/api/candles?symbol=" + encodeURIComponent(key.toUpperCase()) +
      "&tf=" + encodeURIComponent(tf || chartPref.tf));
    const data = await res.json();
    candleCache[cacheKey] = { ...data,
      candles: Array.isArray(data.candles) ? data.candles : [] };
  } catch {
    candleCache[cacheKey] = { candles: [], source: "unavailable", stale: true };
  }
  return candleCache[cacheKey];
}


// ---------- Futures/Perpetual simulation panel ----------
function futKey(){ const v=document.querySelector("#fut-pair").value; return v; }
function updateFutures(){
  const key=futKey(); const coin=COINS.find(c=>c.key===key); const q=prices[key];
  document.querySelector("#fut-title").textContent =
    (coin?coin.sym:key.toUpperCase()) + (STOCKS.includes(coin)?" / USD":"USDT Perp");
  const pe=document.querySelector("#fut-price"), ce=document.querySelector("#fut-change");
  pe.textContent=q?fmtUsd(q.usd):"—"; pe.className=q?(q.change24h>=0?"up":"down"):"";
  ce.textContent=q?(q.change24h>=0?"+":"")+q.change24h.toFixed(2)+"%":"—";
  ce.className=q?(q.change24h>=0?"up":"down"):"";
  const lp=document.querySelector("#fut-limit-price");
  if(q && !lp.dataset.touched) lp.value=q.usd;
  const amt=Number(document.querySelector("#fut-amount").value);
  const lev=Number(document.querySelector("#fut-leverage").value.replace("x",""))||1;
  document.querySelector("#fut-margin").textContent =
    Number.isFinite(amt)&&amt>0 ? fmtUsd(amt/lev)+" (simulasi)" : "—";
  document.querySelector("#fut-liq").textContent = q ?
    "±"+(100/lev).toFixed(1)+"% gerakan berlawanan (kasar, simulasi)" : "—";
}
document.querySelector("#fut-pair").addEventListener("change",async()=>{
  delete document.querySelector("#fut-limit-price").dataset.touched;
  updateFutures();
  chartSlots["fut-chart"].key = futKey(); renderChart("fut-chart");
});
document.querySelector("#fut-limit-price").addEventListener("input",e=>{e.target.dataset.touched="1";});
["#fut-amount","#fut-leverage"].forEach(sel=>
  document.querySelector(sel).addEventListener("input",updateFutures));
document.querySelector("#fut-slider").addEventListener("input",e=>{
  document.querySelector("#fut-amount").value=String(Number(e.target.value)*4);
  updateFutures();
});
document.querySelectorAll("[data-fut-mode]").forEach(b=>b.addEventListener("click",()=>{
  document.querySelectorAll("[data-fut-mode]").forEach(x=>x.classList.toggle("active",x===b));
}));
document.querySelector("#fut-margin-mode").addEventListener("click",e=>{
  e.target.textContent = e.target.textContent==="Cross" ? "Isolated" : "Cross";
});
document.querySelector("#fut-tpsl").addEventListener("change",e=>{
  document.querySelector("#fut-tpsl-fields").hidden=!e.target.checked;
});
document.querySelectorAll("[data-fut-tab]").forEach(b=>b.addEventListener("click",()=>{
  document.querySelectorAll("[data-fut-tab]").forEach(x=>x.classList.toggle("active",x===b));
  document.querySelector("#fut-tab-empty").textContent =
    b.dataset.futTab==="orders" ? "Tidak ada order terbuka. Futures Simulasi / belum aktif."
    : b.dataset.futTab==="assets" ? "Saldo tidak ditampilkan. Tidak ada aset futures asli."
    : "Tidak ada posisi. Futures Simulasi / belum aktif — tidak ada posisi atau order asli.";
}));

async function loadMarket() {
  renderCoins();
  try {
    const res = await fetch("/api/prices");
    const data = await res.json();
    prices = {};
    usdIdr = Number.isFinite(data.usdIdr) && data.usdIdr > 0 ? data.usdIdr : null;
    for (const [k, v] of Object.entries(data.prices || {})) {
      if (v && Number.isFinite(v.usd) && v.usd > 0 && Number.isFinite(v.change24h)) prices[k] = v;
    }
    const nvdaQuote = prices.nvda;
    const asOf = nvdaQuote && nvdaQuote.asOf ? " Quote Nasdaq terakhir: " + nvdaQuote.asOf +
      (nvdaQuote.realtime ? " (real-time)." : " (bursa tutup = harga penutupan terakhir).") : "";
    updateFutures(); updateLintas(); updateSwap(); loadFuturesData();
    priceStatus.textContent = (data.stale
      ? "Sebagian harga referensi tidak tersedia saat ini."
      : "Harga saham sesuai quote Nasdaq; crypto dari Coinbase/CoinGecko. Hanya referensi, trading belum aktif.") + asOf;
  } catch {
    updateFutures(); updateLintas(); updateSwap(); loadFuturesData();
    priceStatus.textContent = "Harga referensi tidak dapat dimuat saat ini.";
  }
  renderCoins();
  renderNotifications();
  if (!Object.keys(prices).length) setTimeout(loadMarket, 12000); // retry until real data arrives
  if (detailCoin && !document.querySelector("#coin-detail").hidden) {
    renderDetailStats(detailCoin, prices[detailCoin.key]);
    updateStockEstimate();
  }
renderChart("price-chart");
}


// ---------- In-app notifications (bell) from real data, not push ----------
// Generated from loaded prices/news + security/status reminders. Read state
// is the only thing kept in localStorage (a timestamp, never balances).
const NOTIF_READ_KEY = "agentpay-notif-read-at";
let notifItems = [];
function buildNotifications() {
  const items = [];
  const movers = COINS.filter((c) => prices[c.key] && Math.abs(prices[c.key].change24h) >= 2)
    .sort((a, b) => Math.abs(prices[b.key].change24h) - Math.abs(prices[a.key].change24h));
  for (const c of movers.slice(0, 4)) {
    const p = prices[c.key];
    items.push({ id: "move-" + c.key, icon: p.change24h >= 0 ? "📈" : "📉",
      text: c.sym + " " + (p.change24h >= 0 ? "naik +" : "turun ") +
        p.change24h.toFixed(2) + "% dalam 24 jam, sekarang " + fmtUsd(p.usd) +
        " (" + (STOCKS.includes(c) ? "saham AS · Nasdaq" : "crypto") + "). " +
        "Volatilitas tinggi — hati-hati risiko & likuiditas." });
  }
  for (const n of newsItems.slice(0, 3)) {
    items.push({ id: "news-" + n.title.slice(0, 40), icon: "📰",
      text: "[" + (n.category === "btc" ? "BTC" : "Saham") + "] " + n.title +
        " (" + n.source + ")" });
  }
  items.push({ id: "security", icon: "🛡️",
    text: "Pengingat keamanan: jangan bagikan seed phrase, passphrase, " +
      "private key, atau OTP ke siapa pun." });
  items.push({ id: "status", icon: "ℹ️",
    text: "Pembayaran Pi belum aktif (kandidat Mainnet). Harga & berita nyata, " +
      "trading Simulasi — jangan kirim dana asli." });
  return items;
}
function renderNotifications() {
  notifItems = buildNotifications();
  const list = document.querySelector("#notif-list");
  const badge = document.querySelector("#notif-badge");
  if (!list || !badge) return;
  const readAt = Number(localStorage.getItem(NOTIF_READ_KEY) || 0);
  const unread = readAt && Date.now() - readAt < 6 * 3600 * 1000 ? 0 : notifItems.length;
  badge.textContent = String(unread);
  badge.hidden = unread === 0;
  list.innerHTML = "";
  for (const n of notifItems) {
    const el = document.createElement("p");
    el.className = "notif-item";
    el.textContent = n.icon + " " + n.text;
    list.appendChild(el);
  }
}
const notifBell = document.querySelector("#notif-bell");
const notifPanel = document.querySelector("#notif-panel");
if (notifBell && notifPanel) notifBell.addEventListener("click", () => {
  notifPanel.hidden = !notifPanel.hidden;
  notifBell.setAttribute("aria-expanded", String(!notifPanel.hidden));
  if (!notifPanel.hidden) renderNotifications();
});
const notifRead = document.querySelector("#notif-read");
if (notifRead) notifRead.addEventListener("click", () => {
  localStorage.setItem(NOTIF_READ_KEY, String(Date.now()));
  renderNotifications();
});

// ---------- Terminal 3 privacy session (backend status only) ----------
// The server key never reaches the browser. Until the backend verifies a
// live session (t3Live:true) the card stays "Belum aktif". Even when live,
// this is identity/privacy only — Pi payments remain belum aktif.
async function loadNews() {
  const box = document.querySelector("#news-list");
  const status = document.querySelector("#news-status");
  if (!box) return;
  try {
    const res = await fetch("/api/news");
    const data = await res.json();
    const items = Array.isArray(data.items) ? data.items : [];
    if (!items.length) throw new Error("empty");
    newsItems = items;
    box.innerHTML = items.map((n) => {
      const when = n.published_at
        ? new Date(n.published_at).toLocaleString("id-ID",
            { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }) + " WIB"
        : "waktu tidak tersedia";
      const esc = (t) => String(t).replace(/[&<>"']/g,
        (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
      return '<a class="news-item" href="' + esc(n.link) + '" target="_blank" rel="noopener noreferrer">' +
        '<span class="news-cat">' + (n.category === "btc" ? "BTC" : "Saham") + "</span>" +
        "<strong>" + esc(n.title) + "</strong>" +
        "<small>" + esc(n.source) + " · " + when + "</small></a>";
    }).join("");
    renderNotifications();
    if (status) status.textContent = data.stale
      ? "Berita terakhir yang berhasil dimuat; sumber sedang tidak dapat dijangkau."
      : "Sumber: CNBC Markets (saham) dan Cointelegraph (BTC). Ketuk judul untuk membaca aslinya.";
  } catch {
    box.innerHTML = '<p class="warn">Berita belum tersedia saat ini. Coba lagi nanti.</p>';
    if (status) status.textContent = "Sumber berita sedang tidak dapat dijangkau.";
  }
}

async function loadTerminal3Status() {
  const tag = document.querySelector("#t3-tag");
  const status = document.querySelector("#t3-status");
  if (!tag || !status) return;
  try {
    const res = await fetch("/api/terminal3/status");
    const data = await res.json();
    if (data && data.t3Live === true) {
      tag.textContent = "Sesi privasi aktif · Pembayaran belum aktif";
      status.textContent =
        "Sesi privasi Terminal 3 terverifikasi di server. " +
        "Pembayaran Pi tetap belum aktif.";
    } else {
      tag.textContent = "Belum aktif";
      status.textContent =
        "Terminal 3 belum aktif di server. Pembayaran Pi juga belum aktif.";
    }
  } catch {
    tag.textContent = "Belum aktif";
    status.textContent =
      "Status Terminal 3 tidak dapat diperiksa. Dianggap belum aktif.";
  }
}

// ---------- PrivCheck supporting demo (inside AgentPay) ----------
// Text goes only to this app's /api/privcheck/analyze for best-effort
// redaction + scoring; it is not stored and not sent to Terminal 3.
// Result is rendered with textContent only (never innerHTML), so pasted
// text cannot inject markup. Pi payments remain belum aktif.
const PRIVCHECK_SAMPLE =
  "Perjanjian layanan antara pihak klien dan vendor. Pembayaran invoice " +
  "dilakukan dalam 14 days setelah pekerjaan selesai. Ketentuan " +
  "confidential dan liability berlaku untuk kedua pihak. " +
  "Kontak contoh: dummy@example.com, telepon 0812-0000-0000, " +
  "Jl. Contoh No. 1. Catatan dummy: token=contoh-bukan-secret-asli.";
document.querySelector("#privcheck-sample").addEventListener("click", () => {
  document.querySelector("#privcheck-text").value = PRIVCHECK_SAMPLE;
  document.querySelector("#privcheck-status").textContent =
    "Contoh dummy terisi. Klik Cek dengan PrivCheck.";
});
document.querySelector("#privcheck-run").addEventListener("click", async () => {
  const status = document.querySelector("#privcheck-status");
  const resultEl = document.querySelector("#privcheck-result");
  const text = document.querySelector("#privcheck-text").value;
  const docType = document.querySelector("#privcheck-type").value;
  if (!text.trim()) {
    status.textContent = "Isi teks contoh dulu, atau klik Isi contoh dummy.";
    return;
  }
  status.textContent = "Memeriksa dengan PrivCheck…";
  resultEl.hidden = true;
  try {
    const res = await fetch("/api/privcheck/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, docType }),
    });
    const data = await res.json();
    if (!data.ok) {
      status.textContent =
        data.error === "rate_limited"
          ? "Terlalu sering. Tunggu sebentar lalu coba lagi."
          : data.error === "text_too_long"
            ? "Teks terlalu panjang (maks 8.000 karakter)."
            : "Pemeriksaan ditolak: " + (data.error || "tidak diketahui");
      return;
    }
    const a = data.analysis || {};
    const t3 = data.terminal3 || {};
    const lines = [
      "Skor: " + a.score + "/100 (grade " + a.grade + ", " + a.wordCount + " kata)",
      "Disamarkan: " + data.totalRedacted + " item" +
        (data.redactions && data.redactions.length
          ? " (" + data.redactions.map((r) => r.type + " x" + r.count).join(", ") + ")"
          : ""),
      "Terminal 3: " + (t3.t3Live ? "sesi sandbox aktif di server" : "belum aktif") +
        " · teks tidak dikirim ke Terminal 3 · tidak disimpan",
      "Pembayaran Pi: belum aktif",
      "SHA-256 teks tersamar: " + data.auditHash,
      "",
      "Teks tersamar:",
      data.redactedText,
    ];
    if (a.improvements && a.improvements.length) {
      lines.push("", "Saran:", ...a.improvements.map((s) => "- " + s));
    }
    resultEl.textContent = lines.join("\n");
    resultEl.hidden = false;
    status.textContent = "Selesai. Hasil di bawah ini hanya ditampilkan, tidak disimpan.";
  } catch {
    status.textContent = "Pemeriksaan gagal dihubungi. Coba lagi.";
  }
});

// ---------- Login ----------
function showHome(username) {
  const name = username || "Pengguna Pi";
  document.querySelector("#username").textContent = name;
  document.querySelector("#username-home").textContent = name;
  loginScreen.hidden = true;
  homeScreen.hidden = false;
  loadMarket();
  loadNews();
  loadTerminal3Status();
}

loginButton.addEventListener("click", async () => {
  if (!window.Pi) {
    authStatus.textContent = "Pi SDK tidak tersedia. Buka halaman ini di Pi Browser.";
    return;
  }
  loginButton.disabled = true;
  authStatus.textContent = "Meminta persetujuan Pi…";
  try {
    const auth = await withTimeout(
      window.Pi.authenticate(["username"], onIncompletePaymentFound),
      30000,
      "Login Pi tidak merespons dalam 30 detik. Pastikan URL aplikasi sudah terdaftar di Pi Developers, lalu coba lagi di Pi Browser."
    );
    const response = await fetch("/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ access_token: auth.accessToken }),
    });
    const result = await response.json();
    if (result.authenticated) {
      accessToken = auth.accessToken;
      showHome(result.username);
    } else {
      authStatus.textContent = "Login gagal diverifikasi: " + (result.reason || "tidak diketahui");
    }
  } catch (error) {
    authStatus.textContent = "Login dibatalkan atau gagal: " + (error.message || error);
  } finally {
    loginButton.disabled = false;
  }
});

// ---------- Contact: copy Discord username (no invented profile URL) ----------
document.querySelector("#copy-discord").addEventListener("click", async () => {
  const username = document.querySelector("#discord-username").textContent.trim();
  const contactStatus = document.querySelector("#contact-status");
  try {
    await navigator.clipboard.writeText(username);
    contactStatus.textContent = "Username Discord tersalin: " + username;
  } catch {
    contactStatus.textContent = "Salin manual username Discord: " + username;
  }
});

// ---------- Invoice safety check only (never creates a payment) ----------
const invoiceChecksEl=document.querySelector("#invoice-checks");
const invoiceLogEl=document.querySelector("#invoice-decision-log");
const exceptionEl=document.querySelector("#exception-review");
function newNonce(){return window.crypto&&crypto.randomUUID?crypto.randomUUID():"n-"+Date.now()+"-"+Math.random().toString(36).slice(2);}
async function runInvoiceCheck({nonce,expires_at,label}){
 const merchant=document.querySelector("#merchant").value.trim();
 const amount=document.querySelector("#amount").value;
 const limit=document.querySelector("#limit").value;
 const response=await fetch("/api/invoice/check",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({access_token:accessToken,merchant,amount,limit,nonce,expires_at})});
 const result=await response.json();
 checkStatus.textContent=(result.approved?"LOLOS: ":"DITOLAK: ")+(result.reason||"invoice tidak valid");
 invoiceChecksEl.replaceChildren(...(result.checks||[]).map(c=>{const li=document.createElement("p");li.className="warn";li.textContent=(c.passed?"✓ ":"✕ ")+c.label+" — "+c.reason;return li;}));
 const li=document.createElement("li");li.textContent=(label?label+": ":"")+(result.approved?"Lolos pemeriksaan (pembayaran belum dibuat)":"Ditolak")+" — "+(result.reason||"");
 invoiceLogEl.append(li);
 exceptionEl.hidden=!!result.approved;
 return result;
}
document.querySelector("#check").addEventListener("click",async()=>{checkStatus.textContent="Memeriksa invoice…";try{await runInvoiceCheck({nonce:newNonce(),expires_at:Math.floor(Date.now()/1000)+600,label:"Invoice"});}catch{checkStatus.textContent="Pemeriksaan gagal dihubungi. Coba lagi.";}});
document.querySelector("#check-scenarios").addEventListener("click",async()=>{
 invoiceLogEl.replaceChildren();checkStatus.textContent="Menjalankan uji invoice…";
 const nonce=newNonce(),now=Math.floor(Date.now()/1000);
 try{
  await runInvoiceCheck({nonce,expires_at:now+600,label:"1 Lolos"});
  await runInvoiceCheck({nonce:newNonce(),expires_at:now-60,label:"2 Kedaluwarsa"});
  await runInvoiceCheck({nonce,expires_at:now+600,label:"3 Duplikat"});
 }catch{checkStatus.textContent="Uji invoice gagal dihubungi. Coba lagi.";}
});
document.querySelector("#exception-save").addEventListener("click",()=>{
 const note=document.querySelector("#exception-note").value.trim()||"Review pesanan berulang";
 const li=document.createElement("li");li.textContent="Menunggu review merchant: "+note+" — buat invoice baru/sesuaikan batas, lalu periksa ulang.";
 document.querySelector("#exception-queue").append(li);
});


// ---------- Agentic Wallet prototype (simulation, non-custodial) ----------
// Agent proposes, user rules + approves. No keys, no WD, no payment created.
const AGW_KEY = "agentpay-agentic-v1";
let agwState = window.AgenticWallet ? window.AgenticWallet.createState() : null;
try {
  const savedAgw = JSON.parse(localStorage.getItem(AGW_KEY) || "null");
  if (savedAgw && window.AgenticWallet) agwState = window.AgenticWallet.normalizeState(savedAgw);
} catch {}
function agwSave() { try { localStorage.setItem(AGW_KEY, JSON.stringify(agwState)); } catch {} }
function agwRender(statusText) {
  if (!agwState) return;
  const p = agwState.policy;
  const set = (id, v) => { const el = document.querySelector(id); if (el) el.value = v; };
  const en = document.querySelector("#agw-enabled"); if (en) en.checked = p.enabled;
  set("#agw-per-tx", p.perTxLimitPi); set("#agw-daily", p.dailyLimitPi); set("#agw-daily-usd", p.dailyLimitUsd);
  set("#agw-approval", p.approvalAbovePi); set("#agw-allowlist", p.allowlist.join(", "));
  const st = document.querySelector("#agw-status");
  if (st) st.textContent = statusText || (p.emergencyStop
    ? "⛔ Emergency stop aktif. Agent mati."
    : p.enabled
      ? "Aktif (simulasi): batas harian $" + p.dailyLimitUsd + " (bawaan $10/hari), terpakai $" +
        (agwState.spentTodayUsd || 0).toFixed(2) + " / " + agwState.spentTodayPi +
        " Pi hari ini. WD diblokir."
      : "Agentic Wallet mati secara bawaan.");
  const list = document.querySelector("#agw-intents");
  if (list) {
    list.replaceChildren(...agwState.intents.slice().reverse().map((i) => {
      const li = document.createElement("li");
      li.textContent = i.merchant + " · " + i.amountPi + " Pi" +
        (Number.isFinite(i.amountUsd) ? " (≈$" + i.amountUsd.toFixed(2) + ")" : "") +
        " · " + i.status +
        " — " + (i.reasons || []).join("; ");
      if (i.status === "needs_approval" || i.status === "auto_eligible") {
        const ok = document.createElement("button");
        ok.type = "button"; ok.className = "primary small"; ok.textContent = "Setujui (simulasi)";
        ok.addEventListener("click", () => {
          const r = window.AgenticWallet.decideIntent(agwState, i.id, true);
          agwSave(); agwRender(r.ok ? "Disetujui sebagai simulasi — Pi belum berpindah." : r.reason);
        });
        const no = document.createElement("button");
        no.type = "button"; no.className = "secondary small"; no.textContent = "Tolak";
        no.addEventListener("click", () => {
          window.AgenticWallet.decideIntent(agwState, i.id, false);
          agwSave(); agwRender("Usulan agent ditolak.");
        });
        li.append(" ", ok, " ", no);
      }
      return li;
    }));
  }
  const audit = document.querySelector("#agw-audit");
  if (audit) audit.replaceChildren(...agwState.audit.slice().reverse().map((e) => {
    const li = document.createElement("li");
    li.textContent = new Date(e.at).toLocaleString("id-ID") + " · " + e.event + " · " + e.detail;
    return li;
  }));
}
const agwSaveBtn = document.querySelector("#agw-save");
if (agwSaveBtn && agwState) agwSaveBtn.addEventListener("click", () => {
  const dailyLimitUsd = Number(document.querySelector("#agw-daily-usd").value);
  let approveHigherDailyLimitUsd = false;
  if (dailyLimitUsd > window.AgenticWallet.DEFAULT_DAILY_LIMIT_USD) {
    approveHigherDailyLimitUsd = confirm(
      "⚠️ PERINGATAN RISIKO: kamu menaikkan batas Agentic Wallet di atas bawaan $10/hari menjadi $" +
      dailyLimitUsd + "/hari. Agent bisa mengusulkan transaksi lebih besar dan risiko kerugian naik. " +
      "WD tetap diblokir. Setujui kenaikan ini?");
    if (!approveHigherDailyLimitUsd) {
      agwRender("Kenaikan di atas $10/hari dibatalkan. Batas tetap $" + agwState.policy.dailyLimitUsd + "/hari.");
      return;
    }
  }
  window.AgenticWallet.setPolicy(agwState, {
    dailyLimitUsd, approveHigherDailyLimitUsd,
    enabled: document.querySelector("#agw-enabled").checked,
    emergencyStop: false,
    perTxLimitPi: Number(document.querySelector("#agw-per-tx").value),
    dailyLimitPi: Number(document.querySelector("#agw-daily").value),
    approvalAbovePi: Number(document.querySelector("#agw-approval").value),
    allowlist: document.querySelector("#agw-allowlist").value.split(",")
  });
  agwSave(); agwRender("Aturan tersimpan. Agent tidak bisa mengubah aturan ini.");
});
const agwStopBtn = document.querySelector("#agw-stop");
if (agwStopBtn && agwState) agwStopBtn.addEventListener("click", () => {
  window.AgenticWallet.emergencyStop(agwState);
  agwSave(); agwRender("⛔ Emergency stop: agent dimatikan, usulan pending dibatalkan.");
});
const agwProposeBtn = document.querySelector("#agw-propose");
if (agwProposeBtn && agwState) agwProposeBtn.addEventListener("click", () => {
  const intent = window.AgenticWallet.proposeIntent(agwState, {
    merchant: document.querySelector("#agw-merchant").value,
    amountPi: Number(document.querySelector("#agw-amount").value),
    piPriceUsd: prices.pi ? prices.pi.usd : null,
    purpose: document.querySelector("#agw-purpose").value
  });
  agwSave();
  agwRender("Usulan agent: " + intent.status + " — " + intent.reasons.join("; "));
});
agwRender();


const agwProBtn = document.querySelector("#agw-pro-buy");
function agwRenderPro() {
  const el = document.querySelector("#agw-pro-status");
  if (!el || !agwState) return;
  el.textContent = window.AgenticWallet.isPro(agwState)
    ? "⭐ Agentic Pro aktif (simulasi) sampai " +
      new Date(agwState.proUntil).toLocaleDateString("id-ID") + "."
    : "Paket Gratis. Pro membuka template berulang.";
}
if (agwProBtn && agwState) agwProBtn.addEventListener("click", () => {
  if (!confirm("Simulasi pratinjau: pembayaran Pi belum aktif, tidak ada Pi yang berpindah. Aktifkan Pro simulasi?")) return;
  window.AgenticWallet.grantPro(agwState, { simulated: true });
  agwSave(); agwRenderPro(); agwRender("Agentic Pro simulasi aktif — Pi belum berpindah.");
});
agwRenderPro();
document.querySelectorAll("[data-agw-tool]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!agwState || !window.AgenticWallet) return;
    const merchant = document.querySelector("#agw-merchant").value;
    const amountPi = Number(document.querySelector("#agw-amount").value);
    const purpose = document.querySelector("#agw-purpose").value;
    // Tools run as the AGENT actor, so user-only/forbidden tools must block.
    const r = window.AgenticWallet.runTool(agwState, btn.dataset.agwTool, {
      merchant, amountPi, purpose, people: 2,
      piPriceUsd: prices.pi ? prices.pi.usd : null,
      text: "Merchant: " + merchant + " Total " + amountPi + " Pi " + purpose,
      perTxLimitPi: 100
    }, "agent");
    agwSave(); agwRender();
    const out = document.querySelector("#agw-tool-out");
    if (out) out.textContent = (r.ok ? "✓ " : "✕ Diblokir: ") +
      JSON.stringify(r.ok ? r.result : r.reason, null, 1).slice(0, 900);
  });
});

// Brief loading, then the single login screen.
// Local preview for screenshot QA only: ?preview=1&tab=pasar on localhost.
const params = new URLSearchParams(location.search);
const localPreview =
  (location.hostname === "localhost" || location.hostname === "127.0.0.1") &&
  params.get("preview") === "1";
setTimeout(() => {
  loadingEl.hidden = true;
  if (localPreview) {
    showHome("Pratinjau lokal");
    const tab = params.get("tab");
    if (tab && TABS.includes(tab)) showTab(tab);
    if (params.get("trading")) showTrading(params.get("trading"));
    if (params.get("cat")) {
      const chip = document.querySelector('[data-cat="' + params.get("cat") + '"]');
      if (chip) chip.click();
    }
    if (params.get("lainnya")) showLainnya(params.get("lainnya"));
    if (params.get("d1ai")) { d1aiFab.click(); d1aiAsk(params.get("d1ai")); }
    if (params.get("notif")) notifBell.click();
    if (params.get("coin")) openCoin(params.get("coin"));
  } else {
    loginScreen.hidden = false;
    if (!window.Pi) {
      authStatus.textContent = "Pi SDK tidak tersedia. Buka halaman ini di Pi Browser.";
    }
  }
}, 700);

// ---------- Swap quote (simulation, real market prices) ----------
function swapKey(sym){ return String(sym||"").toLowerCase() === "pi" ? "pi" : String(sym||"").toLowerCase(); }
function updateSwap(){
  const from=document.querySelector("#swap-from"), to=document.querySelector("#swap-to");
  if(!from||!to) return;
  const pf=prices[swapKey(from.value)], pt=prices[swapKey(to.value)];
  const amt=Number(document.querySelector("#swap-amount")?.value);
  const rate=document.querySelector("#swap-rate"), est=document.querySelector("#swap-estimate");
  if(pf&&pt){
    rate.textContent="1 "+from.value+" ≈ "+(pf.usd/pt.usd).toLocaleString("en-US",{maximumFractionDigits:6})+" "+to.value;
    est.textContent=Number.isFinite(amt)&&amt>0 ?
      "≈ "+(amt*pf.usd/pt.usd).toLocaleString("en-US",{maximumFractionDigits:6})+" "+to.value+" (simulasi)" : "—";
  } else { rate.textContent="Memuat harga nyata…"; est.textContent="—"; }
}
["#swap-from","#swap-to","#swap-amount"].forEach(sel=>{
  const el=document.querySelector(sel); if(el) el.addEventListener("input",updateSwap); });
const swapFlip=document.querySelector("#swap-flip");
if(swapFlip) swapFlip.addEventListener("click",()=>{
  const f=document.querySelector("#swap-from"), t=document.querySelector("#swap-to");
  const tmp=f.value; f.value=t.value; t.value=tmp; updateSwap(); });

// ---------- Futures real data (OKX public, reference only) ----------
let futDataKey=null;
async function loadFuturesData(){
  const key=futKey(); if(futDataKey===key) return; futDataKey=key;
  const set=(id,v)=>{ const el=document.querySelector(id); if(el) el.textContent=v; };
  try{
    const res=await fetch("/api/futures?symbol="+encodeURIComponent(key));
    const d=await res.json(); const f=d.futures;
    if(futKey()!==key) return;
    if(!f){ set("#fut-funding","—"); set("#fut-next-funding","—"); set("#fut-oi","—");
      set("#fut-vol","—"); set("#fut-bidask","—");
      const n=document.querySelector("#fut-chart-note");
      if(n && d.note) n.textContent=d.note; return; }
    set("#fut-funding", f.fundingRate!==null ? (f.fundingRate*100).toFixed(4)+"% / 8j (OKX)" : "—");
    set("#fut-next-funding", f.nextFundingTime ? new Date(f.nextFundingTime).toLocaleString("id-ID")+" WIB" : "—");
    set("#fut-oi", f.openInterestUsd!==null ? fmtBig(f.openInterestUsd)+" (OKX)" : "—");
    set("#fut-vol", f.volume24hUsd!==null ? fmtBig(f.volume24hUsd)+" (OKX)" : "—");
    set("#fut-bidask", (f.bid!==null&&f.ask!==null) ? fmtUsd(f.bid)+" / "+fmtUsd(f.ask) : "—");
  }catch{ futDataKey=null; set("#fut-funding","Tidak dapat dimuat (tidak dikarang)"); }
}
document.querySelector("#fut-pair").addEventListener("change",()=>{ futDataKey=null; loadFuturesData(); });

// ---------- Polymarket (Gamma public API, reference only) ----------
let polymarketLoaded=false;
async function loadPolymarket(){
  if(polymarketLoaded) return; polymarketLoaded=true;
  const list=document.querySelector("#polymarket-list");
  const status=document.querySelector("#polymarket-status");
  try{
    const res=await fetch("/api/polymarket"); const d=await res.json();
    const markets=Array.isArray(d.markets)?d.markets:[];
    list.replaceChildren();
    if(!markets.length){ const p=document.createElement("p"); p.className="warn";
      p.textContent=d.note||"Polymarket belum tersedia."; list.appendChild(p); }
    for(const m of markets){
      const row=document.createElement("div"); row.className="asset-row poly-row";
      const main=document.createElement("span"); main.className="asset-main";
      const q=document.createElement("strong"); q.textContent=m.question;
      const sub=document.createElement("small");
      sub.textContent="Vol 24j "+(m.volume24hr?fmtBig(m.volume24hr):"—")+
        " · Likuiditas "+(m.liquidity?fmtBig(m.liquidity):"—")+
        (m.endDate?" · Berakhir "+new Date(m.endDate).toLocaleDateString("id-ID"):"");
      main.append(q,sub);
      const odds=document.createElement("span"); odds.className="asset-price";
      odds.textContent=m.outcomes.map(o=>o.name+" "+(o.price!==null?Math.round(o.price*100)+"%":"—")).join(" · ");
      row.append(main,odds); list.appendChild(row);
    }
    status.textContent=(d.stale?"Data terakhir (stale). ":"")+(d.note||"Sumber: Polymarket Gamma API.");
  }catch{ polymarketLoaded=false;
    status.textContent="Polymarket tidak dapat dimuat saat ini. Tidak dikarang."; }
}

// ---------- Pi Testnet history (public Horizon API, read-only) ----------
async function loadPiTestnetLedger(){
  const el=document.querySelector("#pi-testnet-ledger"); if(!el) return;
  try{
    const d=await (await fetch("/api/pi-testnet")).json();
    el.textContent=d.latest_ledger ?
      "Ledger Pi Testnet terakhir: #"+d.latest_ledger.sequence.toLocaleString("id-ID")+
      " · "+new Date(d.latest_ledger.closed_at).toLocaleString("id-ID")+" WIB · Testnet hidup." :
      (d.note||"Pi Testnet API belum menjawab.");
  }catch{ el.textContent="Pi Testnet API tidak dapat dihubungi saat ini."; }
}
async function loadPiTestnetAccount(){
  const input=document.querySelector("#pi-testnet-account");
  const status=document.querySelector("#pi-testnet-status");
  const box=document.querySelector("#pi-testnet-result");
  const account=(input.value||"").trim();
  box.replaceChildren();
  if(!/^G[A-Z2-7]{55}$/.test(account)){
    status.textContent="Alamat harus publik Testnet diawali G, 56 karakter. Jangan masukkan seed/passphrase.";
    return;
  }
  status.textContent="Memuat riwayat Pi Testnet…";
  try{
    const res=await fetch("/api/pi-testnet?account="+encodeURIComponent(account));
    const d=await res.json();
    status.textContent=d.note||"";
    const add=(text)=>{ const p=document.createElement("p"); p.className="warn"; p.textContent=text; box.appendChild(p); };
    if(d.found===false){ add("Akun belum terdanai di Pi Testnet."); return; }
    for(const b of d.balances||[]) add("Saldo TESTNET: "+b.balance+" "+b.asset+" (tidak bernilai uang, bukan Mainnet)");
    if(!(d.transactions||[]).length) add("Belum ada transaksi Testnet untuk alamat ini.");
    for(const tx of d.transactions||[]){
      add((tx.successful?"✅":"❌")+" Ledger #"+tx.ledger+" · "+
        new Date(tx.created_at).toLocaleString("id-ID")+" WIB · fee "+tx.fee_charged+
        " · "+tx.operation_count+" operasi · hash "+String(tx.hash).slice(0,12)+"…");
    }
  }catch{ status.textContent="Pi Testnet API tidak dapat dihubungi. Tidak ada data dikarang."; }
}
const piTestnetBtn=document.querySelector("#pi-testnet-load");
if(piTestnetBtn) piTestnetBtn.addEventListener("click",loadPiTestnetAccount);
loadPiTestnetLedger();
