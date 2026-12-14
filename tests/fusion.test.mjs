import test from "node:test";
import assert from "node:assert/strict";
import { requestCombatIntent } from "../organisms/combat.js";
import { updateCombat } from "../organisms/predation.js";
import {
  canParallelFuse,
  canSharedTrunkFuse,
  canHierarchicalFuse,
  canSerialFuse,
  canModularFuse,
  detachModularMember,
  replaceModularMember,
  detachSerialMember,
  detachParallelFusion,
  detachHierarchicalMember,
  parallelFusionSummary,
  updateParallelFusion,
  updateSharedTrunkFusion,
  updateSharedTrunkGeometry,
  updateHierarchicalFusion,
  updateSerialFusion,
  updateModularFusion,
  drawParallelFusionLinks
} from "../organisms/fusion.js";

function agent(id, overrides = {}) {
  return {
    id, x: 100 + id * 2, y: 100, vx: 1, vy: 0,
    age: 1200, energy: 1.5, health: 1, mass: 1, radius: 2,
    traits: { maturity: 1, fusionAffinity: 0.5, coordination: 0.7 },
    segments: 4,
    segmentTrail: [{ x: 100 + id * 2, y: 100 }, { x: 92 + id * 2, y: 100 }],
    bodySegments: [{ x: 100 + id * 2, y: 100 }, { x: 96 + id * 2, y: 100 }],
    genome: "genome-" + id,
    ...overrides
  };
}

function world(agents) {
  return { agents, tick: 0, fusions: [], nextFusionId: 1 };
}

test("parallel fusion requires mature, healthy, compatible independent organisms", () => {
  const first = agent(1);
  const second = agent(2, { x: 106 });
  assert.equal(canParallelFuse(first, second, world([first, second])).ok, true);

  second.age = 100;
  assert.equal(canParallelFuse(first, second, world([first, second])).reason, "organism-not-mature");
  second.age = 1200;
  second.mass = 5;
  assert.equal(canParallelFuse(first, second, world([first, second])).reason, "mass-mismatch");
});

test("1A forms after sustained aligned contact and preserves both organism identities", () => {
  const first = agent(1);
  const second = agent(2, { x: 106 });
  const simulation = world([first, second]);
  const originalEnergy = [first.energy, second.energy];
  const originalGenomes = [first.genome, second.genome];

  for (let tick = 0; tick < 361; tick++) {
    simulation.tick = tick;
    updateParallelFusion(simulation, 1);
  }

  assert.equal(simulation.fusions.length, 1);
  const fusion = simulation.fusions[0];
  assert.equal(fusion.topology, "1A-parallel");
  assert.deepEqual(fusion.members, [1, 2]);
  assert.equal(fusion.anatomy.nodes.length, 2);
  assert.equal(fusion.anatomy.edges[0].type, "parallel-lateral-bridge");
  assert.equal(fusion.resourceMode, "independent");
  assert.equal(fusion.segmentOwnership, "individual");
  assert.equal(first.fusionRole, "leader");
  assert.equal(second.fusionRole, "follower");
  assert.equal(first.genome, originalGenomes[0]);
  assert.equal(second.genome, originalGenomes[1]);
  assert.notEqual(first.energy, originalEnergy[0]);
  assert.notEqual(second.energy, originalEnergy[1]);
  assert.ok(Math.hypot(first.x - second.x, first.y - second.y) < 10);
  assert.equal(parallelFusionSummary(simulation).members, 2);
});

test("parallel fusion rejects misaligned contact", () => {
  const first = agent(1);
  const second = agent(2, { x: 106, vx: -1, vy: 0 });
  const simulation = world([first, second]);

  for (let tick = 0; tick < 500; tick++) {
    simulation.tick = tick;
    updateParallelFusion(simulation, 1);
  }

  assert.equal(simulation.fusions.length, 0);
});

test("fusion detaches cleanly when a member dies", () => {
  const first = agent(1);
  const second = agent(2, { x: 106 });
  const simulation = world([first, second]);

  for (let tick = 0; tick < 361; tick++) updateParallelFusion(simulation, 1);
  const fusionId = simulation.fusions[0].id;
  second.dead = true;
  const result = updateParallelFusion(simulation, 1);

  assert.equal(result.detached, 1);
  assert.equal(simulation.fusions.length, 0);
  assert.equal(first.fusionId ?? null, null);
  assert.equal(detachParallelFusion(simulation, fusionId), false);
  assert.equal(simulation.fusionEvents.at(-1).reason, "member-unavailable");
});

