import test from "node:test";
import assert from "node:assert/strict";
import {
  SCENARIO_SCHEMA_VERSION, FUSION_ARCHITECTURES, seededRandom,
  createFusionScenarioSuite, createColossalDemoScenario, validateScenario, exportScenario, importScenario, migrateScenario
} from "../core/scenarios.js";

test("fusion suite contains each architecture individually and all five together", () => {
  const suite = createFusionScenarioSuite(100);
  assert.equal(suite.length, 6);
  assert.deepEqual(suite.slice(0, 5).map(s => s.simulation.enabledFusionTopologies[0]), Object.keys(FUSION_ARCHITECTURES));
  assert.deepEqual(suite[5].simulation.enabledFusionTopologies, Object.keys(FUSION_ARCHITECTURES));
  for (const scenario of suite) assert.equal(validateScenario(scenario).valid, true);
});

test("fusion scenarios are expanded 10x with large arenas and mature compatible populations", () => {
  const suite = createFusionScenarioSuite();
  for (const scenario of suite) {
    assert.ok(scenario.world.width >= 1400 && scenario.world.height >= 900);
    assert.ok(scenario.population.centipedes.length >= 120);
    for (const topology of scenario.simulation.enabledFusionTopologies) {
      const architecture = FUSION_ARCHITECTURES[topology];
      const cohort = scenario.population.centipedes.filter(a => a.traits.fusionArchitecture === architecture);
      assert.ok(cohort.length >= 120);
      assert.ok(cohort.every(a => a.age >= 900 && a.energy >= 0.82 && a.health >= 0.45 && a.traits.fusionAffinity >= 0.12));
    }
  }
  assert.equal(suite[5].population.centipedes.length, 600);
});

test("seeded random generator is repeatable", () => {
  const a = seededRandom(42), b = seededRandom(42);
  assert.deepEqual(Array.from({ length: 20 }, a), Array.from({ length: 20 }, b));
});

test("scenario export/import round-trips without data loss", () => {
  const scenario = createFusionScenarioSuite(123)[5];
  scenario.population.centipedes[0].traits.customGene = 0.314;
  scenario.population.centipedes[0].neural.nodes.push({ id: 1, kind: "input" }, { id: 2, kind: "output" });
  scenario.population.centipedes[0].neural.connections.push({ source: 1, destination: 2, weight: -0.77 });
  const imported = importScenario(exportScenario(scenario));
  assert.deepEqual(imported, scenario);
});

test("validation rejects malformed geometry, duplicate ids and invalid neural-ready entities", () => {
  const scenario = createFusionScenarioSuite()[0];
  scenario.world.landmasses[0].points[1] = [Infinity, 2];
  scenario.population.centipedes[1].id = scenario.population.centipedes[0].id;
  const result = validateScenario(scenario);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("finite")));
  assert.ok(result.errors.some(error => error.includes("duplicate")));
});

test("unsupported schema versions fail closed", () => {
  const scenario = createFusionScenarioSuite()[0];
  scenario.schemaVersion = SCENARIO_SCHEMA_VERSION + 1;
  assert.throws(() => migrateScenario(scenario), /No migration path/);
});

test("runtime saves validate, export and import complete snapshots", async () => {
  const { createRuntimeSave, exportRuntimeSave, importRuntimeSave } = await import("../core/scenarios.js");
  const snapshot = {
    world: { width: 320, height: 240, tick: 123, agents: [{ id: 1, x: 10, y: 20, traits: { fusionArchitecture: 0.9 } }] },
    habitat: { fields: [{ water: false }] },
    history: { samples: [{ tick: 120 }] },
    settings: { speed: 2 },
    camera: { x: 160, y: 120, zoom: 1 }
  };
  const save = createRuntimeSave(snapshot, { id: "test-save", name: "Fixture" });
  assert.deepEqual(importRuntimeSave(exportRuntimeSave(save)), save);
  assert.throws(() => importRuntimeSave({ ...save, version: 99 }), /Unsupported runtime save version/);
});

test("scenario heightmaps require a complete normalized elevation grid", () => {
  const scenario = createFusionScenarioSuite()[0];
  scenario.world.terrain.heightmap = { width: 2, height: 2, data: [0, 0.4, 0.8, 1] };
  assert.equal(validateScenario(scenario).valid, true);
  scenario.world.terrain.heightmap.data.pop();
  const result = validateScenario(scenario);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("heightmap")));
});

