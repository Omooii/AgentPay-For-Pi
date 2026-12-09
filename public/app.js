"use strict";

const authStatus = document.querySelector("#auth-status");
const checkStatus = document.querySelector("#check-status");
const loginButton = document.querySelector("#login");

// Pi docs: sandbox:true only inside the Pi Sandbox (development URL).
// On the deployed frontend_url in Pi Browser it must be off. Detection
// (public/pi-env.js) also handles the Sandbox embedding this .pages.dev
// development URL, where hostname alone is *.pages.dev, not *.minepi.com.
const inSandbox = window.AgentPayPiEnv.detectPiSandbox({
  hostname: location.hostname,
  referrer: document.referrer,
  ancestorOrigins: [...(location.ancestorOrigins || [])],
  search: location.search,
});

let pendingIncompletePayment = null;
function onIncompletePaymentFound(payment) {
  pendingIncompletePayment = payment;
  checkStatus.textContent = `Pembayaran Test Pi belum selesai ditemukan: ${payment.identifier}. Jangan membayar ulang; server akan mencoba menyelesaikannya setelah login.`;
}

if (window.Pi) {
  window.Pi.init({ version: "2.0", sandbox: inSandbox });
} else {
  authStatus.textContent = "Pi SDK tidak tersedia. Buka melalui Pi Browser.";
}

function withTimeout(promise, ms, message) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms)),
  ]);
}

let piProfile = null;
let piAccessToken = null; // memory only, never stored/logged
let approvedInvoice = null;
function renderProfile() {
  const name = piProfile?.username || (piProfile?.uid ? "Akun Pi" : "Belum login");
  const uid = piProfile?.uid || "—";
  document.querySelector("#drawer-name").textContent = name;
  document.querySelector("#drawer-uid").textContent = uid;
  document.querySelector("#profile-copy-uid").disabled = !piProfile?.uid;
  const initial = (piProfile?.username || "π").slice(0, 1).toUpperCase();
  document.querySelector("#profile-avatar").textContent = initial;
  document.querySelector("#drawer-avatar").textContent = initial;
  if (piProfile) {
    document.querySelector("#account-name").textContent = `Rekening ${name} · Testnet`;
    loginButton.textContent = name;
  }
}
const SOCIAL_KEY = "agentpay-social-v1";
function loadSocial() { try { return JSON.parse(localStorage.getItem(SOCIAL_KEY)) || {}; } catch { return {}; } }
let socialEditing = !(loadSocial().x || loadSocial().discord);
function renderSocial() {
  const social = loadSocial();
  const x = document.querySelector("#social-x"), d = document.querySelector("#social-discord");
  if (x && document.activeElement !== x) x.value = social.x || "";
  if (d && document.activeElement !== d) d.value = social.discord || "";
  const disp = document.querySelector("#social-display");
  if (disp) disp.textContent = `X: ${social.x || "belum diisi"} · Discord: ${social.discord || "belum diisi"}`;
  const form = document.querySelector("#social-form");
  if (form) form.hidden = !socialEditing;
  const edit = document.querySelector("#social-edit");
  if (edit) edit.hidden = socialEditing;
}
function notifEnabled() {
  try { const st = JSON.parse(localStorage.getItem("agentpay-settings-v1")) || {}; return st.notif !== false; } catch { return true; }
}
function setNotifEnabled(on) {
  try { const st = JSON.parse(localStorage.getItem("agentpay-settings-v1")) || {}; st.notif = on; localStorage.setItem("agentpay-settings-v1", JSON.stringify(st)); } catch {}
  if (typeof settings !== "undefined") settings.notif = on;
}
function renderNotifications() {
  const on = notifEnabled();
  const tog = document.querySelector("#notif-toggle"); if (tog) tog.checked = on;
  const setTog = document.querySelector("#set-notif"); if (setTog) setTog.checked = on;
  let items;
  if (!on) items = ["Notifikasi dalam aplikasi mati. Nyalakan untuk alert harga hari ini."];
  else {
    const fmt = (a) => `${a.symbol} ${a.change24h >= 0 ? "naik" : "turun"} hari ini ${a.change24h >= 0 ? "+" : ""}${a.change24h.toFixed(1)}% · $${a.price.toLocaleString("id-ID", { maximumFractionDigits: 4 })}`;
    // Semua koin menyala: harga pasar nyata /api/prices (USDC peg $1 referensi);
    // Test Pi harga testnet contoh, bukan harga pasar nyata.
    const order = ["usdt", "usdc", "btc", "eth", "zec", "bnb", "sol", "xrp"];
    const coins = order.map((k) => ASSETS[k]);
    const byChange = [...coins].sort((a, b) => b.change24h - a.change24h);
    items = [
      `Berita pasar hari ini: naik terbesar ${fmt(byChange[0])}; terlemah ${fmt(byChange[byChange.length - 1])}.`,
      ...coins.map(fmt),
      `${fmt(ASSETS.testPi)} (harga testnet contoh, bukan harga pasar nyata)`,
    ];
  }
  for (const id of ["#notif-list", "#set-notif-list"]) {
    const list = document.querySelector(id); if (!list) continue;
    list.replaceChildren(...items.map((t) => { const li = document.createElement("li"); li.textContent = t; return li; }));
  }
}
const profileDrawer = document.querySelector("#profile-drawer");
document.querySelector("#profile-open").addEventListener("click", () => { renderProfile(); renderSocial(); renderNotifications(); profileDrawer.hidden = false; });
document.querySelector("#profile-close").addEventListener("click", () => { profileDrawer.hidden = true; });
profileDrawer.addEventListener("click", (e) => { if (e.target === profileDrawer) profileDrawer.hidden = true; });
document.querySelector("#profile-switch").addEventListener("click", () => {
  profileDrawer.hidden = true;
  document.querySelector("#drawer-detail").textContent = "Beralih akun: login ulang dengan akun Pi lain di Pi Browser.";
  loginButton.click();
});
document.querySelector("#profile-copy-uid").addEventListener("click", async () => {
  const detail = document.querySelector("#drawer-detail");
  if (!piProfile?.uid) { detail.textContent = "Belum login, UID belum ada."; return; }
  try { await navigator.clipboard.writeText(piProfile.uid); detail.textContent = "UID Pi tersalin."; }
  catch { detail.textContent = `Salin manual UID Pi: ${piProfile.uid}`; }
});
document.querySelector("#social-save")?.addEventListener("click", () => {
  const x = document.querySelector("#social-x").value.trim().replace(/^@+/, "");
  const discord = document.querySelector("#social-discord").value.trim();
  localStorage.setItem(SOCIAL_KEY, JSON.stringify({ x: x ? "@" + x : "", discord }));
  socialEditing = false;
  renderSocial();
});
document.querySelector("#social-edit")?.addEventListener("click", () => {
  socialEditing = true;
  renderSocial();
  document.querySelector("#social-x")?.focus();
});
document.querySelector("#notif-toggle")?.addEventListener("change", (e) => { setNotifEnabled(e.target.checked); renderNotifications(); });
document.querySelectorAll("[data-drawer-menu]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const detail = document.querySelector("#drawer-detail");
    const menu = btn.dataset.drawerMenu;
    if (menu === "kelola") { profileDrawer.hidden = true; showTab("dompet"); }
    else if (menu === "profil") { renderSocial(); detail.textContent = piProfile ? `Profil terverifikasi: ${piProfile.username || "Akun Pi"} · UID Pi ${piProfile.uid}. Hubungan X/Discord di bawah, belum terhubung resmi.` : "Belum login Pi. Hubungan X/Discord tetap bisa diisi lokal di bawah, belum terhubung resmi."; document.querySelector("#drawer-social").scrollIntoView({ block: "nearest" }); }
    else if (menu === "notifikasi") { const panel = document.querySelector("#drawer-notif"); panel.hidden = false; renderNotifications(); detail.textContent = "Notifikasi harga dalam aplikasi dari data nyata hari ini, bukan push asli."; panel.scrollIntoView({ block: "nearest" }); }
    else if (menu === "referral") detail.textContent = "Referral belum tersedia di testnet ini, tidak ada imbalan yang dijanjikan.";
    else if (menu === "favorit") { profileDrawer.hidden = true; document.querySelector("#watchlist-only").checked = true; showTab("pasar"); render(); }
    else if (menu === "terakhir") { profileDrawer.hidden = true; showTab("lainnya"); showLainnyaMode("riwayat"); }
    else if (menu === "pengaturan") { profileDrawer.hidden = true; showTab("pengaturan"); }
    else if (menu === "dukungan") detail.textContent = "Dukungan testnet: baca Privacy dan Terms di bagian bawah halaman. Jangan kirim aset asli ke alamat testnet.";
  });
});
renderProfile();
renderSocial();

