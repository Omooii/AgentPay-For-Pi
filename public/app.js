"use strict";

const authStatus = document.querySelector("#auth-status");
const checkStatus = document.querySelector("#check-status");

function onIncompletePaymentFound(payment) {
  checkStatus.textContent = `Pembayaran belum selesai ditemukan: ${payment.identifier}. Jangan membayar ulang.`;
}

if (window.Pi) {
  window.Pi.init({ version: "2.0", sandbox: true });
} else {
  authStatus.textContent = "Pi SDK tidak tersedia. Buka melalui Pi Sandbox.";
}

document.querySelector("#login").addEventListener("click", async () => {
  if (!window.Pi) return;
  authStatus.textContent = "Meminta persetujuan Pi…";
  try {
    const auth = await window.Pi.authenticate(["username"], onIncompletePaymentFound);
    const response = await fetch("/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ access_token: auth.accessToken }),
    });
    const result = await response.json();
    authStatus.textContent = result.authenticated
      ? `Login terverifikasi sebagai ${result.username || result.uid}.`
      : `Login gagal diverifikasi: ${result.reason}`;
  } catch (error) {
    authStatus.textContent = `Login dibatalkan atau gagal: ${error.message || error}`;
  }
});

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
  } catch {
    checkStatus.textContent = "Pemeriksaan gagal: server tidak dapat dihubungi.";
  }
});