test("innovation ledger mappings survive snapshot and restore", async () => {
  const { createInnovationLedger } = await import("../organisms/neural.js");
  const ledger = createInnovationLedger({ nextNodeId: 10, nextInnovation: 20 });
  const innovation = ledger.connection(2, 7);
  const split = ledger.split({ source: 2, destination: 7, innovation });
  const restored = createInnovationLedger(ledger.snapshot());
  assert.equal(restored.connection(2, 7), innovation);
  assert.deepEqual(restored.split({ source: 2, destination: 7, innovation }), split);
  assert.equal(restored.nextNodeId, ledger.nextNodeId);
  assert.equal(restored.nextInnovation, ledger.nextInnovation);
});

test("each generated fusion scenario reaches its real fusion implementation", async () => {
  const fusion = await import("../organisms/fusion.js");
  const suite = createFusionScenarioSuite(77);
  const updateByTopology = {
    "1A-parallel": fusion.updateParallelFusion,
    "1B-shared-trunk": fusion.updateSharedTrunkFusion,
    "2C-hierarchical": fusion.updateHierarchicalFusion,
    "4C-serial": fusion.updateSerialFusion,
    "7C-modular": fusion.updateModularFusion
  };
  for (const scenario of suite.slice(0, 5)) {
    const topology = scenario.simulation.enabledFusionTopologies[0];
    const agents = scenario.population.centipedes.map(agent => ({
      ...agent,
      traits: { ...agent.traits },
      segmentTrail: [{ x: agent.x, y: agent.y }, { x: agent.x - 8, y: agent.y }],
      bodySegments: [{ x: agent.x, y: agent.y }, { x: agent.x - 4, y: agent.y }],
      segmentAges: [...agent.segmentAges]
    }));
    const simulation = { width: scenario.world.width, height: scenario.world.height, agents, tick: 0, fusions: [], nextFusionId: 1 };
    const update = updateByTopology[topology];
    for (let tick = 0; tick < 150 && !simulation.fusions.some(item => item.topology === topology); tick++) {
      simulation.tick = tick;
      update(simulation, 1, { contactTicks: 2, minContactTicks: 1, contactDistance: 20, maxHeadingDifference: 1.2 });
      if (topology === "1B-shared-trunk") fusion.updateSharedTrunkGeometry(simulation);
    }
    assert.ok(simulation.fusions.some(item => item.topology === topology), `${topology} preset must form a fusion in the live system`);
  }
});

test("scenario validation rejects neural connections to missing nodes", () => {
  const scenario = createFusionScenarioSuite()[0];
  scenario.population.centipedes[0].neural.connections.push({ source: 1, destination: 99, weight: 0.5 });
  const result = validateScenario(scenario);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("neural connection")));
});

test("mixed fusion stress scenario forms all five topologies in one simulation", async () => {
  const fusion = await import("../organisms/fusion.js");
  const scenario = createFusionScenarioSuite(88)[5];
  const agents = scenario.population.centipedes.map(agent => ({
    ...agent,
    traits: { ...agent.traits },
    segmentTrail: [{ x: agent.x, y: agent.y }, { x: agent.x - 8, y: agent.y }],
    bodySegments: [{ x: agent.x, y: agent.y }, { x: agent.x - 4, y: agent.y }],
    segmentAges: [...agent.segmentAges]
  }));
  const simulation = { width: scenario.world.width, height: scenario.world.height, agents, tick: 0, fusions: [], nextFusionId: 1 };
  for (let tick = 0; tick < 180; tick++) {
    simulation.tick = tick;
    fusion.updateParallelFusion(simulation, 1, { contactTicks: 60, contactDistance: 20 });
    fusion.updateSharedTrunkFusion(simulation, 1, { contactTicks: 60, contactDistance: 20 });
    fusion.updateHierarchicalFusion(simulation, 1, { contactTicks: 60, minContactTicks: 1, contactDistance: 20 });
    fusion.updateSerialFusion(simulation, 1, { contactTicks: 60, minContactTicks: 1, contactDistance: 20 });
    fusion.updateModularFusion(simulation, 1, { contactTicks: 60, minContactTicks: 1, contactDistance: 20 });
    fusion.updateSharedTrunkGeometry(simulation);
  }
  for (const topology of scenario.simulation.enabledFusionTopologies) {
    assert.ok(simulation.fusions.some(item => item.topology === topology), `mixed scenario must form ${topology}`);
  }
});