loginButton.addEventListener("click", async () => {
  if (!window.Pi) {
    authStatus.textContent = "Pi SDK tidak tersedia. Buka halaman ini di Pi Browser.";
    return;
  }
  loginButton.disabled = true;
  authStatus.textContent = "Meminta persetujuan Pi…";
  try {
    const auth = await withTimeout(
      window.Pi.authenticate(["username", "payments"], onIncompletePaymentFound),
      30000,
      "Login Pi tidak merespons dalam 30 detik. Pastikan frontend URL aplikasi sudah terdaftar di Pi Developers, lalu coba lagi di Pi Browser."
    );
    const response = await fetch("/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ access_token: auth.accessToken }),
    });
    const result = await response.json();
    authStatus.textContent = result.authenticated
      ? `Login terverifikasi sebagai ${result.username || result.uid}.`
      : `Login gagal diverifikasi: ${result.reason}`;
    if (result.authenticated) {
      piAccessToken = auth.accessToken;
      piProfile = { username: result.username || null, uid: result.uid || null };
      renderProfile();
      document.querySelector("#drawer-detail").textContent = `Login terverifikasi. UID Pi: ${piProfile.uid || "—"}`;
      addHistory(`Login Pi terverifikasi (${result.username || result.uid})`);
      if (pendingIncompletePayment?.transaction?.txid) {
        try {
          await postPaymentStep("/api/payments/complete", {
            paymentId: pendingIncompletePayment.identifier,
            txid: pendingIncompletePayment.transaction.txid,
          });
          checkStatus.textContent = "Pembayaran Test Pi yang belum selesai kini diselesaikan server (Testnet).";
          pendingIncompletePayment = null;
        } catch (error) {
          checkStatus.textContent = `Pembayaran belum selesai belum bisa diselesaikan: ${error.message}. Jangan membayar ulang.`;
        }
      }
    }
  } catch (error) {
    authStatus.textContent = `Login dibatalkan atau gagal: ${error.message || error}`;
  } finally {
    loginButton.disabled = false;
  }
});

// ---- Testnet wallet lokal (bukan dana asli) ----
const SIM_KEY = "agentpay-sim-v1";
const FEE = 0.003;
// Harga awal fallback; diperbarui harga pasar nyata dari /api/prices.
const ASSETS = {
  testPi: { name: "Test Pi", symbol: "Test Pi", icon: "π", price: 0.5, change24h: 2.4, spark: [], initial: 100 },
  usdc: { name: "USDC (testnet)", symbol: "USDC", icon: "$", price: 1, change24h: 0.0, spark: [], initial: 50 },
  usdt: { name: "USDT (testnet)", symbol: "USDT", icon: "₮", price: 1, change24h: 0.0, spark: [], initial: 50 },
  btc: { name: "Bitcoin BTC (testnet)", symbol: "BTC", icon: "₿", price: 90000, change24h: -1.8, spark: [], initial: 0.001 },
  eth: { name: "Ethereum ETH (testnet)", symbol: "ETH", icon: "Ξ", price: 3000, change24h: 3.1, spark: [], initial: 0.02 },
  zec: { name: "Zcash ZEC (testnet)", symbol: "ZEC", icon: "Z", price: 420, change24h: 4.2, spark: [], initial: 0 },
  bnb: { name: "BNB (testnet)", symbol: "BNB", icon: "B", price: 850, change24h: -2.1, spark: [], initial: 0 },
  sol: { name: "Solana SOL (testnet)", symbol: "SOL", icon: "◎", price: 180, change24h: 1.7, spark: [], initial: 1 },
  xrp: { name: "XRP (testnet)", symbol: "XRP", icon: "X", price: 2.2, change24h: -0.9, spark: [], initial: 0 },
  sim: { name: "SIM (token testnet)", symbol: "SIM", icon: "S", price: 0.05, change24h: 5.6, spark: [], initial: 0 },
};
// Kurs testnet: 1 Test Pi = nominal mata uang berikut. Bukan kurs pasar.
const BUY_RATES = { IDR: 8000, USD: 0.5, CNY: 3.6, JPY: 75 };
let sim = loadSim();

