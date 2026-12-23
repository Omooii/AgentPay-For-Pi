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
  function normalizeText(text) {
    return String(text || "").toLowerCase()
      .replace(/\bstop (lose|loose|los)\b/g, "stop loss")
      .replace(/\btake propit\b/g, "take profit")
      .replace(/\bkalo\b/g, "kalau").replace(/\budah\b/g, "sudah")
      .replace(/\b(nggak|ngga|gak|ga)\b/g, "tidak")
      .replace(/\byg\b/g, "yang").replace(/\bdgn\b/g, "dengan")
      .replace(/\butk\b/g, "untuk").replace(/\bkrn\b/g, "karena")
      .replace(/\bbgt\b/g, "banget").replace(/\bgmn\b/g, "gimana");
  }
  // Specific topics first, generic "usaha/jualan" last: a caption or
  // study question that merely mentions selling must not become usaha.
  var TOPIC_PATTERNS = [
    ["trading", /\blong\b|\bshort\b|stop loss|take profit|\btp\b|\bsl\b|leverage|futures|perpetual|likuidasi|liquidation|open posisi|posisi (long|short|trading|futures)|entry|margin trading|\btrading\b/],
    ["tren", /prediksi tren|trending|topik tren|\btren\b/],
    ["berita", /berita|\bnews\b|headline/],
    ["marginjualan", /harga jual|untung berapa|margin (jualan|usaha)|modal .{0,20}jual|jual .{0,20}untung/],
    ["keamanan", /keamanan|security|\baman\b|seed|passphrase|private key|\botp\b|scam|penipuan|phishing|drainer|diretas|hacker|link mencurigakan/],
    ["invoice", /invoice|cek bayar|periksa bayar/],
    ["likuiditas", /likuiditas|slippage|honeypot|rug pull|volume tipis/],
    ["airdrop", /airdrop|garapan|tugas harian|testnet|faucet|\bquest\b|snapshot|eligib/],
    ["caption", /caption/],
    ["resep", /resep|masak|bikin kue|buat kue/],
    ["belajar", /belajar|pelajaran|sekolah|bahasa inggris|matematika|pecahan/],
    ["rencana", /rencana bisnis|business plan|proposal usaha|strategi jualan/],
    ["laporan", /laporan penjualan|rekap penjualan|rekap jualan/],
    ["cv", /surat lamaran|\bcv\b|resume|lamaran kerja/],
    ["coding", /coding|javascript|python|solidity|buat website|bikin aplikasi|program/],
    ["kesehatan", /sakit|obat|dokter|demam|pusing|batuk|flu|diare/],
    ["terjemah", /terjemah|bahasa inggrisnya|translate/],
    ["pantun", /pantun|puisi|cerita|dongeng|joke|lelucon/],
    ["motivasi", /motivasi|semangat|capek|lelah|menyerah|sedih|putus asa/],
    ["kredit", /kredit|premium|langganan|berlangganan/],
    ["privasi", /terminal 3|privcheck|privasi|\bdid\b/],
    ["earn", /\bearn\b|staking|\bstake\b|deposit|\bnft\b/],
    ["wallet", /dompet|\bvault\b|\bwallet\b/],
    ["pembayaran", /pembayaran|payments? active|bisa bayar|sudah aktif|mainnet|\bsaldo\b|\bwd\b|withdraw|tarik uang/],
    ["kontak", /kontak|hubungi|email|discord|developer|pengembang|siapa yang buat/],
    ["menu", /\bmenu\b|fitur|fungsi aplikasi|aplikasi ini/],
    ["hitung", /hitung|berapa hasil|hasil dari/],
    ["pi", /pi network|koin pi|token pi/],
    ["harga", /harga|kurs|saham|\bbtc\b|bitcoin|\beth\b|ethereum|\bsol\b|\bbnb\b|\bxrp\b|\bdoge\b|\bnvda\b|\baapl\b|\btsla\b/],
    ["usaha", /peluang usaha|peluang bisnis|ide usaha|ide bisnis|usaha apa|bisnis apa|jualan apa|usaha modal|bisnis modal|buka usaha|mulai usaha|usaha sampingan|usaha yang|bisnis yang|jualan online|cara jualan|\bjualan\b|\busaha\b|\bbisnis\b|umkm|warung|dagang/]
  ];
  function detectTopic(text) {
    var t = normalizeText(text);
    for (var i = 0; i < TOPIC_PATTERNS.length; i++) {
      if (TOPIC_PATTERNS[i][1].test(t)) return TOPIC_PATTERNS[i][0];
    }
    return null;
  }
  function isFollowUp(text) {
    var t = normalizeText(text).trim();
    return /selain itu|yang lain|lainnya|alternatif|terus|lanjut|lalu|yang mana|maksudnya|maksud kamu|itu gimana|itu apa|tersebut|contohnya|lebih detail|jelaskan|gimana caranya|bagaimana caranya|modalnya|untungnya|bikin untung|yang untung|paling untung|lebih untung|kalau modal|dengan modal|modal (aku|saya|ku)|di daerah|di kampung|di kota|buat pemula|untuk pemula|yang gampang|yang mudah|yang murah|risikonya|resikonya|langkahnya|mulainya dari mana|^(ya|iya|oke|ok|sip|baik|setuju|sudah|belum|gas|boleh|mau|tidak|jangan|jadi|berarti|emang|kok|kalau|jika|pake|pakai)\b|nomor\s*\d|pilihan\s*\d|yang (pertama|kedua|ketiga|keempat|kelima)|^\d+\s*\??$|sudah (jalan|dibuka|open|masuk|beli|jual)|platform resmi|bagus tidak|aman tidak|bisa tidak|worth|gimana|bagaimana|kenapa|mengapa|berapa|kapan|di mana|dimana|siapa|apa lagi|ada lagi|tambah lagi|kurang|naikkan|turunkan|ganti|ubah|versi lain|yang ini|yang itu/.test(t);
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
  var COIN_WORDS = [["BTC", /\bbtc\b|bitcoin/], ["ETH", /\beth\b|ethereum/],
    ["SOL", /\bsol\b|solana/], ["BNB", /\bbnb\b/], ["XRP", /\bxrp\b/],
    ["DOGE", /\bdoge\b|dogecoin/], ["NVDA", /\bnvda\b|nvidia/],
    ["AAPL", /\baapl\b|apple/], ["TSLA", /\btsla\b|tesla/],
    ["Pi", /pi network|koin pi/]];
  // Topic comes from the USER's own words (most recent explicit topic).
  // Bot text must not poison context: bot answers mention many topics
  // (examples, warnings) and used to flip caption/study/credit chats
  // into "usaha". Entities are harvested so follow-ups can compute.
  function resolveContext(context, currentText) {
    var history = normalizeHistory(context);
    var topic = null, modal = null, usahaRounds = 0, lastBot = "", lastUser = "";
    var coin = null, direction = null, leverage = null, tpAmount = null;
    var entry = null, slPrice = null, tpPrice = null, rounds = 0;
    var positionOpen = false;
    for (var i = history.length - 1; i >= 0; i--) {
      var m = history[i], mt = normalizeText(m.text);
      if (!lastBot && m.role === "bot") lastBot = m.text;
      if (m.role === "bot" && /ide usaha|peluang usaha|usaha modal kecil|alternatif usaha/i.test(m.text)) usahaRounds++;
      if (m.role !== "user") continue;
      if (!lastUser) lastUser = m.text;
      if (!topic) topic = detectTopic(m.text);
      if (!coin) for (var c = 0; c < COIN_WORDS.length; c++) {
        if (COIN_WORDS[c][1].test(mt)) { coin = COIN_WORDS[c][0]; break; }
      }
      if (!direction && /\b(long|short)\b/.test(mt)) direction = mt.match(/\b(long|short)\b/)[1];
      if (leverage === null) {
        var lm = mt.match(/leverage\s*(\d+)|\b(\d+)\s*x\b/);
        if (lm) leverage = parseInt(lm[1] || lm[2], 10);
      }
      if (modal === null) {
        var mm = mt.match(/(?:modal|margin)\s*(?:aku|saya|ku)?\s*(?:rp\s*)?(\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta|k)?)/);
        if (mm) modal = parseRp(mm[1]);
      }
      if (tpAmount === null) {
        var tm = mt.match(/(?:take profit|tp|profit|untung)\s*(\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta|k)\b)/);
        if (tm) tpAmount = parseRp(tm[1]);
      }
      if (entry === null) {
        var em = mt.match(/(?:entry|harga masuk|masuk di|beli di)\s*(?:rp|\$)?\s*([\d][\d.,]*)/);
        if (em) entry = parseFloat(em[1].replace(/\./g, "").replace(",", "."));
      }
      if (slPrice === null) {
        var sm = mt.match(/(?:stop loss|\bsl\b)\s*(?:di\s*)?(?:rp|\$)?\s*([\d][\d.,]*)/);
        if (sm) slPrice = parseFloat(sm[1].replace(/\./g, "").replace(",", "."));
      }
      if (tpPrice === null) {
        var pm = mt.match(/(?:take profit|\btp\b)\s*(?:di\s*)?(?:rp|\$)\s*([\d][\d.,]*)/);
        if (pm) tpPrice = parseFloat(pm[1].replace(/\./g, "").replace(",", "."));
      }
      if (/sudah (jalan|dibuka|open|masuk)|platform resmi|posisi.*(sudah|jalan|open)/.test(mt)) positionOpen = true;
    }
    if (!topic) { // bot-only fallback, skipping clarification/example lists
      for (var j = history.length - 1; j >= 0; j--) {
        if (history[j].role !== "bot") continue;
        if (/maksuddmu|maksudmu yang mana|Contoh:|bisa tanya apa saja/i.test(history[j].text)) continue;
        topic = detectTopic(history[j].text);
        if (topic) break;
      }
    }
    rounds = history.filter(function (m) { return m.role === "bot"; }).length;
    return { history: history, topic: topic, modal: modal,
             usahaRounds: usahaRounds, lastBot: lastBot, lastUser: lastUser,
             coin: coin, direction: direction, leverage: leverage,
             tpAmount: tpAmount, entry: entry, slPrice: slPrice,
             tpPrice: tpPrice, positionOpen: positionOpen, rounds: rounds,
             market: (context && context.market) || {},
             news: (context && context.news) || [],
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
  function fmtUsd(v) {
    return "$" + Number(v).toLocaleString("en-US",
      { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function marketOf(ctx, sym) {
    return (ctx && ctx.market && sym && ctx.market[sym]) || null;
  }
  // Per-topic continuation guide: every topic can answer selain itu /
  // contoh / risiko / langkah / ya / sudah / belum / verdict without
  // repeating the first answer or jumping to another subject.
  var TOPIC_GUIDE = {
    airdrop: { label: "airdrop/garapan",
      selain: ["Selain tugas harian: ikut testnet-nya (swap/stake pakai token testnet), laporkan bug, dan buat konten edukasi proyeknya — tiga jalur itu biasanya bobotnya lebih besar dari sekadar check-in.",
               "Jalur lain: jadi validator/node testnet kalau ada, atau ikut program ambassador. Tetap gratis dulu; yang minta deposit demi poin, lewati."],
      contoh: "Contoh urutan garap 15 menit/hari: check-in → 1 swap testnet → klaim faucet bila perlu → catat di notes (tanggal, tugas, link resmi). Konsisten 30 hari mengalahkan sekali besar.",
      risiko: "Risiko airdrop: poin tidak jadi token, proyek batal TGE, wallet kena drainer dari link palsu, dan waktu habis. Makanya wallet tugas terpisah dan jangan keluar uang di depan.",
      langkah: "Langkahnya: 1) wallet khusus tugas, 2) daftar dari link resmi, 3) tugas gratis harian, 4) catat deadline, 5) klaim hanya dari pengumuman resmi.",
      ya: "Siap, kita garap rapi. Sebutkan nama proyeknya, saya buatkan checklist hariannya satu-satu.",
      sudah: "Bagus, tugas hari ini beres. Besok ulangi check-in-nya sebelum reset; mau saya ingatkan pola jamnya?",
      belum: "Tidak apa-apa, mulai dari yang paling ringan dulu: buka link resminya, connect wallet tugas (bukan utama), kerjakan check-in pertama. Berhenti kalau diminta bayar/seed.",
      verdict: "Layak digarap kalau gratis, tim & link resmi jelas, dan tugasnya masuk akal. Tidak layak kalau minta deposit/fee di depan atau janji pasti cair." },
    caption: { label: "caption jualan",
      selain: ["Versi lain: \"Yang kemarin kehabisan, hari ini ready lagi! Chat sekarang sebelum sold out lagi 🔥\"",
               "Versi santai: \"Teman ngopi/kerja paling setia ya ini. Harga bersahabat, rasa tidak bohong 😊\"",
               "Versi promo: \"Khusus hari ini ada harga spesial. Tanya-tanya dulu boleh, beli belakangan juga boleh.\""],
      contoh: "Contoh pakai harga: \"Kopi susu 12rb saja, gelas besar, gula bisa request. Pesan via WA, antar area dekat gratis.\"",
      risiko: "Caption yang menyesatkan (klaim palsu, harga beda di kasir) bikin pembeli kapok dan bisa kena laporan. Tulis apa adanya, harga jelas.",
      langkah: "Langkah caption laku: sebut produk + keunggulan 1 kalimat + harga/promo + ajakan chat + batas waktu/stok.",
      ya: "Siap, saya buatkan versi berikutnya. Sebutkan produk + harganya biar captionnya langsung bisa dipakai.",
      sudah: "Mantap, caption sudah dipakai. Pantau chat masuk hari ini; kalau sepi, kita ganti hook kalimat pertamanya.",
      belum: "Belum dipakai tidak apa-apa. Copy versi pertama dulu, posting di status WA jam ramai (pagi/sore), lalu lihat responsnya.",
      verdict: "Caption bagus kalau 3 detik pertama orang paham jualan apa, harganya berapa, dan cara pesannya." },
    resep: { label: "resep masakan",
      selain: ["Alternatif lain dengan bahan mirip: tumis sayur telur, mie goreng rumahan, atau sup telur jagung — cepat dan bahannya gampang.",
               "Kalau mau yang lebih ringan: sayur bening bayam + tempe goreng + sambal tomat. Murah, segar, tidak ribet."],
      contoh: "Contoh takaran 2 porsi nasi goreng: nasi 2 piring, telur 1, bawang merah 3, bawang putih 2, kecap 2 sdm, garam 1/2 sdt, cabai sesuai selera.",
      risiko: "Risiko dapur: minyak panas, bahan basi, dan garam kebanyakan. Cicipi bertahap, jangan langsung banyak bumbu.",
      langkah: "Langkah umum: siapkan bahan → tumis bumbu sampai harum → bahan utama → bumbui → cicipi → sajikan panas.",
      ya: "Siap. Sebutkan bahan yang ada di rumah, saya susunkan resep + takarannya sekarang.",
      sudah: "Sudah matang ya? Kalau rasanya kurang, biasanya tinggal garam/kecap/asamnya yang diseimbangkan sedikit.",
      belum: "Belum mulai tidak apa-apa. Siapkan bahan dulu semua di meja, masak jadi jauh lebih gampang.",
      verdict: "Resep ini cocok untuk pemula kalau bahannya sedikit dan langkahnya tidak lebih dari 6 tahap." },
    belajar: { label: "belajar",
      selain: ["Materi lain yang nyambung: latihan soal pendek 5 nomor, atau belajar lewat contoh sehari-hari (uang, belanja, waktu).",
               "Cara lain: belajar 15 menit fokus lalu istirahat, lebih nempel daripada 2 jam tanpa jeda."],
      contoh: "Contoh kalimat jualan bahasa Inggris: \"How much is it?\" = berapa harganya, \"Thank you for buying\" = terima kasih sudah membeli.",
      risiko: "Risiko belajar cuma menghafal tanpa latihan: cepat lupa. Selalu tutup dengan 3-5 latihan kecil.",
      langkah: "Langkah belajar efektif: pahami 1 konsep → lihat contoh → kerjakan latihan → cek jawaban → ulangi besok 5 menit.",
      ya: "Siap, kita lanjut belajarnya. Mau mulai dari contoh dulu atau langsung latihan?",
      sudah: "Bagus, materi itu sudah lewat. Kita naik satu tingkat: latihan yang sedikit lebih susah ya.",
      belum: "Belum paham tidak apa-apa, kita ulang pelan-pelan pakai contoh yang lebih sederhana.",
      verdict: "Cara ini bagus untuk pemula karena contohnya dari kehidupan sehari-hari, bukan teori saja." },
    kredit: { label: "kredit/Premium D1 AI",
      selain: ["Selain klaim gratis: paket 100 kredit/5 Pi, 300/12 Pi, 1.000/35 Pi, atau Premium 25 Pi/30 hari tanpa batas (pembayaran Pi belum aktif, masih simulasi).",
               "Alternatif hemat: pakai pertanyaan biasa (1 kredit) untuk hal singkat, simpan jawaban mendalam (5 kredit) untuk ide usaha/rencana."],
      contoh: "Contoh hitungan: klaim gratis 20 kredit = 20 pertanyaan biasa, atau 4 jawaban mendalam, tiap hari.",
      risiko: "Kredit bukan uang: tidak bisa ditarik (WD), tidak bisa ditukar Pi/rupiah. Jangan beli dari orang yang menjanjikan kredit bisa dicairkan — itu penipuan.",
      langkah: "Langkahnya: tekan Klaim gratis +20 di panel D1 AI tiap hari; beli paket/Premium lewat tombolnya (simulasi sampai pembayaran Pi aktif).",
      ya: "Siap. Klaim gratis hari ini dulu di panel atas, lalu tanya apa saja.",
      sudah: "Sudah diklaim hari ini ya. Besok bisa klaim lagi; Premium membuat chat tanpa potong kredit.",
      belum: "Belum klaim? Tekan tombol \"Klaim gratis +20\" di panel D1 AI, langsung masuk.",
      verdict: "Premium worth it kalau kamu tanya mendalam tiap hari; kalau cuma sesekali, klaim gratis harian sudah cukup." },
    keamanan: { label: "keamanan crypto",
      selain: ["Selain seed phrase: waspadai aplikasi palsu, QR code tempelan, dan \"admin\" yang DM duluan. Admin asli tidak pernah DM minta kode.",
               "Lapisan lain: pakai email khusus crypto + 2FA authenticator, dan wallet terpisah untuk tugas/airdrop."],
      contoh: "Contoh pola penipuan: link \"claim bonus Pi\" minta passphrase → itu drainer. Situs Pi resmi hanya minepi.com dan pinet.com.",
      risiko: "Risiko terbesar: seed/passphrase bocor = wallet habis dan tidak bisa dibatalkan. Tidak ada pihak yang bisa mengembalikan.",
      langkah: "Langkah aman: verifikasi domain resmi → jangan connect dari link kiriman → jangan bagikan seed/OTP → cek alamat tujuan 4 huruf awal-akhir sebelum kirim.",
      ya: "Siap, kita cek bareng. Tempel link atau ceritakan pesan mencurigakannya, jangan diklik dulu.",
      sudah: "Sudah diamankan ya. Simpan seed offline (kertas), jangan foto/screenshot.",
      belum: "Belum diamankan? Prioritas pertama: pindahkan aset dari wallet yang seed-nya pernah dibagikan, lalu buat wallet baru.",
      verdict: "Aman hanya kalau seed tidak pernah dibagikan, domain resmi, dan tidak ada janji profit pasti. Selain itu anggap berbahaya." },
    invoice: { label: "cek invoice",
      selain: ["Selain nominal: periksa juga masa berlaku invoice, merchant-nya dikenal, dan nonce-nya belum pernah dipakai (anti-duplikat).",
               "Kalau invoice ditolak: jangan bayar manual; minta merchant buat invoice baru yang benar."],
      contoh: "Contoh: invoice 3 Pi, batas belanjamu 2 Pi → ditolak karena melebihi batas, alasannya ditampilkan per pemeriksaan.",
      risiko: "Risiko bayar tanpa cek: invoice palsu, nominal diubah, atau invoice lama diputar ulang (replay).",
      langkah: "Langkah: menu Pay → isi merchant, jumlah Pi, batas → Periksa invoice → baca hasil lolos/ditolak + alasannya.",
      ya: "Siap, buka menu Pay dan isi datanya; saya pandu bacakan hasilnya.",
      sudah: "Sudah diperiksa ya. Kalau lolos pun pembayaran Pi belum aktif, jadi belum ada dana bergerak.",
      belum: "Belum diperiksa? Isi merchant + jumlah + batas di menu Pay, tekan Periksa invoice.",
      verdict: "Invoice layak dibayar hanya kalau semua pemeriksaan lolos dan merchant-nya benar-benar kamu kenal." },
    rencana: { label: "rencana bisnis",
      selain: ["Selain rencana utama: siapkan rencana cadangan kalau penjualan lambat — kurangi stok, tambah jasa, atau titip jual di tempat lain.",
               "Tambahan lain: target mingguan kecil (mis. 10 pembeli pertama) lebih realistis daripada target bulanan besar."],
      contoh: "Contoh: kopi modal Rp1jt, harga Rp8rb, laku 30/hari → omzet Rp240rb/hari; balik modal dihitung dari untung bersih hariannya.",
      risiko: "Risiko rencana tanpa angka: modal habis untuk stok yang tidak laku. Uji kecil dulu 3-7 hari.",
      langkah: "Langkah: produk & pembeli → modal → harga & margin → target laku/hari → promosi gratis → evaluasi mingguan.",
      ya: "Siap, kirim angka modal, harga jual, dan target laku per hari — saya hitungkan balik modalnya.",
      sudah: "Rencana sudah dibuat ya. Langkah berikutnya uji jual kecil dan catat hasil hariannya.",
      belum: "Belum ada angka tidak apa-apa. Mulai dari modal yang ada dan harga pesaing di sekitarmu.",
      verdict: "Rencana ini layak kalau margin 20-50%, target laku masuk akal, dan ada cadangan 20% modal." },
    laporan: { label: "laporan penjualan",
      selain: ["Selain total harian: catat juga barang paling laku dan jam paling ramai, itu bahan keputusan stok.",
               "Rekap lain yang berguna: untung bersih setelah biaya (transport, kemasan, sewa)."],
      contoh: "Contoh baris: 23 Des | Kopi | 30 | Rp8.000 | Rp240.000 | modal Rp150.000 | untung Rp90.000.",
      risiko: "Risiko tanpa catatan: uang usaha tercampur uang rumah, untung terasa tapi modal menyusut.",
      langkah: "Langkah: catat tiap transaksi hari itu juga → total malam hari → pisahkan modal untuk besok → sisa = untung.",
      ya: "Siap, kirim angka jualan hari ini (barang, laku berapa, harga), saya rekapkan.",
      sudah: "Sudah direkap ya. Bandingkan dengan kemarin: naik/turun karena apa?",
      belum: "Belum dicatat? Mulai dari hari ini saja, format sederhana di notes HP cukup.",
      verdict: "Laporan bagus kalau modal, omzet, dan untung terpisah jelas tiap hari." },
    cv: { label: "surat lamaran/CV",
      selain: ["Selain CV: siapkan surat lamaran 1 halaman dan daftar referensi kerja bila ada.",
               "Tambahan lain: portofolio foto hasil kerja (untuk jasa/servis) sering lebih meyakinkan daripada tulisan panjang."],
      contoh: "Contoh ringkasan: \"Pengalaman 3 tahun di dapur/warung, terbiasa melayani 50+ pembeli/hari, rapi dan tepat waktu.\"",
      risiko: "Risiko CV: data bohong ketahuan saat wawancara, dan nomor WA salah ketik. Cek ulang kontakmu.",
      langkah: "Langkah: kontak → ringkasan 2 kalimat → pengalaman terbaru dulu → pendidikan & keahlian → kirim PDF rapi.",
      ya: "Siap, sebutkan pekerjaan yang dilamar + pengalamanmu, saya tuliskan drafnya.",
      sudah: "CV sudah jadi ya. Kirim ke tempat yang dituju, lalu catat tanggal kirimnya untuk follow-up.",
      belum: "Belum dibuat tidak apa-apa. Mulai dari nama, kontak, dan pengalaman terakhir saja dulu.",
      verdict: "CV layak kirim kalau 1 halaman, kontak benar, dan pengalaman relevan di urutan atas." },
    motivasi: { label: "semangatmu",
      selain: ["Selain istirahat: gerak ringan, minum air, dan selesaikan 1 tugas paling kecil hari ini. Momentum kecil itu nyata.",
               "Ingat juga: membandingkan diri dengan orang lain di medsos biasanya cuma menampilkan hasil, bukan prosesnya."],
      contoh: "Contoh langkah kecil hari ini: bereskan 1 chat penting, jalan 10 menit, atau catat 3 hal yang sudah kamu selesaikan minggu ini.",
      risiko: "Memaksa terus tanpa tidur bikin keputusan makin buruk. Istirahat itu bagian dari strategi, bukan malas.",
      langkah: "Langkahnya: istirahat cukup → makan/minum → 1 tugas kecil selesai → baru nilai lagi situasinya.",
      ya: "Siap, saya temani. Kita pilih satu langkah paling kecil yang bisa selesai hari ini.",
      sudah: "Sudah istirahat ya, bagus. Mulai lagi dari yang paling ringan dulu.",
      belum: "Belum istirahat? Berhenti sebentar sekarang, 15-30 menit, baru lanjut.",
      verdict: "Kamu tidak harus kuat tiap hari. Yang penting tidak berhenti total." },
    pantun: { label: "pantun/cerita",
      selain: ["Pergi ke ladang memetik cabai,\npulang membawa seikat kangkung.\nRezeki datang tidaklah lalai,\nbagi yang rajin dan tidak murung. 🌿",
               "Naik perahu ke seberang kali,\nairnya jernih terlihat ikan.\nUsaha kecil tekuni sekali,\nkelak besar jadi pegangan. 🌿"],
      contoh: "Pantun itu 4 baris: 2 baris sampiran, 2 baris isi, rimanya a-b-a-b.",
      risiko: "Tidak ada risiko, cuma jangan pakai pantun untuk menyindir orang di depan umum ya 😄",
      langkah: "Cara buat pantun: pilih isi dulu (baris 3-4), lalu buat sampiran yang rimanya sama.",
      ya: "Siap, mau pantun tema apa? Usaha, semangat, atau lucu-lucuan?",
      sudah: "Sudah dapat pantunnya ya. Mau versi tema lain?",
      belum: "Belum dapat yang cocok? Sebutkan temanya, saya buatkan yang pas.",
      verdict: "Pantun bagus kalau rimanya enak dibaca keras-keras." },
    coding: { label: "coding",
      selain: ["Selain contoh tadi: belajar membaca pesan error — baris dan jenis errornya biasanya menunjuk langsung ke masalah.",
               "Topik lanjutan: fungsi, array/list, dan menyimpan data (localStorage/database sederhana)."],
      contoh: "Contoh JavaScript: const total = harga * jumlah; console.log(total); — menghitung total belanja.",
      risiko: "Risiko coding pemula: copy kode tanpa paham, terutama yang menyentuh wallet/uang. Pahami dulu sebelum dipakai.",
      langkah: "Langkah: tentukan mau buat apa → pecah jadi langkah kecil → tulis 1 fungsi → uji → perbaiki error satu-satu.",
      ya: "Siap, sebutkan bahasa + mau buat apa, saya tuliskan contohnya dan jelaskan baris per baris.",
      sudah: "Kode sudah jalan ya? Langkah berikutnya tambahkan 1 fitur kecil dan uji lagi.",
      belum: "Belum jalan? Tempel pesan errornya di sini, kita bedah bareng.",
      verdict: "Contoh ini cocok untuk pemula karena kecil dan langsung bisa diuji." },
    kesehatan: { label: "kesehatan",
      selain: ["Selain istirahat: kompres hangat untuk demam, makan ringan, dan hindari obat campur-campur tanpa aturan.",
               "Catat gejala + sejak kapan + obat yang sudah diminum — itu membantu dokter/puskesmas menilai."],
      contoh: "Contoh tanda bahaya: demam di atas 39°C tidak turun, sesak napas, muntah terus, nyeri hebat, atau lemas sekali → segera IGD/puskesmas.",
      risiko: "Saya bukan dokter; menunda periksa saat gejala berat itu berbahaya. Obat dari saran internet bisa salah dosis.",
      langkah: "Langkah aman: istirahat, cairan cukup, pantau suhu/gejala, periksa ke puskesmas bila 2-3 hari tidak membaik atau ada tanda bahaya.",
      ya: "Siap, ceritakan gejalanya + sejak kapan, saya bantu siapkan catatan untuk dokter.",
      sudah: "Sudah periksa ya, ikuti anjuran dokternya dan habiskan obat sesuai aturan.",
      belum: "Belum periksa dan gejala berlanjut? Ke puskesmas terdekat ya, jangan ditahan.",
      verdict: "Ringan dan baru 1 hari biasanya cukup istirahat + cairan; berat/berlanjut wajib periksa." },
    terjemah: { label: "terjemahan",
      selain: ["Frasa jualan lain: \"Please wait a moment\" = tunggu sebentar, \"Cash or transfer?\" = tunai atau transfer?",
               "Frasa sopan lain: \"Sorry for the delay\" = maaf atas keterlambatannya, \"Thank you for your patience\" = terima kasih sudah sabar menunggu."],
      contoh: "Contoh: \"terima kasih sudah membeli\" → \"thank you for your purchase\".",
      risiko: "Terjemahan kata-per-kata bisa salah arti untuk istilah resmi/hukum. Untuk dokumen penting, periksa ke penerjemah manusia.",
      langkah: "Langkah: kirim kalimat lengkapnya, saya terjemahkan + jelaskan kata sulitnya.",
      ya: "Siap, kirim kalimat yang mau diterjemahkan.",
      sudah: "Sudah diterjemahkan ya. Mau versi lebih formal/santai?",
      belum: "Belum ada kalimatnya? Tulis saja dalam bahasa Indonesia, saya ubah ke Inggris sederhana.",
      verdict: "Terjemahan ini aman untuk percakapan/jualan sehari-hari." },
    pi: { label: "Pi Network",
      selain: ["Selain mining HP: ekosistem Pi berisi aplikasi seperti AgentPay; Pi asli hanya berpindah lewat Pi Wallet resmi.",
               "Hal lain: KYC dan migrasi mainnet dilakukan hanya di aplikasi Pi resmi, bukan lewat link kiriman."],
      contoh: "Contoh beda testnet vs mainnet: Test Pi untuk uji coba dan tidak bernilai uang; Pi mainnet yang asli di Pi Wallet.",
      risiko: "Risiko Pi: situs palsu minta passphrase, jual-beli Pi di luar jalur resmi, dan janji harga pasti. Passphrase jangan pernah dibagikan.",
      langkah: "Langkah aman: pakai Pi Browser/Pi Wallet resmi, jaga passphrase offline, verifikasi aplikasi di ekosistem resmi.",
      ya: "Siap, mau bahas bagian mana: mining, KYC, wallet, atau aplikasi ekosistemnya?",
      sudah: "Sudah KYC/migrasi ya? Jaga passphrase-nya, itu kunci satu-satunya.",
      belum: "Belum KYC tidak apa-apa, ikuti antrean di aplikasi Pi resmi saja, jangan lewat jasa orang.",
      verdict: "Pi layak diikuti sebatas ekosistem resminya; jangan keluar uang demi janji harga." },
    wallet: { label: "dompet/vault",
      selain: ["Selain Pi: dompet di AgentPay menampilkan USDC/USDT sebagai referensi harga, saldo tidak ditampilkan dan kirim/terima belum aktif.",
               "Untuk simpan aset asli, pakai wallet resmi masing-masing jaringan dan jaga seed-nya offline."],
      contoh: "Contoh: jangan kirim Pi asli ke alamat dari aplikasi kandidat ini — pembayaran/kirim belum aktif.",
      risiko: "Risiko terbesar dompet: seed bocor dan salah alamat/jaringan. Transaksi crypto tidak bisa dibatalkan.",
      langkah: "Langkah aman: cek jaringan + alamat 4 huruf awal-akhir, kirim nominal kecil dulu untuk uji, simpan seed offline.",
      ya: "Siap, mau bahas dompet yang mana: Pi, USDC, atau USDT?",
      sudah: "Sudah punya wallet ya. Pastikan seed tersimpan offline dan tidak pernah difoto.",
      belum: "Belum punya tidak apa-apa. Buat hanya di aplikasi resmi, jangan dari link kiriman.",
      verdict: "Dompet di AgentPay saat ini hanya referensi/simulasi, bukan tempat simpan dana asli." },
    earn: { label: "Earn/stake",
      selain: ["Selain Earn: Deposit dan NFT di menu Lainnya juga masih simulasi/belum aktif, tidak ada imbal hasil asli yang dijanjikan.",
               "Di luar aplikasi, staking asli selalu ada risiko harga turun dan lock-up; imbal hasil tinggi = risiko tinggi."],
      contoh: "Contoh hitungan stake: 10% APY dari Rp1jt = ±Rp100rb/tahun sebelum risiko harga — bukan janji.",
      risiko: "Risiko earn/stake: harga token jatuh, dana terkunci, platform bermasalah. Janji APY pasti dari pihak tidak resmi = waspada.",
      langkah: "Langkah: pahami lock-up & risiko dulu, mulai kecil, jangan stake uang kebutuhan.",
      ya: "Siap, mau saya jelaskan beda Earn, Deposit, dan NFT di menu Lainnya?",
      sudah: "Sudah lihat menunya ya. Ingat semuanya simulasi, tidak ada dana yang bergerak.",
      belum: "Belum lihat? Menu Lainnya → Earn/Deposit/NFT, formatnya terpisah per paket.",
      verdict: "Di AgentPay belum aktif, jadi belum layak dipakai untuk dana asli." },
    privasi: { label: "Terminal 3/privasi",
      selain: ["Selain PrivCheck: lapisan DID Terminal 3 dipakai backend untuk identitas/privasi, terpisah dari login Pi.",
               "Login aplikasi tetap hanya Pi SDK; Terminal 3 bukan alat login dan bukan pembayaran."],
      contoh: "Contoh PrivCheck: teks contoh diperiksa polanya tanpa disimpan dan tanpa dikirim ke Terminal 3.",
      risiko: "Jangan masukkan dokumen asli sensitif ke demo mana pun; pakai teks contoh.",
      langkah: "Langkah: Lainnya → Privasi Terminal 3 / PrivCheck, baca label statusnya sebelum mencoba.",
      ya: "Siap, mau saya jelaskan DID itu apa dengan bahasa sederhana?",
      sudah: "Sudah coba ya. Ingat itu lapisan privasi, bukan dompet/pembayaran.",
      belum: "Belum coba tidak apa-apa, itu fitur pendukung, bukan syarat memakai AgentPay.",
      verdict: "Bagus sebagai lapisan privasi tambahan, selama datanya tidak disimpan sembarangan." },
    kontak: { label: "kontak pengembang",
      selain: ["Selain kontak: FAQ di menu Lainnya menjawab pertanyaan umum tanpa menunggu balasan.",
               "Untuk laporan bug, sertakan screenshot + langkah kejadiannya supaya cepat diperbaiki."],
      contoh: "Contoh pesan bug yang bagus: \"Di menu Pay, isi 3 Pi, tekan Periksa, hasilnya error. HP Android, jam 10.00.\"",
      risiko: "Jangan pernah kirim passphrase/private key/OTP ke kontak mana pun, termasuk yang mengaku pengembang.",
      langkah: "Langkah: Lainnya → Info & kontak → pilih email/X/Discord → tulis masalah + screenshot.",
      ya: "Siap, buka Lainnya → Info & kontak ya.",
      sudah: "Sudah menghubungi ya, tunggu balasannya. Simpan bukti percakapannya.",
      belum: "Belum menghubungi? Siapkan screenshot masalahnya dulu biar sekali kirim jelas.",
      verdict: "Kontak resmi hanya yang tercantum di aplikasi; di luar itu waspada peniru." },
    menu: { label: "fitur AgentPay",
      selain: ["Selain yang tadi: D1 AI untuk tanya apa saja, Agentic Wallet dengan limit harian, dan cek invoice sebelum bayar.",
               "Fitur lain: berita saham & BTC nyata di Beranda, grafik candle, futures data nyata OKX (simulasi trading)."],
      contoh: "Contoh alur: Pasar untuk harga → Pay untuk cek invoice → Dompet untuk referensi Pi/USDC/USDT.",
      risiko: "Semua produk uang masih simulasi/belum aktif; jangan kirim dana asli ke alamat dari aplikasi ini.",
      langkah: "Langkah mulai: Beranda → Pasar → Pay. Login Pi untuk fitur akun.",
      ya: "Siap, mau saya pandu menu yang mana dulu?",
      sudah: "Sudah keliling menunya ya. Yang paling berguna harian biasanya Pasar + Pay + D1 AI.",
      belum: "Belum coba? Mulai dari Pasar untuk lihat harga nyata saham & crypto.",
      verdict: "Aplikasi ini layak dicoba sebagai alat cek harga/invoice; pembayaran aslinya belum aktif." },
    pembayaran: { label: "pembayaran Pi",
      selain: ["Selain pembayaran: login Pi, cek invoice, harga nyata, D1 AI, dan Agentic Wallet (simulasi) sudah bisa dicoba.",
               "Nanti saat pembayaran aktif: pengguna membayar Pi untuk fitur/kredit (U2A), bukan titipan yang bisa ditarik."],
      contoh: "Contoh nanti: beli Premium 25 Pi lewat Pi Wallet → server verifikasi → Premium aktif. Sekarang tombolnya simulasi pratinjau.",
      risiko: "Jangan kirim Pi/uang asli ke alamat mana pun dari aplikasi ini selama pembayaran belum aktif.",
      langkah: "Langkah sekarang: pakai fitur cek invoice & simulasi; tunggu pengumuman resmi aktivasi pembayaran.",
      ya: "Siap, saya kabari polanya: yang sudah jalan login + cek invoice; pembayaran menyusul setelah audit.",
      sudah: "Sudah paham statusnya ya: belum aktif, tidak ada dana bergerak.",
      belum: "Belum aktif memang. Itu disengaja sampai audit + persetujuan Pi selesai.",
      verdict: "Belum layak untuk transaksi asli; layak untuk uji fitur dan cek invoice." },
    likuiditas: { label: "likuiditas",
      selain: ["Selain slippage: likuiditas tipis juga membuat harga gampang dimainkan dan order besar tidak terisi penuh.",
               "Cek juga sebaran bid-ask: makin lebar, makin mahal biaya masuk-keluarnya."],
      contoh: "Contoh: token volume kecil, beli Rp500rb saja harga langsung loncat 10% — itu slippage likuiditas tipis.",
      risiko: "Honeypot (bisa beli tidak bisa jual) dan rug pull paling sering di token likuiditas tipis.",
      langkah: "Langkah cek: volume 24 jam, ukuran pool, bid-ask spread, dan kontraknya sebelum masuk.",
      ya: "Siap, sebutkan tokennya, kita nilai tanda likuiditasnya bareng.",
      sudah: "Sudah cek ya. Kalau tipis, kecilkan ukuran atau lewati saja.",
      belum: "Belum cek? Lihat volume & pool-nya dulu sebelum beli apa pun.",
      verdict: "Likuiditas tipis = tidak layak untuk modal besar; risikonya tidak sebanding." },
    berita: { label: "berita pasar",
      selain: ["Berita lain ada di Beranda lengkap dengan link aslinya (CNBC Markets & Cointelegraph)."],
      contoh: "Contoh cara baca berita: judul naik belum tentu harga naik; cek juga data harga 24 jamnya.",
      risiko: "Judul berita bisa memancing FOMO. Jangan entry hanya karena headline.",
      langkah: "Langkah: baca judul → cek harga & gerakan 24 jam → baru nilai dampaknya.",
      ya: "Siap, saya ambilkan berita terbarunya dari data aplikasi.",
      sudah: "Sudah baca ya. Mau saya kaitkan beritanya dengan harga BTC/saham tertentu?",
      belum: "Belum baca? Tanya \"berita terbaru\" saya tampilkan 3 teratas.",
      verdict: "Berita bagus untuk konteks, bukan sinyal entry sendirian." },
    tren: { label: "prediksi tren",
      selain: ["Selain skor tren: perhatikan berita besar dan volume; tren tanpa volume gampang berbalik."],
      contoh: "Contoh: skor 80 artinya momentum + berita sedang kuat, bukan jaminan harga naik besok.",
      risiko: "Mengejar tren dengan leverage adalah cara tercepat kena likuidasi saat berbalik.",
      langkah: "Langkah: lihat skor + arah + keyakinan, lalu cek berita penyebabnya sebelum keputusan apa pun.",
      ya: "Siap, tanya \"prediksi tren\" saya hitungkan dari data harga + berita nyata.",
      sudah: "Sudah lihat skornya ya. Ingat itu estimasi sinyal, bukan ramalan pasti.",
      belum: "Belum lihat? Saya bisa hitungkan sekarang dari data aplikasi.",
      verdict: "Skor tren layak untuk memantau topik ramai, tidak layak jadi alasan leverage besar." },
    hitung: { label: "hitungan",
      selain: ["Selain itu bisa juga persen, bagi rata, dan hitung kembalian. Sebutkan angkanya saja."],
      contoh: "Contoh: \"hitung 15% dari 200rb\" atau \"250rb dibagi 4\".",
      risiko: "Cek satuan (rb/jt) sebelum percaya hasil; salah satuan = salah 1000x.",
      langkah: "Langkah: tulis angkanya jelas, mis. 250 x 12, saya hitungkan.",
      ya: "Siap, kirim hitungan berikutnya.",
      sudah: "Sudah ketemu hasilnya ya. Mau dilanjut operasi lain dari angka itu?",
      belum: "Belum ada angkanya? Tulis saja, mis. \"hitung 80rb x 30\".",
      verdict: "Hitungan ini lurus, tinggal pastikan satuannya benar." },
    marginjualan: { label: "hitung untung jualan",
      selain: ["Selain margin per barang: hitung juga untung per hari (margin x laku) dan titik balik modalnya.",
               "Kalau mau naikkan untung: naikkan laku, kurangi modal per barang, atau naikkan harga sedikit sambil jaga pembeli."],
      contoh: "Contoh: modal Rp8.000 jual Rp12.000, laku 20/hari → untung Rp80.000/hari.",
      risiko: "Margin terlihat besar tapi habis oleh biaya transport/kemasan/sewa kalau tidak ikut dihitung.",
      langkah: "Langkah: modal per barang → harga jual → margin → target laku/hari → untung bersih.",
      ya: "Siap, kirim modal + harga jual + target laku, saya hitungkan lengkap.",
      sudah: "Sudah ketemu marginnya ya. Sekarang tentukan target laku hariannya.",
      belum: "Belum ada angka modal/harga? Sebutkan saja, saya hitungkan.",
      verdict: "Margin 20-50% sehat untuk jualan harian, tergantung daya beli pembeli." },
    harga: { label: "harga pasar",
      selain: ["Aset lain bisa dicek juga: BTC, ETH, SOL, BNB, XRP, DOGE, saham NVDA/AAPL/TSLA. Sebutkan namanya."],
      contoh: "Contoh tanya: \"harga ETH berapa\" atau \"saham NVDA naik berapa persen\".",
      risiko: "Harga referensi nyata, tapi trading di AgentPay simulasi; harga bisa berubah tiap detik.",
      langkah: "Langkah: sebut asetnya, saya tampilkan harga + gerakan 24 jam dari data nyata.",
      ya: "Siap, mau harga aset yang mana?",
      sudah: "Sudah lihat harganya ya. Mau dibandingkan dengan aset lain?",
      belum: "Belum lihat? Sebutkan asetnya, saya cekkan sekarang.",
      verdict: "Harga saja tidak menentukan bagus/tidak; lihat juga gerakan 24 jam dan risikonya." }
  };
  function guideReply(topic, text, ctx) {
    var g = TOPIC_GUIDE[topic];
    if (!g) return null;
    var t = normalizeText(text);
    var round = ctx.rounds || 0;
    if (/selain itu|yang lain|lainnya|alternatif|apa lagi|ada lagi|versi lain|tambah lagi/.test(t)) {
      return "Masih soal " + g.label + " ya. " + g.selain[Math.max(0, round - 1) % g.selain.length];
    }
    if (/contoh/.test(t)) return g.contoh;
    if (/risiko|resiko|bahaya|aman tidak|aman gak/.test(t)) return g.risiko;
    if (/langkah|cara|gimana|bagaimana|mulai/.test(t)) return g.langkah;
    if (/bagus tidak|bagus gak|worth|layak|bagus ya|bagus kan/.test(t)) return g.verdict;
    if (/^belum\b|belum /.test(t)) return g.belum;
    if (/^sudah\b|sudah /.test(t)) return g.sudah;
    if (/^(ya|iya|oke|ok|sip|baik|setuju|gas|boleh|mau)\b/.test(t)) return g.ya;
    if (/kenapa|mengapa|kok/.test(t)) {
      return "Karena soal " + g.label + " ini kuncinya di urutan yang benar. " + g.langkah;
    }
    if (/kapan/.test(t)) {
      return "Soal waktu untuk " + g.label + ": mulai dari langkah pertama hari ini, jangan tunggu sempurna. " + g.langkah;
    }
    if (/di mana|dimana/.test(t)) {
      return "Untuk " + g.label + ", mulai dari yang paling dekat/terjangkau dulu. " + g.langkah;
    }
    if (/berapa/.test(t)) {
      return "Untuk angka pastinya soal " + g.label + ", sebutkan angka/modalmu ya. Patokannya: " + g.contoh;
    }
    if (/yang mana|maksudnya|maksud kamu/.test(t)) {
      return "Maksud saya soal " + g.label + ": " + g.verdict + " " + g.langkah;
    }
    // Substantive info from the user (entity/answer to our question):
    // acknowledge it inside the same topic instead of restarting.
    var info = String(text || "").trim();
    if (info.length >= 12 && !/\?$/.test(info)) {
      return "Oke, kucatat untuk " + g.label + ": \"" + info.slice(0, 120) +
        "\". Lanjutannya begini: " + g.langkah;
    }
    return "Masih soal " + g.label + " ya. " + g.selain[Math.max(0, round - 1) % g.selain.length] +
      " Mau contoh, risiko, atau langkahnya?";
  }
  function numberedPick(text, ctx) {
    var t = normalizeText(text);
    var m = t.match(/nomor\s*(\d)|pilihan\s*(\d)|yang (pertama|kedua|ketiga|keempat|kelima)|^(\d)\s*\??$/);
    if (!m) return null;
    var words = { pertama: 1, kedua: 2, ketiga: 3, keempat: 4, kelima: 5 };
    var n = parseInt(m[1] || m[2] || m[4] || words[m[3]], 10);
    if (!n || !ctx.lastBot) return null;
    var lines = ctx.lastBot.split("\n").filter(function (l) {
      return new RegExp("^\\s*" + n + "[).]").test(l);
    });
    if (!lines.length) return null;
    return "Pilihan nomor " + n + " ya: " + lines[0].replace(/^\s*\d+[).]\s*/, "") +
      "\n\nKita fokus ke itu. Langkah pertamanya: uji kecil dulu, catat hasilnya, " +
      "baru naikkan skala. Mau saya buatkan hitungan modal/langkah detailnya? " +
      "Sebutkan modal dan lokasimu kalau ada.";
  }
  // ---- trading specialist: intent-aware, never the same canned block ----
  function tradingReply(text, ctx) {
    var t = normalizeText(text);
    var coin = ctx.coin || "BTC";
    var cm = t.match(/\b(btc|bitcoin|eth|ethereum|sol|bnb|xrp|doge)\b/);
    if (cm) coin = cm[1].replace("bitcoin", "BTC").replace("ethereum", "ETH").toUpperCase();
    var dir = /\bshort\b/.test(t) ? "short" : (ctx.direction || "long");
    if (/\blong\b/.test(t)) dir = "long";
    var mkt = marketOf(ctx, coin);
    var price = mkt && Number(mkt.usd) ? Number(mkt.usd) : null;
    var chg = mkt && Number.isFinite(Number(mkt.change24h)) ? Number(mkt.change24h) : null;
    var priceBit = price ? " Harga " + coin + " sekarang " + fmtUsd(price) +
      (chg !== null ? " (" + (chg >= 0 ? "+" : "") + chg.toFixed(2) + "% 24 jam)" : "") + "." : "";
    var levM = t.match(/leverage\s*(\d+)|\b(\d+)\s*x\b/);
    var lev = levM ? parseInt(levM[1] || levM[2], 10) : ctx.leverage;
    var modalM = t.match(/(?:modal|margin)\s*(?:rp\s*)?(\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta|k)?)/);
    var modal = modalM ? parseRp(modalM[1]) : ctx.modal;
    var entryM = t.match(/(?:entry|harga masuk|masuk di|beli di)\s*(?:rp|\$)?\s*([\d][\d.,]*)/);
    var entry = entryM ? parseFloat(entryM[1].replace(/\./g, "").replace(",", "."))
      : (ctx.entry || price);
    var slM = t.match(/(?:stop loss|\bsl\b)\s*(?:di\s*)?(?:rp|\$)?\s*([\d][\d.,]*)/);
    var sl = slM ? parseFloat(slM[1].replace(/\./g, "").replace(",", ".")) : ctx.slPrice;
    var tpPM = t.match(/(?:take profit|\btp\b)\s*(?:di\s*)?(?:rp|\$)?\s*([\d][\d.,]*)/);
    var tpP = tpPM ? parseFloat(tpPM[1].replace(/\./g, "").replace(",", ".")) : ctx.tpPrice;
    if (tpP && tpP < 1000) tpP = ctx.tpPrice; // "tp 50rb" is an amount, not a price
    var tpAM = t.match(/(?:take profit|tp|profit|untung)\s*(\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta|k)\b)/);
    var tpAmt = tpAM ? parseRp(tpAM[1]) : ctx.tpAmount;
    var warn = " ⚠️ Bukan saran keuangan; leverage memperbesar rugi sama besarnya " +
      "dengan untung dan likuidasi itu nyata.";

    // 1) User corrects us: position already open on the official platform.
    if (/platform resmi|sudah (jalan|dibuka|open|masuk)|posisi.*(sudah|jalan|open)|sudah open/.test(t)) {
      return "Oh siap, terima kasih koreksinya — posisimu sudah jalan di platform " +
        "resmi, bukan di AgentPay (di sini trading memang simulasi). Kita pantau " +
        "dari sini saja ya." + priceBit +
        "\nCek 3 hal sekarang di platformmu: (1) harga likuidasi, (2) stop loss " +
        "sudah terpasang sebelum likuidasi, (3) take profit sudah terpasang." +
        "\nKirim datanya satu baris, mis. \"entry " + (price ? Math.round(price) : "47000") +
        " leverage 5x modal 200rb\" — langsung saya hitungkan level SL/TP, " +
        "jarak likuidasi, dan untung/rugi di tiap level." + warn;
    }
    // 2) Exact SL/TP levels given -> compute RR and margin impact.
    if (entry && sl && tpP && sl !== entry && tpP !== entry) {
      var riskPct = Math.abs(entry - sl) / entry * 100;
      var rewardPct = Math.abs(tpP - entry) / entry * 100;
      var rr = riskPct ? rewardPct / riskPct : 0;
      var out = "Hitungan " + dir + " " + coin + ": entry " + fmtUsd(entry) +
        ", stop loss " + fmtUsd(sl) + " (risiko gerak " + riskPct.toFixed(2) +
        "%), take profit " + fmtUsd(tpP) + " (target gerak " + rewardPct.toFixed(2) +
        "%). Risk:reward = 1:" + rr.toFixed(2) + ".";
      if (modal && lev) {
        out += " Dengan margin " + fmtRp(modal) + " leverage " + lev + "x: kena SL " +
          "≈ rugi " + fmtRp(modal * riskPct / 100 * lev) + ", kena TP ≈ untung " +
          fmtRp(modal * rewardPct / 100 * lev) + " (belum fee/funding).";
      }
      out += rr >= 1.5 ? " RR-nya sehat (target lebih besar dari risiko)."
        : " RR-nya tipis — target tidak sebanding risiko; pertimbangkan TP lebih jauh atau SL lebih rapat (tetap di luar noise).";
      out += " Pastikan SL terpasang sebelum harga likuidasi di platformmu." + warn;
      return out;
    }
    // 3) "Kalau pakai stop loss dan take profit" -> explain + example levels.
    if (/stop loss|take profit|\bsl\b|\btp\b/.test(t) && !tpAM && !(entry && sl && tpP)) {
      var ex = entry || 47000;
      var slEx = dir === "long" ? ex * 0.98 : ex * 1.02;
      var tpEx = dir === "long" ? ex * 1.04 : ex * 0.96;
      var out2 = "Nah, pakai stop loss (SL) + take profit (TP) itu cara yang benar " +
        "untuk posisi " + dir + " " + coin + " kamu — jadi kamu tidak harus " +
        "menatap layar terus.\n" +
        "• SL = batas rugi otomatis: untuk " + dir + ", SL di " +
        (dir === "long" ? "bawah" : "atas") + " harga entry.\n" +
        "• TP = target untung otomatis: untuk " + dir + ", TP di " +
        (dir === "long" ? "atas" : "bawah") + " harga entry.\n" +
        "Contoh pakai " + (entry && price && Math.abs(entry - price) < 1 ? "harga sekarang" : "entry") +
        " " + fmtUsd(ex) + ": SL " + fmtUsd(slEx) + " (gerak 2%), TP " + fmtUsd(tpEx) +
        " (gerak 4%) → risk:reward 1:2, target dua kali risiko.";
      if (lev) out2 += " Dengan leverage " + lev + "x, gerak 2% berlawanan ≈ " +
        (2 * lev) + "% margin, gerak 4% searah ≈ +" + (4 * lev) + "% margin.";
      if (modal && lev) out2 += " Margin " + fmtRp(modal) + ": SL ≈ rugi " +
        fmtRp(modal * 0.02 * lev) + ", TP ≈ untung " + fmtRp(modal * 0.04 * lev) + ".";
      out2 += "\nCara pasang di platform resmi: buka posisi → TP/SL → isi harga SL " +
        "dan TP di atas → konfirmasi. Wajib: SL harus kena SEBELUM harga likuidasi; " +
        "kalau likuidasi lebih dekat dari SL, kecilkan leverage/margin." +
        "\nKirim entry + leverage + modalmu, saya hitungkan angka persisnya." + warn;
      return out2;
    }
    // 4) "Jika long bagus tidak BTC" -> momentum verdict, not a template.
    if (/bagus|layak|worth|aman|boleh|masuk|entry sekarang/.test(t) &&
        /\blong\b|\bshort\b|masuk|entry/.test(t)) {
      var mom = chg === null ? "Saya belum punya data gerakan 24 jamnya di aplikasi saat ini."
        : chg >= 3 ? "Momentum 24 jamnya kuat naik (" + (chg >= 0 ? "+" : "") + chg.toFixed(2) +
            "%), tapi justru karena sudah bergerak jauh, entry sekarang rawan kena koreksi (chasing)."
        : chg > 0.5 ? "Gerakan 24 jamnya condong naik (" + (chg >= 0 ? "+" : "") + chg.toFixed(2) +
            "%), momentum ada tapi belum ekstrem."
        : chg >= -0.5 ? "Gerakan 24 jamnya datar (" + (chg >= 0 ? "+" : "") + chg.toFixed(2) +
            "%), belum ada arah jelas — " + dir + " sekarang itu menebak."
        : dir === "short" ? "Gerakan 24 jamnya turun (" + chg.toFixed(2) +
            "%), short searah arus turun, tapi rawan pantulan naik mendadak (short squeeze) — SL wajib rapat."
        : "Gerakan 24 jamnya turun (" + chg.toFixed(2) + "%), long sekarang melawan " +
            "arus; hanya masuk akal sebagai pantulan dengan SL sangat jelas.";
      var hold = ctx.positionOpen && ctx.topic === "trading"
        ? "Posisimu sudah jalan, jadi pertanyaannya bukan entry lagi tapi mengelola: pastikan SL/TP terpasang dan jangan tambah margin karena emosi."
        : dir + " baru masuk akal kalau: (1) ada alasan selain FOMO, (2) SL jelas sebelum entry, (3) leverage kecil (patokanmu 5x), (4) rugi maksimal di SL tidak lebih dari batas harianmu.";
      return "Soal " + dir + " " + coin + " bagus atau tidak:" + priceBit + " " + mom +
        "\n" + hold +
        "\nTidak ada yang bisa menjamin harga naik — pasar bisa berbalik kapan saja. " +
        "Kirim entry + leverage + modal, saya nilai jarak SL/likuidasinya dengan angka." + warn;
    }
    // 4b) Continuation intents beat a remembered TP amount.
    if (/selain itu|yang lain|alternatif/.test(t)) {
      return "Selain " + dir + " leverage, alternatif yang lebih tenang: (1) spot " +
        "tanpa leverage — tidak ada likuidasi, (2) tunggu pullback ke area " +
        "support baru nilai lagi, (3) kecilkan leverage/margin sampai rugi di SL " +
        "masuk batas harianmu, (4) tidak entry sama sekali juga posisi yang sah " +
        "kalau arah belum jelas." + priceBit + warn;
    }
    if (/^(ya|iya|oke|ok|sip|baik|setuju|gas|boleh|mau)\b/.test(t)) {
      return "Siap. Kirim datanya satu baris: \"entry " + (price ? Math.round(price) : "47000") +
        " leverage 5x modal 200rb\" — saya hitungkan SL, TP, jarak likuidasi, " +
        "dan untung/rugi di tiap level untuk " + dir + " " + coin + " kamu.";
    }
    if (/^sudah\b/.test(t)) {
      return "Sudah terpasang ya? Cek sekali lagi di platform: SL sebelum likuidasi, " +
        "TP sesuai target, dan ukuran posisi tidak melebihi batas rugi harianmu." + priceBit;
    }
    if (/^belum\b/.test(t)) {
      return "Belum terpasang tidak apa-apa — pasang sekarang sebelum harga bergerak: " +
        "buka posisi di platform resmi → TP/SL → isi SL (batas rugi) dan TP " +
        "(target untung) → konfirmasi. Kirim entry + leverage + modal, saya " +
        "hitungkan angka SL/TP-nya dulu.";
    }
    if (/risiko|resiko|bahaya/.test(t)) {
      return "Risiko utama " + dir + " leverage: likuidasi saat gerak berlawanan " +
        "melebihi margin, funding fee menggerus posisi lama, slippage saat pasar " +
        "tipis/bergerak cepat, dan emosi menambah margin. Obatnya: leverage kecil, " +
        "SL terpasang, ukuran posisi sesuai batas rugi harian." + warn;
    }
    if (/contoh/.test(t)) {
      return "Contoh rencana " + dir + " " + coin + ": margin Rp200rb, leverage 5x, " +
        "risiko gerak 2% (rugi ≈ Rp20rb di SL), target gerak 4% (untung ≈ Rp40rb " +
        "di TP), RR 1:2. Angka entry/SL/TP persisnya tergantung harga masukmu." + priceBit;
    }
    // 4c) User sends entry/leverage/modal data -> concrete plan levels.
    if (entryM && (lev || modal)) {
      var lv = lev || 5, md = modal || 100000;
      var needMove = tpAmt ? tpAmt / md / lv * 100 : 4;
      var tpPlan = dir === "long" ? entry * (1 + needMove / 100) : entry * (1 - needMove / 100);
      var slMove = needMove / 2;
      var slPlan = dir === "long" ? entry * (1 - slMove / 100) : entry * (1 + slMove / 100);
      var liq = dir === "long" ? entry * (1 - 1 / lv) : entry * (1 + 1 / lv);
      return "Rencana " + dir + " " + coin + " dari datamu: entry " + fmtUsd(entry) +
        ", leverage " + lv + "x, modal " + fmtRp(md) +
        (tpAmt ? ", target untung " + fmtRp(tpAmt) : "") + ".\n" +
        "• Take profit: " + fmtUsd(tpPlan) + " (gerak " + needMove.toFixed(2) + "%)" +
        (tpAmt ? " → untung ≈ " + fmtRp(tpAmt) : " → untung ≈ " + fmtRp(md * needMove / 100 * lv)) + "\n" +
        "• Stop loss: " + fmtUsd(slPlan) + " (gerak " + slMove.toFixed(2) +
        "%, RR 1:2) → rugi ≈ " + fmtRp(md * slMove / 100 * lv) + "\n" +
        "• Perkiraan likuidasi: ±" + fmtUsd(liq) + " (gerak " + (100 / lv).toFixed(1) +
        "%) — SL di atas jauh sebelum itu, bagus.\n" +
        "Pasang SL/TP itu di platform resmi sekarang; angka belum termasuk fee/funding." + warn;
    }
    // 5) TP amount target -> required move math with remembered entities.
    if (tpAmt && (tpAM || /target|take profit|profit|untung/.test(t))) {
      var margin = modal || 100000;
      var out3 = "Target take profit " + fmtRp(tpAmt) + " dari " + dir + " " + coin + ":" +
        priceBit + " profit = margin × leverage × gerakan harga %. Dengan margin " +
        fmtRp(margin) + (modal ? "" : " (contoh, sebutkan modalmu untuk angka persis)") +
        ": tanpa leverage perlu gerak " + (tpAmt / margin * 100).toFixed(1) +
        "%, leverage 5x perlu " + (tpAmt / margin * 20).toFixed(1) +
        "%, leverage 10x perlu " + (tpAmt / margin * 10).toFixed(1) + "%.";
      if (lev) out3 += " Leverage " + lev + "x: gerak berlawanan ±" + (100 / lev).toFixed(1) +
        "% bisa melikuidasi margin (belum fee). Pasang SL sebelum likuidasi, " +
        "mis. risiko gerak 2% untuk target gerak " + (tpAmt / margin / lev * 100).toFixed(1) + "%.";
      return out3 + " Tidak ada yang bisa menjamin harga bergerak sejauh itu." + warn;
    }
    // 6) Leverage / liquidation question.
    if (/likuidasi|leverage/.test(t) && lev) {
      return "Leverage " + lev + "x di " + coin + ": gerak berlawanan sekitar " +
        (100 / lev).toFixed(1) + "% saja sudah bisa melikuidasi marginmu " +
        "(belum fee/funding, dan cross vs isolated mengubah hitungannya)." +
        priceBit + " Makanya SL wajib jauh sebelum titik itu — patokan aman: " +
        "risiko gerak 1-2% per posisi. Kirim entry + modal, saya hitungkan " +
        "level SL dan perkiraan likuidasinya." + warn;
    }
    // 7) Alternatives / continuation inside trading.
    if (/selain itu|yang lain|alternatif/.test(t)) {
      return "Selain " + dir + " leverage, alternatif yang lebih tenang: (1) spot " +
        "tanpa leverage — tidak ada likuidasi, (2) tunggu pullback ke area " +
        "support baru nilai lagi, (3) kecilkan leverage/margin sampai rugi di SL " +
        "masuk batas harianmu, (4) tidak entry sama sekali juga posisi yang sah " +
        "kalau arah belum jelas." + priceBit + warn;
    }
    if (/^(ya|iya|oke|ok|sip|baik|setuju|gas|boleh|mau)\b/.test(t)) {
      return "Siap. Kirim datanya satu baris: \"entry " + (price ? Math.round(price) : "47000") +
        " leverage 5x modal 200rb\" — saya hitungkan SL, TP, jarak likuidasi, " +
        "dan untung/rugi di tiap level untuk " + dir + " " + coin + " kamu.";
    }
    if (/^sudah\b/.test(t)) {
      return "Sudah terpasang ya? Cek sekali lagi di platform: SL sebelum likuidasi, " +
        "TP sesuai target, dan ukuran posisi tidak melebihi batas rugi harianmu." +
        priceBit;
    }
    if (/^belum\b/.test(t)) {
      return "Belum terpasang tidak apa-apa — pasang sekarang sebelum harga bergerak: " +
        "buka posisi di platform resmi → TP/SL → isi SL (batas rugi) dan TP " +
        "(target untung) → konfirmasi. Kirim entry + leverage + modal, saya " +
        "hitungkan angka SL/TP-nya dulu.";
    }
    if (/risiko|resiko|bahaya/.test(t)) {
      return "Risiko utama " + dir + " leverage: likuidasi saat gerak berlawanan " +
        "melebihi margin, funding fee menggerus posisi lama, slippage saat pasar " +
        "tipis/bergerak cepat, dan emosi menambah margin. Obatnya: leverage kecil, " +
        "SL terpasang, ukuran posisi sesuai batas rugi harian." + warn;
    }
    if (/contoh/.test(t)) {
      return "Contoh rencana " + dir + " " + coin + ": margin Rp200rb, leverage 5x, " +
        "risiko gerak 2% (rugi ≈ Rp20rb di SL), target gerak 4% (untung ≈ Rp40rb " +
        "di TP), RR 1:2. Angka entry/SL/TP persisnya tergantung harga masukmu." + priceBit;
    }
    // 8) Generic trading continuation with remembered entities.
    return "Masih soal " + dir + " " + coin + " ya" +
      (lev ? " leverage " + lev + "x" : "") + (modal ? ", modal " + fmtRp(modal) : "") +
      "." + priceBit + " Mau kita hitung yang mana: level stop loss/take profit, " +
      "jarak likuidasi, atau target untung berapa? Kirim entry + leverage + modal " +
      "dalam satu baris, langsung saya hitungkan." + warn;
  }
  function followUpReply(text, ctx) {
    var t = normalizeText(text);
    if (!ctx.topic) return null;
    var pick = numberedPick(text, ctx);
    if (pick) return pick;
    if (ctx.topic === "usaha") {
      if (/yang mana|maksudnya|maksud kamu/.test(t) && ctx.lastBot) {
        return "Maksud saya dari jawaban sebelumnya soal usaha: pilih usaha yang " +
          "pembelinya sudah ada di sekitarmu dan modalnya kembali cepat, jangan " +
          "stok besar dulu.\n\n" + usahaReply(text, ctx, true);
      }
      if (/risiko|resiko|bahaya/.test(t)) {
        return "Risiko usaha kecil yang paling sering: stok kebanyakan di awal, " +
          "harga tidak dihitung dari modal per barang, uang usaha tercampur uang " +
          "rumah, dan sewa tempat sebelum pembeli tetap ada. Obatnya: mulai kecil, " +
          "uji 3-7 hari, catat modal/laku/untung tiap hari, cadangan 20% modal.";
      }
      if (/contoh/.test(t)) {
        return "Contoh nyata: kopi susu modal bahan Rp5rb/gelas, jual Rp12rb, laku " +
          "20 gelas/hari → untung kotor Rp140rb/hari sebelum biaya lain. Kuncinya " +
          "lokasi ramai + rasa konsisten + status WA tiap pagi.";
      }
      if (/^sudah\b/.test(t)) {
        return "Sudah jalan usahanya ya? Fokus berikutnya: catat laku & untung harian, " +
          "jaga stok yang paling laku jangan sampai kosong, dan pisahkan uang usaha.";
      }
      if (/^belum\b/.test(t)) {
        return "Belum mulai tidak apa-apa. Langkah pertama paling kecil: pilih 1 ide, " +
          "uji jual ke 10 orang terdekat minggu ini, catat responsnya. Sebutkan modalmu, " +
          "saya pilihkan idenya.";
      }
      if (/^(ya|iya|oke|ok|sip|baik|setuju|gas|boleh|mau)\b/.test(t)) {
        return "Siap, kita gas usaha ini. Sebutkan modal + lokasimu (mis. \"modal 500rb " +
          "di kampung\"), saya pilihkan 1 ide paling cocok lengkap hitungan modal, " +
          "harga jual, dan target laku per hari.";
      }
      if (/langkah|cara mulai|mulainya/.test(t)) {
        return "Langkah mulai usaha: 1) pilih 1 ide yang pembelinya ada di sekitarmu, " +
          "2) uji jual kecil 3-7 hari, 3) catat modal/laku/untung tiap hari, " +
          "4) kalau habis terus naikkan produksi sedikit, 5) pisahkan uang usaha. " +
          "Sebutkan modal + lokasi, saya pilihkan idenya.";
      }
      return usahaReply(text, ctx, true);
    }
    if (ctx.topic === "trading") return tradingReply(text, ctx);
    if (ctx.topic === "harga") {
      var coin2 = ctx.coin || "BTC";
      var cm2 = t.match(/\b(btc|bitcoin|eth|ethereum|sol|bnb|xrp|doge|nvda|aapl|tsla)\b/);
      if (cm2) coin2 = cm2[1].replace("bitcoin", "BTC").replace("ethereum", "ETH").toUpperCase();
      var m2 = marketOf(ctx, coin2);
      if (/selain itu|yang lain|alternatif/.test(t)) {
        var others = Object.keys(ctx.market || {}).filter(function (k) { return k !== coin2; }).slice(0, 4);
        return others.length
          ? "Selain " + coin2 + ", harga nyata lain saat ini: " + others.map(function (k) {
              var v = ctx.market[k];
              return k + " " + fmtUsd(v.usd) + " (" + (v.change24h >= 0 ? "+" : "") +
                Number(v.change24h).toFixed(2) + "% 24 jam)";
            }).join(", ") + ". Mau detail yang mana?"
          : "Aset lain yang bisa dicek: ETH, SOL, BNB, XRP, DOGE, saham NVDA/AAPL/TSLA. Sebutkan namanya.";
      }
      if (m2) {
        return coin2 + " sekarang " + fmtUsd(m2.usd) + ", " +
          (m2.change24h >= 0 ? "naik +" : "turun ") + Number(m2.change24h).toFixed(2) +
          "% dalam 24 jam (harga referensi nyata, trading di AgentPay simulasi)." +
          (/bagus|layak|worth/.test(t)
            ? " Bagus/tidak untuk masuk tidak ditentukan harga saja — lihat momentum, " +
              "likuiditas, dan rencanamu; jangan pakai leverage mengejar gerakan."
            : " Mau dibandingkan aset lain atau dihitung risiko long/short-nya?");
      }
      return "Harga " + coin2 + " sedang dimuat dari data nyata aplikasi. Coba tanya " +
        "lagi sebentar, atau lihat langsung di menu Pasar.";
    }
    if (ctx.topic === "berita") {
      var items = ctx.news || [];
      if (items.length) {
        var off = /selain itu|yang lain|lagi/.test(t) ? Math.min(3, items.length - 1) : 0;
        return "Berita pasar" + (off ? " lainnya" : "") + ":\n" +
          items.slice(off, off + 3).map(function (n, i) {
            return (off + i + 1) + ". " + (n.title || n);
          }).join("\n") + "\nLink lengkapnya di Beranda. Mau dikaitkan ke harga aset tertentu?";
      }
      return "Berita sedang dimuat dari CNBC Markets & Cointelegraph. Coba lagi " +
        "sebentar, atau lihat langsung di Beranda.";
    }
    if (ctx.topic === "tren") {
      var mktItems = Object.keys(ctx.market || {}).map(function (k) {
        return { sym: k, name: k, change24h: ctx.market[k].change24h,
                 newsMentions: (ctx.news || []).filter(function (n) {
                   return String(n.title || n).toLowerCase().includes(k.toLowerCase());
                 }).length };
      });
      if (mktItems.length) return trendReply(mktItems);
      return guideReply("tren", text, ctx);
    }
    if (ctx.topic === "hitung") {
      var lastNum = ctx.lastBot && ctx.lastBot.match(/=\s*([\d.]+(?:,\d+)?)/);
      var base = lastNum ? parseFloat(lastNum[1].replace(/\./g, "").replace(",", ".")) : null;
      var opM = t.match(/(dikali|kali|x|ditambah|tambah|dikurang|kurang|dibagi|bagi)\s*([\d.,]+)/);
      if (base !== null && opM) {
        var n2 = parseFloat(opM[2].replace(/\./g, "").replace(",", "."));
        var res = /kali|x/.test(opM[1]) ? base * n2
          : /tambah/.test(opM[1]) ? base + n2
          : /kurang/.test(opM[1]) ? base - n2 : base / n2;
        return base.toLocaleString("id-ID") + " " + opM[1] + " " +
          n2.toLocaleString("id-ID") + " = " + res.toLocaleString("id-ID") + ".";
      }
      return guideReply("hitung", text, ctx);
    }
    if (ctx.topic === "marginjualan") {
      var lakuM = t.match(/laku\s*(\d+)/);
      var nums = (ctx.lastUser.match(/\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta|k)?/g) || [])
        .map(parseRp).filter(function (n) { return n && n > 0; });
      if (lakuM && nums.length >= 2) {
        var profit = Math.abs(nums[1] - nums[0]);
        return "Kalau laku " + lakuM[1] + "/hari dengan untung " + fmtRp(profit) +
          "/barang: untung " + fmtRp(profit * Number(lakuM[1])) + "/hari, " +
          fmtRp(profit * Number(lakuM[1]) * 30) + "/bulan (sebelum biaya lain).";
      }
      return guideReply("marginjualan", text, ctx);
    }
    if (ctx.topic === "resep" && /tidak pake|tidak pakai|tanpa|diganti/.test(t)) {
      return "Bisa, tanpa bahan itu tetap enak: lewati saja bahannya, naikkan sedikit " +
        "bumbu utama (bawang/garam/kecap) supaya rasa tidak kosong, dan masak sampai " +
        "benar-benar harum/kering. Kalau mau pengganti, sebutkan bahan yang ada di rumah.";
    }
    if (ctx.topic === "caption") {
      var priceM = t.match(/(\d+(?:[.,]\d+)?\s*(?:rb|ribu|k)?)/);
      if (/harga|pakai harga/.test(t) && priceM) {
        return "Versi pakai harga: \"Ready hari ini, cuma " + fmtRp(parseRp(priceM[1])) +
          " saja! Stok terbatas, chat sekarang sebelum kehabisan 🔥\"";
      }
      return guideReply("caption", text, ctx);
    }
    return guideReply(ctx.topic, text, ctx);
  }

  // General brain: returns a string, or null to fall through to the app's
  // live-data replies (prices, news, trading risk, invoice, security).
  function brainReply(raw, context) {
    var text = String(raw || "").trim();
    var t = normalizeText(text);
    var ctx = resolveContext(context, text);
    var explicitTopic = detectTopic(text);
    // Greetings/thanks keep the thread instead of restarting it.
    if (/^(halo|hai|hei|hello|hi|assalamualaikum|pagi|siang|sore|malam)\b/.test(t) && !explicitTopic) {
      return "Halo! Saya D1 AI 🤖 Tanya saja, misalnya: \"harga BTC berapa\", " +
        "\"peluang usaha modal kecil\", \"buatkan caption kopi\", atau \"ada airdrop potential\"." +
        (ctx.topic ? " Kita tadi sedang membahas " + ctx.topic + " — mau lanjut itu juga boleh." : "");
    }
    if (/^(terima kasih|makasih|thanks)\b/.test(t)) {
      return "Sama-sama! " + (ctx.topic
        ? "Kalau mau lanjut soal " + ctx.topic + " tadi, tanya saja; atau ganti topik juga boleh."
        : "Tanya apa saja ya, saya jawab nyambung dari obrolan kita.");
    }
    if (/apa kabar|gimana kabar|siapa kamu|kamu siapa/.test(t)) {
      return "Kabar baik, siap membantu 🤖 Saya D1 AI, asisten di AgentPay. " +
        "Bisa tanya harga nyata, usaha/jualan, hitungan, airdrop, keamanan, " +
        "resep, belajar, dan panduan aplikasi — dan saya ingat konteks obrolan kita.";
    }
    // A substantive explicit NEW topic switches; a follow-up (termasuk
    // pernyataan seperti "platform resmi sudah jalan", typo "stop lose",
    // "ya/sudah/nomor 2/kalau...") stays on the previous topic.
    if (/tanya apa aja|tanya apa saja|bisa apa aja|bisa apa saja/.test(t)) {
      return "Bisa tanya apa saja, dan saya ingat konteksnya: harga nyata " +
        "(\"harga BTC berapa\"), usaha/jualan (\"peluang usaha modal kecil\" lalu " +
        "\"selain itu\"), caption, hitung untung, airdrop, keamanan, resep, belajar, " +
        "trading (\"long TP 50rb\" lalu \"kalau pakai stop loss dan take profit\"), " +
        "berita, prediksi tren, cek invoice. Pertanyaan biasa " + CHAT_COST +
        " kredit, mendalam " + DEEP_COST + " kredit, Premium tanpa batas.";
    }
    var switching = explicitTopic && ctx.topic && explicitTopic !== ctx.topic &&
      !/selain itu|yang lain|lainnya|yang mana|maksudnya/.test(t);
    if (switching && explicitTopic === "harga" &&
        !/\b(btc|bitcoin|eth|ethereum|sol|bnb|xrp|doge|nvda|aapl|tsla|saham)\b/.test(t) &&
        ["caption", "marginjualan", "usaha"].indexOf(ctx.topic) >= 0) {
      switching = false; // "harga 12rb" after caption = product price, not BTC
    }
    var freshSameTopic = explicitTopic && explicitTopic === ctx.topic &&
      /^(buatkan|buat|resep|ide|peluang|caption|hitung)\b/.test(t) &&
      !/selain itu|yang lain|terus/.test(t);
    var generalQuestion = !explicitTopic && text.length > 15 &&
      /^(apa itu|siapa|kapan|di mana|dimana|kenapa|mengapa)\b/.test(t) &&
      !ctx.followUp;
    if (ctx.topic && !switching && !freshSameTopic && !generalQuestion) {
      var fu = followUpReply(text, ctx);
      if (fu) return fu;
    }
    // Initial trading question (no prior thread): intent-aware reply.
    if (explicitTopic === "trading") return tradingReply(text, ctx);
    if (explicitTopic === "harga" && Object.keys(ctx.market).length) {
      var hctx = Object.assign({}, ctx, { topic: "harga" });
      var hr = followUpReply(text, hctx);
      if (hr) return hr;
    }
    if (explicitTopic === "berita" && ctx.news.length) {
      return followUpReply(text, Object.assign({}, ctx, { topic: "berita" }));
    }
    if (explicitTopic === "tren" && Object.keys(ctx.market).length) {
      return followUpReply(text, Object.assign({}, ctx, { topic: "tren" }));
    }
    // Initial answers for app topics, so their follow-ups have a thread.
    var INITIAL = {
      keamanan: "🛡️ Keamanan: (1) Jangan pernah bagikan seed phrase, passphrase, " +
        "private key, atau kode OTP — admin asli tidak akan memintanya. " +
        "(2) Waspada link palsu, connect wallet sembarangan, dan janji profit pasti. " +
        "(3) Verifikasi merchant & invoice sebelum bayar (menu Pay). " +
        "Pembayaran Pi di sini belum aktif, jangan kirim dana asli ke alamat dari aplikasi ini.",
      invoice: "Cek invoice ada di menu Pay: isi merchant, jumlah Pi, dan batas " +
        "belanjamu, lalu tekan \"Periksa invoice\". Hasilnya lolos/ditolak beserta " +
        "alasannya per pemeriksaan (merchant, nominal, batas, kedaluwarsa, duplikat). " +
        "Pembayaran Pi belum aktif, jadi tidak ada dana yang bergerak.",
      wallet: "Dompet (vault) ada di menu Dompet: Pi, USDC, USDT dengan harga nyata, " +
        "tapi saldo tidak ditampilkan dan Terima/Kirim Simulasi / belum aktif. " +
        "Jangan kirim dana asli ke alamat mana pun dari aplikasi ini, dan jangan " +
        "pernah bagikan seed phrase dompet aslimu.",
      earn: "Earn, Deposit, dan NFT ada di menu Lainnya, formatnya pisah-pisah " +
        "per paket. Semuanya masih Simulasi / belum aktif — tidak ada stake, " +
        "imbal hasil, atau deposit asli yang dijanjikan.",
      privasi: "Terminal 3 adalah lapisan identitas/privasi (DID) di backend " +
        "AgentPay, ada di Lainnya → Privasi Terminal 3. PrivCheck untuk cek " +
        "dokumen privat ada di Lainnya → PrivCheck; teks contoh tidak disimpan " +
        "dan tidak dikirim ke Terminal 3. Keduanya bukan pembayaran dan bukan login.",
      likuiditas: "Likuiditas = seberapa mudah aset dijual tanpa menggerakkan harga. " +
        "Likuiditas tipis berbahaya: slippage besar, harga mudah dimainkan, dan " +
        "token baru bisa honeypot (bisa beli, tidak bisa jual) atau rug pull. " +
        "Cek volume, pool, dan kontraknya dulu sebelum masuk.",
      kontak: "Kontak pengembang ada di Lainnya → Info & kontak (email, X, Discord). " +
        "AgentPay dikembangkan oleh Tatang (D1 Group). Ingat: jangan pernah kirim " +
        "passphrase, private key, atau seed phrase ke siapa pun.",
      menu: "AgentPay: Beranda (berita saham & BTC), Pasar (saham asli + crypto, " +
        "harga nyata), Trading (swap/futures simulasi, data futures nyata), Pay " +
        "(cek invoice), Dompet (Pi/USDC/USDT, belum aktif), Lainnya (Earn, Deposit, " +
        "NFT, Riwayat, Terminal 3, PrivCheck, kontak, FAQ), plus D1 AI dan Agentic " +
        "Wallet. Semua produk uang Simulasi / belum aktif.",
      pembayaran: "Pembayaran Pi di AgentPay masih belum aktif (kandidat Mainnet, " +
        "menunggu audit + persetujuan Pi). Yang sudah jalan: login Pi, cek invoice, " +
        "harga nyata, berita, D1 AI, Agentic Wallet simulasi. Saldo tidak " +
        "ditampilkan dan jangan kirim dana asli ke alamat mana pun dari aplikasi ini."
    };
    if (explicitTopic && INITIAL[explicitTopic]) return INITIAL[explicitTopic];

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

    if (/hitung untung|untung berapa|margin berapa/.test(t) && !/\d/.test(t)) {
      return "Siap hitung untung. Sebutkan modal + harga jualnya, mis. " +
        "\"modal 8000 jual 12000 untung berapa\" — langsung saya hitungkan " +
        "untung per barang, margin %, dan kalau laku 20/hari jadi berapa.";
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
      var prod = text.replace(/.*caption(kan)?\s*(untuk|buat)?\s*/i, "").trim();
      if (!prod || /^(jualan|produk|usaha|dong|ya)$/i.test(prod)) prod = "produk kami";
      return "Caption jualan untuk \"" + prod + "\":\n" +
        "1) ✨ " + prod + " — kualitas terjaga, harga bersahabat. Stok terbatas, pesan hari ini ya!\n" +
        "2) Lagi cari " + prod + "? Di sini tempatnya. Rasa/kualitas juara, sekali coba balik lagi 😊\n" +
        "3) Promo hari ini: " + prod + " siap kirim. Chat untuk pesan, fast respon!\n" +
        "Mau versi lebih lucu, formal, atau pakai harga? Sebutkan harganya.";
    }

    if (/ide bisnis|ide usaha|peluang usaha|peluang bisnis|usaha apa|bisnis apa|jualan apa|usaha sampingan|usaha yang (bikin )?untung|usaha modal/.test(t) ||
        explicitTopic === "usaha") {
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
      var job = text.replace(/.*?(lamaran|cv|resume)(\s+kerja)?\s*(untuk|jadi|sebagai)?\s*/i, "").trim();
      return "Kerangka surat lamaran/CV yang rapi" + (job ? " untuk " + job : "") + ":\n" +
        "1) Nama + kontak (WA/email) di atas.\n" +
        "2) Ringkasan 2 kalimat: pengalaman + keahlian utama" +
        (job ? " yang relevan untuk " + job : "") + ".\n" +
        "3) Pengalaman kerja (terbaru dulu): tempat, tugas, hasil.\n" +
        "4) Pendidikan & keahlian (bahasa, komputer, SIM, dll).\n" +
        "Kirim pengalamanmu (tempat + berapa lama + tugasnya), saya tuliskan draf " +
        "lengkapnya yang siap kirim.";
    }

    if (/resep|masak|bikin kue|buat kue/.test(t)) {
      var dish = text.replace(/.*?(resep|masak|bikin|buat)\s*/i, "").trim();
      var RECIPES = [
        [/nasi goreng/, "Nasi goreng (2 porsi): bahan nasi 2 piring (lebih enak nasi dingin), telur 1, bawang merah 3, bawang putih 2, cabai sesuai selera, kecap manis 2 sdm, garam 1/2 sdt, minyak 2 sdm. Langkah: 1) tumis bawang+cabai sampai harum, 2) masukkan telur, orak-arik, 3) masukkan nasi, aduk rata, 4) kecap+garam, aduk sampai kering dan wangi, 5) cicipi, sajikan dengan kerupuk/timun."],
        [/mie goreng|mi goreng/, "Mie goreng (2 porsi): mie telur 2 keping rebus setengah matang, telur 1, bawang merah 3, bawang putih 2, sayur kol/sawi segenggam, kecap 2 sdm, saus tiram 1 sdm bila ada, garam/merica. Tumis bumbu, telur orak-arik, sayur, mie + bumbu, aduk cepat api besar sampai kering."],
        [/ayam goreng/, "Ayam goreng rumahan: ayam 500g, bawang putih 4, ketumbar 1 sdt, kunyit 1 ruas, garam 1 sdt, air 200ml. Ungkep ayam+bumbu halus sampai air menyusut, lalu goreng api sedang sampai keemasan. Sambal tomat + lalapan pelengkapnya."],
        [/sayur sop|sop sayur|sup/, "Sayur sop sederhana: wortel 2, kentang 2, kol/kubis segenggam, bawang putih 3, merica, garam, kaldu bubuk secukupnya, air 1 liter. Rebus air+bumbu, masukkan kentang/wortel dulu, terakhir kol, cicipi garamnya."],
        [/telur dadar|dadar telur/, "Telur dadar tebal: telur 3, daun bawang 1 batang iris, bawang merah 2 iris, garam 1/2 sdt, merica, minyak 2 sdm. Kocok semua, goreng api kecil-sedang, balik sekali saat bawahnya kokoh."],
        [/kopi/, "Kopi susu sederhana: kopi bubuk/espresso 1 sdm, susu cair 150ml, gula aren/gula pasir 1-2 sdm, es batu. Seduh kopi kental, campur gula selagi panas, tuang susu + es. Atur manisnya bertahap."],
        [/kue|bolu/, "Bolu kukus sederhana: telur 2, gula 100g, tepung 120g, susu cair 100ml, minyak 3 sdm, baking powder 1/2 sdt. Kocok telur+gula sampai mengembang, masukkan tepung bergantian susu, minyak terakhir. Kukus 20 menit api sedang, tutup dibungkus kain."]
      ];
      for (var ri = 0; ri < RECIPES.length; ri++) {
        if (RECIPES[ri][0].test(t)) return RECIPES[ri][1] +
          "\nMau versi lebih pedas, tanpa telur, atau untuk jualan (hitungan modal)?";
      }
      return "Siap, resep " + (dish || "apa") + " ya. Sebutkan bahan yang ada di " +
        "rumah dan untuk berapa orang, saya tuliskan bahan, takaran, dan langkahnya. " +
        "Contoh yang langsung bisa: nasi goreng, mie goreng, ayam goreng, sayur sop, telur dadar.";
    }

    if (/belajar|pelajaran|sekolah|matematika|bahasa inggris|pecahan/.test(t)) {
      if (/bahasa inggris/.test(t)) {
        return "Bahasa Inggris untuk jualan, frasa paling kepakai:\n" +
          "• How much is it? = Berapa harganya?\n" +
          "• This one is our best seller = Ini yang paling laku\n" +
          "• Cash or transfer? = Tunai atau transfer?\n" +
          "• Thank you for buying = Terima kasih sudah membeli\n" +
          "• Please wait a moment = Tunggu sebentar ya\n" +
          "Latihan: coba ucapkan 3 frasa itu keras-keras. Mau frasa untuk situasi apa lagi?";
      }
      if (/pecahan/.test(t)) {
        return "Pecahan itu bagian dari satu utuh. Contoh pizza dipotong 4 sama besar: " +
          "1 potong = 1/4, 2 potong = 2/4 = 1/2 (setengah). Angka bawah = total potongan, " +
          "angka atas = potongan yang diambil. Latihan: kue dipotong 8, kamu ambil 3, " +
          "pecahannya berapa? (Jawaban: 3/8.) Mau lanjut tambah-kurang pecahan?";
      }
      if (/matematika|hitung/.test(t)) {
        return "Siap belajar matematika pelan-pelan pakai contoh uang/belanja. " +
          "Sebutkan materinya: tambah-kurang, kali-bagi, persen, atau pecahan — " +
          "saya jelaskan + kasih 3 latihan kecil.";
      }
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
      if (/python/.test(t)) {
        return "Contoh Python hitung total belanja:\n" +
          "harga = 12000\njumlah = 3\ntotal = harga * jumlah\n" +
          "print(f\"Total: Rp{total:,}\")  # Total: Rp36,000\n" +
          "Variabel menyimpan nilai, * artinya kali. Mau contoh Python untuk apa: " +
          "hitung untung, daftar barang, atau baca file?";
      }
      if (/solidity/.test(t)) {
        return "Contoh Solidity paling dasar:\n" +
          "contract Catatan {\n  uint256 public nilai;\n" +
          "  function simpan(uint256 _nilai) public { nilai = _nilai; }\n}\n" +
          "Kontrak menyimpan satu angka di blockchain. Hati-hati: kode yang menyentuh " +
          "uang/wallet wajib diaudit sebelum dipakai mainnet. Mau dijelaskan baris per baris?";
      }
      if (/javascript|website|aplikasi/.test(t)) {
        return "Contoh JavaScript hitung total belanja:\n" +
          "const harga = 12000;\nconst jumlah = 3;\n" +
          "const total = harga * jumlah;\nconsole.log(\"Total: Rp\" + total); // Rp36000\n" +
          "const = nilai tetap. Mau contoh untuk tombol, formulir, atau daftar produk?";
      }
      return "Saya bisa bantu coding: jelaskan konsep, tuliskan contoh kode " +
        "kecil, atau bantu cari error. Sebutkan bahasanya (JavaScript/Python/Solidity) " +
        "dan mau buat apa, atau tempel pesan errornya di sini.";
    }
    if (/sakit|obat|dokter|demam|pusing|batuk/.test(t)) {
      var sym = /demam/.test(t) ? "Demam: istirahat, cairan cukup, kompres hangat, " +
          "pantau suhu. Paracetamol sesuai aturan kemasan bila perlu."
        : /pusing/.test(t) ? "Pusing: duduk/berbaring dulu, minum air, jangan menyetir. " +
          "Sering karena kurang tidur/cairan/tekanan darah berubah."
        : /batuk/.test(t) ? "Batuk: cairan hangat, madu bila ada, hindari asap/debu. " +
          "Batuk berdarah atau sesak = segera periksa."
        : "Istirahat, minum air cukup, dan pantau gejalanya.";
      return sym + " Saya bukan dokter dan tidak bisa mendiagnosis. Segera ke " +
        "puskesmas/IGD bila demam tinggi tidak turun, sesak, nyeri hebat, muntah " +
        "terus, atau gejala 2-3 hari tidak membaik. Ceritakan sejak kapan + gejala " +
        "lainnya, saya bantu siapkan catatan untuk dokter.";
    }
    if (/terjemah|bahasa inggrisnya|translate/.test(t)) {
      var phrase = text.replace(/.*?(terjemahkan|terjemah|bahasa inggrisnya|translate)\s*:?\s*/i, "").trim();
      var DICT = {
        "terima kasih": "thank you", "terima kasih sudah membeli": "thank you for your purchase",
        "berapa harganya": "how much is it?", "selamat pagi": "good morning",
        "selamat datang": "welcome", "sampai jumpa": "see you later",
        "maaf": "sorry", "tolong": "please / help", "tunggu sebentar": "please wait a moment",
        "stok habis": "out of stock", "masih tersedia": "still available",
        "bisa kurang": "can you give a discount?", "harga pas": "fixed price"
      };
      var key = phrase.toLowerCase().replace(/[?.!]+$/, "");
      if (DICT[key]) return "\"" + phrase + "\" dalam bahasa Inggris: \"" + DICT[key] + "\".";
      if (phrase && phrase.length >= 3 && phrase.length < 120) {
        return "Untuk \"" + phrase + "\", terjemahan amannya perlu konteks kalimat " +
          "lengkapnya. Frasa jualan yang sering kepakai: \"berapa harganya\" = " +
          "\"how much is it?\", \"terima kasih sudah membeli\" = \"thank you for " +
          "your purchase\". Kirim kalimatnya satu-satu, saya terjemahkan.";
      }
      return "Siap bantu terjemahan. Tulis kalimatnya, mis. \"terjemahkan: " +
        "terima kasih sudah membeli\".";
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

    if (explicitTopic && TOPIC_GUIDE[explicitTopic] &&
        ["harga", "berita", "tren"].indexOf(explicitTopic) < 0) {
      var gg = TOPIC_GUIDE[explicitTopic];
      return gg.langkah + "\n" + gg.contoh;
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
