import test from "node:test";
import assert from "node:assert/strict";
import { resolvePlantContests } from "../organisms/plant_competition.js";
import { updateReproduction } from "../organisms/reproduction.js";

test("mutually aggressive rivals escalate a contested feeding node into resource combat", () => {
  const make = id => ({
    id, x: 50 + id, y: 50, vx: 0, vy: 0, radius: 3, energy: 1,
    health: 1, dead: false, activity: "feeding", activityTarget: -1, activityNodeTarget: 7,
    traits: { aggression: 0.8, attack: 1.1, defense: 1, size: 1 }
  });
  const a = make(1), b = make(2);
  const plants = [{ id: 1, nodes: [{ id: 7 }] }];
  const result = resolvePlantContests([a, b], plants, 1, 20);
  assert.equal(result.conflicts, 1);
  assert.equal(a.combatIntent?.motive, "resource");
  assert.equal(b.combatIntent?.motive, "resource");
});

test("same-sex rivals can initiate mating conflict around an active courtship", () => {
  const make = (id, sex, x, matePartner = null) => ({
    id, sex, x, y: 100, vx: 0, vy: 0, age: 2000, energy: 1.3, health: 1,
    dead: false, matePartner, traits: {
      maturity: 1, aggression: 0.8, attack: 1.1, defense: 1,
      sexDrive: 1, fertility: 1, courtship: 1, flee: 1
    }
  });
  const female = make(1, "female", 100, 2);
  const male = make(2, "male", 110, 1);
  const rival = make(3, "female", 95);
  const world = { agents: [female, male, rival], width: 300, height: 300, nextId: 4 };
  updateReproduction(world, 1, { random: () => 0.5 });
  assert.equal(rival.combatIntent?.motive, "mating");
  assert.equal(rival.combatIntent?.targetId, female.id);
  assert.equal(female.combatIntent?.motive, "mating");
});