function defaultSim() {
  return {
    testPi: 100, usdc: 50, usdt: 50, btc: 0.001, eth: 0.02, zec: 0, bnb: 0, sol: 1, xrp: 0, sim: 0, staked: 0, stakes: { usdt: 0, testPi: 0, btc: 0, eth: 0, sol: 0 },
    favorites: [], orders: [], futures: [], swapLimits: [], nfts: [], history: ["Saldo awal testnet 100 Test Pi"],
  };
}
function loadSim() {
  try {
    const raw = JSON.parse(localStorage.getItem(SIM_KEY));
    if (raw && Number.isFinite(raw.testPi)) {
      const base = defaultSim();
      for (const key of Object.keys(ASSETS)) {
        if (Number.isFinite(raw[key])) base[key] = raw[key];
      }
      if (Number.isFinite(raw.staked)) base.staked = raw.staked;
      if (raw.stakes && typeof raw.stakes === "object") {
        for (const key of Object.keys(base.stakes)) if (Number.isFinite(raw.stakes[key]) && raw.stakes[key] >= 0) base.stakes[key] = raw.stakes[key];
      }
      // Migrasi stake Test Pi lama ke stakes.testPi; sim.staked tetap cermin untuk ringkasan lama.
      if (base.stakes.testPi <= 0 && base.staked > 0) base.stakes.testPi = base.staked;
      base.staked = base.stakes.testPi;
      if (Array.isArray(raw.history)) base.history = raw.history.filter((x) => typeof x === "string");
      if (Array.isArray(raw.favorites)) base.favorites = raw.favorites.filter((x) => x in ASSETS);
      if (Array.isArray(raw.futures)) base.futures = raw.futures.filter((o) => o && o.asset in ASSETS && Number.isFinite(o.margin) && Number.isFinite(o.entry) && Number.isFinite(o.lev));
      if (Array.isArray(raw.orders)) base.orders = raw.orders.filter((o) => o && o.asset in ASSETS && Number.isFinite(o.amount) && Number.isFinite(o.limit));
      if (Array.isArray(raw.swapLimits)) base.swapLimits = raw.swapLimits.filter((o) => o && o.from in ASSETS && o.to in ASSETS && Number.isFinite(o.amount) && Number.isFinite(o.limitPrice));
      if (Array.isArray(raw.nfts)) base.nfts = raw.nfts.filter((n) => n && typeof n.name === "string" && Number.isFinite(n.id));
      return base;
    }
  } catch { /* abaikan */ }
  return defaultSim();
}
function saveSim() { localStorage.setItem(SIM_KEY, JSON.stringify(sim)); }
function fmt(n) { return n.toFixed(2); }
function fmtAsset(n) { return n >= 1 ? n.toFixed(2) : n.toFixed(6).replace(/0+$/, "").replace(/\.$/, ".0"); }
function earnOptions() { return (window.AgentPayEarn && window.AgentPayEarn.EARN_OPTIONS) || []; }
function stakedAmount(key) { return (sim.stakes && Number.isFinite(sim.stakes[key])) ? sim.stakes[key] : (key === "testPi" ? sim.staked || 0 : 0); }
function stakedUsd() { return earnOptions().reduce((sum, o) => sum + stakedAmount(o.asset) * ASSETS[o.asset].price, 0); }
function syncStaked() { if (!sim.stakes) sim.stakes = { usdt: 0, testPi: sim.staked || 0, btc: 0, eth: 0, sol: 0 }; sim.staked = sim.stakes.testPi || 0; }
function drawSpark(canvas, data, up) {
  const ctx = canvas.getContext("2d");
  if (!Array.isArray(data) || data.length < 2) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.beginPath();
    ctx.moveTo(2, canvas.height / 2);
    ctx.lineTo(canvas.width - 2, canvas.height / 2);
    ctx.strokeStyle = "#9a8fc0"; ctx.lineWidth = 2; ctx.stroke();
    return;
  }
  const min = Math.min(...data), max = Math.max(...data), range = max - min || 1;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.beginPath();
  data.forEach((v, i) => {
    const x = i / (data.length - 1) * (canvas.width - 4) + 2;
    const y = canvas.height - 3 - (v - min) / range * (canvas.height - 6);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.strokeStyle = up ? "#5ee0b8" : "#ff8a8a";
  ctx.lineWidth = 2;
  ctx.stroke();
}
function drawCandles(canvas, candles) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!Array.isArray(candles) || candles.length < 2) { drawSpark(canvas, [], true); return; }
  const data = candles.slice(-32);
  const min = Math.min(...data.map((c) => c.l)), max = Math.max(...data.map((c) => c.h));
  const range = max - min || 1;
  const step = canvas.width / data.length;
  const y = (v) => canvas.height - 6 - (v - min) / range * (canvas.height - 12);
  data.forEach((c, i) => {
    const x = i * step + step / 2;
    const up = c.c >= c.o;
    ctx.strokeStyle = up ? "#5ee0b8" : "#ff8a8a";
    ctx.fillStyle = up ? "#5ee0b8" : "#ff8a8a";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y(c.h)); ctx.lineTo(x, y(c.l)); ctx.stroke();
    const top = y(Math.max(c.o, c.c)), bottom = y(Math.min(c.o, c.c));
    ctx.fillRect(x - step * 0.32, top, step * 0.64, Math.max(2, bottom - top));
  });
}
function drawSparkAnimated(canvas, data, up) {
  if (!Array.isArray(data) || data.length < 2) { drawSpark(canvas, data, up); return; }
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / 900);
    const n = Math.max(2, Math.floor(data.length * t));
    drawSpark(canvas, data.slice(0, n), up);
    if (t < 1 && canvas.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function liquidationPrice(side, entry, lev) {
  // Estimasi sederhana testnet (maintenance margin diabaikan sebagian).
  return side === "long" ? entry * (1 - 0.9 / lev) : entry * (1 + 0.9 / lev);
}
function renderAssets() {
  const onlyFav = document.querySelector("#watchlist-only").checked;
  const query = (document.querySelector("#asset-search").value || "").trim().toLowerCase();
  const entries = Object.entries(ASSETS).filter(([key, asset]) =>
    (!onlyFav || sim.favorites.includes(key)) &&
    (!query || asset.name.toLowerCase().includes(query) || asset.symbol.toLowerCase().includes(query)));
  const list = document.querySelector("#asset-list");
  if (!entries.length) {
    const p = document.createElement("p");
    p.textContent = "Watchlist testnet kosong. Tekan bintang pada aset untuk menambah favorit.";
    list.replaceChildren(p);
    return;
  }
  list.replaceChildren(...entries.map(([key, asset]) => {
    const row = document.createElement("div");
    row.className = "asset-row";
    const icon = document.createElement("span");
    icon.className = `asset-icon asset-${key}`;
    icon.textContent = asset.icon;
    icon.setAttribute("aria-hidden", "true");
    const main = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = asset.name;
    const price = document.createElement("small");
    const sign = asset.change24h > 0 ? "+" : "";
    price.textContent = `Harga pasar $${asset.price.toLocaleString("id-ID", {maximumFractionDigits: 4})} · 24 jam ${sign}${asset.change24h.toFixed(1)}%${asset.volume24h ? ` · volume 24j ${asset.volume24h.toLocaleString("id-ID", {maximumFractionDigits: 0})} ${asset.symbol}` : ""} · saldo testnet`;
    price.className = asset.change24h >= 0 ? "up" : "down";
    main.append(title, price);
    const spark = document.createElement("canvas");
    spark.width = 72; spark.height = 24; spark.className = "sparkline";
    spark.setAttribute("aria-label", `Grafik harga testnet ${asset.symbol}`);
    drawSpark(spark, asset.spark, asset.change24h >= 0);
    const balance = document.createElement("strong");
    balance.className = "asset-balance";
    balance.textContent = `${fmtAsset(sim[key])} ${asset.symbol}`;
    const fav = document.createElement("button");
    fav.type = "button"; fav.className = "fav-btn";
    const active = sim.favorites.includes(key);
    fav.textContent = active ? "★" : "☆";
    fav.setAttribute("aria-label", `${active ? "Hapus" : "Tambah"} ${asset.symbol} ${active ? "dari" : "ke"} watchlist testnet`);
    fav.addEventListener("click", () => {
      sim.favorites = active ? sim.favorites.filter((x) => x !== key) : [...sim.favorites, key];
      addHistory(`${active ? "Hapus" : "Tambah"} ${asset.symbol} ${active ? "dari" : "ke"} watchlist testnet`);
    });
    row.append(icon, main, spark, balance, fav);
    return row;
  }));
}
function renderOrders() {
  const list = document.querySelector("#open-orders");
  if (!sim.orders.length) {
    const li = document.createElement("li");
    li.textContent = "Tidak ada order limit testnet terbuka.";
    list.replaceChildren(li);
  } else {
    list.replaceChildren(...sim.orders.map((order, index) => {
      const li = document.createElement("li");
      li.textContent = `${order.side === "buy" ? "Beli" : "Jual"} ${fmtAsset(order.amount)} ${ASSETS[order.asset].symbol} @ $${order.limit.toLocaleString("id-ID")} testnet `;
      const cancel = document.createElement("button");
      cancel.type = "button"; cancel.className = "secondary small-btn"; cancel.textContent = "Batalkan";
      cancel.addEventListener("click", () => {
        sim.orders.splice(index, 1);
        addHistory(`Batalkan order limit testnet ${ASSETS[order.asset].symbol}`);
      });
      li.append(cancel);
      return li;
    }));
  }
  const asset = ASSETS[document.querySelector("#trade-asset").value];
  const mk = (factor, qty) => {
    const li = document.createElement("li");
    li.textContent = `$${(asset.price * factor).toLocaleString("id-ID", { maximumFractionDigits: 4 })} · ${qty} ${asset.symbol} contoh`;
    return li;
  };
  document.querySelector("#orderbook-bids").replaceChildren(mk(0.999, "1.20"), mk(0.998, "0.80"), mk(0.997, "2.50"));
  document.querySelector("#orderbook-asks").replaceChildren(mk(1.001, "1.10"), mk(1.002, "0.90"), mk(1.003, "2.20"));
}
// Jaringan + alamat terima contoh testnet per koin (bukan alamat asli).
const COIN_NETWORKS = {
  testPi: [{ name: "Pi Testnet", address: "GTESTPIAGENTPAYWALLETTESTNETEXAMPLE000000000000000000000" }],
  eth: [{ name: "Ethereum Sepolia", address: "0x0000000000000000000000000000000000007e57" }],
  btc: [{ name: "Bitcoin Testnet", address: "tb1qagentpaytestnetexample00000000000000000" }],
  usdt: [
    { name: "ERC20 Sepolia", address: "0x0000000000000000000000000000000000007e57" },
    { name: "BNB Testnet (BEP20)", address: "0x0000000000000000000000000000000000007e57" },
  ],
  usdc: [
    { name: "ERC20 Sepolia", address: "0x0000000000000000000000000000000000007e57" },
    { name: "BNB Testnet (BEP20)", address: "0x0000000000000000000000000000000000007e57" },
  ],
  sol: [{ name: "Solana Devnet", address: "AgentPayDevnetExample1111111111111111111111" }],
  xrp: [{ name: "XRP Testnet", address: "rAgentPayTestnetExample000000000000" }],
  zec: [{ name: "Zcash Testnet", address: "tmAgentPayTestnetExample000000000000" }],
  bnb: [{ name: "BNB Testnet", address: "0x0000000000000000000000000000000000007e57" }],
  sim: [{ name: "SIM Testnet lokal", address: "sim-testnet-agentpay-example" }],
};
let coinDetailKey = null;
function openCoinDetail(key) {
  coinDetailKey = key;
  const asset = ASSETS[key];
  const panel = document.querySelector("#coin-detail");
  if (!panel || !asset) return;
  panel.hidden = false;
  document.querySelector("#coin-detail-title").textContent = `${asset.symbol} · Terima/Kirim testnet`;
  document.querySelector("#coin-detail-balance").textContent = `Saldo ${fmtAsset(sim[key] || 0)} ${asset.symbol} testnet · harga pasar $${asset.price.toLocaleString("id-ID", { maximumFractionDigits: 4 })}`;
  const netSel = document.querySelector("#coin-network");
  netSel.replaceChildren(...(COIN_NETWORKS[key] || []).map((n, i) => {
    const o = document.createElement("option"); o.value = String(i); o.textContent = n.name; return o;
  }));
  updateCoinReceive();
  document.querySelector("#coin-detail-status").textContent = "";
  panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
}
function updateCoinReceive() {
  if (!coinDetailKey) return;
  const nets = COIN_NETWORKS[coinDetailKey] || [];
  const net = nets[Number(document.querySelector("#coin-network").value) || 0] || nets[0];
  if (net) document.querySelector("#coin-receive-address").textContent = `${net.address} (${net.name})`;
}
function setCoinMode(send) {
  document.querySelector("#coin-receive-panel").hidden = send;
  document.querySelector("#coin-send-panel").hidden = !send;
  for (const [id, active] of [["#coin-tab-receive", !send], ["#coin-tab-send", send]]) {
    const el = document.querySelector(id);
    el.classList.toggle("active", active);
    el.setAttribute("aria-selected", String(active));
  }
}
let ownedExpanded = false;
function renderOwned() {
  const box = document.querySelector("#owned-assets");
  if (!box) return;
  const rows = Object.entries(ASSETS).map(([key, asset]) => ({ key, asset, amount: sim[key] || 0, usd: (sim[key] || 0) * asset.price }))
    .sort((a, b) => b.usd - a.usd);
  const total = rows.reduce((sum, r) => sum + r.usd, 0) + stakedUsd();
  document.querySelector("#owned-total").textContent = total.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const weighted = total > 0 ? rows.reduce((sum, r) => sum + r.usd * r.asset.change24h, 0) / total : 0;
  const changeEl = document.querySelector("#owned-change");
  if (changeEl) changeEl.textContent = `Perubahan 24 jam (harga pasar nyata): ${weighted >= 0 ? "+" : ""}${weighted.toFixed(1)}% · saldo testnet`;
  const visible = ownedExpanded ? rows : rows.slice(0, 5);
  box.replaceChildren(...visible.map(({ key, asset, amount, usd }) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "owned-row owned-row-btn";
    row.setAttribute("aria-label", `Detail ${asset.symbol} testnet, Terima atau Kirim`);
    row.addEventListener("click", () => openCoinDetail(key));
    const icon = document.createElement("span");
    icon.className = `asset-icon asset-${key}`; icon.textContent = asset.icon; icon.setAttribute("aria-hidden", "true");
    const main = document.createElement("div");
    const title = document.createElement("strong"); title.textContent = asset.symbol;
    const price = document.createElement("small");
    price.textContent = `Harga pasar $${asset.price.toLocaleString("id-ID", { maximumFractionDigits: 4 })} · ${asset.change24h >= 0 ? "+" : ""}${asset.change24h.toFixed(1)}% · saldo testnet`;
    main.append(title, price);
    const bal = document.createElement("div"); bal.className = "owned-balance";
    const amt = document.createElement("strong"); amt.textContent = `${fmtAsset(amount)} ${asset.symbol}`;
    const val = document.createElement("small"); val.textContent = `≈ $${usd.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    bal.append(amt, val);
    row.append(icon, main, bal);
    return row;
  }), ...earnOptions().filter((o) => stakedAmount(o.asset) > 0).map((o) => {
    const row = document.createElement("div"); row.className = "owned-row";
    const main = document.createElement("div");
    const title = document.createElement("strong"); title.textContent = `Stake ${o.symbol}`;
    const price = document.createElement("small");
    price.textContent = `Terkunci di Earn testnet · APY contoh testnet ${window.AgentPayEarn.formatApy(o.apy)}`;
    main.append(title, price);
    const bal = document.createElement("div"); bal.className = "owned-balance";
    const amt = document.createElement("strong"); amt.textContent = `${fmtAsset(stakedAmount(o.asset))} ${o.symbol}`;
    const val = document.createElement("small"); val.textContent = `≈ $${(stakedAmount(o.asset) * ASSETS[o.asset].price).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    bal.append(amt, val); row.append(main, bal); return row;
  }));
}
function render() {
  document.querySelector("#balance-testpi").textContent = fmt(sim.testPi);
  const va = document.querySelector("#va-balance"); if (va) va.textContent = fmt(sim.testPi);
  document.querySelector("#balance-sim").textContent = `${fmt(sim.sim)} SIM`;
  document.querySelector("#balance-staked").textContent = earnOptions().filter((o) => stakedAmount(o.asset) > 0).map((o) => `${fmtAsset(stakedAmount(o.asset))} ${o.symbol}`).join(" + ") || "0";
  const totalUsd = Object.entries(ASSETS).reduce((sum, [key, asset]) => sum + sim[key] * asset.price, 0) + stakedUsd();
  document.querySelector("#balance-total").textContent = totalUsd.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const chart = document.querySelector("#price-chart");
  if (chart) drawSpark(chart, ASSETS.btc.spark, ASSETS.btc.change24h >= 0);
  document.querySelector("#market-summary").replaceChildren(...["usdc", "usdt", "btc", "eth", "zec", "bnb", "sol", "xrp"].map((key) => {
    const asset = ASSETS[key];
    const row = document.createElement("div");
    row.className = "market-row coin-row";
    const icon = document.createElement("span");
    icon.className = `asset-icon asset-${key}`;
    icon.textContent = asset.icon;
    icon.setAttribute("aria-hidden", "true");
    const main = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = asset.symbol;
    const price = document.createElement("small");
    const sign = asset.change24h > 0 ? "+" : "";
    price.textContent = `$${asset.price.toLocaleString("id-ID", {maximumFractionDigits: 4})} ${sign}${asset.change24h.toFixed(1)}%`;
    price.className = asset.change24h >= 0 ? "up" : "down";
    main.append(title, price);
    const spark = document.createElement("canvas");
    spark.width = 96; spark.height = 32; spark.className = "sparkline price-chart-mini";
    spark.setAttribute("aria-label", `Grafik harga testnet ${asset.symbol}`);
    drawSpark(spark, asset.spark, asset.change24h >= 0);
    row.append(icon, main, spark);
    return row;
  }));
  const liveChips = document.querySelector("#live-chips");
  if (liveChips) {
    const movers = ["btc", "eth", "zec", "bnb", "sol", "xrp", "usdt", "usdc"]
      .map((key) => ({ key, asset: ASSETS[key] }))
      .sort((a, b) => Math.abs(b.asset.change24h) - Math.abs(a.asset.change24h));
    const top = movers[0];
    document.querySelector("#live-headline").textContent =
      `${top.asset.symbol} bergerak ${top.asset.change24h >= 0 ? "+" : ""}${top.asset.change24h.toFixed(1)}% dalam 24 jam pada harga pasar nyata. Saldo tetap testnet.`;
    liveChips.replaceChildren(...movers.slice(0, 6).map(({ asset }) => {
      const chip = document.createElement("span");
      chip.className = `live-chip ${asset.change24h >= 0 ? "up" : "down"}`;
      chip.textContent = `${asset.symbol} $${asset.price.toLocaleString("id-ID", { maximumFractionDigits: 4 })} ${asset.change24h >= 0 ? "+" : ""}${asset.change24h.toFixed(1)}%`;
      return chip;
    }));
    const news = document.querySelector("#market-news");
    if (news) {
      const byChange = [...movers].sort((a, b) => b.asset.change24h - a.asset.change24h);
      const gainer = byChange[0], loser = byChange[byChange.length - 1];
      const fmtCh = (a) => `${a.change24h >= 0 ? "+" : ""}${a.change24h.toFixed(1)}%`;
      const items = [
        { title: `${gainer.asset.symbol} naik terbesar, ${fmtCh(gainer.asset)} dalam 24 jam di harga pasar nyata`, asset: gainer.asset },
        { title: `${loser.asset.symbol} paling lemah, ${fmtCh(loser.asset)} dalam 24 jam di harga pasar nyata`, asset: loser.asset },
        { title: `BTC $${ASSETS.btc.price.toLocaleString("id-ID", { maximumFractionDigits: 0 })} (${fmtCh(ASSETS.btc)}), ETH $${ASSETS.eth.price.toLocaleString("id-ID", { maximumFractionDigits: 0 })} (${fmtCh(ASSETS.eth)}) memimpin pasar kripto`, asset: ASSETS.btc },
        { title: `Semua koin hari ini: ${["usdt","usdc","btc","eth","zec","bnb","sol","xrp"].map((k) => `${ASSETS[k].symbol} ${fmtCh(ASSETS[k])}`).join(" · ")} di harga pasar nyata; Test Pi ${fmtCh(ASSETS.testPi)} harga testnet contoh`, asset: ASSETS.eth },
      ];
      news.replaceChildren(...items.map(({ title, asset }) => {
        const card = document.createElement("article"); card.className = "news-card";
        const h = document.createElement("h3"); h.textContent = title;
        const meta = document.createElement("p"); meta.className = "news-meta";
        const chip = document.createElement("span");
        chip.className = `live-chip ${asset.change24h >= 0 ? "up" : "down"}`;
        chip.textContent = `${asset.symbol} $${asset.price.toLocaleString("id-ID", { maximumFractionDigits: 4 })} ${fmtCh(asset)}`;
        const when = document.createElement("small"); when.textContent = "24 jam · data harga nyata · Pasar";
        meta.append(chip, when);
        card.append(h, meta);
        return card;
      }));
    }
  }
  const pasarTop = document.querySelector("#pasar-top");
  if (pasarTop) {
    // Gauge sentimen testnet diturunkan dari perubahan BTC/ETH nyata 24 jam (bukan indeks resmi).
    const avgChange = (ASSETS.btc.change24h + ASSETS.eth.change24h) / 2;
    const score = Math.max(0, Math.min(100, Math.round(50 + avgChange * 5)));
    const label = score < 25 ? "Ketakutan" : score < 45 ? "Hati-hati" : score < 55 ? "Netral" : score < 75 ? "Optimis" : "Serakah";
    const gauge = document.createElement("div"); gauge.className = "pasar-card pasar-gauge";
    const gTitle = document.createElement("strong"); gTitle.textContent = "Kripto · Sentimen pasar testnet";
    const needleAngle = -90 + score * 1.8;
    const svgWrap = document.createElement("div"); svgWrap.className = "gauge-wrap";
    svgWrap.innerHTML = `<svg viewBox="0 0 160 92" role="img" aria-label="Gauge sentimen pasar testnet ${score} ${label}">
      <path d="M14 84 A66 66 0 0 1 42 30" fill="none" stroke="#ff5d8f" stroke-width="12" stroke-linecap="round"/>
      <path d="M48 26 A66 66 0 0 1 80 18" fill="none" stroke="#f59e0b" stroke-width="12" stroke-linecap="round"/>
      <path d="M86 18 A66 66 0 0 1 116 27" fill="none" stroke="#a3e635" stroke-width="12" stroke-linecap="round"/>
      <path d="M122 31 A66 66 0 0 1 146 84" fill="none" stroke="#34d399" stroke-width="12" stroke-linecap="round"/>
      <g class="gauge-needle" style="transform: rotate(${needleAngle}deg)"><line x1="80" y1="84" x2="80" y2="34" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>
      <circle cx="80" cy="84" r="7" fill="#f5b942"/>
      <text x="80" y="70" text-anchor="middle" font-size="24" font-weight="800" fill="#fff">${score}</text>
    </svg>`;
    const gNote = document.createElement("small");
    gNote.textContent = `${label} · dari rata-rata perubahan BTC/ETH nyata 24 jam (${avgChange >= 0 ? "+" : ""}${avgChange.toFixed(1)}%), bukan indeks resmi`;
    gauge.append(gTitle, svgWrap, gNote);
    const cards = ["btc", "eth"].map((key) => {
      const asset = ASSETS[key];
      const card = document.createElement("div"); card.className = "pasar-card";
      const title = document.createElement("strong"); title.textContent = `Kripto · ${asset.symbol}`;
      const price = document.createElement("p"); price.className = "pasar-price";
      price.textContent = `$${asset.price.toLocaleString("id-ID", { maximumFractionDigits: 2 })}`;
      const mini = document.createElement("canvas");
      mini.width = 220; mini.height = 56; mini.className = "pasar-mini-chart";
      mini.setAttribute("aria-label", `Grafik candle nyata ${asset.symbol}`);
      const ch = document.createElement("small");
      ch.className = asset.change24h >= 0 ? "up" : "down";
      ch.textContent = `${asset.change24h >= 0 ? "+" : ""}${asset.change24h.toFixed(1)}% 24 jam · harga pasar nyata${asset.volume24h ? ` · volume ${asset.volume24h.toLocaleString("id-ID", { maximumFractionDigits: 0 })} ${asset.symbol}` : ""}`;
      card.append(title, price, mini, ch);
      requestAnimationFrame(() => {
        if (Array.isArray(asset.candles) && asset.candles.length >= 2) {
          const candles = asset.candles.slice(-32);
          const start = performance.now();
          const step = (now) => {
            const t = Math.min(1, (now - start) / 900);
            drawCandles(mini, candles.slice(0, Math.max(2, Math.floor(candles.length * t))));
            if (t < 1 && mini.isConnected) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        } else {
          drawSparkAnimated(mini, asset.spark, asset.change24h >= 0);
        }
      });
      return card;
    });
    pasarTop.replaceChildren(gauge, ...cards);
  }
  renderAssets();
  renderOwned();
  renderOrders();
  renderFutures();
  const nftOwned = document.querySelector("#nft-owned");
  if (nftOwned) {
    nftOwned.replaceChildren(...(sim.nfts.length ? sim.nfts.slice().reverse().map((n) => {
      const li = document.createElement("li");
      li.textContent = `${n.name} #${n.id} · testnet lokal, bukan NFT asli/bernilai`;
      return li;
    }) : [Object.assign(document.createElement("li"), { textContent: "Belum ada NFT testnet. Mint dari koleksi contoh di atas." })]));
  }
  const list = document.querySelector("#history");
  list.replaceChildren(...sim.history.slice(-12).reverse().map((entry) => {
    const li = document.createElement("li");
    li.textContent = entry;
    return li;
  }));
  updateQuotes();
}
function addHistory(entry) {
  sim.history.push(entry);
  saveSim();
  render();
}

function futPnl(pos) {
  const dir = pos.side === "long" ? 1 : -1;
  return pos.margin * pos.lev * dir * (ASSETS[pos.asset].price / pos.entry - 1);
}
function renderFutures() {
  const list = document.querySelector("#fut-positions");
  if (!list) return;
  const pair = document.querySelector("#fut-pair").value;
  const lev = Number(document.querySelector("#fut-lev").value);
  const margin = Number(document.querySelector("#fut-margin").value);
  const levLabel = document.querySelector("#fut-lev-label");
  if (levLabel) levLabel.textContent = `${lev}x`;
  const futChart = document.querySelector("#fut-chart");
  if (futChart) drawCandles(futChart, ASSETS[pair].candles);
  const mkBook = (factor, qty) => {
    const li = document.createElement("li");
    li.textContent = `$${(ASSETS[pair].price * factor).toLocaleString("id-ID", { maximumFractionDigits: 4 })} · ${qty}`;
    return li;
  };
  const bids = document.querySelector("#fut-bids"), asks = document.querySelector("#fut-asks");
  if (bids && asks) {
    bids.replaceChildren(mkBook(0.9995, "1.20"), mkBook(0.999, "0.80"), mkBook(0.9985, "2.50"), mkBook(0.998, "1.60"));
    asks.replaceChildren(mkBook(1.0005, "1.10"), mkBook(1.001, "0.90"), mkBook(1.0015, "2.20"), mkBook(1.002, "1.40"));
  }
  document.querySelector("#fut-quote").textContent =
    `${ASSETS[pair].symbol}/USDT harga pasar nyata $${ASSETS[pair].price.toLocaleString("id-ID", {maximumFractionDigits: 4})} · leverage ${lev}x · margin ${Number.isFinite(margin) ? margin : 0} USDT testnet · saldo ${fmt(sim.usdt)} USDT testnet · estimasi likuidasi long $${liquidationPrice("long", ASSETS[pair].price, lev).toLocaleString("id-ID", {maximumFractionDigits: 4})} / short $${liquidationPrice("short", ASSETS[pair].price, lev).toLocaleString("id-ID", {maximumFractionDigits: 4})} (testnet)`;
  if (!sim.futures.length) {
    const li = document.createElement("li");
    li.textContent = "Tidak ada posisi futures testnet terbuka.";
    list.replaceChildren(li);
    return;
  }
  list.replaceChildren(...sim.futures.map((pos, index) => {
    const li = document.createElement("li");
    const pnl = futPnl(pos);
    li.textContent = `${pos.side === "long" ? "Long" : "Short"} ${ASSETS[pos.asset].symbol}/USDT ${pos.lev}x · margin ${fmt(pos.margin)} USDT testnet · entry $${pos.entry.toLocaleString("id-ID", {maximumFractionDigits: 4})} · PnL testnet ${pnl >= 0 ? "+" : ""}${fmt(pnl)} USDT · likuidasi ≈ $${liquidationPrice(pos.side, pos.entry, pos.lev).toLocaleString("id-ID", {maximumFractionDigits: 4})} `;
    const close = document.createElement("button");
    close.type = "button"; close.className = "secondary small-btn"; close.textContent = "Tutup posisi testnet";
    close.addEventListener("click", () => {
      sim.usdt += Math.max(0, pos.margin + pnl);
      sim.futures.splice(index, 1);
      addHistory(`Tutup futures testnet ${ASSETS[pos.asset].symbol} PnL ${fmt(pnl)} USDT testnet`);
    });
    li.append(close);
    return li;
  }));
}
function openFutures(side) {
  const asset = document.querySelector("#fut-pair").value;
  const lev = Number(document.querySelector("#fut-lev").value);
  const margin = Number(document.querySelector("#fut-margin").value);
  if (!Number.isFinite(margin) || margin <= 0 || margin > sim.usdt) {
    addHistory("Futures testnet gagal: margin USDT testnet tidak cukup");
    return;
  }
  sim.usdt -= margin;
  sim.futures.push({ asset, side, lev, margin, entry: ASSETS[asset].price });
  addHistory(`Buka futures testnet ${side} ${ASSETS[asset].symbol}/USDT ${lev}x margin ${fmt(margin)} USDT testnet`);
}

function swapQuote() {
  const amount = Number(document.querySelector("#swap-amount").value);
  const from = document.querySelector("#swap-from").value;
  const to = document.querySelector("#swap-to").value;
  if (!Number.isFinite(amount) || amount <= 0 || from === to) return null;
  const received = amount * ASSETS[from].price / ASSETS[to].price * (1 - FEE);
  return { amount, from, to, received };
}
function buyQuote() {
  const amount = Number(document.querySelector("#buy-amount").value);
  const currency = document.querySelector("#buy-currency").value;
  const method = document.querySelector("#buy-method").value;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, currency, method, received: amount / BUY_RATES[currency] };
}
function tradeQuote() {
  const asset = document.querySelector("#trade-asset").value;
  const side = document.querySelector("#trade-side").value;
  const type = document.querySelector("#trade-type").value;
  const amount = Number(document.querySelector("#trade-amount").value);
  const limit = Number(document.querySelector("#trade-limit").value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (type === "limit" && (!Number.isFinite(limit) || limit <= 0)) return null;
  const price = type === "limit" ? limit : ASSETS[asset].price;
  return { asset, side, type, amount, limit, price, testPiValue: amount * price / ASSETS.testPi.price };
}
function stakeQuote() {
  const asset = document.querySelector("#stake-asset").value;
  const amount = Number(document.querySelector("#stake-amount").value);
  const days = Number(document.querySelector("#stake-days").value);
  return window.AgentPayEarn ? window.AgentPayEarn.stakeQuote(asset, amount, days) : null;
}
function renderEarnOptions() {
  const box = document.querySelector("#earn-options");
  if (!box || !window.AgentPayEarn) return;
  const selected = document.querySelector("#stake-asset").value;
  box.replaceChildren(...earnOptions().map((o) => {
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "earn-option" + (o.asset === selected ? " active" : "");
    btn.setAttribute("aria-pressed", String(o.asset === selected));
    const icon = document.createElement("span");
    icon.className = `asset-icon asset-${o.asset}`; icon.textContent = ASSETS[o.asset].icon; icon.setAttribute("aria-hidden", "true");
    const main = document.createElement("div");
    const title = document.createElement("strong"); title.textContent = o.label;
    const detail = document.createElement("small");
    detail.textContent = `Saldo ${fmtAsset(sim[o.asset] || 0)} ${o.symbol} · ter-stake ${fmtAsset(stakedAmount(o.asset))} ${o.symbol} testnet`;
    main.append(title, detail);
    const apy = document.createElement("span"); apy.className = "earn-apy";
    apy.textContent = `APY contoh testnet ${window.AgentPayEarn.formatApy(o.apy)}`;
    btn.append(icon, main, apy);
    btn.addEventListener("click", () => { document.querySelector("#stake-asset").value = o.asset; updateQuotes(); });
    return btn;
  }));
  const option = window.AgentPayEarn.optionFor(selected);
  if (option) {
    document.querySelector("#stake-amount-label").textContent = `Jumlah ${option.symbol} testnet`;
    document.querySelector("#stake-balance").textContent =
      `${option.label}: saldo ${fmtAsset(sim[selected] || 0)} ${option.symbol} · ter-stake ${fmtAsset(stakedAmount(selected))} ${option.symbol} · APY contoh testnet ${window.AgentPayEarn.formatApy(option.apy)} (bukan janji hasil uang asli).`;
  }
}
let swapMode = "swap";
function updateSwapUi() {
  const from = document.querySelector("#swap-from").value;
  const to = document.querySelector("#swap-to").value;
  const amount = Number(document.querySelector("#swap-amount").value);
  const q = swapQuote();
  document.querySelector("#swap-from-balance").textContent = fmtAsset(sim[from] || 0);
  document.querySelector("#swap-to-balance").textContent = fmtAsset(sim[to] || 0);
  const fromUsd = Number.isFinite(amount) && amount > 0 ? amount * ASSETS[from].price : 0;
  document.querySelector("#swap-from-usd").textContent = `≈ $${fromUsd.toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
  document.querySelector("#swap-receive").textContent = q ? fmtAsset(q.received) : "--";
  document.querySelector("#swap-to-usd").textContent = q
    ? `≈ $${(q.received * ASSETS[to].price).toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2})}` : "≈ $0.00";
  document.querySelector("#swap-limit-row").hidden = swapMode !== "limit";
  document.querySelector("#swap-tab-swap").classList.toggle("active", swapMode === "swap");
  document.querySelector("#swap-tab-limit").classList.toggle("active", swapMode === "limit");
  document.querySelector("#swap-tab-swap").setAttribute("aria-selected", swapMode === "swap");
  document.querySelector("#swap-tab-limit").setAttribute("aria-selected", swapMode === "limit");
  const list = document.querySelector("#swap-limit-orders");
  if (list) list.replaceChildren(...(sim.swapLimits || []).map((o, i) => {
    const li = document.createElement("li");
    li.textContent = `Limit testnet: ${fmtAsset(o.amount)} ${ASSETS[o.from].symbol} → ${ASSETS[o.to].symbol} @ $${o.limitPrice.toLocaleString("en-US")} `;
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "secondary small-btn"; btn.textContent = "Batalkan";
    btn.addEventListener("click", () => { sim.swapLimits.splice(i, 1); addHistory("Batalkan limit swap testnet"); });
    li.append(btn); return li;
  }));
}
function updateQuotes() {
  const q = swapQuote();
  updateSwapUi();
  document.querySelector("#swap-quote").textContent = q
    ? (swapMode === "limit"
      ? `Limit testnet: jual ${fmtAsset(q.amount)} ${ASSETS[q.from].symbol} bila harga ≥ limit. Estimasi terima ${fmtAsset(q.received)} ${ASSETS[q.to].symbol} testnet (biaya 0,3%).`
      : `Estimasi terima ${fmtAsset(q.received)} ${ASSETS[q.to].symbol} testnet (setelah biaya 0,3%).`)
    : "Pilih dua token testnet berbeda dan masukkan jumlah.";
  const b = buyQuote();
  document.querySelector("#buy-currency-label").textContent = document.querySelector("#buy-currency").value;
  document.querySelector("#buy-quote").textContent = b
    ? `Kurs testnet 1 Test Pi = ${BUY_RATES[b.currency].toLocaleString("id-ID")} ${b.currency}. Estimasi terima ${fmt(b.received)} Test Pi testnet via ${b.method}. Bukan pembayaran asli.`
    : "Masukkan nominal beli testnet.";
  const t = tradeQuote();
  document.querySelector("#trade-limit").disabled = document.querySelector("#trade-type").value !== "limit";
  document.querySelector("#trade-quote").textContent = t
    ? `${t.side === "buy" ? "Beli" : "Jual"} ${fmtAsset(t.amount)} ${ASSETS[t.asset].symbol} testnet, nilai sekitar ${fmt(t.testPiValue)} Test Pi testnet${t.type === "limit" ? ` pada harga limit $${t.limit.toLocaleString("id-ID")}` : " pada harga pasar nyata"}. Bukan pasar asli.`
    : "Masukkan jumlah order testnet.";
  renderEarnOptions();
  const s = stakeQuote();
  document.querySelector("#stake-quote").textContent = s
    ? `Stake ${fmtAsset(s.amount)} ${s.symbol} testnet selama ${s.days} hari · APY contoh testnet ${window.AgentPayEarn.formatApy(s.apy)} · estimasi reward ${fmtAsset(s.reward)} ${s.symbol} testnet. APY contoh testnet, bukan janji hasil uang asli.`
    : "Masukkan jumlah stake testnet.";
}
["#fut-pair", "#fut-lev", "#fut-margin", "#swap-amount", "#swap-from", "#swap-to", "#swap-limit-price", "#buy-amount", "#buy-currency", "#buy-method", "#trade-asset", "#trade-side", "#trade-type", "#trade-amount", "#trade-limit", "#stake-asset", "#stake-amount", "#stake-days"].forEach((sel) => {
  document.querySelector(sel).addEventListener("input", updateQuotes);
  document.querySelector(sel).addEventListener("change", updateQuotes);
});

document.querySelector("#swap-tab-swap").addEventListener("click", () => { swapMode = "swap"; updateQuotes(); });
document.querySelector("#swap-tab-limit").addEventListener("click", () => { swapMode = "limit"; updateQuotes(); });
document.querySelector("#swap-flip").addEventListener("click", () => {
  const f = document.querySelector("#swap-from"), t = document.querySelector("#swap-to");
  [f.value, t.value] = [t.value, f.value]; updateQuotes();
});
document.querySelector("#swap-maks").addEventListener("click", () => {
  document.querySelector("#swap-amount").value = sim[document.querySelector("#swap-from").value] || 0; updateQuotes();
});
document.querySelector("#swap-run").addEventListener("click", () => {
  const q = swapQuote();
  if (!q) return;
  if (q.amount > sim[q.from]) {
    addHistory(`Swap testnet gagal: saldo ${ASSETS[q.from].symbol} testnet tidak cukup`);
    return;
  }
  if (swapMode === "limit") {
    const limitPrice = Number(document.querySelector("#swap-limit-price").value);
    if (!Number.isFinite(limitPrice) || limitPrice <= 0) { addHistory("Limit testnet gagal: isi harga limit USD"); return; }
    if (ASSETS[q.from].price < limitPrice) {
      sim.swapLimits = sim.swapLimits || [];
      sim.swapLimits.push({ from: q.from, to: q.to, amount: q.amount, limitPrice });
      addHistory(`Limit swap testnet terbuka: ${fmtAsset(q.amount)} ${ASSETS[q.from].symbol} → ${ASSETS[q.to].symbol} @ $${limitPrice.toLocaleString("en-US")}`);
      return;
    }
  }
  sim[q.from] -= q.amount;
  sim[q.to] += q.received;
  addHistory(`Swap testnet ${fmtAsset(q.amount)} ${ASSETS[q.from].symbol} → ${fmtAsset(q.received)} ${ASSETS[q.to].symbol}`);
});
document.querySelector("#buy-run").addEventListener("click", () => {
  const b = buyQuote();
  if (!b) return;
  sim.testPi += b.received;
  addHistory(`Beli testnet ${fmt(b.received)} Test Pi dengan ${b.amount.toLocaleString("id-ID")} ${b.currency} via ${b.method} (bukan pembayaran asli)`);
});


document.querySelector("#watchlist-only").addEventListener("change", render);
document.querySelector("#trade-run").addEventListener("click", () => {
  const t = tradeQuote();
  if (!t) return;
  const crosses = t.type === "market" ||
    (t.side === "buy" ? t.limit >= ASSETS[t.asset].price : t.limit <= ASSETS[t.asset].price);
  if (!crosses) {
    sim.orders.push({ asset: t.asset, side: t.side, amount: t.amount, limit: t.limit });
    addHistory(`Order limit testnet terbuka: ${t.side === "buy" ? "beli" : "jual"} ${fmtAsset(t.amount)} ${ASSETS[t.asset].symbol} @ $${t.limit.toLocaleString("id-ID")}`);
    return;
  }
  if (t.side === "buy") {
    if (t.testPiValue > sim.testPi) { addHistory("Order beli testnet gagal: saldo Test Pi testnet tidak cukup"); return; }
    sim.testPi -= t.testPiValue; sim[t.asset] += t.amount;
  } else {
    if (t.amount > sim[t.asset]) { addHistory(`Order jual testnet gagal: saldo ${ASSETS[t.asset].symbol} testnet tidak cukup`); return; }
    sim[t.asset] -= t.amount; sim.testPi += t.testPiValue * (1 - FEE);
  }
  addHistory(`Order ${t.type} testnet tereksekusi: ${t.side === "buy" ? "beli" : "jual"} ${fmtAsset(t.amount)} ${ASSETS[t.asset].symbol} sekitar ${fmt(t.testPiValue)} Test Pi testnet`);
});
function depositWithdraw(isDeposit) {
  const asset = document.querySelector("#dw-asset").value;
  const amount = Number(document.querySelector("#dw-amount").value);
  const status = document.querySelector("#dw-status");
  if (!Number.isFinite(amount) || amount <= 0) { status.textContent = "Masukkan jumlah testnet yang valid."; return; }
  if (!isDeposit && amount > sim[asset]) { status.textContent = `Withdraw testnet gagal: saldo ${ASSETS[asset].symbol} testnet tidak cukup.`; return; }
  sim[asset] += isDeposit ? amount : -amount;
  status.textContent = `${isDeposit ? "Deposit" : "Withdraw"} testnet ${fmtAsset(amount)} ${ASSETS[asset].symbol} selesai lokal. Bukan dana asli.`;
  addHistory(`${isDeposit ? "Deposit" : "Withdraw"} testnet ${fmtAsset(amount)} ${ASSETS[asset].symbol} (lokal, bukan dana asli)`);
}
document.querySelector("#deposit-run").addEventListener("click", () => depositWithdraw(true));
document.querySelector("#withdraw-run").addEventListener("click", () => depositWithdraw(false));

document.querySelector("#stake-run").addEventListener("click", () => {
  const t = tradeQuote();
  document.querySelector("#trade-limit").disabled = document.querySelector("#trade-type").value !== "limit";
  document.querySelector("#trade-quote").textContent = t
    ? `${t.side === "buy" ? "Beli" : "Jual"} ${fmtAsset(t.amount)} ${ASSETS[t.asset].symbol} testnet, nilai sekitar ${fmt(t.testPiValue)} Test Pi testnet${t.type === "limit" ? ` pada harga limit $${t.limit.toLocaleString("id-ID")}` : " pada harga pasar nyata"}. Bukan pasar asli.`
    : "Masukkan jumlah order testnet.";
  const s = stakeQuote();
  if (!s) return;
  const result = document.querySelector("#stake-result");
  if (s.amount > (sim[s.asset] || 0)) {
    result.textContent = `Stake gagal: saldo ${s.symbol} testnet tidak cukup. APY contoh testnet ${window.AgentPayEarn.formatApy(s.apy)}.`;
    addHistory(`Stake testnet gagal: saldo ${s.symbol} testnet tidak cukup (APY contoh testnet ${window.AgentPayEarn.formatApy(s.apy)})`);
    return;
  }
  syncStaked();
  sim[s.asset] -= s.amount; sim.stakes[s.asset] += s.amount; syncStaked();
  result.textContent = `Stake berhasil: ${fmtAsset(s.amount)} ${s.symbol} testnet selama ${s.days} hari · APY contoh testnet ${window.AgentPayEarn.formatApy(s.apy)} · estimasi reward ${fmtAsset(s.reward)} ${s.symbol} testnet. Bukan janji hasil uang asli.`;
  addHistory(`Stake berhasil ${fmtAsset(s.amount)} ${s.symbol} testnet selama ${s.days} hari · APY contoh testnet ${window.AgentPayEarn.formatApy(s.apy)} · estimasi reward ${fmtAsset(s.reward)} ${s.symbol} testnet`);
});
document.querySelector("#stake-release").addEventListener("click", () => {
  const asset = document.querySelector("#stake-asset").value;
  const option = window.AgentPayEarn.optionFor(asset);
  const amount = stakedAmount(asset);
  if (!option || amount <= 0) return;
  syncStaked();
  sim[asset] += amount; sim.stakes[asset] = 0; syncStaked();
  document.querySelector("#stake-result").textContent =
    `Stake dilepas: ${fmtAsset(amount)} ${option.symbol} testnet kembali ke saldo · APY contoh testnet ${window.AgentPayEarn.formatApy(option.apy)}.`;
  addHistory(`Lepas stake testnet ${fmtAsset(amount)} ${option.symbol} kembali ke saldo testnet · APY contoh testnet ${window.AgentPayEarn.formatApy(option.apy)}`);
  saveSim(); render(); updateQuotes();
});
document.querySelector("#reset-sim").addEventListener("click", () => {
  sim = defaultSim();
  sim.history = ["Testnet direset ke saldo awal"];
  saveSim(); render();
});

// ---- Merchant + invoice (tetap) ----
document.querySelectorAll("[data-merchant]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelector("#merchant").value = button.dataset.merchant;
    document.querySelector("#amount").value = button.dataset.amount;
    checkStatus.textContent = `${button.textContent} dipilih. Periksa invoice sebelum pembayaran testnet.`;
  });
});

document.querySelector("#check").addEventListener("click", async () => {
  if (!piAccessToken) {
    checkStatus.textContent = "Login Pi dulu (scope payments, Testnet) sebelum memeriksa invoice.";
    return;
  }
  const payload = {
    merchant: document.querySelector("#merchant").value.trim(),
    amount: document.querySelector("#amount").value,
    limit: document.querySelector("#limit").value,
    expires_at: Math.floor(Date.now() / 1000) + 300,
    nonce: crypto.randomUUID(),
  };
  approvedInvoice = null;
  document.querySelector("#pay-test-pi").disabled = true;
  try {
    const response = await fetch("/api/invoice/check", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${piAccessToken}` },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    checkStatus.textContent = result.reason || "Pemeriksaan gagal.";
    if (result.approved) {
      approvedInvoice = payload;
      document.querySelector("#pay-test-pi").disabled = false;
    }
    addHistory(`Periksa invoice ${payload.merchant} ${payload.amount} Test Pi: ${result.reason || "gagal"}`);
  } catch {
    checkStatus.textContent = "Pemeriksaan gagal: server tidak dapat dihubungi.";
  }
});

