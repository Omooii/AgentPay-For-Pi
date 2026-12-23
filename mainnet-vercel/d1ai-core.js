// D1 AI core: credits, premium, and general-answer brain for AgentPay.
// Pure logic, no DOM, no keys, no network. Loaded in the browser as a
// classic script (window.D1AI) and imported by node tests via ESM footer.
//
// Honesty rules baked in:
// - Credits are app-internal AI credits, NOT Pi, NOT money, no cash value,
//   cannot be withdrawn/exchanged. No WD is ever promised.
// - Pi payments are NOT active yet. Buy/premium grants in this build are
//   labelled "simulasi pratinjau" and move no Pi. The grant functions are
//   the exact hooks a verified Pi U2A payment completion will call later.
(function (root) {
  "use strict";

  var FREE_CLAIM_CREDITS = 20;      // per day, claim button
  var WELCOME_CREDITS = 10;         // first open, so chat works immediately
  var CHAT_COST = 1;                // per basic question
  var DEEP_COST = 5;                // per deep/premium-grade answer
  var PREMIUM_PRICE_PI = 25;        // per 30 days, once Pi payment is active
  var PREMIUM_DAYS = 30;
  var PACKS = [
    { id: "pack-100", credits: 100, pricePi: 5, label: "100 kredit" },
    { id: "pack-300", credits: 300, pricePi: 12, label: "300 kredit", tag: "Populer" },
    { id: "pack-1000", credits: 1000, pricePi: 35, label: "1.000 kredit", tag: "Hemat" }
  ];

  function todayKey(now) {
    var d = now ? new Date(now) : new Date();
    // Asia/Jakarta calendar day, so the daily claim resets at local midnight.
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(d);
  }

  function createState() {
    return {
      credits: WELCOME_CREDITS,
      premiumUntil: 0,
      lastClaimDay: "",
      totalClaimed: 0,
      totalAsked: 0,
      chat: [],
      history: [{ type: "welcome", credits: WELCOME_CREDITS, at: Date.now(),
                  note: "Kredit sambutan gratis" }]
    };
  }

  function normalizeState(raw) {
    var s = createState();
    if (!raw || typeof raw !== "object") return s;
    if (Number.isFinite(raw.credits)) s.credits = Math.max(0, Math.floor(raw.credits));
    if (Number.isFinite(raw.premiumUntil)) s.premiumUntil = raw.premiumUntil;
    if (typeof raw.lastClaimDay === "string") s.lastClaimDay = raw.lastClaimDay;
    if (Number.isFinite(raw.totalClaimed)) s.totalClaimed = raw.totalClaimed;
    if (Number.isFinite(raw.totalAsked)) s.totalAsked = raw.totalAsked;
    if (Array.isArray(raw.history)) s.history = raw.history.slice(-30);
    if (Array.isArray(raw.chat)) {
      s.chat = raw.chat.filter(function (m) {
        return m && (m.role === "user" || m.role === "bot") &&
          typeof m.text === "string" && m.text.trim();
      }).map(function (m) {
        return { role: m.role, text: m.text.slice(0, 1200) };
      }).slice(-24);
    }
    return s;
  }

  function isPremium(state, now) {
    return !!state && state.premiumUntil > (now || Date.now());
  }

  function canClaim(state, now) {
    return state.lastClaimDay !== todayKey(now);
  }

  function claimFree(state, now) {
    if (!canClaim(state, now)) {
      return { ok: false, reason: "Kredit gratis hari ini sudah diklaim. " +
        "Klaim lagi besok, atau beli paket kredit / langganan Premium." };
    }
    state.lastClaimDay = todayKey(now);
    state.credits += FREE_CLAIM_CREDITS;
    state.totalClaimed += FREE_CLAIM_CREDITS;
    state.history.push({ type: "claim", credits: FREE_CLAIM_CREDITS,
      at: now || Date.now(), note: "Klaim kredit gratis harian" });
    state.history = state.history.slice(-30);
    return { ok: true, granted: FREE_CLAIM_CREDITS, credits: state.credits };
  }

  // Called after a VERIFIED Pi U2A payment completes. In this build the UI
  // calls it in labelled simulation preview only (no Pi moves).
  function grantPack(state, packId, opts) {
    var pack = PACKS.find(function (p) { return p.id === packId; });
    if (!pack) return { ok: false, reason: "Paket tidak dikenal." };
    state.credits += pack.credits;
    state.history.push({ type: "buy", credits: pack.credits, at: Date.now(),
      note: "Beli " + pack.label + " (" + pack.pricePi + " Pi)" +
        (opts && opts.simulated ? " — simulasi pratinjau, Pi belum berpindah" : "") });
    state.history = state.history.slice(-30);
    return { ok: true, pack: pack, credits: state.credits };
  }

  function grantPremium(state, opts) {
    var now = (opts && opts.now) || Date.now();
    var base = Math.max(now, state.premiumUntil || 0);
    state.premiumUntil = base + PREMIUM_DAYS * 24 * 60 * 60 * 1000;
    state.history.push({ type: "premium", credits: 0, at: now,
      note: "Premium " + PREMIUM_DAYS + " hari (" + PREMIUM_PRICE_PI + " Pi)" +
        (opts && opts.simulated ? " — simulasi pratinjau, Pi belum berpindah" : "") });
    state.history = state.history.slice(-30);
    return { ok: true, premiumUntil: state.premiumUntil };
  }

  // Deep answers (business plan, sales report, caption pack, scam deep-check)
  // cost DEEP_COST credits, or are unlimited for Premium.
  function classify(text, context) {
    var t = String(text || "").toLowerCase();
    if (/rencana bisnis|business plan|proposal usaha|laporan penjualan|rekap penjualan|analisis mendalam|strategi jualan|caption.*(banyak|paket)|buat(kan)? caption|ide bisnis|ide usaha|peluang usaha|peluang bisnis|usaha apa|prediksi tren|trending|topik tren/.test(t)) {
      return { kind: "deep" };
    }
    return { kind: "basic" };
  }

  function spendForChat(state, text, now, context) {
    var kind = classify(text, context).kind;
    if (isPremium(state, now)) {
      state.totalAsked += 1;
      return { ok: true, cost: 0, kind: kind, premium: true };
    }
    var cost = kind === "deep" ? DEEP_COST : CHAT_COST;
    if (state.credits < cost) {
      return { ok: false, cost: cost, kind: kind,
        reason: "Kredit tidak cukup (perlu " + cost + ", sisa " + state.credits +
          "). Klaim kredit gratis harian, beli paket kredit, atau langganan " +
          "Premium untuk chat tanpa batas." };
    }
    state.credits -= cost;
    state.totalAsked += 1;
    return { ok: true, cost: cost, kind: kind, credits: state.credits };
  }

  // ---------- safe math ----------
  function evalMath(expr) {
    var s = String(expr).replace(/,/g, ".").replace(/x/gi, "*");
    if (!/^[\d\s.+\-*/()^%]+$/.test(s) || !/\d/.test(s)) return null;
    var tokens = s.match(/\d+(?:\.\d+)?|[+\-*/()^%]/g);
    if (!tokens) return null;
    var pos = 0;
    function peek() { return tokens[pos]; }
    function parseExpr() {
      var v = parseTerm();
      while (peek() === "+" || peek() === "-") {
        var op = tokens[pos++]; var r = parseTerm();
        v = op === "+" ? v + r : v - r;
      }
      return v;
    }
    function parseTerm() {
      var v = parseFactor();
      while (peek() === "*" || peek() === "/" || peek() === "%") {
        var op = tokens[pos++]; var r = parseFactor();
        v = op === "*" ? v * r : op === "/" ? v / r : v % r;
      }
      return v;
    }
    function parseFactor() {
      var v = parseUnary();
      if (peek() === "^") { pos++; v = Math.pow(v, parseFactor()); }
      return v;
    }
    function parseUnary() {
      if (peek() === "-") { pos++; return -parseUnary(); }
      if (peek() === "+") { pos++; return parseUnary(); }
      if (peek() === "(") { pos++; var v = parseExpr(); if (peek() === ")") pos++; return v; }
      var n = parseFloat(tokens[pos++]);
      return n;
    }
    var out = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(out)) return null;
    return out;
  }

  function fmtRp(v) { return "Rp" + Math.round(v).toLocaleString("id-ID"); }
  function parseRp(t) {
    var m = String(t).match(/(\d+(?:[.,]\d+)?)\s*(rb|ribu|jt|juta|k)?\b/);
    if (!m) return null;
    var n = parseFloat(m[1].replace(",", "."));
    if (m[2]) n *= /jt|juta/.test(m[2]) ? 1000000 : 1000;
    return n;
  }

  function scamCheck(text) {
    var m = String(text).match(/https?:\/\/[^\s]+|www\.[^\s]+|[a-z0-9-]+\.(com|net|org|io|xyz|top|click|site|online|app|id)\b[^\s]*/i);
    if (!m) return null;
    var url = m[0].toLowerCase();
    var flags = [];
    if (/minepi|pi-network|pinetwork|pi-wallet|piwallet/.test(url) &&
        !/(^|\.)minepi\.com|(^|\.)pinet\.com/.test(url)) {
      flags.push("meniru nama Pi tapi domainnya bukan minepi.com/pinet.com resmi");
    }
    if (/\.(xyz|top|click|site|online)\b/.test(url)) flags.push("domain murah yang sering dipakai penipu");
    if (/claim|airdrop|bonus|free|hadiah|giveaway|connect|verify|login/.test(url)) {
      flags.push("ada kata umpan (claim/bonus/connect/login) di alamatnya");
    }
    if ((url.match(/-/g) || []).length >= 3) flags.push("banyak tanda hubung, pola domain palsu");
    if (!flags.length) {
      return "Link itu tidak menunjukkan tanda penipuan yang jelas dari alamatnya, " +
        "tapi tetap hati-hati: jangan connect wallet, jangan masukkan seed " +
        "phrase/passphrase, dan cek dulu siapa pengirimnya. Airdrop asli tidak " +
        "pernah minta uang di depan.";
    }
    return "⚠️ Waspada, link itu mencurigakan: " + flags.join("; ") +
      ". Jangan dibuka untuk connect wallet, jangan masukkan seed phrase/" +
      "passphrase/OTP, dan jangan kirim Pi/uang. Situs Pi resmi hanya " +
      "minepi.com dan pinet.com.";
  }

  // Curated hot-airdrop list, checked 16-21 Dec 2026, curated 23 Dec 2026.
  // Items drop out after their deadline; after CURATED_UNTIL the whole list
  // is stale and the honest answer is "none verified" rather than inventing.
  var AIRDROP_CURATED_UNTIL = Date.parse("2027-02-27T00:00:00Z");
  var AIRDROP_HOT = [
    { until: "2026-12-24T04:56:00Z", text: "⏰ 1) GAMA First Firing (GIWA testnet) — berakhir 24 Des 2026 11.56 WIB. Aktivitas testnet dapat Heat untuk undian hadiah; bukan jaminan token." },
    { until: "2026-12-28T23:59:00Z", text: "⏰ 2) GAEA (SOUL Points, gratis: training/check-in/misi harian) — airdrop token mulai 25 Des 2026 22.30 WIB, TGE 28 Des 2026 (jam belum diumumkan). Pool komunitas disebut 28% supply; jumlah per orang belum ditetapkan." },
    { until: "2026-12-28T13:30:00Z", text: "⏰ 3) Ondo Perps Season 1 — klaim tutup 28 Des 2026 20.30 WIB. Hanya trader non-US aktif sebelum snapshot 30 Nov; bukan garapan baru." },
    { until: "2026-12-31T08:00:00Z", text: "⏰ 4) StandX DUSD — klaim tutup 31 Des 2026 15.00 WIB, hanya pemegang akun lama; token dibatalkan, diganti DUSD." },
    { until: "2026-12-31T23:59:00Z", text: "⏰ 5) Extended XTEN — wajib tanda tangan syarat distribusi sebelum 1 Jan 2027 06.59 WIB, hanya yang punya poin saat snapshot 6 Nov." },
    { until: "2026-12-31T23:59:00Z", text: "⏰ 6) River Season 7 — berakhir 31 Des 2026. Jalur sosial gratis; jalur DeFi butuh modal, jangan deposit demi poin." },
    { until: null, text: "🆓 7) FLOP Network testnet — reward dinyatakan, aturan masih draf; fase scored direncanakan maks 90 hari, mainnet target Q1 2027. Kerjakan inference/agent voucher, bukan cuma klaim faucet." },
    { until: null, text: "🆓 8) Asentum testnet — XP sejak 17 Sep 2026, swap/liquidity testnet gratis; konversi XP ke token belum diumumkan. Jangan multi-akun (sybil dibersihkan)." },
    { until: null, text: "🆓 9) Ammora (GIWA testnet) — check-in, vault, swap, stake pakai test ETH; kampanye terbatas, tanggal akhir belum diumumkan." },
    { until: null, text: "🆓 10) Vision Makers — Telegram Mini App, $VMKS dinyatakan dikonfirmasi tim, tugas gratis; tanggal TGE belum diumumkan. Hindari ICO whitelist yang mengatasnamakannya." },
    { until: "2027-03-06T00:00:00Z", text: "🆓 11) Ghostdrive testnet — node/bug report/kode, tanpa gas; mainnet direncanakan 6 Mar 2027, poin BUKAN jaminan token." },
    { until: null, text: "🆓 12) Inaya Network Genesis (BNB testnet) — alokasi disebut 1.000.000 $INAYA di whitepaper; status likely, tanggal belum ada." },
    { until: "2027-01-22T23:59:00Z", text: "🆓 13) Grass Stage 3 — poin dari bandwidth; klaim USDC peserta lama tutup 22 Jan 2027. Hanya pakai jaringan rumah sendiri." },
    { until: "2027-02-27T00:00:00Z", text: "⚠️ 14) Variational VAR — registrasi sampai 27 Feb 2027 07.00 WIB, genesis 32% supply; ada risiko trading & batasan wilayah. Bukan wajib." },
    { until: "2027-01-31T23:59:00Z", text: "⚠️ 15) Zano Quest Season 3 — berakhir 31 Jan 2027, pool 80.000 ZANO untuk top 500 XP + undian; butuh minimal 1 ZANO (tidak sepenuhnya gratis)." },
    { until: null, text: "⚠️ 16) GIWA & Arc testnet — proyek besar, token/airdrop BELUM dikonfirmasi; kerjakan gratis secukupnya saja." }
  ];
  function isAirdropPotentialQuery(t) {
    return /airdrop|garapan/.test(t) &&
      /potential|potensial|prospek|rekomendasi|yang bagus|terbaik|wajib|list|daftar|apa saja|apa aja|mana saja|apa|ada|hot|terbaru|new/.test(t);
  }
  // One message per step: think -> search curated info -> items one by one.
  // If every deadline passed / curation stale, say plainly there is none.
  function airdropHotSteps(now) {
    var ts = now || Date.now();
    var steps = [
      "🤔 Berpikir dulu…",
      "🔎 Mencari info: memeriksa kurasi airdrop 23 Des 2026 " +
        "(sumber publik dicek 16–21 Des 2026) dan menyaring yang " +
        "deadline-nya belum lewat…"
    ];
    var live = ts <= AIRDROP_CURATED_UNTIL ? AIRDROP_HOT.filter(function (it) {
      return !it.until || Date.parse(it.until) > ts;
    }) : [];
    if (!live.length) {
      steps.push("Tidak ada airdrop potensial yang terverifikasi wajib " +
        "dikerjakan saat ini. Kurasi terakhir 23 Des 2026 sudah lewat / " +
        "semua deadline-nya terlewat, jadi saya tidak akan mengarang nama. " +
        "Tempel nama/link proyek yang kamu temukan, saya periksa " +
        "tanda potensial dan penipuannya.");
      return steps;
    }
    steps.push("🔥 Ketemu " + live.length + " airdrop hot. Saya jawab " +
      "satu-satu ya (tanggal bisa berubah — cek pengumuman resmi " +
      "sebelum connect wallet):");
    live.forEach(function (it) { steps.push(it.text); });
    steps.push("✅ Selesai. Aturan wajib: gratis dulu, wallet khusus " +
      "tugas, jangan bayar/deposit di depan, jangan beri seed phrase, " +
      "dan poin belum tentu jadi uang. Sebutkan nomor/nama proyeknya, " +
      "saya buatkan langkah garapnya satu-satu.");
    return steps;
  }


  // ---------- conversational context (long, topic-sticky) ----------
  // The chat must behave like one continuous conversation: a follow-up
  // ("selain itu?", "yang mana maksudnya?", "yang bikin untung apa?")
  // resolves against the PREVIOUS topic, never falls through to a
  // default asset (BTC). Explicit new topics always win.
  var TOPIC_PATTERNS = [
    ["usaha", /peluang usaha|peluang bisnis|ide usaha|ide bisnis|usaha apa|bisnis apa|jualan apa|usaha modal|bisnis modal|buka usaha|mulai usaha|usaha sampingan|usaha yang|bisnis yang|jualan online|cara jualan|jualan\b|usaha\b|bisnis\b|umkm|warung|dagang/],
    ["airdrop", /airdrop|garapan|tugas harian|testnet|faucet|quest/],
    ["caption", /caption/],
    ["resep", /resep|masak|bikin kue/],
    ["belajar", /belajar|pelajaran|sekolah|bahasa inggris/],
    ["kredit", /kredit|premium|langganan/],
    ["keamanan", /scam|penipuan|seed|passphrase|phishing|link.*(aman|mencurigakan)/],
    ["invoice", /invoice|cek bayar/],
    ["trading", /\blong\b|\bshort\b|leverage|futures|take profit|\btp\b|likuidasi|margin trading|trading/],
    ["harga", /harga (btc|bitcoin|eth|ethereum|sol|bnb|xrp|doge|pi|saham)|saham (nvda|aapl|msft|amzn|googl|meta|tsla)|\bbtc\b|\bbitcoin\b|\beth\b/]
  ];
  function detectTopic(text) {
    var t = String(text || "").toLowerCase();
    for (var i = 0; i < TOPIC_PATTERNS.length; i++) {
      if (TOPIC_PATTERNS[i][1].test(t)) return TOPIC_PATTERNS[i][0];
    }
    return null;
  }
  function isFollowUp(text) {
    var t = String(text || "").toLowerCase().trim();
    return /selain itu|yang lain|lainnya|alternatif|terus gimana|terus apa|lanjut|yang mana|maksudnya|maksud kamu|itu gimana|itu apa|tersebut|contohnya|lebih detail|jelaskan lagi|gimana caranya|bagaimana caranya|modalnya|untungnya|bikin untung|yang untung|paling untung|lebih untung|kalau modal|dengan modal|modal (aku|saya|ku)|di daerah|di kampung|di kota|buat pemula|untuk pemula|yang gampang|yang mudah|yang murah|risikonya|resikonya|langkahnya|mulainya dari mana|terus\??$|^terus\b|^lalu\b|^kalau\b|^gimana\??$|^bagaimana\??$|^kenapa\??$|^berapa\??$/.test(t);
  }
  function normalizeHistory(context) {
    var h = [];
    if (Array.isArray(context)) h = context;
    else if (context && Array.isArray(context.history)) h = context.history;
    else if (context && Array.isArray(context.chat)) h = context.chat;
    return h.filter(function (m) {
      return m && typeof m.text === "string" && m.text.trim();
    }).slice(-24);
  }
  // Walk backwards: most recent explicit topic wins; keep entities
  // (modal amount, how many business lists already shown) so answers
  // continue instead of repeating or switching subject.
  function resolveContext(context, currentText) {
    var history = normalizeHistory(context);
    var topic = null, modal = null, usahaRounds = 0, lastBot = "", lastUser = "";
    for (var i = history.length - 1; i >= 0; i--) {
      var m = history[i];
      if (!lastBot && m.role === "bot") lastBot = m.text;
      if (!lastUser && m.role === "user") lastUser = m.text;
      if (!topic) topic = detectTopic(m.text);
      if (modal === null) {
        var mm = String(m.text).toLowerCase().match(/modal\s*(?:aku|saya|ku)?\s*(?:rp\s*)?(\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta|k)?)/);
        if (mm) modal = parseRp(mm[1]);
      }
      if (m.role === "bot" && /ide usaha|peluang usaha|usaha modal kecil|alternatif usaha/i.test(m.text)) usahaRounds++;
    }
    return { history: history, topic: topic, modal: modal,
             usahaRounds: usahaRounds, lastBot: lastBot, lastUser: lastUser,
             followUp: isFollowUp(currentText) };
  }
  var USAHA_SETS = [
    [
      "Makanan/minuman harian dekat sekolah, kantor, atau kos — kopi, gorengan, nasi bungkus, es teh. Modal bahan harian, putaran uang cepat, sisa bahan kecil kalau porsi diatur.",
      "Jasa titip & antar lingkungan — belanja pasar, antar paket, titip makanan. Modal utamanya HP + motor; untung dari ongkos per trip, tanpa stok.",
      "Jualan online kebutuhan rumah tangga via status WA/marketplace — sabun, beras, telur, frozen food. Mulai pre-order supaya tidak menumpuk stok.",
      "Servis ringan — cuci motor, laundry kiloan, jahit permak, tambal ban. Keahlian yang dijual, bahan habis pakai sedikit."
    ],
    [
      "Frozen food & lauk siap masak untuk ibu bekerja — ayam ungkep, nugget rumahan, sambal kemasan. Margin bagus karena nilai tambahnya di bumbu + kemasan, jual pre-order mingguan.",
      "Kopi/minuman keliling atau titip di warung & kantin — botol kopi susu, es teh, jus. Titip jual = tanpa sewa tempat; yang tidak laku diambil kembali, jadi sepakati jumlah titipan kecil dulu.",
      "Sayur & lauk paket harian (meal kit sederhana) — paket sayur sop + lauk untuk 1 keluarga, pesan malam, antar pagi. Pembeli membayar kemudahan, bukan cuma bahan.",
      "Jasa bersih-bersih & bantu pindahan skala kecil — modal alat kebersihan, tarif per jam/per rumah, pelanggan dari grup WA RT/perumahan."
    ],
    [
      "Produk digital sederhana — jasa desain status WA/katalog untuk warung, edit foto produk, buat menu digital. Modal HP/laptop yang sudah ada, tanpa stok sama sekali.",
      "Sewa barang lingkungan — tenda kecil, kursi, sound portable, gerobak. Beli satu dulu dari yang paling sering dicari tetangga, sewakan per hari.",
      "Bengkel/servis panggilan — servis kipas, pompa air, instalasi listrik ringan (sesuai keahlian & keamanan). Tarif jasa + sparepart dari pelanggan.",
      "Oleh-oleh/kue titipan — kue kering, keripik, sambal botol titip di warung oleh-oleh & kantin. Umur simpan panjang = risiko basi rendah."
    ]
  ];
  function usahaReply(text, ctx, follow) {
    var t = String(text || "").toLowerCase();
    var modal = ctx.modal;
    var mm = t.match(/modal\s*(?:aku|saya|ku)?\s*(?:rp\s*)?(\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta|k)?)/);
    if (mm) modal = parseRp(mm[1]);
    var round = Math.min(ctx.usahaRounds, USAHA_SETS.length - 1);
    if (follow && ctx.usahaRounds > 0) round = Math.min(ctx.usahaRounds, USAHA_SETS.length - 1);
    var set = USAHA_SETS[round];
    var head = follow
      ? "Masih soal usaha ya — ini alternatif lain selain yang tadi, yang peluang untungnya nyata:\n"
      : "Ide usaha / peluang usaha yang nyata laku, saya urutkan dari yang putaran uangnya paling cepat:\n";
    var body = set.map(function (x, i) { return (i + 1) + ") " + x; }).join("\n");
    var modalBit = modal
      ? "\n\nDengan modal " + fmtRp(modal) + ": jangan habiskan semua untuk stok. " +
        "Bagi kira-kira 60% bahan/alat (" + fmtRp(modal * 0.6) + "), 20% kemasan & promosi (" +
        fmtRp(modal * 0.2) + "), 20% cadangan (" + fmtRp(modal * 0.2) + "). " +
        "Uji jual 3–7 hari dalam jumlah kecil; kalau habis terus, baru naikkan produksi. " +
        "Target sehat: margin kotor 30–50% dari harga jual, dan modal kembali dari " +
        "keuntungan harian, bukan dari menaikkan harga sampai pembeli kabur."
      : "\n\nCara memilih yang paling untung untukmu: (1) pembelinya sudah ada di " +
        "sekitarmu — dekat sekolah/kantor/kos/pasar; (2) modal kembali cepat — bahan " +
        "harian atau jasa, bukan stok besar; (3) bisa mulai kecil dan diuji 3–7 hari. " +
        "Sebutkan modalmu dan lokasimu, mis. \"modal 500rb di kampung\" atau " +
        "\"modal 2jt dekat sekolah\" — saya pilihkan satu yang paling cocok, " +
        "lengkap dengan hitungan modal, harga jual, dan target laku per hari.";
    var risk = "\n\nYang sering bikin usaha kecil rugi: stok kebanyakan di awal, " +
      "harga tidak dihitung dari modal per barang, dan uang usaha tercampur uang " +
      "rumah. Catat tiap hari: modal keluar, laku berapa, untung berapa. " +
      "Mau lanjut yang mana? Ketik nomornya (1–4), atau tanya \"selain itu\" " +
      "untuk alternatif berikutnya — saya ingat kita sedang membahas usaha.";
    return head + body + modalBit + risk;
  }
  function followUpReply(text, ctx) {
    var t = String(text || "").toLowerCase();
    if (!ctx.topic) return null;
    if (ctx.topic === "usaha") {
      if (/yang mana|maksudnya|maksud kamu/.test(t) && ctx.lastBot) {
        return "Maksud saya dari jawaban sebelumnya soal usaha: pilih usaha yang " +
          "pembelinya sudah ada di sekitarmu dan modalnya kembali cepat, jangan " +
          "stok besar dulu.\n\n" + usahaReply(text, ctx, true);
      }
      return usahaReply(text, ctx, true);
    }
    if (ctx.topic === "airdrop") {
      return "Masih soal airdrop/garapan ya. Selain yang tadi, prinsipnya tetap: " +
        "gratis dulu, wallet khusus tugas, check-in/tugas harian konsisten, " +
        "jangan bayar/deposit di depan, dan klaim hanya dari pengumuman resmi. " +
        "Tanya \"ada airdrop potential\" untuk daftar hot satu-satu, atau sebut " +
        "nama proyeknya — saya buatkan langkah garapnya.";
    }
    if (ctx.topic === "caption") {
      return "Masih soal caption jualan ya. Versi lain: \"Stok hari ini terbatas, " +
        "yang cepat yang dapat! Chat sekarang, fast respon ✨\" — mau versi lucu, " +
        "formal, atau pakai harga? Sebutkan produk + harganya, saya tuliskan " +
        "beberapa pilihan sekaligus.";
    }
    if (ctx.topic === "resep") {
      return "Masih soal resep ya. Sebutkan bahan yang ada di rumah dan mau " +
        "masak untuk berapa orang, saya sesuaikan takaran dan langkahnya.";
    }
    if (ctx.topic === "kredit") {
      return "Masih soal kredit/Premium D1 AI ya: klaim gratis " +
        FREE_CLAIM_CREDITS + "/hari, pertanyaan biasa " + CHAT_COST +
        " kredit, mendalam " + DEEP_COST + " kredit, Premium " +
        PREMIUM_PRICE_PI + " Pi/" + PREMIUM_DAYS + " hari tanpa batas. " +
        "Kredit bukan uang dan tidak bisa ditarik (WD); pembayaran Pi belum " +
        "aktif, tombol beli masih simulasi pratinjau.";
    }
    if (ctx.topic === "keamanan") {
      return "Masih soal keamanan ya: jangan bagikan seed phrase/passphrase/" +
        "OTP, jangan connect wallet dari link kiriman, dan verifikasi domain " +
        "resmi sebelum login/klaim. Tempel linknya di sini kalau mau saya cek.";
    }
    if (ctx.topic === "invoice") {
      return "Masih soal cek invoice ya: di menu Pay, isi merchant, jumlah Pi, " +
        "dan batas belanjamu, lalu \"Periksa invoice\". Hasilnya menunjukkan " +
        "lolos/ditolak beserta alasannya; pembayaran Pi belum aktif.";
    }
    return null;
  }

  // General brain: returns a string, or null to fall through to the app's
  // live-data replies (prices, news, trading risk, invoice, security).
  function brainReply(raw, context) {
    var text = String(raw || "").trim();
    var t = text.toLowerCase();
    var ctx = resolveContext(context, text);
    var explicitTopic = detectTopic(text);
    // Follow-up with no new explicit topic (or still on the same topic)
    // stays on the previous topic — e.g. after peluang usaha,
    // "selain itu yang bikin untung apa" is about business, not BTC.
    if (ctx.topic && ctx.followUp &&
        (!explicitTopic || explicitTopic === ctx.topic ||
         /selain itu|yang lain|lainnya|yang mana|maksudnya/.test(t))) {
      var fu = followUpReply(text, ctx);
      if (fu) return fu;
    }
    // Short continuation on a known topic even without follow-up words:
    // "modal 500rb" / "di kampung" right after a business answer.
    if (ctx.topic === "usaha" && !explicitTopic &&
        /modal|di kampung|di kota|dekat|pemula|untung/.test(t)) {
      return usahaReply(text, ctx, true);
    }

    var scam = scamCheck(text);
    if (scam && /http|www\.|\.(com|xyz|top|click|site|online|io)\b/.test(t)) return scam;

    if (/kredit|premium|langganan|berlangganan|paket/.test(t) && /apa|gimana|bagaimana|cara|berapa|fungsi|manfaat|beda/.test(t)) {
      return "Sistem kredit D1 AI: klaim gratis " + FREE_CLAIM_CREDITS +
        " kredit tiap hari, 1 pertanyaan biasa = " + CHAT_COST +
        " kredit, jawaban mendalam (ide bisnis, caption, laporan) = " +
        DEEP_COST + " kredit. Paket tambahan: " +
        PACKS.map(function (p) { return p.label + " / " + p.pricePi + " Pi"; }).join(", ") +
        ". Premium " + PREMIUM_PRICE_PI + " Pi/" + PREMIUM_DAYS +
        " hari = chat tanpa batas + jawaban mendalam. Kredit ini hanya untuk " +
        "memakai AI di aplikasi, bukan uang dan tidak bisa ditarik (WD). " +
        "Pembayaran Pi belum aktif, jadi tombol beli/premium saat ini " +
        "simulasi pratinjau — tidak ada Pi yang berpindah.";
    }

    // math: "hitung 250rb x 12" handled below; plain expression first
    var mathM = text.match(/(?:hitung|berapa hasil(?:nya)?|hasil dari)?\s*([\d][\d\s.,+\-*/()^%x]*[\d)])\s*\??$/i);
    if (mathM && /[+\-*/^%]|x/.test(mathM[1])) {
      var v = evalMath(mathM[1].replace(/(\d)\s*x\s*(\d)/gi, "$1*$2"));
      if (v !== null) {
        return mathM[1].trim() + " = " +
          (Number.isInteger(v) ? v.toLocaleString("id-ID") : String(Math.round(v * 10000) / 10000)) + ".";
      }
    }

    // selling price / margin: "modal 8000 jual 12000 untung berapa"
    if (/modal|harga jual|untung|margin|laba/.test(t) && /\d/.test(t) && !/leverage|long|short|futures/.test(t)) {
      var nums = (t.match(/\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta|k)?/g) || [])
        .map(parseRp).filter(function (n) { return n && n > 0; });
      if (nums.length >= 2) {
        var cost = Math.min(nums[0], nums[1]), sell = Math.max(nums[0], nums[1]);
        var profit = sell - cost, margin = sell ? profit / sell * 100 : 0;
        return "Modal " + fmtRp(cost) + ", jual " + fmtRp(sell) +
          " → untung " + fmtRp(profit) + " per barang (margin " +
          margin.toFixed(1) + "% dari harga jual, markup " +
          (cost ? (profit / cost * 100).toFixed(1) : "0") + "% dari modal). " +
          "Kalau laku 20/hari: untung " + fmtRp(profit * 20) + "/hari, " +
          fmtRp(profit * 20 * 30) + "/bulan (sebelum biaya lain). " +
          "Mau saya hitungkan target laku berapa untuk untung tertentu?";
      }
      if (nums.length === 1) {
        var c = nums[0];
        return "Modal " + fmtRp(c) + ". Harga jual saran: margin 20% → " +
          fmtRp(c / 0.8) + ", margin 30% → " + fmtRp(c / 0.7) +
          ", margin 50% → " + fmtRp(c / 0.5) +
          ". Pilih sesuai daya beli pembeli dan harga pesaing ya.";
      }
    }

    if (/caption/.test(t)) {
      var prod = text.replace(/.*caption(kan)?\s*(untuk|buat)?\s*/i, "").trim() || "produk kami";
      return "Caption jualan untuk \"" + prod + "\":\n" +
        "1) ✨ " + prod + " — kualitas terjaga, harga bersahabat. Stok terbatas, pesan hari ini ya!\n" +
        "2) Lagi cari " + prod + "? Di sini tempatnya. Rasa/kualitas juara, sekali coba balik lagi 😊\n" +
        "3) Promo hari ini: " + prod + " siap kirim. Chat untuk pesan, fast respon!\n" +
        "Mau versi lebih lucu, formal, atau pakai harga? Sebutkan harganya.";
    }

    if (/ide bisnis|ide usaha|peluang usaha|peluang bisnis|usaha apa|bisnis apa|jualan apa|usaha sampingan|usaha yang (bikin )?untung|usaha modal/.test(t)) {
      return usahaReply(text, ctx, false);
    }

    if (/rencana bisnis|business plan|proposal usaha|strategi jualan/.test(t)) {
      return "Rencana bisnis ringkas (isi angkamu, saya rapikan):\n" +
        "1) Produk & pembeli: apa, untuk siapa, kenapa mereka beli dari kamu.\n" +
        "2) Modal awal: alat + bahan + cadangan 1 bulan.\n" +
        "3) Harga: modal per barang → harga jual (margin 20–50%).\n" +
        "4) Target: laku berapa/hari untuk balik modal dalam berapa bulan.\n" +
        "5) Promosi gratis: status WA, grup lingkungan, titip di warung.\n" +
        "Kirim datanya, mis. \"jualan kopi modal 1jt, harga 8rb, target 30 gelas/hari\" " +
        "— saya hitungkan balik modalnya.";
    }

    if (/laporan penjualan|rekap penjualan/.test(t)) {
      return "Format rekap penjualan sederhana:\n" +
        "Tanggal | Barang | Laku | Harga | Total | Modal | Untung\n" +
        "Contoh: 23 Des | Kopi | 30 | Rp8.000 | Rp240.000 | Rp150.000 | Rp90.000\n" +
        "Kirim angka jualanmu hari ini, saya buatkan rekap + total untungnya.";
    }

    if (/surat lamaran|cv|resume|lamaran kerja/.test(t)) {
      return "Kerangka surat lamaran/CV yang rapi:\n" +
        "1) Nama + kontak (WA/email) di atas.\n" +
        "2) Ringkasan 2 kalimat: pengalaman + keahlian utama.\n" +
        "3) Pengalaman kerja (terbaru dulu): tempat, tugas, hasil.\n" +
        "4) Pendidikan & keahlian (bahasa, komputer, SIM, dll).\n" +
        "Sebutkan pekerjaan yang dilamar + pengalamanmu, saya tuliskan drafnya.";
    }

    if (/resep|masak|bikin kue|buat kue/.test(t)) {
      return "Saya bisa bantu resep. Sebutkan mau masak apa dan bahan yang ada, " +
        "mis. \"resep nasi goreng pakai telur dan kecap\" — saya tuliskan bahan, " +
        "takaran, dan langkahnya yang gampang diikuti.";
    }

    if (/belajar|pelajaran|sekolah|matematika|bahasa inggris/.test(t)) {
      return "Siap bantu belajar. Sebutkan topiknya, mis. \"jelaskan pecahan untuk " +
        "anak SD\" atau \"latihan bahasa Inggris untuk jualan\" — saya jelaskan " +
        "pelan-pelan pakai contoh sehari-hari, lalu kasih latihan kecil.";
    }

    if (/cerita|dongeng|joke|lelucon|lucu/.test(t)) {
      return "Satu yang ringan: kenapa dompet crypto tidak pernah lapar? Karena " +
        "isinya selalu \"coin\" yang tidak bisa dimakan 😄 Mau cerita pendek, " +
        "pantun, atau motivasi hari ini?";
    }

    if (/motivasi|semangat|capek|lelah|menyerah|sedih/.test(t)) {
      return "Pelan-pelan saja, yang penting jalan terus. Hari ini cukup satu " +
        "langkah kecil yang selesai — itu sudah menang dari kemarin. Istirahat " +
        "cukup, makan, lalu lanjut satu hal. Saya temani hitung dan rencanakan " +
        "langkah berikutnya kalau mau.";
    }

    if (/wd|withdraw|tarik uang|cair|likuiditas/.test(t) && /kredit|premium|agentpay|aplikasi ini/.test(t)) {
      return "Kredit D1 AI dan Premium hanya untuk memakai fitur AI di aplikasi " +
        "— bukan saldo uang, tidak bisa ditarik (WD) jadi USDT/ETH/rupiah, dan " +
        "AgentPay tidak menjanjikan penarikan. Itu supaya tidak ada janji " +
        "likuiditas palsu. Pi yang nanti dibayar pengguna untuk fitur adalah " +
        "pendapatan aplikasi, bukan titipan yang bisa ditarik kembali.";
    }

    // ---- airdrop tasks assistant ----
    if (/airdrop|tugas harian|daily task|quest|check.?in harian|garapan|testnet|faucet|snapshot|eligib|klaim token|claim token/.test(t)) {
      if (/\bbayar\b|deposit|\bfee\b|\bgas\b|kirim (uang|pi|eth|sol)|transfer dulu/.test(t)) {
        return "⚠️ Aturan emas airdrop: TIDAK pernah bayar di depan. Airdrop " +
          "asli gratis; biaya hanya gas kecil saat klaim di akhir (kecuali " +
          "aktivitas retro on-chain yang memang butuh swap/stake). Kalau " +
          "diminta deposit, kirim uang, atau \"fee aktivasi\" supaya bisa " +
          "klaim — itu pola penipuan, berhenti dan jangan connect wallet utama.";
      }
      if (isAirdropPotentialQuery(t)) {
        return airdropHotSteps().join("\n\n");
      }
      if (/tugas|task|quest|check.?in|harian|garap/.test(t)) {
        return "Cara garap tugas airdrop yang aman & rapi:\n" +
          "1) Pakai wallet khusus tugas (burner), jangan wallet utama/payout.\n" +
          "2) Kerjakan yang gratis dulu: check-in harian, follow/join resmi, " +
          "testnet faucet, swap/stake testnet.\n" +
          "3) Catat tiap tugas: tanggal, link resmi, status selesai, deadline.\n" +
          "4) Jangan bayar fee/deposit di depan; jangan masukkan seed phrase.\n" +
          "5) Konsisten tiap hari lebih penting daripada sekali besar.\n" +
          "Tempel deskripsi tugasnya di sini, saya buatkan checklist langkahnya " +
          "satu-satu dan tandai yang berbahaya.";
      }
      if (/eligib|syarat|dapat atau|cek.*dapat/.test(t)) {
        return "Cek eligibility airdrop hanya di situs resmi proyek (domain " +
          "dari akun X/Discord resmi mereka). Masukkan alamat wallet publik " +
          "saja — situs yang minta seed phrase, private key, atau connect + " +
          "sign transaksi aneh untuk \"cek\" itu penipuan. Belum ada " +
          "pengumuman resmi = belum tentu cair, jangan keluar uang.";
      }
      return "Airdrop = pembagian token gratis untuk pengguna awal/tester. " +
        "Yang aman: gratis, dari pengumuman resmi, pakai wallet tugas, " +
        "kerjakan check-in/tugas harian, klaim hanya dari link resmi saat " +
        "sudah diumumkan. Yang berbahaya: minta bayar di depan, seed phrase, " +
        "atau janji pasti cair. Sebutkan nama proyek/tugasnya, saya bantu " +
        "buatkan langkah dan cek tanda penipuannya.";
    }

    // ---- general knowledge & everyday chat ----
    var KB = [
      [/pi network|koin pi|token pi/, "Pi Network adalah proyek crypto yang " +
        "ditambang lewat HP dan membangun ekosistem aplikasi; Pi asli hanya " +
        "berpindah di Pi Wallet/Pi Browser resmi. AgentPay adalah aplikasi " +
        "di ekosistem Pi: login Pi + cek invoice sudah jalan, pembayaran Pi " +
        "di aplikasi ini belum aktif."],
      [/bitcoin|btc itu|apa itu btc/, "Bitcoin (BTC) adalah crypto pertama " +
        "(2009), jumlahnya terbatas 21 juta, dipakai sebagai aset digital/" +
        "\"emas digital\". Harganya naik-turun tajam; di AgentPay harga BTC " +
        "nyata bisa dicek di Pasar, trading masih simulasi."],
      [/ethereum|apa itu eth/, "Ethereum (ETH) adalah blockchain untuk smart " +
        "contract dan aplikasi terdesentralisasi (DeFi, NFT, token). ETH " +
        "dipakai membayar gas fee di jaringannya."],
      [/blockchain/, "Blockchain adalah buku catatan digital bersama yang " +
        "sulit diubah: transaksi dicatat dalam blok berurutan dan disalin ke " +
        "banyak komputer, jadi tidak ada satu pihak yang bisa mengubah " +
        "catatan diam-diam."],
      [/kecerdasan buatan|apa itu ai\b|artificial intelligence/, "AI " +
        "(kecerdasan buatan) adalah program komputer yang belajar dari data " +
        "untuk menjawab, menulis, menghitung, dan membantu keputusan. Saya " +
        "D1 AI di AgentPay: membantu jualan, hitungan, keamanan, dan panduan " +
        "aplikasi — jawaban penting tetap perlu kamu periksa."],
      [/ibu kota indonesia|ibukota indonesia/, "Ibu kota Indonesia adalah " +
        "Jakarta (Ibu Kota Nusantara di Kalimantan Timur sedang dibangun " +
        "sebagai ibu kota baru)."],
      [/presiden indonesia/, "Presiden Indonesia saat ini Prabowo Subianto " +
        "(menjabat sejak 20 Oktober 2024)."],
      [/berapa hari|hari dalam setahun/, "Satu tahun biasa 365 hari; tahun " +
        "kabisat (habis dibagi 4) 366 hari."],
      [/cuaca/, "Saya tidak punya data cuaca langsung di aplikasi ini. Untuk " +
        "cuaca akurat cek BMKG (bmkg.go.id) atau aplikasi cuaca di HP-mu. " +
        "Kalau mau, saya bantu artikan prakiraan yang kamu tempel di sini."]
    ];
    for (var i = 0; i < KB.length; i++) {
      if (KB[i][0].test(t)) return KB[i][1];
    }

    if (/puisi|pantun|cerpen|cerita pendek|lagu/.test(t)) {
      return "Pantun untukmu:\nPergi ke pasar membeli duku,\n" +
        "pulang membawa seikat bayam.\nRajin berusaha jangan ragu,\n" +
        "rezeki datang tak kenal malam. 🌿\n" +
        "Mau puisi/cerita tentang apa? Sebutkan temanya.";
    }
    if (/coding|program|javascript|python|solidity|buat website|bikin aplikasi/.test(t)) {
      return "Saya bisa bantu coding: jelaskan konsep, tuliskan contoh kode " +
        "kecil, atau bantu cari error. Sebutkan bahasanya dan mau buat apa, " +
        "mis. \"contoh JavaScript hitung total belanja\" atau tempel pesan " +
        "errornya di sini.";
    }
    if (/sakit|obat|dokter|demam|pusing|batuk/.test(t)) {
      return "Saya bukan dokter dan tidak bisa mendiagnosis. Istirahat, minum " +
        "air cukup, dan kalau gejala berat/berlanjut (demam tinggi, sesak, " +
        "nyeri hebat) segera ke puskesmas/IGD atau dokter. Ceritakan " +
        "gejalanya kalau mau saya bantu siapkan catatan untuk dokter.";
    }
    if (/terjemah|bahasa inggrisnya|english/.test(t)) {
      var phrase = text.replace(/.*(terjemahkan|terjemah|bahasa inggrisnya)\s*/i, "").trim();
      return "Siap bantu terjemahan. Tulis kalimatnya, mis. \"terjemahkan: " +
        "terima kasih sudah membeli\" → \"thank you for your purchase\". " +
        (phrase && phrase.length < 80 ? "Untuk \"" + phrase + "\", kirim " +
          "kalimat lengkapnya ya supaya terjemahannya tepat." : "");
    }
    if (/^(kenapa|mengapa|bagaimana|gimana|apa|siapa|kapan|di mana|dimana)\b/.test(t)) {
      return "Pertanyaan bagus. Biar jawabanku tepat, tambahkan sedikit " +
        "detailnya ya — tentang apa persisnya? Saya bisa jawab soal: harga & " +
        "pasar, jualan/usaha, hitungan, airdrop & tugas harian, keamanan " +
        "crypto, belajar, resep, surat/CV, coding, dan panduan AgentPay. " +
        (ctx.topic === "usaha"
          ? "Kita sedang membahas usaha — tanya saja \"selain itu apa\" atau \"modal 500rb cocoknya apa\"."
          : "Contoh: \"peluang usaha modal kecil\" atau \"bagaimana cara mulai jualan online\".");
    }

    if (/siapa (yang )?(buat|membuat|pemilik)|pengembang|developer/.test(t)) {
      return "AgentPay dikembangkan oleh Tatang (D1 Group). Kontak ada di " +
        "Lainnya → Info & kontak. Saya D1 AI, asisten di dalam aplikasi ini.";
    }

    if (/^(tanya|bisa tanya|nanya)/.test(t) || /bisa apa aja|bisa apa saja|tanya apa aja|tanya apa saja/.test(t)) {
      return "Bisa tanya apa saja, contoh:\n" +
        "• Harga: \"harga BTC berapa\", \"saham NVDA\"\n" +
        "• Hitung: \"hitung 250 x 12\", \"modal 8000 jual 12000 untung berapa\"\n" +
        "• Jualan: \"buatkan caption kopi susu\", \"ide usaha modal kecil\"\n" +
        "• Keamanan: tempel link mencurigakan, saya cek tanda penipuannya\n" +
        "• Lainnya: resep, belajar, surat lamaran, berita, cek invoice\n" +
        "Pertanyaan biasa " + CHAT_COST + " kredit, mendalam " + DEEP_COST +
        " kredit, Premium tanpa batas. Klaim kredit gratis tiap hari di panel ini.";
    }

    return null;
  }

  // ---- trending-topic prediction, grounded + honest uncertainty ----
  // Signals are REAL app data only: 24h price change (momentum) and how
  // often the asset is mentioned in loaded news headlines. The score is a
  // transparent heuristic, NOT a guarantee: topics can reverse on new
  // news, and confidence is labelled from signal agreement.
  function scoreTrends(items) {
    return (items || []).map(function (it) {
      var change = Number(it.change24h) || 0;
      var mentions = Math.max(0, Number(it.newsMentions) || 0);
      var momentum = Math.max(-30, Math.min(30, change)) / 30; // -1..1
      var news = Math.min(mentions, 5) / 5;                    // 0..1
      var score = Math.round(50 + momentum * 35 + news * 15);  // 0..100
      score = Math.max(0, Math.min(100, score));
      var agree = (change > 1 && mentions > 0) || (change < -1 && mentions > 0);
      var confidence = agree && Math.abs(change) > 3 ? "Sedang-Tinggi"
        : (Math.abs(change) > 1 || mentions > 0) ? "Sedang" : "Rendah";
      return {
        sym: it.sym, name: it.name || it.sym, change24h: change,
        newsMentions: mentions, score: score, confidence: confidence,
        direction: change > 0.5 ? "naik" : change < -0.5 ? "turun" : "datar"
      };
    }).sort(function (a, b) { return b.score - a.score; });
  }

  function trendReply(items) {
    var ranked = scoreTrends(items).filter(function (r) {
      return r.change24h !== 0 || r.newsMentions > 0;
    });
    if (!ranked.length) {
      return "Data harga/berita sedang dimuat, jadi saya belum bisa menilai " +
        "tren dengan jujur. Coba tanya lagi sebentar lagi ya.";
    }
    var lines = ranked.slice(0, 5).map(function (r, i) {
      return (i + 1) + ". " + r.sym + " (" + r.name + ") — skor tren " +
        r.score + "/100, arah " + r.direction + " (" +
        (r.change24h >= 0 ? "+" : "") + r.change24h.toFixed(2) +
        "% 24 jam, disebut di " + r.newsMentions + " berita), keyakinan " +
        r.confidence + ".";
    });
    return "📈 Prediksi topik tren dari data nyata aplikasi ini " +
      "(momentum harga 24 jam + sebutan di berita CNBC/Cointelegraph):\n" +
      lines.join("\n") +
      "\n⚠️ Ini estimasi berbasis sinyal saat ini, BUKAN ramalan pasti: " +
      "skor tinggi artinya topik sedang ramai/bergerak, bukan jaminan harga " +
      "naik. Berita baru bisa membalikkan tren kapan saja. Jangan pakai " +
      "leverage mengejar tren; ini bukan saran keuangan.";
  }

  var api = {
    FREE_CLAIM_CREDITS: FREE_CLAIM_CREDITS,
    WELCOME_CREDITS: WELCOME_CREDITS,
    CHAT_COST: CHAT_COST,
    DEEP_COST: DEEP_COST,
    PREMIUM_PRICE_PI: PREMIUM_PRICE_PI,
    PREMIUM_DAYS: PREMIUM_DAYS,
    PACKS: PACKS,
    todayKey: todayKey,
    createState: createState,
    normalizeState: normalizeState,
    isPremium: isPremium,
    canClaim: canClaim,
    claimFree: claimFree,
    grantPack: grantPack,
    grantPremium: grantPremium,
    classify: classify,
    spendForChat: spendForChat,
    evalMath: evalMath,
    scamCheck: scamCheck,
    brainReply: brainReply,
    detectTopic: detectTopic,
    isFollowUp: isFollowUp,
    resolveContext: resolveContext,
    isAirdropPotentialQuery: isAirdropPotentialQuery,
    airdropHotSteps: airdropHotSteps,
    scoreTrends: scoreTrends,
    trendReply: trendReply
  };
  root.D1AI = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
