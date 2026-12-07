// Tes Earn stake testnet: pilihan koin, APY contoh, dan kutipan reward.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const code = readFileSync(new URL("../public/earn.js", import.meta.url), "utf8");
const sandbox = { module: { exports: {} }, console };
vm.runInNewContext(code, sandbox);
const { EARN_OPTIONS, formatApy, stakeQuote } = sandbox.module.exports;

test("earn options cover USDT, Test Pi, BTC, ETH, SOL with example APY", () => {
  assert.equal(
    JSON.stringify(EARN_OPTIONS.map((o) => [o.asset, o.apy])),
    JSON.stringify([["usdt", 8], ["testPi", 12], ["btc", 3], ["eth", 5], ["sol", 7]]),
  );
  assert.equal(formatApy(8), "8,00%");
  assert.equal(formatApy(12), "12,00%");
});

test("stake quote reward uses APY and duration", () => {
  const q = stakeQuote("usdt", 100, 365);
  assert.equal(q.apy, 8);
  assert.equal(q.reward, 8);
  const sol = stakeQuote("sol", 1, 30);
  assert.equal(sol.symbol, "SOL");
  assert.ok(Math.abs(sol.reward - 0.07 * 30 / 365) < 1e-12);
  assert.equal(stakeQuote("doge", 1, 30), null);
  assert.equal(stakeQuote("btc", 0, 30), null);
});

test("UI shows APY on options, result, and history honestly", () => {
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  for (const text of ["APY contoh testnet 8,00%", "APY contoh testnet 12,00%", "APY contoh testnet 3,00%", "APY contoh testnet 5,00%", "APY contoh testnet 7,00%"]) {
    assert.match(html, new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  assert.match(html, /bukan janji hasil uang asli/);
  assert.match(app, /Stake berhasil:.*APY contoh testnet/);
  assert.match(app, /addHistory\(`Stake berhasil.*APY contoh testnet/);
});
