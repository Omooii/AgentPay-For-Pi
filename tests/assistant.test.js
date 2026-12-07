// Tes Asisten AI pemandu lokal — logika aturan murni, tanpa jaringan/API key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const code = readFileSync(new URL("../public/assistant.js", import.meta.url), "utf8");
const sandbox = { module: { exports: {} }, console };
vm.runInNewContext(code, sandbox);
const { answerQuestion, QUICK_QUESTIONS } = sandbox.module.exports;

const ctx = {
  assets: {
    testPi: { symbol: "Test Pi", price: 0.5, change24h: 2.4 },
    btc: { symbol: "BTC", price: 46675.7, change24h: 7.05 },
    eth: { symbol: "ETH", price: 1443.31, change24h: -1.2 },
    usdt: { symbol: "USDT", price: 0.999, change24h: 0.01 },
    usdc: { symbol: "USDC", price: 1, change24h: 0 },
  },
  sim: { testPi: 92, usdt: 50, usdc: 50, btc: 0.001, eth: 0.02, staked: 5 },
};

test("quick questions all get a real answer, not the fallback", () => {
  assert.ok(QUICK_QUESTIONS.length >= 6);
  for (const q of QUICK_QUESTIONS) {
    const a = answerQuestion(q, ctx);
    assert.ok(a.text.length > 40, q);
    assert.doesNotMatch(a.text, /belum paham/, q);
  }
});

test("price answers use loaded market data and keep testnet framing", () => {
  const btc = answerQuestion("Harga BTC sekarang berapa?", ctx);
  assert.match(btc.text, /BTC/);
  assert.match(btc.text, /46\.675|46675/);
  assert.match(btc.text, /testnet/);
  assert.equal(btc.action.tab, "pasar");

  const all = answerQuestion("Harga semua koin berapa?", ctx);
  assert.match(all.text, /BTC/);
  assert.match(all.text, /ETH/);

  const pi = answerQuestion("Harga Test Pi berapa?", ctx);
  assert.match(pi.text, /tidak punya harga pasar/);
  assert.match(pi.text, /jangan pernah kirim aset asli/i);
});

test("menu explanations navigate to the right panel/mode", () => {
  assert.equal(answerQuestion("Beranda itu apa?", ctx).action.tab, "beranda");
  assert.equal(answerQuestion("Pasar itu apa?", ctx).action.tab, "pasar");
  const swap = answerQuestion("Swap itu apa?", ctx);
  assert.deepEqual([swap.action.tab, swap.action.tradingMode], ["trading", "swap"]);
  const fut = answerQuestion("Futures dan leverage itu apa?", ctx);
  assert.deepEqual([fut.action.tab, fut.action.tradingMode], ["trading", "futures"]);
  assert.equal(answerQuestion("Cara bayar merchant bagaimana?", ctx).action.tab, "pay");
  assert.equal(answerQuestion("Dompet isinya apa?", ctx).action.tab, "dompet");
  assert.equal(answerQuestion("Earn itu apa?", ctx).action.lainnyaMode, "earn");
  assert.equal(answerQuestion("Deposit bagaimana?", ctx).action.lainnyaMode, "deposit");
  assert.equal(answerQuestion("NFT itu apa?", ctx).action.lainnyaMode, "nft");
});

test("login, safety, and honesty answers", () => {
  assert.match(answerQuestion("Cara login Pi bagaimana?", ctx).text, /Pi Browser/);
  assert.match(answerQuestion("Ini uang asli atau testnet?", ctx).text, /bukan uang asli/);
  assert.match(answerQuestion("Boleh saya kirim seed phrase?", ctx).text, /Jangan pernah bagikan/);
  const who = answerQuestion("Kamu AI apa?", ctx);
  assert.match(who.text, /pemandu lokal/);
  assert.match(who.text, /bukan AI eksternal/);
  assert.match(answerQuestion("Poin bisa ditukar Pi?", ctx).text, /tidak dijanjikan/);
});

test("balance answer reads local sim state as testnet", () => {
  const a = answerQuestion("Saldo saya berapa?", ctx);
  assert.match(a.text, /92 Test Pi/);
  assert.match(a.text, /bukan uang asli/);
  assert.equal(a.action.tab, "dompet");
});

test("unknown question falls back honestly; empty input is handled", () => {
  assert.match(answerQuestion("cuaca besok bagaimana", ctx).text, /belum paham/);
  assert.match(answerQuestion("", ctx).text, /Tulis pertanyaanmu/);
  assert.match(answerQuestion(null, null).text, /Tulis pertanyaanmu/);
});
