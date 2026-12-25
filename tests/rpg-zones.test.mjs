import test from "node:test";
import assert from "node:assert/strict";
import { RPG_ZONES, registerRpgZone } from "../rpg/zones/registry.js";

test("RPG zone registry exposes the starter regions", () => {
  assert.deepEqual(RPG_ZONES.map(zone => zone.id), ["crownfall", "palaceward", "rootwild", "glassfen", "ironhollow", "palegrave"]);
  assert.equal(RPG_ZONES[0].tag, "Occupied royal seat");
  assert.equal(RPG_ZONES[1].name, "The Outer Ward");
  assert.match(RPG_ZONES[1].desc, /between the palace inner and outer walls/);
  assert.match(RPG_ZONES[0].desc, /Grasshopper Dominion/);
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
  assert.equal(findZoneExit(RPG_ZONES.find(zone => zone.id === "rootwild"), "east").to, "glassfen");
  assert.equal(findZoneExit(RPG_ZONES[0], "south").to, "rootwild");
});

import { readFileSync } from "node:fs";
import vm from "node:vm";

test("RPG entry point inline module parses", () => {
  const html = readFileSync(new URL("../rpg.html", import.meta.url), "utf8");
  const match = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  assert.ok(match, "rpg.html must contain its module script");
  const source = match[1].replace(/^\s*import\s+.*?;\s*$/gm, "");
  assert.doesNotThrow(() => new vm.Script(source, {filename:"rpg.html"}));
});
