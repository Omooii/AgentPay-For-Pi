// Tes regresi layout mobile — overlap dari screenshot Tatang (7 Des 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../public/styles.css", import.meta.url), "utf8");

test("no top Asisten AI banner; entry lives in Lainnya plus small button", () => {
  assert.doesNotMatch(html, /assistant-cta/);
  assert.doesNotMatch(html, /id="assistant-open"/);
  const lainnya = html.indexOf('data-panel="lainnya"');
  const menu = html.indexOf('class="assistant-menu"');
  assert.ok(lainnya >= 0 && menu > lainnya, "assistant menu must be inside Lainnya panel");
  assert.equal((html.match(/data-assistant-open/g) || []).length, 2);
  assert.match(html, /id="assistant-fab"/);
});

test("small Asisten AI button sits right of balance area, clear of bottom nav", () => {
  const fab = [...css.matchAll(/\.assistant-fab \{ top: 36dvh; bottom: auto;[^}]*z-index: (\d+)/g)];
  assert.ok(fab.length >= 1, "fab must be positioned from top, not bottom");
  assert.match(css, /\.assistant-fab \{[^}]*width: 54px; height: 54px/);
});

test("bottom padding clears bottom nav", () => {
  const paddings = [...css.matchAll(/body \{ padding-bottom: calc\((\d+)px/g)].map((m) => Number(m[1]));
  assert.ok(paddings.length >= 1 && Math.max(...paddings) >= 160, paddings.join(","));
  assert.match(css, /env\(safe-area-inset-bottom\)/);
});

test("bottom nav always visible above content and Asisten AI button", () => {
  assert.match(html, /class="bottom-nav"/);
  for (const label of ["Beranda", "Pasar", "Trading", "Pay", "Dompet"]) assert.match(html, new RegExp(label));
  const nav = css.match(/\.bottom-nav \{ left: 0;[^}]*z-index: (\d+)/);
  const fab = css.match(/\.assistant-fab \{ top: 36dvh;[^}]*z-index: (\d+)/);
  assert.ok(nav && fab && Number(nav[1]) > Number(fab[1]), "nav z-index must exceed FAB");
  assert.match(css, /\.bottom-nav \{[^}]*visibility: visible/);
  assert.match(css, /\.bottom-nav \{[^}]*env\(safe-area-inset-bottom\)/);
});

test("no horizontal overflow cutting balance text on mobile", () => {
  assert.match(css, /overflow-x: hidden/);
  assert.match(css, /\.search-box \{ min-width: 0; \}/);
  assert.match(css, /\.balance-card \.warn/);
});