test("scenario plant populations preserve genomes, branch geometry and runtime placement", () => {
  const scenario = createFusionScenarioSuite(901)[0];
  scenario.population.plants = [{
    id: 41, x: 120, y: 90, age: 240, energy: 0.9, health: 1,
    genome: { traits: { growth: 0.7, branching: 0.8 } },
    nodes: [
      { id: 0, parent: null, x: 0, y: 0, length: 2, angle: -Math.PI / 2, age: 240, order: 0 },
      { id: 1, parent: 0, x: 3, y: -4, length: 5, angle: -0.9, age: 180, order: 1 }
    ],
    nextNodeId: 2
  }];
  assert.equal(validateScenario(scenario).valid, true);
  assert.deepEqual(importScenario(exportScenario(scenario)).population.plants, scenario.population.plants);
});

test("scenario validation rejects plants outside the world and malformed branch nodes", () => {
  const scenario = createFusionScenarioSuite(902)[0];
  scenario.population.plants = [{ id: 1, x: 9999, y: 20, nodes: [{ id: "bad", x: 0, y: 0 }] }];
  const result = validateScenario(scenario);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("outside the world")));
  assert.ok(result.errors.some(error => error.includes("branch nodes")));
});


test("runtime world normalization upgrades older saves with missing fusion telemetry", async () => {
  const { ensureRuntimeWorldShape } = await import("../core/scenarios.js");
  const world = { agents: [{ id: 1 }], tick: 12 };
  assert.equal(ensureRuntimeWorldShape(world), world);
  assert.deepEqual(world.fusions, []);
  assert.deepEqual(world.fusionEvents, []);
  assert.equal(world.nextFusionId, 1);
  for (const key of ["fusionContacts1A", "fusionContacts1B", "fusionContacts2C", "fusionContacts4C", "fusionContacts7C"]) {
    assert.deepEqual(world[key], {});
  }
});

test("runtime world normalization preserves existing fusion state and rejects corrupt shapes", async () => {
  const { ensureRuntimeWorldShape } = await import("../core/scenarios.js");
  const world = { agents: [], fusions: [{ id: 4 }], fusionEvents: [{ id: 8 }], fusionContacts1A: { "1:2": { ticks: 5 } } };
  ensureRuntimeWorldShape(world);
  assert.equal(world.nextFusionId, 5);
  assert.equal(world.fusionEvents.length, 1);
  assert.equal(world.fusionContacts1A["1:2"].ticks, 5);
  assert.throws(() => ensureRuntimeWorldShape({ agents: [], fusions: {} }), /fusions must be an array/);
  assert.throws(() => ensureRuntimeWorldShape({}), /agents array/);
});

test("colossal demo world builds a valid 7200x4800 archipelago with 6 species and all life stages", () => {
  const demo = createColossalDemoScenario(7309);
  const validation = validateScenario(demo);
  assert.equal(validation.valid, true, validation.errors.join("; "));
  assert.equal(demo.world.width, 7200);
  assert.equal(demo.world.height, 4800);
  assert.equal(demo.world.landmasses.length, 6);
  assert.ok(demo.population.plants.length >= 250);
  const species = new Set(demo.population.centipedes.map(c => c.speciesName));
  assert.equal(species.size, 6);
  const stages = new Set(demo.population.centipedes.map(c => c.lifeStage));
  assert.deepEqual([...stages].sort(), ["ancient", "elder", "juvenile", "mature", "venerable"]);
  const plantGuilds = new Set(demo.population.plants.map(p => p.guild));
  for (const requiredGuild of ["lantern-canopy", "star-cypress", "nectarbulb", "thornbriar", "tide-reed", "salt-mangrove", "sporecap-fungus", "shelf-mycelium"]) {
    assert.ok(plantGuilds.has(requiredGuild), `Colossal demo missing flora guild ${requiredGuild}`);
  }
  assert.deepEqual(importScenario(exportScenario(demo)), demo);
});