test("parallel fusion gives each member a bounded mutual-defence benefit", () => {
  const damageTaken = topology => {
    const attacker = agent(10, {
      x: 100, y: 100, bodySegments: [],
      traits: { aggression: 0, carnivory: 0, attack: 1, damage: 1, attackSpeed: 1, defense: 1 }
    });
    const target = agent(11, {
      x: 103, y: 100, bodySegments: [],
      traits: { aggression: 0, carnivory: 0, attack: 1, damage: 1, attackSpeed: 1, defense: 1 },
      fusionId: topology ? 7 : null,
      fusionTopology: topology
    });
    const simulation = { agents: [attacker, target], width: 500, height: 500, tick: 1 };
    requestCombatIntent(attacker, target, "defense", 1, 10);
    updateCombat(simulation, 1, { random: () => 0.5 });
    return 1 - target.health;
  };

  assert.ok(damageTaken("1A-parallel") < damageTaken(null));
  assert.ok(damageTaken("1B-shared-trunk") < damageTaken("1A-parallel"));
  assert.ok(damageTaken("2C-hierarchical") < damageTaken("1B-shared-trunk"));
  assert.ok(damageTaken("4C-serial") < damageTaken("2C-hierarchical"));
  assert.ok(damageTaken("7C-modular") < damageTaken("4C-serial"));
});

test("parallel positioning keeps the follower inside world bounds", () => {
  const first = agent(1, { x: 2, y: 2 });
  const second = agent(2, { x: 6, y: 2 });
  const simulation = world([first, second]);
  simulation.width = 100;
  simulation.height = 100;

  for (let tick = 0; tick < 361; tick++) updateParallelFusion(simulation, 1);

  assert.ok(second.x >= second.radius * 1.5);
  assert.ok(second.y >= second.radius * 1.5);
  assert.ok(second.x <= simulation.width - second.radius * 1.5);
  assert.ok(second.y <= simulation.height - second.radius * 1.5);
});

test("fusion architecture genes distinguish parallel and shared-trunk topologies", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.5 };
  const first = agent(1, { traits });
  const second = agent(2, { x: 106, traits: { ...traits } });
  const simulation = world([first, second]);

  assert.equal(canParallelFuse(first, second, simulation).reason, "different-fusion-architecture");
  assert.equal(canSharedTrunkFuse(first, second, simulation).ok, true);
});

test("1B retains two original heads while assigning one shared trunk without duplicated segments", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.5 };
  const first = agent(1, { traits });
  const second = agent(2, { x: 106, traits: { ...traits } });
  const simulation = world([first, second]);

  for (let tick = 0; tick < 361; tick++) {
    simulation.tick = tick;
    updateSharedTrunkFusion(simulation, 1);
    updateSharedTrunkGeometry(simulation);
  }

  assert.equal(simulation.fusions.length, 1);
  const fusion = simulation.fusions[0];
  assert.equal(fusion.topology, "1B-shared-trunk");
  assert.deepEqual(fusion.members, [1, 2]);
  assert.equal(fusion.anatomy.nodes.filter(node => node.role === "original-head").length, 2);
  assert.equal(fusion.anatomy.edges.length, 2);
  assert.equal(fusion.sharedTrunk.ownerType, "fusion-component");
  assert.equal(fusion.sharedTrunk.segmentCount, first.bodySegments.length);
  assert.equal(first.bodySegments.length, 4);
  assert.equal(second.bodySegments.length, 1);
  assert.equal(first.fusionRenderSegments, 4);
  assert.equal(second.fusionRenderSegments, 1);
  assert.equal(fusion.sharedTrunk.segmentOwners.length, 3);
  assert.ok(fusion.sharedTrunk.segmentOwners.every(id => fusion.members.includes(id)));
});

test("shared-trunk fusion detaches and restores independent body rendering when a member dies", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.5 };
  const first = agent(1, { traits });
  const second = agent(2, { x: 106, traits: { ...traits } });
  const simulation = world([first, second]);

  for (let tick = 0; tick < 361; tick++) {
    updateSharedTrunkFusion(simulation, 1);
    updateSharedTrunkGeometry(simulation);
  }

  second.dead = true;
  const result = updateSharedTrunkFusion(simulation, 1);
  assert.equal(result.detached, 1);
  assert.equal(simulation.fusions.length, 0);
  assert.equal(first.fusionRenderSegments ?? null, null);
  assert.equal(second.fusionRenderSegments ?? null, null);
});

