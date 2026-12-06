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
const RATE = 10; // 1 Test Pi simulasi = 10 SIM, kurs contoh
const FEE = 0.003;
let sim = loadSim();

function loadSim() {
  try {
    const raw = JSON.parse(localStorage.getItem(SIM_KEY));
    if (raw && Number.isFinite(raw.testPi)) return raw;
  } catch { /* abaikan */ }
  return { testPi: 100, sim: 0, staked: 0, history: ["Saldo awal simulasi 100 Test Pi"] };
}
function saveSim() { localStorage.setItem(SIM_KEY, JSON.stringify(sim)); }
function fmt(n) { return n.toFixed(2); }
function render() {
  document.querySelector("#balance-testpi").textContent = fmt(sim.testPi);
  document.querySelector("#balance-sim").textContent = `${fmt(sim.sim)} SIM`;
  document.querySelector("#balance-staked").textContent = `${fmt(sim.staked)} Test Pi`;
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
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const gross = from === "testpi" ? amount * RATE : amount / RATE;
  return { amount, from, received: gross * (1 - FEE) };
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
    ? `Estimasi terima ${fmt(q.received)} ${q.from === "testpi" ? "SIM" : "Test Pi"} (simulasi, setelah biaya 0,3%).`
    : "Masukkan jumlah swap simulasi.";
  const s = stakeQuote();
  document.querySelector("#stake-quote").textContent = s
    ? `Estimasi ${fmt(s.points)} poin simulasi untuk ${s.days} hari. Poin tidak dijanjikan bisa ditukar Pi.`
    : "Masukkan jumlah stake simulasi.";
}
["#swap-amount", "#swap-from", "#stake-amount", "#stake-days"].forEach((sel) => {
  document.querySelector(sel).addEventListener("input", updateQuotes);
  document.querySelector(sel).addEventListener("change", updateQuotes);
});

document.querySelector("#swap-run").addEventListener("click", () => {
  const q = swapQuote();
  if (!q) return;
  if (q.from === "testpi") {
    if (q.amount > sim.testPi) { addHistory("Swap simulasi gagal: saldo Test Pi simulasi tidak cukup"); return; }
    sim.testPi -= q.amount; sim.sim += q.received;
    addHistory(`Swap simulasi ${fmt(q.amount)} Test Pi → ${fmt(q.received)} SIM`);
  } else {
    if (q.amount > sim.sim) { addHistory("Swap simulasi gagal: saldo SIM tidak cukup"); return; }
    sim.sim -= q.amount; sim.testPi += q.received;
    addHistory(`Swap simulasi ${fmt(q.amount)} SIM → ${fmt(q.received)} Test Pi`);
  }
});

document.querySelector("#stake-run").addEventListener("click", () => {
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
document.querySelector("#topup-sim").addEventListener("click", () => {
  sim.testPi += 10;
  addHistory("Top up simulasi +10 Test Pi (bukan dana asli)");
});
document.querySelector("#reset-sim").addEventListener("click", () => {
  sim = { testPi: 100, sim: 0, staked: 0, history: ["Simulasi direset ke 100 Test Pi"] };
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

render();