test("centipedes are immortal unless killed and ascend from mature to venerable to elder to ancient safely", async () => {
  const { createWorld, stepWorld } = await import("../core/simulation.js");
  const { applyCentipedeAscension, classifyCentipedeStage } = await import("../organisms/centipedes.js");
  const { calculateEnergyCost } = await import("../organisms/energy.js");

  const world = createWorld(1000, 1000, 1, 55);
  const a = world.agents[0];
  a.age = 50000;
  a.energy = 2.0;
  a.health = 1;
  a.traits = Object.freeze({ ...a.traits, defense: 1, attack: 1, damage: 1, perception: 1, speed: 1, metabolism: 1 });
  stepWorld(world, 1, { maxAge: Infinity, reproduction: false, energyCost: () => 0 });
  assert.equal(Boolean(a.dead), false, "Centipede must not die of old age when maxAge is Infinity");

  const climber = {
    id: 99,
    age: 1200,
    segments: 14,
    energy: 1.4,
    health: 0.7,
    injury: 0.3,
    dead: false,
    traits: Object.freeze({ attack: 1, damage: 1, defense: 1, perception: 1, speed: 1, metabolism: 1 })
  };
  const ascWorld = { tick: 100 };
  applyCentipedeAscension(climber, ascWorld);
  assert.equal(climber.lifeStage, "mature");
  assert.equal(climber.ascensionTier, 1);

  climber.age = 2700;
  climber.segments = 24;
  applyCentipedeAscension(climber, ascWorld);
  assert.equal(climber.lifeStage, "venerable");
  assert.equal(climber.ascensionTier, 1.5);
  assert.equal(ascWorld.venerableAscensions, 1);

  climber.age = 4500;
  climber.segments = 32;
  applyCentipedeAscension(climber, ascWorld);
  assert.equal(climber.lifeStage, "elder");
  assert.equal(climber.ascensionTier, 2);
  assert.equal(ascWorld.elderAscensions, 1);
  assert.ok(Object.isFrozen(climber.traits));
  assert.ok(climber.traits.defense > 1);
  const elderBaseline = calculateEnergyCost({ ...climber, ascensionTier: 1 }, 1, 100).total;
  assert.ok(calculateEnergyCost(climber, 1, 100).total < elderBaseline);

  climber.age = 12000;
  climber.segments = 24;
  applyCentipedeAscension(climber, ascWorld);
  assert.equal(climber.lifeStage, "ancient");
  assert.equal(climber.ascensionTier, 3);
  assert.equal(ascWorld.ancientAscensions, 1);
  assert.equal(classifyCentipedeStage(climber), "ancient");
  assert.ok(climber.traits.attack > 1.15);
  const ancientBaseline = calculateEnergyCost({ ...climber, ascensionTier: 1 }, 1, 100).total;
  assert.ok(calculateEnergyCost(climber, 1, 100).total < ancientBaseline * 0.8);
});

test("tiny elder cage starts with 16 valid elder centipedes and figure/compact cages validate cleanly", async () => {
  const { createTinyElderCageScenario, createFigureCageScenarios, enforceCageBounds } = await import("../core/scenarios.js");
  const { classifyCentipedeStage } = await import("../organisms/centipedes.js");

  const tiny = createTinyElderCageScenario(7311);
  const tinyVal = validateScenario(tiny);
  assert.equal(tinyVal.valid, true, tinyVal.errors.join("; "));
  assert.equal(tiny.population.centipedes.length, 16);
  assert.ok(tiny.world.width <= 1024 && tiny.world.height <= 768);
  assert.equal(tiny.world.cageWalls, true);
  assert.ok(tiny.population.plants.length >= 10);
  for (const c of tiny.population.centipedes) {
    assert.equal(c.lifeStage, "elder");
    assert.equal(c.ascensionTier, 2);
    assert.equal(classifyCentipedeStage(c), "elder");
  }

  const cages = createFigureCageScenarios(7311);
  assert.ok(cages.length >= 10);
  const ids = new Set(cages.map(c => c.id));
  assert.ok(ids.has("tiny-elder-cage"));
  assert.ok(ids.has("figure-8-cage"));
  assert.ok(ids.has("circle-ring-cage"));
  assert.ok(ids.has("hexagon-arena-cage"));
  assert.ok(ids.has("compact-cage-1A-parallel"));
  for (const cage of cages) {
    const v = validateScenario(cage);
    assert.equal(v.valid, true, `${cage.id}: ${v.errors.join("; ")}`);
    assert.equal(cage.world.cageWalls, true);
  }

  // Polygon wall containment pushes escaped agent back inside and reflects outward velocity
  const fig8 = cages.find(c => c.id === "figure-8-cage");
  const poly = fig8.world.landmasses[0].points;
  const simWorld = { agents: [{ id: 1, x: 5, y: fig8.world.height / 2, vx: -2, vy: 0, radius: 3, massScale: 2, dead: false }] };
  enforceCageBounds(simWorld, poly);
  assert.ok(simWorld.agents[0].x > 25, "escaped agent is pushed inside the cage polygon");
  assert.ok(simWorld.agents[0].vx > 0, "outward velocity is reflected inward");
});