async function postPaymentStep(path, body) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${piAccessToken}` },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok !== true) {
    throw new Error(result.reason || result.error || `Server menolak (${response.status}).`);
  }
  return result;
}

// Small Test Pi payment only (Pi Testnet, server cap 1 Test Pi). The server
// re-validates network/amount/memo/metadata/invoice before approve/complete;
// if PI_API_KEY is not configured server-side this fails closed.
document.querySelector("#pay-test-pi").addEventListener("click", () => {
  if (!window.Pi || !piAccessToken || !approvedInvoice) {
    checkStatus.textContent = "Login Pi dan periksa invoice dulu sebelum bayar Test Pi.";
    return;
  }
  const invoice = approvedInvoice;
  const payButton = document.querySelector("#pay-test-pi");
  payButton.disabled = true;
  checkStatus.textContent = `Membuat pembayaran uji ${invoice.amount} Test Pi (Testnet, bukan Pi asli)…`;
  window.Pi.createPayment(
    {
      amount: Number(invoice.amount),
      memo: `AgentPay Test Pi: ${invoice.merchant}`,
      metadata: {
        app: "agentpay-for-pi",
        network: "testnet",
        kind: "test_payment",
        merchant: invoice.merchant,
        invoice_nonce: invoice.nonce,
      },
    },
    {
      onReadyForServerApproval: async (paymentId) => {
        try {
          await postPaymentStep("/api/payments/approve", { paymentId });
          checkStatus.textContent = "Server menyetujui pembayaran Test Pi. Selesaikan di Pi Wallet Testnet.";
        } catch (error) {
          checkStatus.textContent = `Persetujuan server gagal: ${error.message}`;
        }
      },
      onReadyForServerCompletion: async (paymentId, txid) => {
        try {
          await postPaymentStep("/api/payments/complete", { paymentId, txid });
          checkStatus.textContent = `Pembayaran ${invoice.amount} Test Pi selesai di Testnet. Bukan Pi asli.`;
          addHistory(`Bayar ${invoice.amount} Test Pi ke ${invoice.merchant} selesai (Testnet)`);
          approvedInvoice = null;
        } catch (error) {
          checkStatus.textContent = `Penyelesaian server gagal: ${error.message}. Jangan membayar ulang.`;
          payButton.disabled = false;
        }
      },
      onCancel: () => {
        checkStatus.textContent = "Pembayaran Test Pi dibatalkan. Periksa invoice baru bila ingin mencoba lagi.";
        approvedInvoice = null;
      },
      onError: (error) => {
        checkStatus.textContent = `Pembayaran Test Pi gagal: ${error?.message || error}. Jangan membayar ulang sebelum memeriksa status.`;
        payButton.disabled = false;
      },
    },
  );
});


// ---- Navigasi bawah (tab switching) ----
function showTab(name) {
  document.querySelectorAll("[data-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.panel !== name;
  });
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === name);
    btn.setAttribute("aria-current", btn.dataset.tab === name ? "page" : "false");
  });
  window.scrollTo({ top: 0 });
}
document.querySelectorAll("[data-tab]").forEach((btn) => {
  btn.addEventListener("click", () => showTab(btn.dataset.tab));
});
document.querySelectorAll("[data-goto]").forEach((btn) => {
  btn.addEventListener("click", () => {
    showTab(btn.dataset.goto);
    if (btn.dataset.goto === "lainnya" && btn.dataset.lainnyaMode) showLainnyaMode(btn.dataset.lainnyaMode);
  });
});
function showLainnyaMode(mode) {
  for (const name of ["earn", "deposit", "nft", "riwayat"]) {
    document.querySelector(`#lainnya-${name}-panel`).hidden = name !== mode;
    const tab = document.querySelector(`#lainnya-tab-${name}`);
    tab.classList.toggle("active", name === mode);
    tab.setAttribute("aria-selected", String(name === mode));
  }
}
for (const name of ["earn", "deposit", "nft", "riwayat"]) {
  document.querySelector(`#lainnya-tab-${name}`)?.addEventListener("click", () => showLainnyaMode(name));
}
document.querySelectorAll("[data-nft-mint]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const item = { name: btn.dataset.nftMint, id: sim.nfts.length + 1 };
    sim.nfts.push(item);
    document.querySelector("#nft-status").textContent = `Mint testnet lokal berhasil: ${item.name} #${item.id}. Bukan NFT asli dan tidak bernilai.`;
    addHistory(`Mint NFT testnet lokal ${item.name} #${item.id} (bukan NFT asli)`);
  });
});
document.querySelector("#asset-search").addEventListener("input", () => {
  showTab("pasar");
  renderAssets();
});

