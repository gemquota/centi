import test from "node:test";
import assert from "node:assert/strict";
import { createRpgEncounter, tickRpgEncounter, isRpgEncounterComplete } from "../rpg/encounters/director.js";

const zone = { id: "rootwild", name: "Rootwild", level: 1, hue: 112, foes: ["Mossback", "Root Stalker"] };

test("encounter spawns are deterministic with stable individual identities", () => {
  const a = createRpgEncounter(zone, { x: 100, y: 200 });
  const b = createRpgEncounter(zone, { x: 100, y: 200 });
  assert.deepEqual(a, b);
  assert.equal(a.length, 4);
  assert.equal(new Set(a.map(enemy => enemy.id)).size, 4);
  assert.ok(a.every(enemy => enemy.brain.mode === "patrol"));
});

test("patrol enemies ignore distant players and follow patrol waypoints", () => {
  const enemy = createRpgEncounter(zone, { x: 0, y: 0 })[0];
  const target = tickRpgEncounter(enemy.brain, enemy.x, enemy.y, { x: 900, y: 900 });
  assert.equal(target.mode, "patrol");
  assert.ok(Number.isFinite(target.x) && Number.isFinite(target.y));
});

test("enemies detect, pursue, and return after the player escapes their leash", () => {
  const enemy = createRpgEncounter(zone, { x: 0, y: 0 })[0];
  const alert = tickRpgEncounter(enemy.brain, enemy.x, enemy.y, { x: enemy.x + 100, y: enemy.y });
  assert.equal(alert.mode, "pursue");
  const retreat = tickRpgEncounter(enemy.brain, enemy.x, enemy.y, { x: enemy.x + 900, y: enemy.y });
  assert.equal(retreat.mode, "return");
  const home = tickRpgEncounter(enemy.brain, enemy.brain.homeX, enemy.brain.homeY, { x: enemy.x + 900, y: enemy.y });
  assert.equal(home.mode, "patrol");
});

test("taking damage provokes an enemy outside its normal detection radius", () => {
  const enemy = createRpgEncounter(zone, { x: 0, y: 0 })[0];
  const target = tickRpgEncounter(enemy.brain, enemy.x, enemy.y, { x: enemy.x + 600, y: enemy.y }, true);
  assert.equal(target.mode, "pursue");
});

test("encounter completion requires every stable enemy ID to be defeated", () => {
  const ids = createRpgEncounter(zone, { x: 0, y: 0 }).map(enemy => enemy.id);
  assert.equal(isRpgEncounterComplete(ids, ids.slice(0, -1)), false);
  assert.equal(isRpgEncounterComplete(ids, ids), true);
});