test("cage scenarios and births keep centipedes from spawning on top of one another", async () => {
  const { createTinyElderCageScenario, createFigureCageScenarios } = await import("../core/scenarios.js");
  const { createWorld, stepWorld } = await import("../core/simulation.js");
  const { updateReproduction } = await import("../organisms/reproduction.js");

  const tiny = createTinyElderCageScenario(7311);
  for (let i = 0; i < tiny.population.centipedes.length; i++) {
    for (let j = i + 1; j < tiny.population.centipedes.length; j++) {
      const a = tiny.population.centipedes[i], b = tiny.population.centipedes[j];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      assert.ok(dist >= 40, `tiny elder cage heads ${a.id} and ${b.id} must spawn well separated (got ${dist.toFixed(1)})`);
    }
  }

  for (const cage of createFigureCageScenarios(7311).filter(c => !c.id.startsWith("compact-cage"))) {
    const list = cage.population.centipedes;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const d = Math.hypot(list[i].x - list[j].x, list[i].y - list[j].y);
        assert.ok(d >= 16, `${cage.id} heads ${list[i].id} and ${list[j].id} must not overlap (got ${d.toFixed(1)})`);
      }
    }
  }

  // Reproduction birth clearance around large mother + neighbor
  const reproWorld = createWorld(800, 600, 0, 11);
  reproWorld.nextId = 10;
  reproWorld.agents = [
    {
      id: 1, x: 400, y: 300, vx: 0.4, vy: 0, radius: 5, massScale: 4, energy: 2.2, age: 3000, sex: "female", dead: false,
      traits: { size: 5, fertility: 1, speed: 1, metabolism: 1 },
      bodySegments: [{ x: 400, y: 300 }, { x: 386, y: 300 }],
      pregnancy: { fatherId: 2, fatherSnapshot: { id: 2, traits: { size: 4, fertility: 1 } }, remaining: 0, clutchSize: 2 }
    },
    {
      id: 2, x: 432, y: 300, vx: -0.2, vy: 0, radius: 4, massScale: 3, energy: 1.8, age: 3000, sex: "male", dead: false,
      traits: { size: 4, fertility: 1, speed: 1, metabolism: 1 },
      bodySegments: [{ x: 432, y: 300 }, { x: 444, y: 300 }]
    }
  ];
  const res = updateReproduction(reproWorld, 1, { random: () => 0.25 });
  assert.equal(res.births, 2);
  for (const child of reproWorld.agents.slice(2)) {
    const dMother = Math.hypot(child.x - reproWorld.agents[0].x, child.y - reproWorld.agents[0].y);
    const dFather = Math.hypot(child.x - reproWorld.agents[1].x, child.y - reproWorld.agents[1].y);
    assert.ok(dMother >= 20, `newborn must spawn outside mother head radius (got ${dMother.toFixed(1)})`);
    assert.ok(dFather >= 13, `newborn must not spawn inside nearby father (got ${dFather.toFixed(1)})`);
  }

  // Core simulation fallback birth clearance
  const coreWorld = createWorld(600, 600, 2, 19);
  coreWorld.tick = 89.5;
  coreWorld.agents[0].x = 300; coreWorld.agents[0].y = 300;
  coreWorld.agents[0].radius = 6; coreWorld.agents[0].massScale = 3;
  coreWorld.agents[0].energy = 2.5;
  coreWorld.agents[1].x = 328; coreWorld.agents[1].y = 300;
  coreWorld.agents[1].radius = 5; coreWorld.agents[1].massScale = 2;
  coreWorld.agents[1].energy = 2.0;
  stepWorld(coreWorld, 1, { reproduction: true, birthInterval: 90, birthsPerCycle: 1, energyCost: () => 0 });
  assert.equal(coreWorld.agents.length, 3);
  const baby = coreWorld.agents[2];
  const parent = coreWorld.agents.find(a => a.id === baby.parents[0]);
  const distFromParent = Math.hypot(baby.x - parent.x, baby.y - parent.y);
  assert.ok(distFromParent >= parent.radius * parent.massScale, `stepWorld newborn must clear parent radius (got ${distFromParent.toFixed(1)})`);
});


