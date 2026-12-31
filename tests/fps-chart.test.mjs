import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const js = readFileSync(new URL("../fps-chart.js", import.meta.url), "utf8");

test("mini chart is 1.618:1 at an edge, 0-60 FPS over last minute", () => {
  assert.match(js, /width:97px;height:60px/); // 97/60 = 1.617
  assert.match(js, /position:fixed;right:8px;bottom:8px/);
  assert.match(js, /WINDOW_MS = 60000/);
  assert.match(js, /MAX_FPS = 60/);
});

test("tap expands full width, 3x high, with axis notches and values", () => {
  assert.match(js, /#fps-chart\.expanded\{[^}]*width:100vw;height:180px/); // 3x 60
  assert.match(js, /addEventListener\("click"/);
  assert.match(js, /v \+= 15/); // y notches 0/15/30/45/60
  assert.match(js, /s -= 15/); // x notches -60..now
  assert.match(js, /aria-expanded/);
});

test("all entrypoints load the chart", () => {
  for (const f of ["index.html", "fight.html", "rpg.html"]) {
    const html = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    assert.equal(html.split("fps-chart.js").length - 1, 1, f);
  }
});
