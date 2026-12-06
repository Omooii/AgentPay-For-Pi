"use strict";

const authStatus = document.querySelector("#auth-status");
const checkStatus = document.querySelector("#check-status");
const loginButton = document.querySelector("#login");

// Pi docs: sandbox:true only inside the Pi Sandbox (development URL).
// On the deployed frontend_url in Pi Browser it must be off, otherwise
// authenticate waits forever for a sandbox that is not there.
const inSandbox =
  location.hostname === "localhost" ||
  location.hostname === "127.0.0.1" ||
  location.hostname.endsWith(".minepi.com");

function onIncompletePaymentFound(payment) {
  checkStatus.textContent = `Pembayaran belum selesai ditemukan: ${payment.identifier}. Jangan membayar ulang.`;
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
    if (result.authenticated) addHistory(`Login Pi terverifikasi (${result.username || result.uid})`);
  } catch (error) {
    authStatus.textContent = `Login dibatalkan atau gagal: ${error.message || error}`;
  } finally {
    loginButton.disabled = false;
  }
});

// ---- Simulasi wallet lokal (bukan dana asli) ----
const SIM_KEY = "agentpay-sim-v1";
const FEE = 0.003;
// Harga contoh simulasi dalam USD simulasi — bukan harga pasar.
const ASSETS = {
  testPi: { name: "Test Pi", symbol: "Test Pi", icon: "π", price: 0.5, change24h: 2.4, spark: [0.47,0.48,0.475,0.49,0.485,0.5], initial: 100 },
  usdt: { name: "USDT (simulasi)", symbol: "USDT", icon: "₮", price: 1, change24h: 0.0, spark: [1,1,0.999,1.001,1,1], initial: 50 },
  btc: { name: "Bitcoin BTC (simulasi)", symbol: "BTC", icon: "₿", price: 90000, change24h: -1.8, spark: [92500,91800,92100,90500,89800,90000], initial: 0.001 },
  eth: { name: "Ethereum ETH (simulasi)", symbol: "ETH", icon: "Ξ", price: 3000, change24h: 3.1, spark: [2880,2920,2905,2960,2985,3000], initial: 0.02 },
  zec: { name: "Zcash ZEC (simulasi)", symbol: "ZEC", icon: "Z", price: 420, change24h: 4.2, spark: [398,405,402,412,416,420], initial: 0 },
  bnb: { name: "BNB (simulasi)", symbol: "BNB", icon: "B", price: 850, change24h: -2.1, spark: [875,868,872,858,852,850], initial: 0 },
  sol: { name: "Solana SOL (simulasi)", symbol: "SOL", icon: "◎", price: 180, change24h: 1.7, spark: [174,176,175,178,179,180], initial: 0 },
  xrp: { name: "XRP (simulasi)", symbol: "XRP", icon: "X", price: 2.2, change24h: -0.9, spark: [2.26,2.24,2.25,2.22,2.21,2.2], initial: 0 },
  sim: { name: "SIM (token simulasi)", symbol: "SIM", icon: "S", price: 0.05, change24h: 5.6, spark: [0.045,0.047,0.046,0.049,0.048,0.05], initial: 0 },
};
// Kurs contoh simulasi: 1 Test Pi = nominal mata uang berikut. Bukan kurs pasar.
const BUY_RATES = { IDR: 8000, USD: 0.5, CNY: 3.6, JPY: 75 };
let sim = loadSim();