test("fusion architecture genes select hierarchical topology 2C", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.85 };
  const first = agent(1, { traits });
  const second = agent(2, { x: 106, traits: { ...traits } });
  const simulation = world([first, second]);

  assert.equal(canParallelFuse(first, second, simulation).ok, false);
  assert.equal(canSharedTrunkFuse(first, second, simulation).ok, false);
  assert.equal(canHierarchicalFuse(first, second, simulation).ok, true);
});

test("2C accretes successive branches into an explicit hierarchy", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.85 };
  const first = agent(1, { x: 100, y: 100, traits });
  const second = agent(2, { x: 106, y: 100, traits: { ...traits } });
  const third = agent(3, { x: 100, y: 112, traits: { ...traits } });
  first.segmentTrail = [{ x: 100, y: 100 }, { x: 92, y: 100 }];
  second.segmentTrail = [{ x: 106, y: 100 }, { x: 98, y: 100 }];
  third.segmentTrail = [{ x: 100, y: 112 }, { x: 92, y: 112 }];
  const simulation = world([first, second, third]);
  simulation.width = 500;
  simulation.height = 500;

  for (let tick = 0; tick < 12; tick++) {
    simulation.tick = tick;
    updateHierarchicalFusion(simulation, 1, {
      contactTicks: 2, minContactTicks: 1, contactDistance: 20
    });
  }

  assert.equal(simulation.fusions.length, 1);
  const fusion = simulation.fusions[0];
  assert.equal(fusion.topology, "2C-hierarchical");
  assert.deepEqual(fusion.members, [1, 2, 3]);
  assert.equal(fusion.rootId, 1);
  assert.equal(fusion.branches.length, 2);
  assert.equal(fusion.anatomy.nodes.length, 3);
  assert.equal(fusion.anatomy.edges.length, 2);
  assert.ok(fusion.branches.some(edge => edge.parentId === 2 && edge.childId === 3 && edge.depth === 2));
  assert.ok(fusion.members.every(id => simulation.agents.find(member => member.id === id).fusionId === fusion.id));
});

test("2C promotes a surviving child when the root is lost and reparents its descendants", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.85 };
  const first = agent(1, { x: 100, y: 100, traits });
  const second = agent(2, { x: 106, y: 100, traits: { ...traits } });
  const third = agent(3, { x: 100, y: 112, traits: { ...traits } });
  first.segmentTrail = [{ x: 100, y: 100 }, { x: 92, y: 100 }];
  second.segmentTrail = [{ x: 106, y: 100 }, { x: 98, y: 100 }];
  third.segmentTrail = [{ x: 100, y: 112 }, { x: 92, y: 112 }];
  const simulation = world([first, second, third]);
  simulation.width = 500;
  simulation.height = 500;

  for (let tick = 0; tick < 12; tick++) {
    simulation.tick = tick;
    updateHierarchicalFusion(simulation, 1, {
      contactTicks: 2, minContactTicks: 1, contactDistance: 20
    });
  }

  first.dead = true;
  updateHierarchicalFusion(simulation, 1);
  const fusion = simulation.fusions[0];
  assert.equal(fusion.rootId, 2);
  assert.deepEqual(fusion.members, [2, 3]);
  assert.equal(fusion.branches.length, 1);
  assert.equal(fusion.branches[0].parentId, 2);
  assert.equal(fusion.branches[0].childId, 3);
  assert.equal(second.fusionRole, "root");
  assert.equal(third.fusionPartner, 2);
});

test("2C removes a branch and reconnects its descendants to the former parent", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.85 };
  const first = agent(1, { x: 100, y: 100, traits });
  const second = agent(2, { x: 106, y: 100, traits: { ...traits } });
  const third = agent(3, { x: 100, y: 112, traits: { ...traits } });
  first.segmentTrail = [{ x: 100, y: 100 }, { x: 92, y: 100 }];
  second.segmentTrail = [{ x: 106, y: 100 }, { x: 98, y: 100 }];
  third.segmentTrail = [{ x: 100, y: 112 }, { x: 92, y: 112 }];
  const simulation = world([first, second, third]);
  simulation.width = 500;
  simulation.height = 500;

  for (let tick = 0; tick < 12; tick++) {
    simulation.tick = tick;
    updateHierarchicalFusion(simulation, 1, {
      contactTicks: 2, minContactTicks: 1, contactDistance: 20
    });
  }

  assert.equal(detachHierarchicalMember(simulation, simulation.fusions[0].id, 2, "manual-test"), true);
  assert.deepEqual(simulation.fusions[0].members, [1, 3]);
  assert.equal(simulation.fusions[0].branches[0].parentId, 1);
  assert.equal(simulation.fusions[0].branches[0].childId, 3);
  assert.equal(second.fusionId ?? null, null);
  assert.equal(third.fusionPartner, 1);
});

