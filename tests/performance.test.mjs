import test from "node:test";
import assert from "node:assert/strict";
import { createWorld, stepWorld, randomWorld } from "../core/simulation.js";
import { createTraits, phenotype, inheritTraits } from "../organisms/genetics.js";
import { createNetworkGenome, evaluateNetwork } from "../organisms/neural.js";
import { createVisionField, castVision, neuralSenseVector } from "../organisms/senses.js";
import { calculateEnergyCost } from "../organisms/energy.js";
import { createHabitat, updateEcology } from "../organisms/ecology.js";
import { updateReproduction } from "../organisms/reproduction.js";
import { updateCombat } from "../organisms/predation.js";
import { createCentipedeMorphology, updateCentipedeBodies } from "../organisms/centipedes.js";
import {
  updateParallelFusion,
  updateSharedTrunkFusion,
  updateHierarchicalFusion,
  updateSerialFusion,
  updateModularFusion
} from "../organisms/fusion.js";

function freezeNetwork(g) {
  for (const n of g.nodes) Object.freeze(n);
  for (const c of g.connections) Object.freeze(c);
  Object.freeze(g.nodes);
  Object.freeze(g.connections);
  return Object.freeze(g);
}

test("agentView deeply freezes unfrozen neural networks with zero extension errors", () => {
  const w = createWorld(240, 180, 4, 19);
  w.agents[0].neural = {
    nodes: [{ id: 1, kind: "input", bias: 0 }],
    connections: [{ source: 1, destination: 1, weight: 0.5, enabled: true }]
  };
  let checked = false;
  stepWorld(w, 1, {
    reproduction: false,
    behaviour: view => {
      if (view.id === 0) {
        checked = true;
        assert.ok(Object.isFrozen(view));
        assert.ok(Object.isFrozen(view.traits));
        assert.ok(Object.isFrozen(view.neural));
        assert.ok(Object.isFrozen(view.neural.nodes));
        assert.ok(Object.isFrozen(view.neural.nodes[0]));
        assert.ok(Object.isFrozen(view.neural.connections));
        assert.ok(Object.isFrozen(view.neural.connections[0]));
      }
      return null;
    }
  });
  assert.equal(checked, true);
  assert.equal(w.extensionErrors, 0);
});

test("castVision with spatial visionField matches brute-force ray hits", () => {
  const w = createWorld(600, 400, 40, 101);
  for (const a of w.agents) {
    a.radius = 4;
    a.kind = "centipede";
  }
  const field = createVisionField(w.agents, w.width, w.height, 110);
  const probeA = { ...w.agents[0], x: 300, y: 200, vx: 1, vy: 0.25, senses: [] };
  const probeB = { ...w.agents[0], x: 300, y: 200, vx: 1, vy: 0.25, senses: [] };
  const withField = castVision(probeA, w.agents, { field, rays: 15, range: 140, fieldOfView: Math.PI * 0.9 });
  const brute = castVision(probeB, w.agents, { rays: 15, range: 140, fieldOfView: Math.PI * 0.9 });
  assert.equal(withField.length, brute.length);
  for (let i = 0; i < withField.length; i++) {
    assert.equal(withField[i].visible, brute[i].visible);
    assert.equal(withField[i].targetId, brute[i].targetId);
    assert.ok(Math.abs(withField[i].distance - brute[i].distance) < 1e-6);
  }
});

test("calculateEnergyCost produces identical costs for frozen and mutable neural networks", () => {
  const w = createWorld(200, 200, 2, 77);
  const rng = () => randomWorld(w);
  const net = createNetworkGenome({ inputs: 36, outputs: 5, random: rng });
  const frozenNet = freezeNetwork(structuredClone(net));
  const traits = createTraits(rng);
  const base = { vx: 0.8, vy: -0.6, energy: 0.4, mass: 1.3, traits, senses: new Array(9).fill({}), lastAttackTick: 5 };
  const costMutable = calculateEnergyCost({ ...base, neural: net }, 1, 5);
  const costFrozenA = calculateEnergyCost({ ...base, neural: frozenNet }, 1, 5);
  const costFrozenB = calculateEnergyCost({ ...base, neural: frozenNet }, 1, 5);
  assert.deepEqual(costMutable, costFrozenA);
  assert.deepEqual(costFrozenA, costFrozenB);
});