async function loadRealPrices() {
  const status = document.querySelector("#price-status");
  try {
    const res = await fetch("/api/prices");
    const data = await res.json();
    for (const [key, v] of Object.entries(data.prices || {})) {
      if (ASSETS[key] && Number.isFinite(v.usd) && v.usd > 0) {
        ASSETS[key].price = v.usd;
        ASSETS[key].change24h = Number.isFinite(v.change24h) ? v.change24h : 0;
        ASSETS[key].volume24h = Number.isFinite(v.volume24h) ? v.volume24h : null;
      }
    }
    if (status) status.textContent = data.stale
      ? "Harga pasar terakhir yang diketahui (stale). Saldo testnet, bukan dana asli."
      : `Harga pasar nyata dari ${data.source || "Coinbase"}. Saldo testnet, bukan dana asli.`;
  } catch {
    if (status) status.textContent = "Harga pasar tidak dapat dimuat, memakai harga terakhir (stale). Saldo testnet.";
  }
  render();
  renderNotifications();
}

document.querySelector("#fut-long").addEventListener("click", () => openFutures("long"));
document.querySelector("#fut-short").addEventListener("click", () => openFutures("short"));
let scanStream = null;
async function startScan() {
  const status = document.querySelector("#scan-status");
  const video = document.querySelector("#scan-video");
  if (!navigator.mediaDevices?.getUserMedia) {
    status.textContent = "Kamera tidak tersedia di browser ini. Buka di browser HP yang mendukung kamera.";
    return;
  }
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    video.srcObject = scanStream;
    await video.play();
    status.textContent = "Kamera aktif. Gambar hanya tampil di perangkat ini, tidak diunggah.";
  } catch {
    status.textContent = "Izin kamera ditolak atau kamera tidak tersedia. Izinkan kamera di pengaturan browser lalu coba lagi.";
  }
}
function stopScan() {
  if (scanStream) scanStream.getTracks().forEach((tr) => tr.stop());
  scanStream = null;
  const video = document.querySelector("#scan-video");
  if (video) video.srcObject = null;
  document.querySelector("#scan-status").textContent = "Kamera ditutup.";
}
document.querySelector("#scan-open")?.addEventListener("click", () => { showTab("pindai"); startScan(); });
document.querySelector("#scan-start")?.addEventListener("click", startScan);
document.querySelector("#scan-stop")?.addEventListener("click", stopScan);