test("fusion architecture genes select serial topology 4C without colliding with 2C", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.9 };
  const first = agent(1, { traits });
  const second = agent(2, { x: 106, traits: { ...traits } });
  const simulation = world([first, second]);

  assert.equal(canHierarchicalFuse(first, second, simulation).ok, false);
  assert.equal(canSerialFuse(first, second, simulation).ok, true);
  first.traits.fusionArchitecture = 0.97;
  second.traits.fusionArchitecture = 0.97;
  assert.equal(canSerialFuse(first, second, simulation).ok, false);
});

test("4C forms a sequential head-to-tail chain by terminal accretion", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.9 };
  const first = agent(1, { x: 100, traits });
  const second = agent(2, { x: 106, traits: { ...traits } });
  const third = agent(3, { x: 112, traits: { ...traits } });
  const simulation = world([first, second, third]);
  simulation.width = 500; simulation.height = 500;
  let sawPair = false;

  for (let tick = 0; tick < 20; tick++) {
    if (sawPair && second.fusionId != null) {
      third.x = second.x + 4;
      third.y = second.y;
      third.vx = second.vx;
      third.vy = second.vy;
    }
    const result = updateSerialFusion(simulation, 1, {
      contactTicks: 2, minContactTicks: 1, contactDistance: 20,
      maxHeadingDifference: 1.2
    });
    if (result.formed) sawPair = true;
  }

  const fusion = simulation.fusions.find(item => item.topology === "4C-serial");
  assert.ok(fusion, "serial pair should form");
  assert.deepEqual(fusion.members, [1, 2, 3]);
  assert.deepEqual(fusion.links.map(link => [link.parentId, link.childId]), [[1, 2], [2, 3]]);
  assert.deepEqual(fusion.anatomy.edges.map(edge => edge.order), [1, 2]);
  assert.equal(first.fusionRole, "lead");
  assert.equal(second.fusionRole, "transit");
  assert.equal(third.fusionRole, "terminal");
  assert.equal(first.energy > 0 && second.energy > 0 && third.energy > 0, true);
  assert.notEqual(first.genome, second.genome);
});

test("4C detaching an intermediate member reconnects the serial chain atomically", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.9 };
  const first = agent(1, { traits });
  const second = agent(2, { traits: { ...traits } });
  const third = agent(3, { traits: { ...traits } });
  const fourth = agent(4, { traits: { ...traits } });
  const simulation = world([first, second, third, fourth]);
  const fusion = {
    id: 7, topology: "4C-serial", state: "active", rootId: 1,
    members: [1, 2, 3, 4], links: [], anatomy: {}
  };
  simulation.fusions.push(fusion);
  for (const [index, member] of [first, second, third, fourth].entries()) {
    member.fusionId = 7;
    member.fusionTopology = "4C-serial";
    member.fusionRole = index === 0 ? "lead" : index === 3 ? "terminal" : "transit";
  }

  assert.equal(detachSerialMember(simulation, 7, 2, "test-detach"), true);
  assert.deepEqual(fusion.members, [1, 3, 4]);
  assert.deepEqual(fusion.links.map(link => [link.parentId, link.childId]), [[1, 3], [3, 4]]);
  assert.equal(second.fusionId, null);
  assert.equal(third.fusionPartner, 1);
  assert.equal(fourth.fusionPartner, 3);
  assert.equal(first.fusionRole, "lead");
  assert.equal(third.fusionRole, "transit");
  assert.equal(fourth.fusionRole, "terminal");
});

test("4C dissolves cleanly when fewer than two members survive", () => {
  const first = agent(1), second = agent(2);
  const simulation = world([first, second]);
  simulation.fusions.push({ id: 9, topology: "4C-serial", state: "active", rootId: 1, members: [1, 2] });
  first.fusionId = second.fusionId = 9;
  first.fusionTopology = second.fusionTopology = "4C-serial";

  assert.equal(detachSerialMember(simulation, 9, 1, "test-root-loss"), true);
  assert.equal(simulation.fusions.length, 0);
  assert.equal(second.fusionId, null);
  assert.equal(second.fusionTopology, null);
});