test("compiled neural evaluation matches repeated calls deterministically", () => {
  const w = createWorld(200, 200, 1, 88);
  const net = freezeNetwork(createNetworkGenome({ inputs: 36, outputs: 5, random: () => randomWorld(w) }));
  const agent = { vx: 1.1, vy: -0.4, energy: 0.9, health: 0.95, injury: 0.05, senses: [] };
  const input = neuralSenseVector(agent, 4, 150, 2);
  assert.equal(input.length, 36);
  const outA = evaluateNetwork(net, input);
  const outB = evaluateNetwork(net, input);
  assert.equal(outA.length, 5);
  assert.deepEqual(outA, outB);
});

test("optimized 500-agent full pipeline runs deterministically within tick budget", () => {
  const buildAndStep = () => {
    const w = createWorld(3200, 2000, 500, 7301);
    const h = createHabitat(3200, 2000, 7301);
    const rng = () => randomWorld(w);
    for (const a of w.agents) {
      a.sex = rng() < 0.5 ? "female" : "male";
      a.traits = Object.freeze(createTraits(rng));
      a.phenotype = phenotype(a.traits);
      a.radius = a.phenotype.radius;
      a.mass = a.phenotype.mass;
      a.baseMass = a.mass;
      a.massScale = 1;
      a.health = 1;
      a.injury = 0;
      a.age = 3000;
      a.energy = 1.6;
      a.kind = "centipede";
      a.segments = 8;
      a.segmentAges = [3000, 2600, 2200, 1800, 1400, 1000, 600, 200];
      a.morphology = createCentipedeMorphology(a.traits, rng);
      a.segmentTrail = Array.from({ length: 16 }, (_, k) => ({ x: a.x - k * 2, y: a.y }));
      a.neural = freezeNetwork(createNetworkGenome({ inputs: 36, outputs: 5, random: rng }));
    }
    let start = 0;
    for (let t = 0; t < 11; t++) {
      if (t === 3) start = performance.now();
      const vf = createVisionField(w.agents, w.width, w.height, 110);
      for (const a of w.agents) if (!a.dead) castVision(a, w.agents, { field: vf, rays: 9, range: 150 });
      updateReproduction(w, 1, { maxPopulation: 540, random: rng, inheritTraits: (a, b) => inheritTraits(a, b, rng) });
      stepWorld(w, 1, {
        perception: 0,
        separation: 0,
        reproduction: false,
        maxSpeed: 1.8,
        energyCost: (a, dt) => calculateEnergyCost(a, dt, w.tick),
        behaviour: a => {
          const o = evaluateNetwork(a.neural, neuralSenseVector(a, 4, 150, 1.8));
          return { turn: (o[0] - 0.5) * 0.2, thrust: 0.5 + o[1] * 0.5 };
        }
      });
      updateParallelFusion(w, 1);
      updateSharedTrunkFusion(w, 1);
      updateHierarchicalFusion(w, 1);
      updateSerialFusion(w, 1);
      updateModularFusion(w, 1);
      updateCombat(w, 1, { random: rng });
      updateCentipedeBodies(w.agents, { width: w.width, height: w.height, tick: w.tick });
      updateEcology(h, w.agents, 1);
    }
    const msPerTick = (performance.now() - start) / 8;
    return { msPerTick, tick: w.tick, sampleX: w.agents[0].x, sampleY: w.agents[0].y, errors: w.extensionErrors };
  };
  const a = buildAndStep();
  const b = buildAndStep();
  assert.equal(a.errors, 0);
  assert.equal(a.tick, 11);
  assert.equal(a.sampleX, b.sampleX);
  assert.equal(a.sampleY, b.sampleY);
  assert.ok(a.msPerTick < 150, `Expected < 150 ms/tick at N=500, got ${a.msPerTick.toFixed(2)} ms/tick`);
});
