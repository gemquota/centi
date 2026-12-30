import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONTROL_REGISTRY, CONTROL_BY_ID, hintHtml, guideHtml } from "../controls/registry.js";

const REQUIRED = ["id", "name", "description", "keyboard", "touch",
  "preconditions", "expected", "evidence", "verification", "failure",
  "unknown", "status"];
const ENTRYPOINTS = ["index.html", "fight.html", "rpg.html"];
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("registry entries are complete with unique stable ids", () => {
  const ids = CONTROL_REGISTRY.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, "duplicate action id");
  for (const c of CONTROL_REGISTRY) {
    for (const field of REQUIRED) {
      assert.ok(field in c, `${c.id} missing ${field}`);
      if (typeof c[field] === "string") assert.ok(c[field].length > 0, `${c.id}.${field} empty`);
    }
    assert.ok(Array.isArray(c.keyboard), `${c.id}.keyboard not array`);
  }
});

test("no unexplained duplicate keyboard bindings", () => {
  const seen = new Map();
  for (const c of CONTROL_REGISTRY) {
    for (const code of c.keyboard) {
      assert.ok(!seen.has(code),
        `${code} bound by both ${seen.get(code)} and ${c.id} without a shared precondition`);
      seen.set(code, c.id);
    }
  }
  // Space/KeyR sharing with respawn is conditional (player.dead) and
  // documented, not a second unconditional binding.
  assert.match(CONTROL_BY_ID.get("strike").sharedKeyboard.Space, /dead/);
  assert.match(CONTROL_BY_ID.get("vault").sharedKeyboard.KeyR, /dead/);
});

test("runtime truth for formerly conflicting keys", () => {
  assert.deepEqual(CONTROL_BY_ID.get("guard").keyboard, ["KeyQ", "KeyE"]);
  assert.deepEqual(CONTROL_BY_ID.get("burrow").keyboard, ["KeyC"]);
  assert.deepEqual(CONTROL_BY_ID.get("vault").keyboard, ["KeyR"]);
  assert.equal(CONTROL_BY_ID.get("coil").status, "unknown-unsupported");
  assert.deepEqual(CONTROL_BY_ID.get("coil").keyboard, []);
  for (const c of CONTROL_REGISTRY) {
    assert.ok(!c.keyboard.includes("KeyB"), "KeyB must not be advertised");
  }
});

test("hint and guide render from the registry", () => {
  const hint = hintHtml();
  for (const c of CONTROL_REGISTRY.filter((x) => x.hint)) {
    assert.ok(hint.includes(`<kbd>${c.hint[0]}</kbd>`), `hint missing ${c.id}`);
  }
  const guide = guideHtml();
  for (const c of CONTROL_REGISTRY) assert.ok(guide.includes(c.name), `guide missing ${c.id}`);
  assert.match(guide, /unknown-unsupported/, "unsupported coil is labelled, not hidden");
});

test("all entrypoints consume the registry and carry no stale claims", () => {
  const stale = [
    "Tail Cerci Pincer Hook (Q)",
    "Subterranean Burrow &amp; Ambush (B)",
    "Armored Phalanx Coiling (C / RMB)",
    "Earthshaker Ground Stomp (E)",
    "Metachronal Hyper-Sprint (Shift)",
    "<kbd>R</kbd> Vault / Hold Burrow",
  ];
  for (const f of ENTRYPOINTS) {
    const html = read(f);
    assert.match(html, /from '\.\/controls\/registry\.js'/, `${f} imports registry`);
    assert.match(html, /applyControlRegistry\(\)/, `${f} applies registry`);
    assert.match(html, /id="controls-hint"/, `${f} hint container`);
    assert.match(html, /id="control-registry-guide"/, `${f} guide container`);
    for (const s of stale) assert.ok(!html.includes(s), `${f} still claims: ${s}`);
  }
});