test("parallel update skips render-only topologies without accessing a drawing context", () => {
  const first = agent(1), second = agent(2);
  const simulation = world([first, second]);
  simulation.fusions.push({
    id: 12, topology: "2C-hierarchical", state: "active",
    rootId: 1, members: [1, 2], branches: [{ parentId: 1, childId: 2, depth: 1, attachmentIndex: 1 }]
  });
  assert.doesNotThrow(() => updateParallelFusion(simulation, 1));
});

test("fusion architecture genes reserve the highest interval for modular colonies 7C", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.97 };
  const first = agent(1, { traits });
  const second = agent(2, { x: 106, traits: { ...traits } });
  const simulation = world([first, second]);

  assert.equal(canSerialFuse(first, second, simulation).ok, false);
  assert.equal(canModularFuse(first, second, simulation).ok, true);
});

test("7C forms a hexagonal module graph and supports later modular accretion", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.97 };
  const first = agent(1, { x: 100, y: 100, traits });
  const second = agent(2, { x: 106, y: 100, traits: { ...traits } });
  const third = agent(3, { x: 112.8, y: 100, traits: { ...traits } });
  const simulation = world([first, second, third]);
  simulation.width = 500; simulation.height = 500;

  for (let tick = 0; tick < 12; tick++) {
    third.x = first.x + 12.8;
    third.y = first.y;
    third.vx = first.vx;
    third.vy = first.vy;
    updateModularFusion(simulation, 1, {
      contactTicks: 2, minContactTicks: 1, contactDistance: 20
    });
  }

  const fusion = simulation.fusions.find(item => item.topology === "7C-modular");
  assert.ok(fusion);
  assert.deepEqual(fusion.members, [1, 2, 3]);
  assert.deepEqual(fusion.modules.map(module => [module.q, module.r]), [[0, 0], [1, 0], [2, 0]]);
  assert.equal(fusion.anatomy.nodes.length, 3);
  assert.equal(fusion.anatomy.edges.length, 2);
  assert.ok(fusion.members.every(id => simulation.agents.find(member => member.id === id).fusionId === fusion.id));
});

test("7C removes a module without orphaning the graph and replaces it in the same vacancy", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.97 };
  const first = agent(1, { traits });
  const second = agent(2, { traits: { ...traits } });
  const third = agent(3, { traits: { ...traits } });
  const replacement = agent(4, { traits: { ...traits } });
  const simulation = world([first, second, third, replacement]);
  const fusion = {
    id: 17, topology: "7C-modular", state: "active", rootId: 1,
    members: [1, 2, 3],
    modules: [
      { id: 1, q: 0, r: 0, order: 0 },
      { id: 2, q: 1, r: 0, order: 1 },
      { id: 3, q: 2, r: 0, order: 2 }
    ],
    edges: [], vacancies: [], anatomy: {}
  };
  simulation.fusions.push(fusion);
  for (const member of [first, second, third]) {
    member.fusionId = 17; member.fusionTopology = "7C-modular";
  }

  assert.equal(detachModularMember(simulation, 17, 2, "module-failure"), true);
  assert.equal(fusion.members.length, 2);
  assert.equal(fusion.edges.length, 1);
  assert.equal(fusion.edges[0].type, "flexible-bridge");
  assert.equal(fusion.vacancies.length, 1);
  assert.equal(replaceModularMember(simulation, 17, 2, replacement), true);
  assert.deepEqual(fusion.members, [1, 3, 4]);
  assert.ok(fusion.modules.some(module => module.id === 4 && module.q === 1 && module.r === 0));
  assert.equal(fusion.vacancies.length, 0);
  assert.equal(fusion.edges.length, 2);
  assert.equal(replacement.fusionTopology, "7C-modular");
});

