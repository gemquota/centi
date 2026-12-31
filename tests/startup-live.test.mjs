import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Regression: game launched paused with Resume off-screen on phones
// (frozen arena, pedes reading as single orbs at mobile zoom).
for (const file of ["index.html", "fight.html", "rpg.html"]) {
  const src = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  test(`${file} starts live, pause reachable, segments legible`, () => {
    assert.match(src, /paused: false,/);
    assert.doesNotMatch(src, /CONFIG\.paused = true;/);
    const actions = src.indexOf('class="hud-actions"');
    const pause = src.indexOf('id="pause-btn"');
    const ecosystem = src.indexOf("Ecosystem Sim");
    assert.ok(pause > actions && pause < ecosystem, "pause must be first HUD action");
    assert.match(src, /id="pause-btn" title="Pause simulation">Pause</);
    assert.match(src, /width < 700 \? 0\.55 : 0\.34, maxZoom/);
    assert.match(src, /let lightness = i % 2 \? 34 : 50;/);
    // rAF requeued first so a frame throw cannot freeze the game
    assert.match(src, /function loop\(time\) \{\n    requestAnimationFrame\(loop\);/);
  });
}
test("3D init failure falls back to 2D loudly", () => {
  for (const file of ["index.html", "fight.html", "rpg.html"]) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.match(src, /try \{ initThreeJS\(\); \} catch/);
    assert.match(src, /3D unavailable on this device/);
  }
});
