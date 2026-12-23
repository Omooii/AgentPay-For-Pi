// Agentic Wallet core for AgentPay (Pi) — policy engine prototype.
// Binance-style shape, Pi-safe: isolated budget envelope, user-set rules,
// allowlist, per-tx + daily limits, approval threshold, emergency stop,
// full audit log. NON-CUSTODIAL by design:
// - No private key / seed / API key is ever held, asked, or stored.
// - No withdrawal scope exists: the agent can never WD/send out.
// - The agent only PROPOSES payment intents. Nothing executes here;
//   a real payment would still need the user's own approval in Pi
//   Wallet after Pi payments are active (payments_enabled:false now).
// - Rules are user-only: proposeIntent() cannot change policy.
(function (root) {
  "use strict";

  var MAX_PER_TX_PI = 1000;     // secondary Pi ceiling; USD cap below governs
  var MAX_DAILY_PI = 1000;
  var DEFAULT_DAILY_LIMIT_USD = 10; // Tatang 23 Dec: default $10/day
  var MAX_DAILY_LIMIT_USD = 1000;   // typo guard only; raising >$10 needs user approval warning
  var INTENT_TTL_MS = 10 * 60 * 1000; // intent expires in 10 minutes

  function defaultPolicy() {
    return {
      enabled: false,            // off until user turns it on
      emergencyStop: false,
      perTxLimitPi: 200,
      dailyLimitPi: 200,
      dailyLimitUsd: DEFAULT_DAILY_LIMIT_USD,
      withdrawalsBlocked: true,  // immutable: WD is never in scope
      approvalAbovePi: 10,       // > this always needs user approval
      allowlist: [],             // merchant names, empty = none allowed
      allowAnyMerchant: false
    };
  }

  var PRO_PRICE_PI = 15;        // per 30 days, U2A once payments active
  var PRO_DAYS = 30;
  function createState() {
    return { policy: defaultPolicy(), intents: [], audit: [],
             spentDay: "", spentTodayPi: 0, spentTodayUsd: 0, seq: 0, proUntil: 0 };
  }
  function isPro(state, now) { return !!state && state.proUntil > (now || Date.now()); }
  // Called after a VERIFIED Pi U2A payment completes server-side.
  // In this build UI calls it in labelled simulation only: no Pi moves,
  // payments_enabled stays false, no createPayment anywhere.
  function grantPro(state, opts) {
    var now = (opts && opts.now) || Date.now();
    state.proUntil = Math.max(now, state.proUntil || 0) + PRO_DAYS * 86400000;
    audit(state, "pro", "Agentic Pro " + PRO_DAYS + " hari (" + PRO_PRICE_PI + " Pi U2A)" +
      (opts && opts.simulated ? " — simulasi pratinjau, Pi belum berpindah" : ""), now);
    return { ok: true, proUntil: state.proUntil };
  }

  function num(v, fallback) {
    var n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  }

  function normalizePolicy(raw) {
    var p = defaultPolicy();
    if (!raw || typeof raw !== "object") return p;
    p.enabled = raw.enabled === true;
    p.emergencyStop = raw.emergencyStop === true;
    p.perTxLimitPi = Math.min(MAX_PER_TX_PI, num(raw.perTxLimitPi, p.perTxLimitPi));
    p.dailyLimitPi = Math.min(MAX_DAILY_PI, Math.max(p.perTxLimitPi, num(raw.dailyLimitPi, p.dailyLimitPi)));
    p.dailyLimitUsd = Math.min(MAX_DAILY_LIMIT_USD, num(raw.dailyLimitUsd, p.dailyLimitUsd));
    p.withdrawalsBlocked = true;
    p.approvalAbovePi = Math.min(p.perTxLimitPi, num(raw.approvalAbovePi, p.approvalAbovePi));
    if (Array.isArray(raw.allowlist)) {
      p.allowlist = raw.allowlist.filter(function (m) {
        return typeof m === "string" && m.trim();
      }).map(function (m) { return m.trim().slice(0, 80); }).slice(0, 50);
    }
    p.allowAnyMerchant = raw.allowAnyMerchant === true;
    return p;
  }

  function normalizeState(raw) {
    var s = createState();
    if (!raw || typeof raw !== "object") return s;
    s.policy = normalizePolicy(raw.policy);
    if (Array.isArray(raw.intents)) s.intents = raw.intents.slice(-50);
    if (Array.isArray(raw.audit)) s.audit = raw.audit.slice(-100);
    if (typeof raw.spentDay === "string") s.spentDay = raw.spentDay;
    if (Number.isFinite(raw.spentTodayPi)) s.spentTodayPi = Math.max(0, raw.spentTodayPi);
    if (Number.isFinite(raw.spentTodayUsd)) s.spentTodayUsd = Math.max(0, raw.spentTodayUsd);
    if (Number.isFinite(raw.seq)) s.seq = raw.seq;
    if (Number.isFinite(raw.proUntil)) s.proUntil = raw.proUntil;
    return s;
  }

  function todayKey(now) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(now ? new Date(now) : new Date());
  }

  function audit(state, event, detail, now) {
    state.audit.push({ at: now || Date.now(), event: event, detail: String(detail || "") });
    state.audit = state.audit.slice(-100);
  }

  // USER-ONLY: set rules. The agent has no path to call this.
  function setPolicy(state, patch, now) {
    patch = patch || {};
    // Raising above the $10/day default is user-only and requires an
    // explicit approval-warning acknowledgement. Without it, clamp to $10.
    if (Number(patch.dailyLimitUsd) > DEFAULT_DAILY_LIMIT_USD &&
        patch.approveHigherDailyLimitUsd !== true) {
      patch = Object.assign({}, patch, { dailyLimitUsd: DEFAULT_DAILY_LIMIT_USD });
      audit(state, "policy_warning", "Kenaikan batas harian di atas $10 ditahan: " +
        "persetujuan peringatan risiko belum diberikan pengguna", now);
    }
    var merged = Object.assign({}, state.policy, patch);
    state.policy = normalizePolicy(merged);
    audit(state, "policy", "Aturan diubah pengguna: aktif=" + state.policy.enabled +
      ", perTx≤" + state.policy.perTxLimitPi + " Pi, harian≤" +
      state.policy.dailyLimitPi + " Pi / $" + state.policy.dailyLimitUsd +
      " (bawaan $" + DEFAULT_DAILY_LIMIT_USD + "/hari; naik hanya persetujuan pengguna, WD diblokir), persetujuan>" +
      state.policy.approvalAbovePi + " Pi", now);
    return state.policy;
  }

  function emergencyStop(state, now) {
    state.policy.emergencyStop = true;
    state.policy.enabled = false;
    state.intents.forEach(function (i) {
      if (i.status === "needs_approval" || i.status === "auto_eligible") {
        i.status = "cancelled";
      }
    });
    audit(state, "emergency_stop", "Emergency stop: agent dimatikan, intent pending dibatalkan", now);
    return { ok: true };
  }

  // AGENT path: propose only. Returns decision, never executes.
  // decision: blocked | needs_approval | auto_eligible (simulation only)
  function proposeIntent(state, input, now) {
    now = now || Date.now();
    var merchant = String((input && input.merchant) || "").trim().slice(0, 80);
    var amount = Number(input && input.amountPi);
    var purpose = String((input && input.purpose) || "").trim().slice(0, 160);
    var day = todayKey(now);
    if (state.spentDay !== day) { state.spentDay = day; state.spentTodayPi = 0; state.spentTodayUsd = 0; }
    var piPriceUsd = Number(input && input.piPriceUsd);
    var amountUsd = Number.isFinite(amount) && Number.isFinite(piPriceUsd) && piPriceUsd > 0
      ? amount * piPriceUsd : null;

    var reasons = [];
    var p = state.policy;
    if (p.emergencyStop) reasons.push("Emergency stop aktif");
    if (!p.enabled) reasons.push("Agentic Wallet belum diaktifkan pengguna");
    if (!merchant) reasons.push("Merchant kosong");
    if (!Number.isFinite(amount) || amount <= 0) reasons.push("Jumlah tidak valid");
    if (Number.isFinite(amount) && amount > p.perTxLimitPi) {
      reasons.push("Melebihi batas per transaksi " + p.perTxLimitPi + " Pi");
    }
    if (Number.isFinite(amount) && state.spentTodayPi + amount > p.dailyLimitPi) {
      reasons.push("Melebihi batas harian " + p.dailyLimitPi + " Pi (terpakai simulasi " +
        state.spentTodayPi + " Pi)");
    }
    if (amountUsd === null) {
      reasons.push("Harga Pi/USD tidak tersedia: batas harian $" + p.dailyLimitUsd +
        " tidak bisa diverifikasi, usulan diblokir (fail-closed)");
    } else if (state.spentTodayUsd + amountUsd > p.dailyLimitUsd + 1e-9) {
      reasons.push("Melebihi batas harian $" + p.dailyLimitUsd +
        " (bawaan $" + DEFAULT_DAILY_LIMIT_USD + "/hari; terpakai $" +
        state.spentTodayUsd.toFixed(2) + ", usulan $" + amountUsd.toFixed(2) + ")");
    }
    var listed = p.allowlist.some(function (m) {
      return m.toLowerCase() === merchant.toLowerCase();
    });
    if (merchant && !listed && !p.allowAnyMerchant) {
      reasons.push("Merchant tidak ada di allowlist pengguna");
    }
    // Withdrawal / send-out is never in scope, whatever the agent asks.
    var actionKind = String((input && (input.action || input.type || input.kind)) || "");
    if (/\b(wd|withdraw|withdrawal|penarikan|tarik dana|kirim keluar|transfer keluar|send out|cash ?out|external wallet|wallet eksternal)\b/i.test(purpose + " " + merchant + " " + actionKind)) {
      reasons.push("Penarikan/WD tidak pernah diizinkan untuk agent");
    }

    state.seq += 1;
    var intent = {
      id: "intent-" + state.seq, merchant: merchant,
      amountPi: Number.isFinite(amount) ? amount : 0,
      amountUsd: amountUsd, piPriceUsd: amountUsd === null ? null : piPriceUsd,
      purpose: purpose,
      createdAt: now, expiresAt: now + INTENT_TTL_MS,
      status: "blocked", reasons: reasons
    };
    if (!reasons.length) {
      intent.status = amount > p.approvalAbovePi ? "needs_approval" : "auto_eligible";
      intent.reasons = [intent.status === "needs_approval"
        ? "Di atas ambang " + p.approvalAbovePi + " Pi: wajib persetujuan pengguna"
        : "Dalam batas & allowlist: layak otomatis (simulasi, belum dieksekusi)"];
    }
    state.intents.push(intent);
    state.intents = state.intents.slice(-50);
    audit(state, "propose", intent.id + " " + merchant + " " + intent.amountPi +
      " Pi → " + intent.status, now);
    return intent;
  }

  // USER path: approve/reject a pending intent. Approval here is a
  // simulation record only — no Pi moves until payments are active and
  // the user confirms again in Pi Wallet.
  function decideIntent(state, id, approve, now) {
    now = now || Date.now();
    var intent = state.intents.find(function (i) { return i.id === id; });
    if (!intent) return { ok: false, reason: "Intent tidak ditemukan." };
    if (intent.status !== "needs_approval" && intent.status !== "auto_eligible") {
      return { ok: false, reason: "Intent sudah " + intent.status + ", tidak bisa diputuskan." };
    }
    if (now > intent.expiresAt) {
      intent.status = "expired";
      audit(state, "expired", id + " kedaluwarsa sebelum diputuskan", now);
      return { ok: false, reason: "Intent kedaluwarsa (10 menit). Agent harus mengusulkan ulang." };
    }
    if (!approve) {
      intent.status = "rejected";
      audit(state, "reject", id + " ditolak pengguna", now);
      return { ok: true, intent: intent };
    }
    if (/\b(wd|withdraw|withdrawal|penarikan|tarik dana|kirim keluar|transfer keluar|send out|cash ?out)\b/i.test(intent.purpose + " " + intent.merchant)) {
      intent.status = "blocked";
      intent.reasons = ["Penarikan/WD tidak pernah diizinkan untuk agent"];
      audit(state, "blocked", id + " diblokir: WD dilarang", now);
      return { ok: false, reason: "WD diblokir.", intent: intent };
    }
    var day = todayKey(now);
    if (state.spentDay !== day) { state.spentDay = day; state.spentTodayPi = 0; state.spentTodayUsd = 0; }
    if (!Number.isFinite(intent.amountUsd)) {
      intent.status = "blocked";
      intent.reasons = ["Nilai USD intent tidak terverifikasi; usulkan ulang dengan harga Pi/USD"];
      audit(state, "blocked", id + " diblokir: USD tidak terverifikasi", now);
      return { ok: false, reason: "Nilai USD tidak terverifikasi.", intent: intent };
    }
    if (state.spentTodayUsd + intent.amountUsd > state.policy.dailyLimitUsd + 1e-9) {
      intent.status = "blocked";
      intent.reasons = ["Batas harian $" + state.policy.dailyLimitUsd + " terlampaui saat persetujuan"];
      audit(state, "blocked", id + " diblokir batas USD harian saat persetujuan", now);
      return { ok: false, reason: "Batas harian USD terlampaui.", intent: intent };
    }
    if (state.spentTodayPi + intent.amountPi > state.policy.dailyLimitPi) {
      intent.status = "blocked";
      intent.reasons = ["Batas harian terlampaui saat persetujuan"];
      audit(state, "blocked", id + " diblokir batas harian saat persetujuan", now);
      return { ok: false, reason: "Batas harian terlampaui.", intent: intent };
    }
    intent.status = "approved_simulation";
    state.spentTodayPi += intent.amountPi;
    state.spentTodayUsd += intent.amountUsd;
    audit(state, "approve", id + " disetujui pengguna (simulasi, Pi belum berpindah)", now);
    return { ok: true, intent: intent };
  }


  // ---------- Full tools service ----------
  // Every tool has a scope. Agent actor may use read/propose tools only;
  // user_only tools reject agent actor; forbidden tools reject everyone.
  var TOOLS = [
    { id: "policy_read", label: "Baca aturan & batas", scope: "read" },
    { id: "audit_export", label: "Export riwayat audit", scope: "read" },
    { id: "risk_check", label: "Cek risiko usulan", scope: "read" },
    { id: "invoice_parse", label: "Parse teks invoice", scope: "read" },
    { id: "split_bill", label: "Bagi tagihan", scope: "read" },
    { id: "recurring_template", label: "Template pembayaran berulang (pengingat)", scope: "propose" },
    { id: "payment_propose", label: "Usulkan pembayaran", scope: "propose" },
    { id: "policy_set", label: "Ubah aturan/batas", scope: "user_only" },
    { id: "allowlist_set", label: "Ubah allowlist merchant", scope: "user_only" },
    { id: "intent_decide", label: "Setujui/tolak usulan", scope: "user_only" },
    { id: "emergency_stop", label: "Emergency stop", scope: "user_only" },
    { id: "withdraw", label: "WD / tarik keluar", scope: "forbidden" },
    { id: "key_export", label: "Export seed/private key", scope: "forbidden" }
  ];

  function parseInvoiceText(text) {
    var t = String(text || "").slice(0, 500);
    var amt = t.match(/(\d+(?:[.,]\d+)?)\s*(?:pi|π)\b/i) || t.match(/(?:total|jumlah|amount)\D{0,12}(\d+(?:[.,]\d+)?)/i);
    var mer = t.match(/(?:merchant|toko|warung|dari|to)\s*[:\-]?\s*([A-Za-z0-9 .&'-]{2,40})/i);
    return { amountPi: amt ? Number(amt[1].replace(",", ".")) : null,
             merchant: mer ? mer[1].trim() : null,
             note: "Hasil parse teks, wajib diverifikasi pengguna sebelum usulan dibuat." };
  }

  function riskCheck(state, input) {
    var amount = Number(input && input.amountPi) || 0;
    var merchant = String((input && input.merchant) || "");
    var score = 0, flags = [];
    if (!state.policy.enabled) { score += 40; flags.push("wallet nonaktif"); }
    if (amount > state.policy.approvalAbovePi) { score += 25; flags.push("di atas ambang persetujuan"); }
    if (amount > state.policy.perTxLimitPi) { score += 40; flags.push("melebihi batas per transaksi"); }
    if (!state.policy.allowlist.some(function (m) { return m.toLowerCase() === merchant.toLowerCase(); })) {
      score += 30; flags.push("merchant di luar allowlist");
    }
    var piPriceUsd = Number(input && input.piPriceUsd);
    if (!Number.isFinite(piPriceUsd) || piPriceUsd <= 0) {
      score += 40; flags.push("harga Pi/USD tidak tersedia (batas harian USD tak terverifikasi)");
    } else if ((state.spentTodayUsd || 0) + amount * piPriceUsd > state.policy.dailyLimitUsd + 1e-9) {
      score += 60; flags.push("melebihi batas harian $" + state.policy.dailyLimitUsd);
    }
    if (/\b(wd|withdraw|withdrawal|tarik|seed|private key|otp)\b/i.test(String((input && input.purpose) || ""))) {
      score += 60; flags.push("kata kunci berbahaya (WD/seed/OTP)");
    }
    score = Math.min(100, score);
    return { score: score, level: score >= 60 ? "tinggi" : score >= 30 ? "sedang" : "rendah", flags: flags };
  }

  function runTool(state, toolId, input, actor, now) {
    now = now || Date.now();
    var tool = TOOLS.find(function (t) { return t.id === toolId; });
    if (!tool) return { ok: false, reason: "Tool tidak dikenal." };
    if (tool.scope === "forbidden") {
      audit(state, "tool_blocked", toolId + " dilarang untuk semua aktor", now);
      return { ok: false, tool: tool, reason: "Tool ini dilarang: agent tidak punya scope WD/kunci, selamanya." };
    }
    if (tool.scope === "user_only" && actor !== "user") {
      audit(state, "tool_blocked", toolId + " ditolak untuk aktor " + actor, now);
      return { ok: false, tool: tool, reason: "Hanya pengguna yang bisa memakai tool ini. Agent tidak bisa mengubah aturan/persetujuan." };
    }
    var out;
    switch (toolId) {
      case "policy_read":
        out = { policy: state.policy, spentTodayPi: state.spentTodayPi,
                spentTodayUsd: state.spentTodayUsd,
                defaultDailyLimitUsd: DEFAULT_DAILY_LIMIT_USD, withdrawalsBlocked: true,
                note: "Saldo Pi tidak ditampilkan; ini hanya aturan & pemakaian simulasi." }; break;
      case "audit_export":
        out = { entries: state.audit.slice(-50),
                intents: state.intents.slice(-20).map(function (i) {
                  return { id: i.id, merchant: i.merchant, amountPi: i.amountPi, status: i.status };
                }) }; break;
      case "risk_check": out = riskCheck(state, input || {}); break;
      case "invoice_parse": out = parseInvoiceText(input && input.text); break;
      case "split_bill": {
        var total = Number(input && input.amountPi) || 0;
        var people = Math.max(1, Math.floor(Number(input && input.people) || 1));
        out = { totalPi: total, people: people,
                perPersonPi: Math.round((total / people) * 1e7) / 1e7,
                note: "Hitungan saja, tidak ada pembayaran dibuat." }; break;
      }
      case "recurring_template":
        if (!isPro(state, now)) {
          return { ok: false, tool: tool, reason: "Fitur Agentic Pro (" + PRO_PRICE_PI +
            " Pi/30 hari via U2A setelah pembayaran aktif; sekarang simulasi pratinjau)." };
        }
        out = { template: { merchant: String((input && input.merchant) || "").slice(0, 80),
                  amountPi: Number(input && input.amountPi) || 0,
                  cadence: "pengingat saja" },
                note: "Template hanya pengingat. Tiap pembayaran tetap usulan baru + persetujuan pengguna, tidak auto-debit." };
        audit(state, "template", "Template berulang dibuat (pengingat, bukan auto-debit)", now);
        break;
      case "payment_propose":
        out = { intent: proposeIntent(state, input || {}, now) }; break;
      case "policy_set":
        out = { policy: setPolicy(state, input || {}, now) }; break;
      case "allowlist_set":
        out = { policy: setPolicy(state, { allowlist: (input && input.allowlist) || [] }, now) }; break;
      case "intent_decide":
        out = decideIntent(state, input && input.id, !!(input && input.approve), now); break;
      case "emergency_stop":
        out = emergencyStop(state, now); break;
      default: return { ok: false, reason: "Tool belum terhubung." };
    }
    audit(state, "tool", toolId + " oleh " + (actor || "agent"), now);
    return { ok: true, tool: tool, result: out };
  }

  var api = {
    MAX_PER_TX_PI: MAX_PER_TX_PI, MAX_DAILY_PI: MAX_DAILY_PI,
    DEFAULT_DAILY_LIMIT_USD: DEFAULT_DAILY_LIMIT_USD,
    MAX_DAILY_LIMIT_USD: MAX_DAILY_LIMIT_USD,
    INTENT_TTL_MS: INTENT_TTL_MS, defaultPolicy: defaultPolicy,
    createState: createState, normalizeState: normalizeState,
    normalizePolicy: normalizePolicy, setPolicy: setPolicy,
    emergencyStop: emergencyStop, proposeIntent: proposeIntent,
    decideIntent: decideIntent, todayKey: todayKey, TOOLS: TOOLS,
    runTool: runTool, parseInvoiceText: parseInvoiceText, riskCheck: riskCheck,
    PRO_PRICE_PI: PRO_PRICE_PI, PRO_DAYS: PRO_DAYS, isPro: isPro, grantPro: grantPro
  };
  root.AgenticWallet = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