test("7C promotes a surviving module and rebases colony coordinates when its anchor is lost", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.97 };
  const first = agent(1, { traits });
  const second = agent(2, { traits: { ...traits } });
  const third = agent(3, { traits: { ...traits } });
  const simulation = world([first, second, third]);
  const fusion = {
    id: 18, topology: "7C-modular", state: "active", rootId: 1,
    members: [1, 2, 3],
    modules: [
      { id: 1, q: 0, r: 0, order: 0 },
      { id: 2, q: 1, r: 0, order: 1 },
      { id: 3, q: 1, r: -1, order: 2 }
    ],
    edges: [], vacancies: [], anatomy: {}
  };
  simulation.fusions.push(fusion);
  for (const member of [first, second, third]) {
    member.fusionId = 18; member.fusionTopology = "7C-modular";
  }

  assert.equal(detachModularMember(simulation, 18, 1, "anchor-loss"), true);
  assert.equal(fusion.rootId, 2);
  assert.deepEqual(fusion.modules.find(module => module.id === 2) && [
    fusion.modules.find(module => module.id === 2).q,
    fusion.modules.find(module => module.id === 2).r
  ], [0, 0]);
  assert.ok(fusion.edges.length >= 1);
  assert.equal(second.fusionRole, "anchor");
  assert.equal(first.fusionId, null);
});

test("7C automatically replaces a failed module when a compatible organism contacts its vacancy", () => {
  const traits = { maturity: 1, fusionAffinity: 0.5, coordination: 0.7, fusionArchitecture: 0.97 };
  const first = agent(1, { x: 100, y: 100, traits });
  const third = agent(3, { x: 112.8, y: 100, traits: { ...traits } });
  const replacement = agent(4, { x: 106.4, y: 100, traits: { ...traits } });
  const simulation = world([first, third, replacement]);
  simulation.width = 500; simulation.height = 500;
  const fusion = {
    id: 19, topology: "7C-modular", state: "active", rootId: 1,
    members: [1, 3],
    modules: [
      { id: 1, q: 0, r: 0, order: 0 },
      { id: 3, q: 2, r: 0, order: 2 }
    ],
    edges: [{ from: 1, to: 3, type: "flexible-bridge", length: 2 }],
    vacancies: [{ q: 1, r: 0, formerMemberId: 2, age: 0 }]
  };
  simulation.fusions.push(fusion);
  first.fusionId = third.fusionId = 19;
  first.fusionTopology = third.fusionTopology = "7C-modular";

  let result;
  for (let tick = 0; tick < 4; tick++) {
    result = updateModularFusion(simulation, 1, {
      contactTicks: 2, minContactTicks: 1, contactDistance: 20
    });
  }
  assert.equal(result.replaced, 1);
  assert.ok(fusion.modules.some(module => module.id === 4 && module.q === 1 && module.r === 0));
  assert.equal(fusion.vacancies.length, 0);
  assert.equal(replacement.fusionId, fusion.id);
});

test("all five fusion topologies render their anatomical connectors in the draw pass", () => {
  const organisms = Array.from({ length: 5 }, (_, index) => agent(index + 1));
  const simulation = world(organisms);
  simulation.fusions = [
    { id: 1, topology: "1A-parallel", state: "active", leaderId: 1, followerId: 2 },
    { id: 2, topology: "1B-shared-trunk", state: "active", leaderId: 1, followerId: 2 },
    { id: 3, topology: "2C-hierarchical", state: "active", branches: [{ parentId: 1, childId: 3, attachmentIndex: 1 }] },
    { id: 4, topology: "4C-serial", state: "active", links: [{ parentId: 1, childId: 4 }] },
    { id: 5, topology: "7C-modular", state: "active", edges: [{ from: 1, to: 5 }], modules: [{ id: 1 }, { id: 5 }] }
  ];
  let drawCalls = 0;
  const context = Object.fromEntries(
    ["save", "restore", "beginPath", "moveTo", "lineTo", "stroke", "arc", "fill"]
      .map(name => [name, () => { drawCalls++; }])
  );

  assert.doesNotThrow(() => drawParallelFusionLinks(context, simulation));
  assert.ok(drawCalls >= 20);
});

test("parallel simulation update never calls drawing APIs for 1B or 2C records", () => {
  const first = agent(1), second = agent(2);
  const simulation = world([first, second]);
  simulation.fusions = [
    { id: 1, topology: "1B-shared-trunk", state: "active", leaderId: 1, followerId: 2 },
    { id: 2, topology: "2C-hierarchical", state: "active", rootId: 1, members: [1, 2], branches: [{ parentId: 1, childId: 2, depth: 1, attachmentIndex: 1 }] }
  ];
  assert.doesNotThrow(() => updateParallelFusion(simulation, 1));
});
