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

import { oppositeZoneSide, findZoneExit, zoneEntryPoint, validateZoneGraph } from "../rpg/world/traversal.js";

test("starter zone routes form a reciprocal connected graph", () => {
  assert.deepEqual(validateZoneGraph(RPG_ZONES), []);
  assert.ok(RPG_ZONES.every(zone => zone.exits.length > 0));
});

test("zone gate helpers map exits to the opposite entry edge", () => {
  assert.equal(oppositeZoneSide("east"), "west");
  assert.deepEqual(zoneEntryPoint("west", 1000), {x:-720,y:0});
  assert.equal(findZoneExit(RPG_ZONES[0], "east").to, "glassfen");
});