document.querySelectorAll("[data-dapp-merchant]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelector("#merchant").value = btn.dataset.dappMerchant;
    document.querySelector("#amount").value = btn.dataset.amount;
    showTab("pay");
    addHistory(`Buka DApp testnet ${btn.dataset.dappMerchant} (bukan integrasi asli)`);
  });
});

async function loadCandles() {
  const keys = ["usdc", "usdt", "btc", "eth", "zec", "bnb", "sol", "xrp"];
  let anyStale = false;
  await Promise.all(keys.map(async (key) => {
    try {
      const res = await fetch(`/api/candles?symbol=${ASSETS[key].symbol}`);
      const data = await res.json();
      const closes = (data.candles || []).map((c) => c.c).filter((n) => Number.isFinite(n) && n > 0);
      if (closes.length >= 2) { ASSETS[key].spark = closes; ASSETS[key].candles = data.candles; }
      if (data.stale) anyStale = true;
    } catch { anyStale = true; }
  }));
  const status = document.querySelector("#price-status");
  if (status && anyStale) status.textContent = "Grafik candle terakhir yang diketahui (stale). Saldo testnet, bukan dana asli.";
  render();
}
function showTradingMode(mode) {
  const futures = mode === "futures";
  document.querySelector("#trading-swap-panel").hidden = futures;
  document.querySelector("#trading-futures-panel").hidden = !futures;
  document.querySelector("#trading-tab-swap").classList.toggle("active", !futures);
  document.querySelector("#trading-tab-futures").classList.toggle("active", futures);
  document.querySelector("#trading-tab-swap").setAttribute("aria-selected", String(!futures));
  document.querySelector("#trading-tab-futures").setAttribute("aria-selected", String(futures));
}
document.querySelector("#trading-tab-swap")?.addEventListener("click", () => showTradingMode("swap"));
document.querySelector("#trading-tab-futures")?.addEventListener("click", () => showTradingMode("futures"));
document.querySelectorAll("[data-trading-mode]").forEach((btn) => {
  btn.addEventListener("click", () => showTradingMode(btn.dataset.tradingMode));
});