function defaultSim() {
  return {
    testPi: 100, usdt: 50, btc: 0.001, eth: 0.02, zec: 0, bnb: 0, sol: 0, xrp: 0, sim: 0, staked: 0,
    favorites: [], orders: [], history: ["Saldo awal simulasi 100 Test Pi"],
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
      if (Array.isArray(raw.history)) base.history = raw.history.filter((x) => typeof x === "string");
      if (Array.isArray(raw.favorites)) base.favorites = raw.favorites.filter((x) => x in ASSETS);
      if (Array.isArray(raw.orders)) base.orders = raw.orders.filter((o) => o && o.asset in ASSETS && Number.isFinite(o.amount) && Number.isFinite(o.limit));
      return base;
    }
  } catch { /* abaikan */ }
  return defaultSim();
}
function saveSim() { localStorage.setItem(SIM_KEY, JSON.stringify(sim)); }
function fmt(n) { return n.toFixed(2); }
function fmtAsset(n) { return n >= 1 ? n.toFixed(2) : n.toFixed(6).replace(/0+$/, "").replace(/\.$/, ".0"); }
function drawSpark(canvas, data, up) {
  const ctx = canvas.getContext("2d");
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
function renderAssets() {
  const onlyFav = document.querySelector("#watchlist-only").checked;
  const query = (document.querySelector("#asset-search").value || "").trim().toLowerCase();
  const entries = Object.entries(ASSETS).filter(([key, asset]) =>
    (!onlyFav || sim.favorites.includes(key)) &&
    (!query || asset.name.toLowerCase().includes(query) || asset.symbol.toLowerCase().includes(query)));
  const list = document.querySelector("#asset-list");
  if (!entries.length) {
    const p = document.createElement("p");
    p.textContent = "Watchlist simulasi kosong. Tekan bintang pada aset untuk menambah favorit.";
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
    price.textContent = `Harga contoh simulasi $${asset.price.toLocaleString("id-ID")} · 24 jam simulasi ${sign}${asset.change24h.toFixed(1)}% · bukan harga pasar`;
    price.className = asset.change24h >= 0 ? "up" : "down";
    main.append(title, price);
    const spark = document.createElement("canvas");
    spark.width = 72; spark.height = 24; spark.className = "sparkline";
    spark.setAttribute("aria-label", `Grafik harga simulasi ${asset.symbol}`);
    drawSpark(spark, asset.spark, asset.change24h >= 0);
    const balance = document.createElement("strong");
    balance.className = "asset-balance";
    balance.textContent = `${fmtAsset(sim[key])} ${asset.symbol}`;
    const fav = document.createElement("button");
    fav.type = "button"; fav.className = "fav-btn";
    const active = sim.favorites.includes(key);
    fav.textContent = active ? "★" : "☆";
    fav.setAttribute("aria-label", `${active ? "Hapus" : "Tambah"} ${asset.symbol} ${active ? "dari" : "ke"} watchlist simulasi`);
    fav.addEventListener("click", () => {
      sim.favorites = active ? sim.favorites.filter((x) => x !== key) : [...sim.favorites, key];
      addHistory(`${active ? "Hapus" : "Tambah"} ${asset.symbol} ${active ? "dari" : "ke"} watchlist simulasi`);
    });
    row.append(icon, main, spark, balance, fav);
    return row;
  }));
}
function renderOrders() {
  const list = document.querySelector("#open-orders");
  if (!sim.orders.length) {
    const li = document.createElement("li");
    li.textContent = "Tidak ada order limit simulasi terbuka.";
    list.replaceChildren(li);
  } else {
    list.replaceChildren(...sim.orders.map((order, index) => {
      const li = document.createElement("li");
      li.textContent = `${order.side === "buy" ? "Beli" : "Jual"} ${fmtAsset(order.amount)} ${ASSETS[order.asset].symbol} @ $${order.limit.toLocaleString("id-ID")} simulasi `;
      const cancel = document.createElement("button");
      cancel.type = "button"; cancel.className = "secondary small-btn"; cancel.textContent = "Batalkan";
      cancel.addEventListener("click", () => {
        sim.orders.splice(index, 1);
        addHistory(`Batalkan order limit simulasi ${ASSETS[order.asset].symbol}`);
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
function render() {
  document.querySelector("#balance-testpi").textContent = fmt(sim.testPi);
  document.querySelector("#balance-sim").textContent = `${fmt(sim.sim)} SIM`;
  document.querySelector("#balance-staked").textContent = `${fmt(sim.staked)} Test Pi`;
  const totalUsd = Object.entries(ASSETS).reduce((sum, [key, asset]) => sum + sim[key] * asset.price, 0)
    + sim.staked * ASSETS.testPi.price;
  document.querySelector("#balance-total").textContent = totalUsd.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const chart = document.querySelector("#price-chart");
  if (chart) drawSpark(chart, ASSETS.btc.spark, ASSETS.btc.change24h >= 0);
  document.querySelector("#market-summary").replaceChildren(...["usdt", "btc", "eth", "zec", "bnb", "sol", "xrp"].map((key) => {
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
    price.textContent = `$${asset.price.toLocaleString("id-ID")} ${sign}${asset.change24h.toFixed(1)}% simulasi`;
    price.className = asset.change24h >= 0 ? "up" : "down";
    main.append(title, price);
    const spark = document.createElement("canvas");
    spark.width = 96; spark.height = 32; spark.className = "sparkline price-chart-mini";
    spark.setAttribute("aria-label", `Grafik harga simulasi ${asset.symbol}`);
    drawSpark(spark, asset.spark, asset.change24h >= 0);
    row.append(icon, main, spark);
    return row;
  }));
  renderAssets();
  renderOrders();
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
  const amount = Number(document.querySelector("#stake-amount").value);
  const days = Number(document.querySelector("#stake-days").value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const perDay = days === 7 ? 1 : days === 30 ? 1.5 : 2;
  return { amount, days, points: amount * days * perDay };
}
function updateQuotes() {
  const q = swapQuote();
  document.querySelector("#swap-quote").textContent = q
    ? `Estimasi terima ${fmtAsset(q.received)} ${ASSETS[q.to].symbol} simulasi (setelah biaya 0,3%).`
    : "Pilih dua aset simulasi berbeda dan masukkan jumlah.";
  const b = buyQuote();
  document.querySelector("#buy-currency-label").textContent = document.querySelector("#buy-currency").value;
  document.querySelector("#buy-quote").textContent = b
    ? `Kurs contoh simulasi 1 Test Pi = ${BUY_RATES[b.currency].toLocaleString("id-ID")} ${b.currency}. Estimasi terima ${fmt(b.received)} Test Pi simulasi via ${b.method}. Bukan pembayaran asli.`
    : "Masukkan nominal beli simulasi.";
  const t = tradeQuote();
  document.querySelector("#trade-limit").disabled = document.querySelector("#trade-type").value !== "limit";
  document.querySelector("#trade-quote").textContent = t
    ? `${t.side === "buy" ? "Beli" : "Jual"} ${fmtAsset(t.amount)} ${ASSETS[t.asset].symbol} simulasi, nilai sekitar ${fmt(t.testPiValue)} Test Pi simulasi${t.type === "limit" ? ` pada harga limit $${t.limit.toLocaleString("id-ID")}` : " pada harga contoh simulasi"}. Bukan pasar asli.`
    : "Masukkan jumlah order simulasi.";
  const s = stakeQuote();
  document.querySelector("#stake-quote").textContent = s
    ? `Estimasi ${fmt(s.points)} poin simulasi untuk ${s.days} hari. Poin tidak dijanjikan bisa ditukar Pi.`
    : "Masukkan jumlah stake simulasi.";
}
["#swap-amount", "#swap-from", "#swap-to", "#buy-amount", "#buy-currency", "#buy-method", "#trade-asset", "#trade-side", "#trade-type", "#trade-amount", "#trade-limit", "#stake-amount", "#stake-days"].forEach((sel) => {
  document.querySelector(sel).addEventListener("input", updateQuotes);
  document.querySelector(sel).addEventListener("change", updateQuotes);
});

document.querySelector("#swap-run").addEventListener("click", () => {
  const q = swapQuote();
  if (!q) return;
  if (q.amount > sim[q.from]) {
    addHistory(`Swap simulasi gagal: saldo ${ASSETS[q.from].symbol} simulasi tidak cukup`);
    return;
  }
  sim[q.from] -= q.amount;
  sim[q.to] += q.received;
  addHistory(`Swap simulasi ${fmtAsset(q.amount)} ${ASSETS[q.from].symbol} → ${fmtAsset(q.received)} ${ASSETS[q.to].symbol}`);
});
document.querySelector("#buy-run").addEventListener("click", () => {
  const b = buyQuote();
  if (!b) return;
  sim.testPi += b.received;
  addHistory(`Beli simulasi ${fmt(b.received)} Test Pi dengan ${b.amount.toLocaleString("id-ID")} ${b.currency} via ${b.method} (bukan pembayaran asli)`);
});


document.querySelector("#watchlist-only").addEventListener("change", render);
document.querySelector("#trade-run").addEventListener("click", () => {
  const t = tradeQuote();
  if (!t) return;
  const crosses = t.type === "market" ||
    (t.side === "buy" ? t.limit >= ASSETS[t.asset].price : t.limit <= ASSETS[t.asset].price);
  if (!crosses) {
    sim.orders.push({ asset: t.asset, side: t.side, amount: t.amount, limit: t.limit });
    addHistory(`Order limit simulasi terbuka: ${t.side === "buy" ? "beli" : "jual"} ${fmtAsset(t.amount)} ${ASSETS[t.asset].symbol} @ $${t.limit.toLocaleString("id-ID")}`);
    return;
  }
  if (t.side === "buy") {
    if (t.testPiValue > sim.testPi) { addHistory("Order beli simulasi gagal: saldo Test Pi simulasi tidak cukup"); return; }
    sim.testPi -= t.testPiValue; sim[t.asset] += t.amount;
  } else {
    if (t.amount > sim[t.asset]) { addHistory(`Order jual simulasi gagal: saldo ${ASSETS[t.asset].symbol} simulasi tidak cukup`); return; }
    sim[t.asset] -= t.amount; sim.testPi += t.testPiValue * (1 - FEE);
  }
  addHistory(`Order ${t.type} simulasi tereksekusi: ${t.side === "buy" ? "beli" : "jual"} ${fmtAsset(t.amount)} ${ASSETS[t.asset].symbol} sekitar ${fmt(t.testPiValue)} Test Pi simulasi`);
});
function depositWithdraw(isDeposit) {
  const asset = document.querySelector("#dw-asset").value;
  const amount = Number(document.querySelector("#dw-amount").value);
  const status = document.querySelector("#dw-status");
  if (!Number.isFinite(amount) || amount <= 0) { status.textContent = "Masukkan jumlah simulasi yang valid."; return; }
  if (!isDeposit && amount > sim[asset]) { status.textContent = `Withdraw simulasi gagal: saldo ${ASSETS[asset].symbol} simulasi tidak cukup.`; return; }
  sim[asset] += isDeposit ? amount : -amount;
  status.textContent = `${isDeposit ? "Deposit" : "Withdraw"} simulasi ${fmtAsset(amount)} ${ASSETS[asset].symbol} selesai lokal. Bukan dana asli.`;
  addHistory(`${isDeposit ? "Deposit" : "Withdraw"} simulasi ${fmtAsset(amount)} ${ASSETS[asset].symbol} (lokal, bukan dana asli)`);
}
document.querySelector("#deposit-run").addEventListener("click", () => depositWithdraw(true));
document.querySelector("#withdraw-run").addEventListener("click", () => depositWithdraw(false));

document.querySelector("#stake-run").addEventListener("click", () => {
  const t = tradeQuote();
  document.querySelector("#trade-limit").disabled = document.querySelector("#trade-type").value !== "limit";
  document.querySelector("#trade-quote").textContent = t
    ? `${t.side === "buy" ? "Beli" : "Jual"} ${fmtAsset(t.amount)} ${ASSETS[t.asset].symbol} simulasi, nilai sekitar ${fmt(t.testPiValue)} Test Pi simulasi${t.type === "limit" ? ` pada harga limit $${t.limit.toLocaleString("id-ID")}` : " pada harga contoh simulasi"}. Bukan pasar asli.`
    : "Masukkan jumlah order simulasi.";
  const s = stakeQuote();
  if (!s) return;
  if (s.amount > sim.testPi) { addHistory("Stake simulasi gagal: saldo Test Pi simulasi tidak cukup"); return; }
  sim.testPi -= s.amount; sim.staked += s.amount;
  addHistory(`Stake simulasi ${fmt(s.amount)} Test Pi selama ${s.days} hari (estimasi ${fmt(s.points)} poin simulasi)`);
});
document.querySelector("#stake-release").addEventListener("click", () => {
  if (sim.staked <= 0) return;
  addHistory(`Lepas stake simulasi ${fmt(sim.staked)} Test Pi kembali ke saldo simulasi`);
  sim.testPi += sim.staked; sim.staked = 0; saveSim(); render();
});
document.querySelector("#reset-sim").addEventListener("click", () => {
  sim = defaultSim();
  sim.history = ["Simulasi direset ke saldo awal"];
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
  const payload = {
    merchant: document.querySelector("#merchant").value,
    amount: document.querySelector("#amount").value,
    limit: document.querySelector("#limit").value,
    expires_at: Math.floor(Date.now() / 1000) + 300,
    nonce: crypto.randomUUID(),
  };
  try {
    const response = await fetch("/api/invoice/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    checkStatus.textContent = result.reason || "Pemeriksaan gagal.";
    addHistory(`Periksa invoice ${payload.merchant} ${payload.amount} Test Pi: ${result.reason || "gagal"}`);
  } catch {
    checkStatus.textContent = "Pemeriksaan gagal: server tidak dapat dihubungi.";
  }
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
  btn.addEventListener("click", () => showTab(btn.dataset.goto));
});
document.querySelector("#asset-search").addEventListener("input", () => {
  showTab("pasar");
  renderAssets();
});

render();
