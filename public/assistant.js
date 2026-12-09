"use strict";
/*
 * Asisten AI pemandu AgentPay Wallet — pemandu LOKAL berbasis aturan
 * (rule-based) yang berjalan sepenuhnya di perangkat pengguna.
 * Bukan AI eksternal/live: tidak ada API key, tidak ada biaya,
 * tidak ada data yang dikirim ke server mana pun. Jawaban harga memakai
 * data harga yang sudah dimuat aplikasi (ASSETS dari /api/prices).
 */
(function () {
  var QUICK_QUESTIONS = [
    "Saya baru, mulai dari mana?",
    "Cara login Pi bagaimana?",
    "Ini uang asli atau testnet?",
    "Harga BTC sekarang berapa?",
    "Swap dan Futures bedanya apa?",
    "Earn, Deposit, dan NFT itu apa?",
    "Cara bayar merchant bagaimana?",
    "Saldo saya berapa?",
  ];

  var COIN_ALIASES = [
    ["btc", ["btc", "bitcoin"]],
    ["eth", ["eth", "ethereum", "ether"]],
    ["usdt", ["usdt", "tether"]],
    ["usdc", ["usdc"]],
    ["zec", ["zec", "zcash"]],
    ["bnb", ["bnb"]],
    ["sol", ["sol", "solana"]],
    ["xrp", ["xrp", "ripple"]],
    ["testPi", ["test pi", "testpi"]],
    ["sim", ["sim"]],
  ];

  function normalize(text) {
    return String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
  }
  function has(q, words) {
    return words.some(function (w) {
      if (w.indexOf(" ") !== -1) return q.indexOf(w) !== -1;
      return new RegExp("(^|[^a-z0-9])" + w + "([^a-z0-9]|$)").test(q);
    });
  }
  function fmtUsd(n) {
    if (!Number.isFinite(n)) return "?";
    var digits = n >= 1 ? 2 : 4;
    return "$" + n.toLocaleString("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  function fmtNum(n) {
    if (!Number.isFinite(n)) return "?";
    return n.toLocaleString("id-ID", { maximumFractionDigits: 6 });
  }
  function changeText(asset) {
    if (!asset || !Number.isFinite(asset.change24h)) return "";
    var sign = asset.change24h > 0 ? "+" : "";
    return " (" + sign + asset.change24h.toFixed(2).replace(".", ",") + "% dalam 24 jam)";
  }

  var TESTNET_WARN =
    "Ingat: aplikasi ini testnet untuk belajar. Saldo bukan uang asli, " +
    "pembayaran Pi asli belum aktif, dan jangan pernah kirim aset asli " +
    "ke alamat mana pun dari aplikasi ini.";

  function priceAnswer(key, ctx) {
    var assets = (ctx && ctx.assets) || {};
    var a = assets[key];
    if (!a || !Number.isFinite(a.price)) {
      return { text: "Harga koin itu belum termuat di aplikasi. Buka menu Pasar sebentar, lalu tanya lagi ya." };
    }
    if (key === "testPi") {
      return {
        text: "Test Pi tidak punya harga pasar. Di aplikasi ini nilainya contoh testnet saja, " +
          "sekitar " + fmtUsd(a.price) + " sebagai referensi belajar — bukan harga Pi asli. " + TESTNET_WARN,
      };
    }
    if (key === "sim") {
      return { text: "SIM adalah token testnet contoh di aplikasi ini, nilainya contoh " + fmtUsd(a.price) + " dan tidak punya nilai uang asli." };
    }
    var note = key === "usdc"
      ? "USDC ditampilkan dengan peg $1 sebagai referensi."
      : "Itu harga pasar nyata sebagai referensi belajar.";
    return {
      text: "Harga " + a.symbol + " sekarang sekitar " + fmtUsd(a.price) + changeText(a) + ". " +
        note + " Saldo " + a.symbol + " di dompetmu tetap saldo testnet, bukan aset asli.",
      action: { tab: "pasar", label: "Buka Pasar" },
    };
  }

  function allPricesAnswer(ctx) {
    var assets = (ctx && ctx.assets) || {};
    var keys = ["btc", "eth", "usdt", "usdc", "zec", "bnb", "sol", "xrp"];
    var lines = keys
      .filter(function (k) { return assets[k] && Number.isFinite(assets[k].price); })
      .map(function (k) { return assets[k].symbol + " " + fmtUsd(assets[k].price) + changeText(assets[k]); });
    if (!lines.length) {
      return { text: "Harga belum termuat. Buka menu Pasar sebentar, lalu tanya lagi ya." };
    }
    return {
      text: "Harga pasar nyata sebagai referensi: " + lines.join(" · ") +
        ". Saldomu di aplikasi tetap testnet, bukan aset asli.",
      action: { tab: "pasar", label: "Buka Pasar" },
    };
  }

  function balanceAnswer(ctx) {
    var sim = ctx && ctx.sim;
    var assets = (ctx && ctx.assets) || {};
    if (!sim) {
      return { text: "Saldo testnetmu bisa dilihat di Beranda dan Dompet.", action: { tab: "dompet", label: "Buka Dompet" } };
    }
    var parts = [];
    if (Number.isFinite(sim.testPi)) parts.push(fmtNum(sim.testPi) + " Test Pi");
    if (Number.isFinite(sim.usdt)) parts.push(fmtNum(sim.usdt) + " USDT testnet");
    if (Number.isFinite(sim.usdc)) parts.push(fmtNum(sim.usdc) + " USDC testnet");
    if (Number.isFinite(sim.btc) && sim.btc > 0) parts.push(fmtNum(sim.btc) + " BTC testnet");
    if (Number.isFinite(sim.eth) && sim.eth > 0) parts.push(fmtNum(sim.eth) + " ETH testnet");
    if (Number.isFinite(sim.staked) && sim.staked > 0) parts.push(fmtNum(sim.staked) + " Test Pi sedang di-stake di Earn");
    var total = "";
    var sum = 0, ok = false;
    ["testPi", "usdc", "usdt", "btc", "eth", "zec", "bnb", "sol", "xrp", "sim"].forEach(function (k) {
      if (assets[k] && Number.isFinite(assets[k].price) && Number.isFinite(sim[k])) { sum += sim[k] * assets[k].price; ok = true; }
    });
    if (assets.testPi && Number.isFinite(sim.staked)) sum += sim.staked * assets.testPi.price;
    if (ok) total = " Total nilai contohnya sekitar " + fmtUsd(sum) + " memakai harga pasar nyata sebagai referensi.";
    return {
      text: "Saldo testnetmu sekarang: " + (parts.join(", ") || "belum ada") + "." + total +
        " Ini saldo belajar di perangkat ini, bukan uang asli.",
      action: { tab: "dompet", label: "Buka Dompet" },
    };
  }

  function answerQuestion(raw, ctx) {
    var q = normalize(raw);
    if (!q) return { text: "Tulis pertanyaanmu dulu ya. Contoh: \"Harga BTC berapa?\" atau \"Swap itu apa?\"" };

    // Keamanan dulu: seed phrase / password / kunci.
    if (has(q, ["seed", "seed phrase", "private key", "password", "kata sandi", "frasa", "mnemonic", "api key"])) {
      return { text: "Jangan pernah bagikan seed phrase, private key, password, atau API key ke siapa pun — termasuk ke saya. " +
        "Asisten ini tidak akan pernah memintanya. " + TESTNET_WARN };
    }
    if (has(q, ["uang asli", "dana asli", "mainnet", "asli atau", "beneran", "sungguhan", "aman", "penipuan", "scam"])) {
      return { text: "Aplikasi ini testnet untuk belajar, bukan uang asli dan bukan mainnet. " +
        "Saldo, posisi, NFT, dan poin hanya tersimpan lokal di perangkat ini dan tidak punya nilai uang. " +
        "Pembayaran Pi asli belum aktif. Jangan kirim aset asli ke alamat mana pun dari aplikasi ini, " +
        "dan jangan masukkan data kartu atau rekening asli." };
    }
    if (has(q, ["siapa kamu", "kamu siapa", "ai apa", "chatgpt", "model ai", "eksternal"])) {
      return { text: "Saya pemandu lokal di dalam aplikasi ini. Saya menjawab dengan aturan sederhana langsung di perangkatmu — " +
        "bukan AI eksternal, tanpa API key, tanpa biaya, dan pertanyaanmu tidak dikirim ke server mana pun. " +
        "Kalau pertanyaanmu di luar yang saya tahu, saya akan bilang terus terang." };
    }
    if (has(q, ["login", "masuk pi", "sign in", "uid", "profil"])) {
      return { text: "Cara login Pi: 1) Buka aplikasi ini di Pi Browser. 2) Tekan tombol \"Login Pi\" di kanan atas. " +
        "3) Setujui permintaan Pi. Setelah berhasil, nama akun dan UID Pi tampil di profil (ketuk lingkaran π di kiri atas). " +
        "Token login tidak ditampilkan dan tidak disimpan. Login hanya membuktikan akun Pi kamu — saldo tetap testnet." };
    }
    if (has(q, ["poin", "tukar pi", "ditukar", "cair", "withdraw asli", "jadi uang"])) {
      return { text: "Poin dan saldo testnet di aplikasi ini tidak punya nilai uang dan tidak dijanjikan bisa ditukar menjadi Pi atau uang. " +
        "Anggap ini tempat latihan yang aman sebelum memakai aplikasi asli." };
    }
    if (has(q, ["bayar asli", "pembayaran pi", "payments", "kapan aktif", "sudah aktif"])) {
      return { text: "Yang aktif hanya pembayaran uji Test Pi di Pi Testnet (maks 1 Test Pi, setelah login scope payments dan cek invoice). " +
        "Pi asli/Mainnet tidak aktif dan tidak ada dana asli yang bergerak. Bila server belum dikonfigurasi, pembayaran gagal tertutup (fail-closed)." };
    }

    // Harga koin dari data yang sudah dimuat aplikasi.
    var coinKey = null;
    for (var i = 0; i < COIN_ALIASES.length; i++) {
      if (has(q, COIN_ALIASES[i][1])) { coinKey = COIN_ALIASES[i][0]; break; }
    }
    if (has(q, ["harga", "berapa", "naik", "turun", "price"])) {
      if (coinKey) return priceAnswer(coinKey, ctx);
      if (has(q, ["koin", "semua", "pasar", "kripto", "crypto"])) return allPricesAnswer(ctx);
    }
    if (coinKey && q.length <= 24 && !has(q, ["swap", "futures", "beli", "jual", "kirim", "terima", "deposit"])) {
      return priceAnswer(coinKey, ctx);
    }

    if (has(q, ["saldo", "balance", "punya saya", "aset saya", "kekayaan"])) {
      return balanceAnswer(ctx);
    }
    if (has(q, ["mulai", "pemula", "awam", "baru", "belajar", "bingung", "cara pakai", "cara menggunakan", "tutorial", "panduan"])) {
      return { text: "Pelan-pelan saja, ini tempat latihan yang aman. Urutan belajar yang enak: " +
        "1) Beranda — lihat saldo testnet dan menu. 2) Pasar — lihat harga koin nyata sebagai referensi. " +
        "3) Dompet — lihat koin yang kamu punya. 4) Trading — coba Swap testnet. " +
        "5) Pay — coba alur bayar merchant testnet. Semua saldo testnet, jadi salah pun tidak rugi uang asli. " +
        "Tanya saya menu mana pun, misalnya \"Swap itu apa?\"" };
    }
    if (has(q, ["beranda", "home", "dasbor", "dashboard"])) {
      return { text: "Beranda adalah halaman utama: saldo testnet, menu cepat (Tambah dana, Kirim, Pindai, Kartu, Earn, Futures, DApp, Lainnya), " +
        "berita pasar dari data harga nyata, dan grafik harga. Mulai dari sini untuk melihat gambaran umum.",
        action: { tab: "beranda", label: "Buka Beranda" } };
    }
    if (has(q, ["pasar", "market", "watchlist", "favorit", "grafik", "candle", "sentimen"])) {
      return { text: "Pasar menampilkan harga koin nyata sebagai referensi (BTC, ETH, USDT, dan lainnya), perubahan 24 jam, grafik, " +
        "dan sentimen pasar. Harga di sini nyata, tapi saldo yang kamu pakai tetap testnet. Tekan bintang untuk menyimpan koin favorit.",
        action: { tab: "pasar", label: "Buka Pasar" } };
    }
    if (has(q, ["swap"]) && has(q, ["futures"])) {
      return { text: "Bedanya: Swap itu menukar koin yang kamu punya ke koin lain (misalnya ETH ke USDC) — sederhana dan cocok untuk pemula. " +
        "Futures itu menebak arah harga naik (Long) atau turun (Short) dengan leverage, jadi hasil dan risikonya diperbesar. " +
        "Di aplikasi ini keduanya testnet dengan harga pasar nyata sebagai referensi, bukan trading asli. Mulai dari Swap dulu ya.",
        action: { tab: "trading", tradingMode: "swap", label: "Buka Swap" } };
    }
    if (has(q, ["swap", "tukar koin", "limit order", "order limit"])) {
      return { text: "Swap artinya menukar satu koin ke koin lain, misalnya ETH ke USDC, memakai saldo testnet dan harga pasar nyata sebagai referensi, " +
        "dengan biaya contoh 0,3%. Di tab Trading ada Swap dan Limit: Limit berarti menukar hanya jika harga mencapai harga yang kamu tentukan. " +
        "Coba dengan jumlah kecil dulu untuk belajar.",
        action: { tab: "trading", tradingMode: "swap", label: "Buka Swap" } };
    }
    if (has(q, ["futures", "leverage", "long", "short", "likuidasi", "margin", "perpetual"])) {
      return { text: "Futures adalah tebakan arah harga: Long kalau yakin harga naik, Short kalau yakin turun. " +
        "Leverage memperbesar hasil sekaligus risiko — di aplikasi asli ini berbahaya untuk pemula. " +
        "Di sini margin dan PnL hanya testnet, jadi aman untuk belajar cara kerjanya. Mulai leverage kecil (1–2x) saja.",
        action: { tab: "trading", tradingMode: "futures", label: "Buka Futures" } };
    }
    if (has(q, ["trading", "beli", "jual", "order"])) {
      return { text: "Trading di aplikasi ini ada dua: Swap (tukar koin, cocok untuk pemula) dan Futures (tebak arah harga dengan leverage, lebih berisiko). " +
        "Keduanya memakai saldo testnet dan harga pasar nyata sebagai referensi, bukan trading asli. Saran saya mulai dari Swap jumlah kecil.",
        action: { tab: "trading", tradingMode: "swap", label: "Buka Trading" } };
    }
    if (has(q, ["pay", "bayar", "merchant", "invoice", "listrik", "pulsa", "minimarket", "top up", "belanja"])) {
      return { text: "Pay adalah alur bayar merchant testnet (listrik, pulsa, minimarket, top up, dan contoh layanan lain). " +
        "Agent memeriksa merchant, jumlah, batas belanja, dan kedaluwarsa invoice sebelum pembayaran. " +
        "Ini contoh alur saja — bukan integrasi asli dan pembayaran Pi asli belum aktif, jadi tidak ada uang yang bergerak.",
        action: { tab: "pay", label: "Buka Pay" } };
    }
    if ([has(q, ["earn"]), has(q, ["deposit"]), has(q, ["nft"])].filter(Boolean).length >= 2) {
      return { text: "Ketiganya ada di menu Lainnya. Earn: stake USDT, Pi/Test Pi, BTC, ETH, atau Solana/SOL testnet dengan APY contoh testnet (USDT 8,00%, Test Pi 12,00%, BTC 3,00%, ETH 5,00%, SOL 7,00%), bukan janji hasil uang asli. " +
        "Deposit: tambah/kurang saldo testnet lokal untuk latihan — jangan kirim aset asli. " +
        "NFT: koleksi badge contoh testnet lokal, bukan NFT asli dan tidak bisa dijual.",
        action: { tab: "lainnya", lainnyaMode: "earn", label: "Buka Lainnya" } };
    }
    if (has(q, ["earn", "stake", "staking", "reward", "bunga"])) {
      return { text: "Earn (di menu Lainnya) artinya mengunci saldo testnet untuk sementara (stake): USDT APY contoh testnet 8,00%, Pi/Test Pi 12,00%, BTC 3,00%, ETH 5,00%, Solana/SOL 7,00%. " +
        "APY itu hanya contoh testnet untuk belajar, bukan janji hasil uang asli, dan reward testnet tidak dijanjikan bisa ditukar Pi atau uang. Setiap stake berhasil, APY-nya muncul di hasil dan Riwayat. Stake bisa dilepas kapan saja di panel yang sama.",
        action: { tab: "lainnya", lainnyaMode: "earn", label: "Buka Earn" } };
    }
    if (has(q, ["deposit", "withdraw", "tambah dana", "isi saldo"])) {
      return { text: "Deposit & withdraw ada di menu Lainnya. Di aplikasi ini keduanya hanya testnet lokal untuk latihan. " +
        "Alamat deposit hanya testnet — jangan kirim aset asli ke alamat mana pun dari aplikasi ini.",
        action: { tab: "lainnya", lainnyaMode: "deposit", label: "Buka Deposit" } };
    }
    if (has(q, ["nft", "mint", "koleksi"])) {
      return { text: "NFT di menu Lainnya adalah koleksi contoh testnet: kamu bisa mint badge contoh dan tersimpan lokal di perangkat ini. " +
        "Bukan NFT asli, tidak bernilai, dan tidak bisa dijual.",
        action: { tab: "lainnya", lainnyaMode: "nft", label: "Buka NFT" } };
    }
    if (has(q, ["riwayat", "history", "reset"])) {
      return { text: "Riwayat ada di menu Lainnya: catatan aktivitas testnet lokalmu. Di sana juga ada tombol Reset testnet untuk mengembalikan saldo awal latihan.",
        action: { tab: "lainnya", lainnyaMode: "riwayat", label: "Buka Riwayat" } };
    }
    if (has(q, ["lainnya"])) {
      return { text: "Menu Lainnya berisi Earn (stake testnet), Deposit & withdraw testnet, NFT testnet, dan Riwayat. " +
        "Dompet sengaja khusus koin saja supaya tidak campur.",
        action: { tab: "lainnya", lainnyaMode: "earn", label: "Buka Lainnya" } };
    }
    if (has(q, ["dompet", "wallet", "terima", "kirim", "alamat"])) {
      return { text: "Dompet khusus berisi koin dan aset kepemilikan testnetmu beserta nilai contohnya. " +
        "Ketuk satu koin untuk Terima/Kirim menurut jaringan testnet koin itu. Alamat terima hanya contoh testnet — jangan kirim aset asli ke sana.",
        action: { tab: "dompet", label: "Buka Dompet" } };
    }
    if (has(q, ["kartu", "virtual account", "va"])) {
      return { text: "Kartu & Virtual Account Pi di aplikasi ini hanya contoh testnet, bukan kartu atau VA asli dan tidak bisa menerima uang asli. " +
        "Jangan masukkan data kartu asli.",
        action: { tab: "kartu", label: "Buka Kartu" } };
    }
    if (has(q, ["pindai", "scan", "kamera", "qr"])) {
      return { text: "Pindai membuka kamera hanya setelah kamu menekan tombolnya. Gambar hanya tampil di perangkat ini dan tidak diunggah ke server.",
        action: { tab: "pindai", label: "Buka Pindai" } };
    }
    if (has(q, ["dapp", "alipay", "shopeepay", "amazon", "layanan"])) {
      return { text: "DApp berisi contoh layanan pihak ketiga testnet. Itu bukan integrasi asli dan bukan kemitraan dengan merek yang disebut; " +
        "klik layanan hanya membuka alur invoice testnet di Pay.",
        action: { tab: "dapp", label: "Buka DApp" } };
    }
    if (has(q, ["pengaturan", "setting", "bahasa", "notifikasi", "node", "jaringan", "buku alamat"])) {
      return { text: "Pengaturan dibuka dari profil (lingkaran π kiri atas) lalu menu Pengaturan: keamanan, buku alamat lokal, notifikasi harga dalam aplikasi, " +
        "bahasa, dan node & rute jaringan testnet contoh. Notifikasi di sini hanya di dalam aplikasi, bukan push asli." };
    }
    if (has(q, ["halo", "hai", "hello", "assalamualaikum", "pagi", "siang", "malam"])) {
      return { text: "Halo! Saya pemandu lokal AgentPay Wallet. Tanya saja dengan bahasa sederhana, misalnya \"Saya baru, mulai dari mana?\", " +
        "\"Harga BTC berapa?\", atau \"Swap itu apa?\" " + TESTNET_WARN };
    }
    if (has(q, ["terima kasih", "makasih", "thanks", "oke", "ok", "siap", "paham"])) {
      return { text: "Sama-sama! Kalau bingung di menu mana pun, tanya lagi saja. Ingat, ini testnet untuk belajar — santai dan pelan-pelan." };
    }
    return { text: "Maaf, saya pemandu lokal sederhana dan belum paham pertanyaan itu. Coba tanya soal menu (Beranda, Pasar, Trading, Pay, Dompet, Earn, Deposit, NFT), " +
      "cara login Pi, harga koin (misalnya \"Harga ETH berapa?\"), atau tekan salah satu pertanyaan cepat di bawah." };
  }

  // ---- UI panel chat (hanya di browser) ----
  function initUi() {
    var panel = document.querySelector("#assistant-panel");
    if (!panel) return;
    var messages = document.querySelector("#assistant-messages");
    var input = document.querySelector("#assistant-input");
    var quick = document.querySelector("#assistant-quick");
    var greeted = false;

    function ctx() {
      var data = window.AgentPayData || {};
      return { assets: data.assets || {}, sim: typeof data.getSim === "function" ? data.getSim() : null };
    }
    function navigate(action) {
      var data = window.AgentPayData || {};
      if (typeof data.showTab === "function") data.showTab(action.tab);
      if (action.tradingMode && typeof data.showTradingMode === "function") data.showTradingMode(action.tradingMode);
      if (action.lainnyaMode && typeof data.showLainnyaMode === "function") data.showLainnyaMode(action.lainnyaMode);
      closePanel();
    }
    function addMessage(text, who, action) {
      var row = document.createElement("div");
      row.className = "assistant-msg assistant-msg-" + who;
      var bubble = document.createElement("p");
      bubble.textContent = text;
      row.appendChild(bubble);
      if (action) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "assistant-action";
        btn.textContent = action.label || "Buka menu ini";
        btn.addEventListener("click", function () { navigate(action); });
        row.appendChild(btn);
      }
      messages.appendChild(row);
      messages.scrollTop = messages.scrollHeight;
    }
    function ask(text) {
      var clean = String(text || "").trim();
      if (!clean) return;
      addMessage(clean, "user");
      var answer = answerQuestion(clean, ctx());
      addMessage(answer.text, "bot", answer.action);
    }
    function openPanel() {
      panel.hidden = false;
      document.querySelectorAll("[data-assistant-open]").forEach(function (b) { b.setAttribute("aria-expanded", "true"); });
      if (!greeted) {
        greeted = true;
        addMessage("Halo! Saya Asisten AI pemandu lokal di aplikasi ini — saya menjawab langsung di perangkatmu, " +
          "bukan AI eksternal dan tanpa biaya. Tanya dengan bahasa sederhana ya. " + TESTNET_WARN, "bot");
      }
      if (input) input.focus();
    }
    function closePanel() {
      panel.hidden = true;
      document.querySelectorAll("[data-assistant-open]").forEach(function (b) { b.setAttribute("aria-expanded", "false"); });
    }

    document.querySelectorAll("[data-assistant-open]").forEach(function (btn) {
      btn.addEventListener("click", openPanel);
    });
    document.querySelector("#assistant-close")?.addEventListener("click", closePanel);
    panel.addEventListener("click", function (e) { if (e.target === panel) closePanel(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !panel.hidden) closePanel(); });
    document.querySelector("#assistant-send")?.addEventListener("click", function () {
      ask(input.value);
      input.value = "";
      input.focus();
    });
    input?.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        ask(input.value);
        input.value = "";
      }
    });
    if (quick) {
      QUICK_QUESTIONS.forEach(function (q) {
        var chip = document.createElement("button");
        chip.type = "button";
        chip.className = "assistant-chip";
        chip.textContent = q;
        chip.addEventListener("click", function () { ask(q); });
        quick.appendChild(chip);
      });
    }
  }

  if (typeof document !== "undefined") initUi();
  if (typeof window !== "undefined") {
    window.AgentPayAssistant = { answerQuestion: answerQuestion, QUICK_QUESTIONS: QUICK_QUESTIONS };
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { answerQuestion: answerQuestion, QUICK_QUESTIONS: QUICK_QUESTIONS };
  }
})();
