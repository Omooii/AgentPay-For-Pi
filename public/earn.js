"use strict";
/* Earn stake testnet AgentPay Wallet. APY di bawah hanya CONTOH testnet
   untuk belajar, bukan janji hasil uang asli. */
(function () {
  var EARN_OPTIONS = [
    { asset: "usdt", symbol: "USDT", label: "USDT (testnet)", apy: 8 },
    { asset: "testPi", symbol: "Test Pi", label: "Pi / Test Pi (testnet)", apy: 12 },
    { asset: "btc", symbol: "BTC", label: "BTC (testnet)", apy: 3 },
    { asset: "eth", symbol: "ETH", label: "ETH (testnet)", apy: 5 },
    { asset: "sol", symbol: "SOL", label: "Solana / SOL (testnet)", apy: 7 },
  ];
  function optionFor(asset) {
    return EARN_OPTIONS.find(function (o) { return o.asset === asset; }) || null;
  }
  function formatApy(apy) {
    return Number(apy).toFixed(2).replace(".", ",") + "%";
  }
  function stakeQuote(asset, amount, days) {
    var option = optionFor(asset);
    amount = Number(amount); days = Number(days);
    if (!option || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(days) || days <= 0) return null;
    var reward = amount * (option.apy / 100) * (days / 365);
    return { asset: asset, symbol: option.symbol, label: option.label, apy: option.apy, amount: amount, days: days, reward: reward };
  }
  var api = { EARN_OPTIONS: EARN_OPTIONS, optionFor: optionFor, formatApy: formatApy, stakeQuote: stakeQuote };
  if (typeof window !== "undefined") window.AgentPayEarn = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
