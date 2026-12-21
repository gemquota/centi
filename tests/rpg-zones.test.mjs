import test from "node:test";
import assert from "node:assert/strict";
import { RPG_ZONES, registerRpgZone } from "../rpg/zones/registry.js";

test("RPG zone registry exposes the starter regions", () => {
  assert.deepEqual(RPG_ZONES.map(zone => zone.id), ["rootwild", "glassfen", "ironhollow", "palegrave"]);
  assert.ok(RPG_ZONES.every(zone => Object.isFrozen(zone) && Object.isFrozen(zone.foes)));
});

test("RPG zone registry rejects duplicate and malformed zone ids", () => {
  assert.throws(() => registerRpgZone({id:"rootwild",name:"Duplicate",foes:["Foe"]}), /Duplicate RPG zone/);
  assert.throws(() => registerRpgZone({id:"Bad ID",name:"Invalid",foes:["Foe"]}), /kebab-case/);
});