document.querySelectorAll("[data-cat]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("active", b === btn));
    const note = document.querySelector("#pasar-cat-note");
    const cat = btn.dataset.cat;
    if (cat === "perpetual") { showTab("trading"); showTradingMode("futures"); return; }
    if (cat === "kripto") { note.hidden = true; return; }
    note.hidden = false;
    note.textContent = cat === "saham"
      ? "Data saham (Dow/NASDAQ/S&P) belum tersedia dari sumber real gratis di sini, jadi tidak ditampilkan agar tidak memalsukan angka."
      : "Pasar prediksi belum tersedia di testnet ini.";
  });
});
document.querySelector("#owned-more")?.addEventListener("click", (e) => {
  ownedExpanded = !ownedExpanded;
  e.currentTarget.textContent = ownedExpanded ? "Lihat lebih sedikit" : "Lihat selengkapnya";
  renderOwned();
});
document.querySelector("#coin-detail-close")?.addEventListener("click", () => {
  document.querySelector("#coin-detail").hidden = true;
  coinDetailKey = null;
});
document.querySelector("#coin-network")?.addEventListener("change", updateCoinReceive);
document.querySelector("#coin-tab-receive")?.addEventListener("click", () => setCoinMode(false));
document.querySelector("#coin-tab-send")?.addEventListener("click", () => setCoinMode(true));
document.querySelector("#coin-send-run")?.addEventListener("click", () => {
  const status = document.querySelector("#coin-detail-status");
  if (!coinDetailKey) return;
  const asset = ASSETS[coinDetailKey];
  const nets = COIN_NETWORKS[coinDetailKey] || [];
  const net = nets[Number(document.querySelector("#coin-network").value) || 0] || nets[0];
  const dest = document.querySelector("#coin-send-address").value.trim();
  const amount = Number(document.querySelector("#coin-send-amount").value);
  if (dest.length < 8) { status.textContent = "Kirim testnet gagal: isi alamat tujuan testnet yang valid."; return; }
  if (!Number.isFinite(amount) || amount <= 0) { status.textContent = "Kirim testnet gagal: jumlah harus lebih dari 0."; return; }
  if (amount > (sim[coinDetailKey] || 0)) { status.textContent = `Kirim testnet gagal: saldo ${asset.symbol} testnet tidak cukup.`; return; }
  sim[coinDetailKey] -= amount;
  const msg = `Kirim testnet ${fmtAsset(amount)} ${asset.symbol} via ${net ? net.name : "testnet"} ke ${dest} (lokal, bukan dana asli)`;
  addHistory(msg);
  openCoinDetail(coinDetailKey);
  setCoinMode(true);
  document.querySelector("#coin-detail-status").textContent = `${msg}. Selesai lokal, tercatat di Riwayat.`;
});


