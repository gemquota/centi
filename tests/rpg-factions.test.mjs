import test from "node:test";
import assert from "node:assert/strict";
import { canRpgEngage } from "../rpg/combat/factions.js";

const player = { isPlayer:true, rpgFaction:"centipede-kingdom" };
const royalGuard = { rpgFaction:"centipede-kingdom" };
const unmarkedCentipede = { species:"centipede" };
const hopper = { rpgFaction:"grasshopper-dominion" };
const rival = { rpgFaction:"rootwild-raiders" };

test("Crownfall protects kingdom centipedes and unmarked local creatures", () => {
  assert.equal(canRpgEngage(player, royalGuard, "crownfall"), false);
  assert.equal(canRpgEngage(player, unmarkedCentipede, "crownfall"), false);
  assert.equal(canRpgEngage(royalGuard, unmarkedCentipede, "crownfall"), false);
});

test("Crownfall permits combat only across the invader boundary", () => {
  assert.equal(canRpgEngage(player, hopper, "crownfall"), true);
  assert.equal(canRpgEngage(hopper, player, "crownfall"), true);
  assert.equal(canRpgEngage(hopper, {rpgFaction:"grasshopper-dominion"}, "crownfall"), false);
  assert.equal(canRpgEngage(player, rival, "crownfall"), false);
});

test("outside Crownfall, distinct factions can fight and matching factions stay allied", () => {
  assert.equal(canRpgEngage(player, rival, "rootwild"), true);
  assert.equal(canRpgEngage(player, royalGuard, "rootwild"), false);
  assert.equal(canRpgEngage({species:"centipede"}, {species:"centipede"}, "rootwild"), true);
});

test("protected field-guide NPCs are excluded from combat in every region", () => {
  const moss = {rpgFaction:"centipede-kingdom",rpgProtected:true};
  assert.equal(canRpgEngage(player, moss, "crownfall"), false);
  assert.equal(canRpgEngage(hopper, moss, "crownfall"), false);
  assert.equal(canRpgEngage(rival, moss, "rootwild"), false);
});

test("dead, missing and self targets are never engageable", () => {
  assert.equal(canRpgEngage(player, player, "rootwild"), false);
  assert.equal(canRpgEngage(player, {...hopper,dead:true}, "crownfall"), false);
  assert.equal(canRpgEngage(null, hopper, "crownfall"), false);
});
