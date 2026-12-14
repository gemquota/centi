import test from "node:test";
import assert from "node:assert/strict";
import {
  COMBAT_MOTIVES, requestCombatIntent, getCombatIntent,
  clearCombatIntent, canEngageCombat
} from "../organisms/combat.js";

const organism = (id, overrides = {}) => ({ id, dead: false, attackCooldown: 0, traits: { carnivory: 0, aggression: 0.2 }, ...overrides });

test("combat motives distinguish predation from non-predatory conflict", () => {
  assert.deepEqual(COMBAT_MOTIVES, ["predation", "resource", "mating", "defense"]);
});

test("non-carnivores can receive explicit resource, mating and defence intents", () => {
  const a = organism(1), b = organism(2);
  for (const motive of ["resource", "mating", "defense"]) {
    assert.equal(requestCombatIntent(a, b, motive, 10), true);
    const intent = getCombatIntent(a, b, 10);
    assert.equal(canEngageCombat(a, b, intent, 10), true);
  }
});

test("predation intent still requires carnivory", () => {
  const a = organism(1), b = organism(2);
  requestCombatIntent(a, b, "predation", 10);
  assert.equal(canEngageCombat(a, b, getCombatIntent(a, b, 10), 10), false);
  a.traits.carnivory = 0.4;
  assert.equal(canEngageCombat(a, b, getCombatIntent(a, b, 10), 10), true);
});

test("intents are target-bound, expire deterministically and can be cleared", () => {
  const a = organism(1), b = organism(2), other = organism(3);
  requestCombatIntent(a, b, "resource", 10, 5);
  assert.equal(getCombatIntent(a, other, 12), null);
  assert.equal(canEngageCombat(a, b, getCombatIntent(a, b, 16), 16), false);
  requestCombatIntent(a, b, "mating", 20);
  assert.equal(clearCombatIntent(a, other.id), false);
  assert.equal(clearCombatIntent(a, b.id), true);
  assert.equal(getCombatIntent(a, b, 20), null);
});

test("dead participants, cooldowns and unsupported motives cannot engage", () => {
  const a = organism(1), b = organism(2);
  assert.equal(requestCombatIntent(a, b, "territory", 0), false);
  requestCombatIntent(a, b, "resource", 0);
  a.attackCooldown = 2;
  assert.equal(canEngageCombat(a, b, getCombatIntent(a, b, 0), 0), false);
  a.attackCooldown = 0;
  b.dead = true;
  assert.equal(canEngageCombat(a, b, getCombatIntent(a, b, 0), 0), false);
});

test("a non-carnivore can physically strike a rival under an explicit resource intent", async () => {
  const { updateCombat } = await import("../organisms/predation.js");
  const attacker = organism(1, {
    x: 50, y: 50, vx: 1, vy: 0, radius: 4, mass: 1, energy: 1,
    traits: { carnivory: 0, aggression: 0.2, attack: 2, damage: 0.8, defense: 1, attackSpeed: 1, tracking: 1, flee: 0.1 }
  });
  const defender = organism(2, {
    x: 55, y: 50, vx: -1, vy: 0, radius: 4, mass: 1, energy: 1,
    traits: { carnivory: 0, aggression: 0.2, attack: 1, damage: 0.3, defense: 0.5, attackSpeed: 1, tracking: 1, flee: 0.1 }
  });
  requestCombatIntent(attacker, defender, "resource", 1, 30);
  const world = { agents: [attacker, defender], width: 100, height: 100, tick: 1, deaths: 0 };
  updateCombat(world, 1, { random: () => 0.99 });
  assert.ok(defender.health < 1, "the target should receive physical damage");
  assert.equal(defender.lastAttacker, attacker.id);
  assert.equal(world.combatEvents.at(-1).motive, "resource");
  assert.equal(attacker.traits.carnivory, 0);
});