render();
loadRealPrices();
loadCandles();
setInterval(() => { loadRealPrices(); loadCandles(); }, 60000);

// ---- Pengaturan testnet ----
const SET_KEY="agentpay-settings-v1";
const NODES=["Pi Testnet","Ethereum Sepolia","BNB Testnet","Solana Devnet","Bitcoin Testnet","XRP Testnet","Zcash Testnet"];
let settings; try{settings=JSON.parse(localStorage.getItem(SET_KEY))||{}}catch{settings={}}
settings.addresses=Array.isArray(settings.addresses)?settings.addresses:[];
function saveSettings(){localStorage.setItem(SET_KEY,JSON.stringify(settings))}
function renderSettings(){
  const list=document.querySelector("#addr-list"); if(!list)return;
  list.replaceChildren(...settings.addresses.map((a,i)=>{const li=document.createElement("li");li.textContent=`${a.name} · ${a.network} · ${a.address} `;const b=document.createElement("button");b.type="button";b.className="small-btn secondary";b.textContent="Hapus";b.addEventListener("click",()=>{settings.addresses.splice(i,1);saveSettings();renderSettings()});li.append(b);return li}));
  document.querySelector("#set-notif").checked=settings.notif!==false;
  document.querySelector("#set-lang").value=settings.lang||localStorage.getItem("agentpay-lang")||"id";
  document.querySelector("#set-currency").value=settings.currency||"USD";
  document.querySelector("#set-route").value=settings.route||"Pi Testnet";
  const nl=document.querySelector("#node-list");
  nl.replaceChildren(...NODES.map(n=>{const row=document.createElement("div");row.className="node-row";const t=document.createElement("span");t.textContent=`${n} · node testnet`;const st=document.createElement("span");st.className="node-state";st.textContent=settings.nodeStatus?.[n]||"Belum diuji";const b=document.createElement("button");b.type="button";b.className="small-btn secondary";b.textContent="Uji koneksi";b.addEventListener("click",()=>{st.textContent="Testing…";setTimeout(()=>{settings.nodeStatus=settings.nodeStatus||{};settings.nodeStatus[n]="Testing OK (contoh lokal)";saveSettings();st.textContent=settings.nodeStatus[n];document.querySelector("#node-status").textContent=`${n}: testing OK contoh lokal, bukan node asli.`},300)});row.append(t,st,b);return row}));
}
document.querySelector("#addr-add")?.addEventListener("click",()=>{
  const name=document.querySelector("#addr-name").value.trim(),address=document.querySelector("#addr-value").value.trim(),network=document.querySelector("#addr-network").value;
  const st=document.querySelector("#addr-status");
  if(!name||!address){st.textContent="Isi nama dan alamat testnet dulu.";return}
  settings.addresses.push({name,address,network});saveSettings();renderSettings();st.textContent="Tersimpan lokal di buku alamat testnet.";
});
document.querySelector("#set-notif")?.addEventListener("change",e=>{settings.notif=e.target.checked;saveSettings();renderNotifications()});
document.querySelector("#set-lang")?.addEventListener("change",e=>{settings.lang=e.target.value;saveSettings();localStorage.setItem("agentpay-lang",e.target.value);const sel=document.querySelector("#lang-select");if(sel){sel.value=e.target.value;sel.dispatchEvent(new Event("change"))}document.querySelector("#set-pref-status").textContent="Bahasa tersimpan lokal."});
document.querySelector("#set-currency")?.addEventListener("change",e=>{settings.currency=e.target.value;saveSettings();document.querySelector("#set-pref-status").textContent=`Mata uang tampilan: ${e.target.value} (preferensi lokal).`});
document.querySelector("#set-route")?.addEventListener("change",e=>{settings.route=e.target.value;saveSettings();document.querySelector("#node-status").textContent=`Rute jaringan pilihan: ${e.target.value} testnet.`});
renderSettings();
renderSocial();
renderNotifications();

// Data untuk Asisten AI pemandu lokal (assistant.js): harga yang sudah
// dimuat + navigasi menu. Tidak ada data yang dikirim keluar perangkat.
window.AgentPayData = { assets: ASSETS, getSim: () => sim, showTab, showTradingMode, showLainnyaMode };
