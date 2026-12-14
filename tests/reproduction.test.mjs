import test from "node:test";
import assert from "node:assert/strict";
import { updateReproduction } from "../organisms/reproduction.js";

function organism(id, sex, overrides = {}) {
  return {
    id, sex, x: 100 + id * 4, y: 100, vx: 0, vy: 0,
    age: 1200, energy: 1.5, health: 1, dead: false,
    traits: {
      maturity: 1, fertility: 1, sexDrive: 1, courtship: 1,
      gestation: 1, clutchSize: 1.35, parentalCare: 0.8,
      seasonality: 0, ...overrides.traits
    },
    ...Object.fromEntries(Object.entries(overrides).filter(([key]) => key !== "traits"))
  };
}

function world(agents) {
  return { agents, nextId: Math.max(...agents.map(agent => agent.id)) + 1, width: 500, height: 500, tick: 0 };
}

test("courtship, conception and gestation preserve the sire's genome if he dies before birth", () => {
  const mother = organism(1, "female", { genome: "maternal-genome", traits: { fertility: 1.2 } });
  const father = organism(2, "male", { genome: "paternal-genome", traits: { fertility: 0.9 } });
  const simulation = world([mother, father]);
  const inheritedSires = [];

  for (let tick = 0; tick < 181; tick++) {
    simulation.tick = tick;
    updateReproduction(simulation, 1, {
      random: () => 0.25,
      inheritTraits: (maternal, paternal) => ({ ...maternal, inheritedPaternalFertility: paternal.fertility }),
      inheritOrganism: (maternal, paternal) => {
        inheritedSires.push(paternal.id);
        return { genome: "offspring-genome", paternalGenome: paternal.genome };
      }
    });
  }

  assert.ok(mother.pregnancy, "successful courtship should establish pregnancy");
  assert.equal(mother.pregnancy.fatherId, father.id);
  assert.equal(mother.pregnancy.fatherSnapshot.genome, "paternal-genome");

  father.dead = true;
  for (let tick = 181; tick <= 1081; tick++) {
    simulation.tick = tick;
    updateReproduction(simulation, 1, {
      random: () => 0.25,
      inheritTraits: (maternal, paternal) => ({ ...maternal, inheritedPaternalFertility: paternal.fertility }),
      inheritOrganism: (maternal, paternal) => {
        inheritedSires.push(paternal.id);
        return { genome: "offspring-genome", paternalGenome: paternal.genome };
      }
    });
  }

  const child = simulation.agents.find(agent => agent.id === 3);
  assert.ok(child, "gestation should produce an offspring");
  assert.deepEqual(child.parents, [mother.id, father.id]);
  assert.equal(child.fatherId, father.id);
  assert.equal(child.paternalGenome, "paternal-genome");
  assert.equal(child.traits.inheritedPaternalFertility, 0.9);
  assert.deepEqual(inheritedSires, [father.id]);
  assert.equal(simulation.births, 1);
});

test("same-sex adults do not form reproductive pairs", () => {
  const simulation = world([
    organism(1, "male"),
    organism(2, "male", { x: 104 })
  ]);

  for (let tick = 0; tick < 240; tick++) {
    simulation.tick = tick;
    updateReproduction(simulation, 1, { random: () => 0.25 });
  }

  assert.equal(simulation.agents[0].matePartner ?? null, null);
  assert.equal(simulation.agents[1].matePartner ?? null, null);
  assert.equal(simulation.births || 0, 0);
});

test("close kin are excluded from mate choice", () => {
  const simulation = world([
    organism(1, "female", { parents: [90, 91] }),
    organism(2, "male", { x: 104, parents: [90, 91] })
  ]);

  updateReproduction(simulation, 1, { random: () => 0.25, maxKinship: 0.0625 });

  assert.equal(simulation.agents[0].matePartner ?? null, null);
  assert.equal(simulation.agents[1].matePartner ?? null, null);
  assert.equal(simulation.births || 0, 0);
});

test("abandoned courtship pairs expire instead of chasing indefinitely", () => {
  const first = organism(1, "female", { matePartner: 2, reproductiveTarget: 2, reproductiveState: "courtship" });
  const second = organism(2, "male", { x: 180, matePartner: 1, reproductiveTarget: 1, reproductiveState: "courtship" });
  const simulation = world([first, second]);

  updateReproduction(simulation, 101, { random: () => 0.25, pairingTimeout: 100 });

  assert.equal(first.matePartner ?? null, null);
  assert.equal(second.matePartner ?? null, null);
  assert.equal(first.reproductiveTarget ?? null, null);
  assert.equal(second.reproductiveTarget ?? null, null);
  assert.equal(first.courtshipProgress, 0);
  assert.equal(second.courtshipProgress, 0);
});

test("mate discovery uses the configured spatial radius", () => {
  const first = organism(1, "female");
  const second = organism(2, "male", { x: 240 });
  const simulation = world([first, second]);

  updateReproduction(simulation, 1, { random: () => 0.25, mateSearchRadius: 100 });

  assert.equal(first.matePartner ?? null, null);
  assert.equal(second.matePartner ?? null, null);
});
