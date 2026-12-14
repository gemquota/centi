// Anatomical fusion topologies. The first topology keeps both organisms distinct
// while coordinating their bodies into reversible parallel (1A) or shared-trunk (1B) composites.
import { sampleCentipedeTrail } from "./centipedes.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const living = organism => Boolean(organism && !organism.dead);
const massOf = organism => Math.max(0.001, Number(organism?.mass ?? organism?.baseMass ?? 1));
const radiusOf = organism => Math.max(1, Number(organism?.radius ?? organism?.phenotype?.radius ?? 2));
const affinityOf = organism => clamp(Number(organism?.traits?.fusionAffinity ?? 0.5), 0, 2);
const coordinationOf = organism => clamp(Number(organism?.traits?.coordination ?? 0.7), 0, 2);
const architectureOf = organism => clamp(Number(organism?.traits?.fusionArchitecture ?? 0.15), 0, 1);
const pairKey = (a, b) => a < b ? a + ":" + b : b + ":" + a;
const gridCellKey = (gx, gy) => gx * 1048576 + gy;

function isEligibleFreeAgent(agent, minEnergy = 0.82, minHealth = 0.45, minAffinity = 0.12) {
  if (!agent || agent.dead || agent.fusionId != null) return false;
  if (agent.pregnancy || agent.matePartner != null) return false;
  if (Number(agent.age) < 900 * Number(agent.traits?.maturity ?? 1)) return false;
  if (Number(agent.energy) < minEnergy) return false;
  if (Number(agent.health ?? 1) < minHealth) return false;
  if (affinityOf(agent) < minAffinity) return false;
  return true;
}

function buildFusionGrid(list, cellSize) {
  const inv = 1 / cellSize;
  const grid = new Map();
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    const k = gridCellKey(Math.floor(a.x * inv), Math.floor(a.y * inv));
    let bucket = grid.get(k);
    if (!bucket) { bucket = []; grid.set(k, bucket); }
    bucket.push(i);
  }
  return { grid, inv };
}

const fusionNearScratch = [];
function queryFusionGrid(gridInfo, list, agent) {
  fusionNearScratch.length = 0;
  const gx = Math.floor(agent.x * gridInfo.inv), gy = Math.floor(agent.y * gridInfo.inv);
  const grid = gridInfo.grid;
  for (let y = gy - 1; y <= gy + 1; y++) {
    for (let x = gx - 1; x <= gx + 1; x++) {
      const bucket = grid.get(gridCellKey(x, y));
      if (!bucket) continue;
      for (let k = 0; k < bucket.length; k++) fusionNearScratch.push(bucket[k]);
    }
  }
  if (fusionNearScratch.length > 1) fusionNearScratch.sort((u, v) => u - v);
  return fusionNearScratch;
}

function fastPairKinematics(first, second, contactDistance, pad, maxHeadingDifference, maxSpeedRatio) {
  const dx = second.x - first.x, dy = second.y - first.y;
  const reach = Math.max(contactDistance, radiusOf(first) + radiusOf(second) + pad);
  if (dx * dx + dy * dy > reach * reach) return false;
  if ((coordinationOf(first) + coordinationOf(second)) * 0.5 < 0.2) return false;
  const m1 = massOf(first), m2 = massOf(second);
  if (m1 > m2 * 1.8 || m2 > m1 * 1.8) return false;
  const headingA = Math.atan2(first.vy || 0, first.vx || 1);
  const headingB = Math.atan2(second.vy || 0, second.vx || 1);
  const headingDifference = Math.abs(Math.atan2(Math.sin(headingA - headingB), Math.cos(headingA - headingB)));
  if (headingDifference > maxHeadingDifference) return false;
  const speedA = Math.max(0.08, Math.hypot(first.vx || 0, first.vy || 0));
  const speedB = Math.max(0.08, Math.hypot(second.vx || 0, second.vy || 0));
  return Math.max(speedA, speedB) / Math.min(speedA, speedB) <= maxSpeedRatio;
}

function decayContacts(contacts, seen, step) {
  for (const key in contacts) {
    if (seen && seen.has(key)) continue;
    const contact = contacts[key];
    contact.ticks = Math.max(0, contact.ticks - step * 2);
    if (contact.ticks <= 0) delete contacts[key];
  }
}

function recordEvent(world, event) {
  world.fusionEvents ??= [];
  world.fusionEvents.push({ ...event, tick: Number(world.tick) || 0 });
  if (world.fusionEvents.length > 300) world.fusionEvents.splice(0, world.fusionEvents.length - 300);
}

function validateFusionPair(first, second, world, {
  minEnergy = 0.82,
  minHealth = 0.45,
  maxMassRatio = 1.8,
  minAffinity = 0.12
} = {}) {
  if (!living(first) || !living(second)) return { ok: false, reason: "organism-not-living" };
  if (first.id === second.id) return { ok: false, reason: "self-fusion" };
  if (first.fusionId != null || second.fusionId != null) return { ok: false, reason: "organism-already-fused" };
  if ((world?.fusions || []).some(fusion => fusion.state === "active" && fusion.members?.includes(first.id))) {
    return { ok: false, reason: "first-already-fused" };
  }
  if ((world?.fusions || []).some(fusion => fusion.state === "active" && fusion.members?.includes(second.id))) {
    return { ok: false, reason: "second-already-fused" };
  }
  if (first.pregnancy || second.pregnancy || first.matePartner != null || second.matePartner != null) {
    return { ok: false, reason: "reproductive-state-conflict" };
  }
  if (Number(first.age) < 900 * Number(first.traits?.maturity ?? 1)
    || Number(second.age) < 900 * Number(second.traits?.maturity ?? 1)) {
    return { ok: false, reason: "organism-not-mature" };
  }
  if (Number(first.energy) < minEnergy || Number(second.energy) < minEnergy) {
    return { ok: false, reason: "insufficient-energy" };
  }
  if (Number(first.health ?? 1) < minHealth || Number(second.health ?? 1) < minHealth) {
    return { ok: false, reason: "poor-health" };
  }
  if (affinityOf(first) < minAffinity || affinityOf(second) < minAffinity) {
    return { ok: false, reason: "insufficient-fusion-affinity" };
  }
  if ((coordinationOf(first) + coordinationOf(second)) * 0.5 < 0.2) {
    return { ok: false, reason: "insufficient-coordination" };
  }
  const ratio = massOf(first) / massOf(second);
  if (Math.max(ratio, 1 / ratio) > maxMassRatio) {
    return { ok: false, reason: "mass-mismatch" };
  }
  return { ok: true, reason: null };
}

function canFuseInBand(first, second, world, minArch, maxArch, options = {}) {
  const eligibility = validateFusionPair(first, second, world, options);
  if (!eligibility.ok) return eligibility;
  const architecture = (architectureOf(first) + architectureOf(second)) * 0.5;
  return architecture >= minArch && architecture < maxArch
    ? { ok: true, reason: null }
    : { ok: false, reason: "different-fusion-architecture" };
}

function canAccreteInBand(parent, candidate, minArch, maxArch, world, options = {}) {
  const eligibility = validateFusionPair(
    { ...parent, fusionId: null },
    { ...candidate, fusionId: null },
    { ...world, fusions: [] },
    options
  );
  if (!eligibility.ok) return eligibility;
  const architecture = (architectureOf(parent) + architectureOf(candidate)) * 0.5;
  return architecture >= minArch && architecture < maxArch
    ? { ok: true, reason: null }
    : { ok: false, reason: "different-fusion-architecture" };
}

export function canParallelFuse(first, second, world, options = {}) {
  return canFuseInBand(first, second, world, -Infinity, 0.34, options);
}

export function canSharedTrunkFuse(first, second, world, options = {}) {
  return canFuseInBand(first, second, world, 0.34, 0.67, options);
}

export function canHierarchicalFuse(first, second, world, options = {}) {
  return canFuseInBand(first, second, world, 0.67, 0.86, options);
}

export function canModularFuse(first, second, world, options = {}) {
  return canFuseInBand(first, second, world, 0.94, Infinity, options);
}

function canAccreteModular(parent, candidate, fusion, world, options = {}) {
  if (!fusion?.modules?.some(module => module.id === parent?.id) || candidate?.fusionId != null) {
    return { ok: false, reason: "invalid-modular-membership" };
  }
  return canAccreteInBand(parent, candidate, 0.94, Infinity, world, options);
}

export function canSerialFuse(first, second, world, options = {}) {
  return canFuseInBand(first, second, world, 0.86, 0.94, options);
}

function canAccreteSerial(parent, candidate, fusion, world, options = {}) {
  if (!fusion?.members?.includes(parent?.id)
    || fusion.members[fusion.members.length - 1] !== parent.id
    || candidate?.fusionId != null) {
    return { ok: false, reason: "invalid-serial-accretion" };
  }
  return canAccreteInBand(parent, candidate, 0.86, 0.94, world, options);
}

function canAccreteHierarchical(parent, candidate, fusion, world, options = {}) {
  if (!fusion?.members?.includes(parent?.id) || candidate?.fusionId != null) {
    return { ok: false, reason: "invalid-accretion-membership" };
  }
  return canAccreteInBand(parent, candidate, 0.67, Infinity, world, options);
}

function clearMemberFusionFields(member, fusionId = null, clearRenderSegments = false) {
  if (!member) return;
  if (fusionId != null && member.fusionId !== fusionId) return;
  member.fusionId = null;
  member.fusionPartner = null;
  member.fusionTopology = null;
  member.fusionRole = null;
  if (clearRenderSegments) member.fusionRenderSegments = null;
}

function detachSimplePairFusion(world, fusionId, topology, reason = "detached", clearRenderSegments = false) {
  const fusions = world.fusions || [];
  const index = fusions.findIndex(fusion => fusion.id === fusionId && fusion.topology === topology);
  if (index < 0) return false;
  const [fusion] = fusions.splice(index, 1);
  const byId = new Map((world.agents || []).map(agent => [agent.id, agent]));
  for (const id of fusion.members || []) clearMemberFusionFields(byId.get(id), fusion.id, clearRenderSegments);
  recordEvent(world, {
    type: "detached", fusionId: fusion.id, topology: fusion.topology,
    members: [...(fusion.members || [])], reason
  });
  return true;
}

export function detachParallelFusion(world, fusionId, reason = "detached") {
  return detachSimplePairFusion(world, fusionId, "1A-parallel", reason, false);
}

function detachSharedTrunkFusion(world, fusionId, reason = "detached") {
  return detachSimplePairFusion(world, fusionId, "1B-shared-trunk", reason, true);
}

function collectEligibleFreeAgents(world, excludedIds, minArch = -Infinity, maxArch = Infinity) {
  const eligible = [];
  const agents = world.agents || [];
  let minSeen = Infinity, maxSeen = -Infinity;
  for (let i = 0; i < agents.length; i++) {
    const agent = agents[i];
    if (excludedIds && excludedIds.has(agent.id)) continue;
    if (!isEligibleFreeAgent(agent)) continue;
    const arch = architectureOf(agent);
    if (arch < minArch || arch >= maxArch) continue;
    if (arch < minSeen) minSeen = arch;
    if (arch > maxSeen) maxSeen = arch;
    eligible.push(agent);
  }
  return { eligible, minArch: minSeen, maxArch: maxSeen };
}

function advancePairContact(contacts, key, first, second, step, minTicks, contactTicks) {
  const contact = contacts[key] || (contacts[key] = { firstId: first.id, secondId: second.id, ticks: 0 });
  contact.ticks += step;
  const required = Math.max(minTicks, contactTicks / Math.max(0.25, (affinityOf(first) + affinityOf(second)) * 0.5));
  return contact.ticks >= required ? contact : null;
}

function rebuildHierarchicalAnatomy(fusion) {
  fusion.anatomy = {
    nodes: fusion.members.map(id => ({
      id, organismId: id, role: id === fusion.rootId ? "root" : "branch",
      depth: id === fusion.rootId ? 0 : fusion.branches.find(edge => edge.childId === id)?.depth ?? 1
    })),
    edges: fusion.branches.map(edge => ({
      from: edge.parentId, to: edge.childId, type: "hierarchical-branch",
      depth: edge.depth, attachmentIndex: edge.attachmentIndex
    }))
  };
}

export function detachHierarchicalMember(world, fusionId, memberId, reason = "detached") {
  const fusion = (world.fusions || []).find(item => item.id === fusionId && item.topology === "2C-hierarchical");
  if (!fusion || !fusion.members.includes(memberId)) return false;
  const byId = new Map((world.agents || []).map(agent => [agent.id, agent]));
  const member = byId.get(memberId);
  const parentEdge = fusion.branches.find(edge => edge.childId === memberId);

  if (memberId === fusion.rootId) {
    const directChildren = fusion.branches
      .filter(edge => edge.parentId === memberId)
      .map(edge => edge.childId)
      .sort((a, b) => a - b);
    const newRootId = directChildren[0] ?? fusion.members.find(id => id !== memberId);
    if (newRootId == null) {
      for (const id of fusion.members) clearMemberFusionFields(byId.get(id), fusion.id);
      world.fusions.splice(world.fusions.indexOf(fusion), 1);
      recordEvent(world, { type: "group-dissolved", fusionId, topology: fusion.topology, members: [memberId], reason });
      return true;
    }
    fusion.rootId = newRootId;
    fusion.branches = fusion.branches.filter(edge => edge.childId !== memberId && edge.childId !== newRootId);
    for (const edge of fusion.branches) {
      if (edge.parentId === memberId) {
        edge.parentId = newRootId;
        edge.depth = 1;
      }
    }
  } else {
    const newParentId = parentEdge?.parentId ?? fusion.rootId;
    fusion.branches = fusion.branches.filter(edge => edge.childId !== memberId);
    for (const edge of fusion.branches) {
      if (edge.parentId === memberId) {
        edge.parentId = newParentId;
        edge.depth = parentEdge?.depth ?? 1;
      }
    }
  }

  fusion.members = fusion.members.filter(id => id !== memberId);
  clearMemberFusionFields(member, fusion.id);

  if (fusion.members.length < 2) {
    for (const id of fusion.members) clearMemberFusionFields(byId.get(id), fusion.id);
    world.fusions.splice(world.fusions.indexOf(fusion), 1);
    recordEvent(world, { type: "group-dissolved", fusionId, topology: fusion.topology, members: [...fusion.members, memberId], reason });
    return true;
  }

  rebuildHierarchicalAnatomy(fusion);
  for (const id of fusion.members) {
    const organism = byId.get(id);
    if (!organism) continue;
    organism.fusionId = fusion.id;
    organism.fusionTopology = fusion.topology;
    organism.fusionRole = id === fusion.rootId ? "root" : "branch";
    organism.fusionPartner = fusion.branches.find(edge => edge.childId === id)?.parentId ?? null;
  }
  recordEvent(world, {
    type: "member-detached", fusionId, topology: fusion.topology,
    memberId, newRootId: fusion.rootId, members: [...fusion.members], reason
  });
  return true;
}

function translateBody(agent, dx, dy) {
  for (const key of ["segmentTrail", "trail", "bodySegments"]) {
    const points = agent[key];
    if (Array.isArray(points)) {
      for (const point of points) {
        point.x += dx;
        point.y += dy;
      }
    }
  }
}

function formParallelFusion(world, first, second, contact) {
  world.fusions ??= [];
  world.nextFusionId ??= 1;
  const leader = first.id < second.id ? first : second;
  const follower = leader === first ? second : first;
  const fusion = {
    id: world.nextFusionId++,
    topology: "1A-parallel",
    members: [leader.id, follower.id],
    leaderId: leader.id,
    followerId: follower.id,
    side: ((leader.id + follower.id) % 2) ? 1 : -1,
    anatomy: {
      nodes: [
        { organismId: leader.id, segmentOwnerId: leader.id, axis: "longitudinal", lateralOffset: 0 },
        { organismId: follower.id, segmentOwnerId: follower.id, axis: "longitudinal", lateralOffset: ((leader.id + follower.id) % 2) ? 1 : -1 }
      ],
      edges: [
        { from: leader.id, to: follower.id, type: "parallel-lateral-bridge", side: ((leader.id + follower.id) % 2) ? 1 : -1 }
      ]
    },
    resourceMode: "independent",
    segmentOwnership: "individual",
    state: "active",
    formedAt: Number(world.tick) || 0,
    age: 0,
    contactTicks: contact.ticks,
    strain: 0
  };
  world.fusions.push(fusion);
  leader.fusionId = follower.fusionId = fusion.id;
  leader.fusionPartner = follower.id;
  follower.fusionPartner = leader.id;
  leader.fusionTopology = follower.fusionTopology = fusion.topology;
  leader.fusionRole = "leader";
  follower.fusionRole = "follower";
  recordEvent(world, {
    type: "formed", fusionId: fusion.id, topology: fusion.topology,
    members: [...fusion.members]
  });
  return fusion;
}

// Sustained, aligned contact forms a side-by-side composite. The leader and follower
// remain independent organisms with separate genomes, energy, health and body segments.
export function updateParallelFusion(world, dt = 1, {
  contactTicks = 180,
  contactDistance = 16,
  maxHeadingDifference = 0.62,
  maxSpeedRatio = 2.1,
  maxActiveFusions = 120
} = {}) {
  const step = Math.max(0, Number(dt) || 0);
  world.fusions ??= [];
  world.fusionContacts1A ??= {};
  let formed = 0, detached = 0, coordinated = 0;
  let activeCount = 0;
  let byId = null;

  // Maintain existing composites before considering new contacts.
  const fusionsSnapshot = world.fusions.length ? [...world.fusions] : [];
  for (let fi = 0; fi < fusionsSnapshot.length; fi++) {
    const fusion = fusionsSnapshot[fi];
    if (fusion.topology !== "1A-parallel" || fusion.state !== "active") continue;
    if (!byId) byId = new Map((world.agents || []).map(agent => [agent.id, agent]));
    const leader = byId.get(fusion.leaderId), follower = byId.get(fusion.followerId);
    if (!living(leader) || !living(follower)) {
      detachParallelFusion(world, fusion.id, "member-unavailable");
      detached++;
      continue;
    }
    if (leader.energy < 0.22 || follower.energy < 0.22
      || leader.health < 0.22 || follower.health < 0.22) {
      detachParallelFusion(world, fusion.id, "member-condition");
      detached++;
      continue;
    }

    activeCount++;
    fusion.age += step;
    const heading = Math.atan2(leader.vy || 0, leader.vx || 1);
    const sideX = -Math.sin(heading), sideY = Math.cos(heading);
    const gap = (radiusOf(leader) + radiusOf(follower)) * 0.82 + 1.5;
    const margin = radiusOf(follower) * 1.5;
    const rawX = leader.x + sideX * gap * fusion.side;
    const rawY = leader.y + sideY * gap * fusion.side;
    const targetX = Number.isFinite(world.width) ? clamp(rawX, margin, Math.max(margin, world.width - margin)) : rawX;
    const targetY = Number.isFinite(world.height) ? clamp(rawY, margin, Math.max(margin, world.height - margin)) : rawY;
    const dx = targetX - follower.x, dy = targetY - follower.y;
    translateBody(follower, dx, dy);
    follower.x = targetX;
    follower.y = targetY;
    follower.vx = leader.vx;
    follower.vy = leader.vy;

    // Each member pays its own coordination cost; no pooled or duplicated energy.
    const cost = 0.000018 * step / Math.max(0.35, coordinationOf(leader) + coordinationOf(follower));
    leader.energy = Math.max(0, leader.energy - cost);
    follower.energy = Math.max(0, follower.energy - cost);
    leader.fusionPartner = follower.id;
    follower.fusionPartner = leader.id;
    coordinated++;
  }

  if (activeCount >= maxActiveFusions) {
    return { active: activeCount, formed, detached, coordinated };
  }

  const activeMembers = new Set();
  for (let fi = 0; fi < world.fusions.length; fi++) {
    const fusion = world.fusions[fi];
    if (fusion.state === "active") {
      for (const id of fusion.members || []) activeMembers.add(id);
    }
  }

  const { eligible } = collectEligibleFreeAgents(world, activeMembers, -Infinity, 0.68);

  let seen = null;
  if (eligible.length >= 2) {
    const cellSize = Math.max(24, contactDistance * 2);
    const gridInfo = buildFusionGrid(eligible, cellSize);
    seen = new Set();
    for (let i = 0; i < eligible.length; i++) {
      if (formed + activeCount >= maxActiveFusions) break;
      const first = eligible[i];
      if (first.fusionId != null || activeMembers.has(first.id)) continue;
      const a1 = architectureOf(first);
      const near = queryFusionGrid(gridInfo, eligible, first);
      for (let ni = 0; ni < near.length; ni++) {
        const second = eligible[near[ni]];
        if (second.id <= first.id || second.fusionId != null || activeMembers.has(second.id)) continue;
        if ((a1 + architectureOf(second)) * 0.5 >= 0.34) continue;
        if (!fastPairKinematics(first, second, contactDistance, 7, maxHeadingDifference, maxSpeedRatio)) continue;

        const key = pairKey(first.id, second.id);
        seen.add(key);
        const contact = advancePairContact(world.fusionContacts1A, key, first, second, step, 60, contactTicks);
        if (contact) {
          formParallelFusion(world, first, second, contact);
          activeMembers.add(first.id);
          activeMembers.add(second.id);
          delete world.fusionContacts1A[key];
          formed++;
          if (formed + activeCount >= maxActiveFusions) break;
        }
      }
    }
  }

  decayContacts(world.fusionContacts1A, seen, step);
  return { active: activeCount + formed, formed, detached, coordinated };
}

function formSharedTrunkFusion(world, first, second, contact) {
  world.fusions ??= [];
  world.nextFusionId ??= 1;
  const leader = first.id < second.id ? first : second;
  const follower = leader === first ? second : first;
  const side = ((leader.id + follower.id) % 2) ? 1 : -1;
  const segmentCount = Math.max(2, Math.min(64, Math.round(((leader.segments || 1) + (follower.segments || 1)) * 0.5)));
  const trunkNodeId = "trunk:" + world.nextFusionId;
  const fusion = {
    id: world.nextFusionId++,
    topology: "1B-shared-trunk",
    members: [leader.id, follower.id],
    leaderId: leader.id,
    followerId: follower.id,
    side,
    state: "active",
    formedAt: Number(world.tick) || 0,
    age: 0,
    contactTicks: contact.ticks,
    strain: 0,
    anatomy: {
      nodes: [
        { id: leader.id, organismId: leader.id, role: "original-head" },
        { id: follower.id, organismId: follower.id, role: "original-head" },
        { id: trunkNodeId, role: "shared-trunk", segmentOwnerIds: [leader.id, follower.id] }
      ],
      edges: [
        { from: leader.id, to: trunkNodeId, type: "head-to-shared-trunk" },
        { from: follower.id, to: trunkNodeId, type: "head-to-shared-trunk" }
      ]
    },
    resourceMode: "independent",
    segmentOwnership: "single-owner-per-shared-segment",
    sharedTrunk: {
      nodeId: trunkNodeId,
      ownerId: trunkNodeId,
      ownerType: "fusion-component",
      segmentCount,
      points: [],
      segmentOwners: Array.from({ length: segmentCount - 1 }, (_, index) => index % 2 ? follower.id : leader.id)
    }
  };
  world.fusions.push(fusion);
  leader.fusionId = follower.fusionId = fusion.id;
  leader.fusionPartner = follower.id;
  follower.fusionPartner = leader.id;
  leader.fusionTopology = follower.fusionTopology = fusion.topology;
  leader.fusionRole = "trunk-owner";
  follower.fusionRole = "secondary-head";
  leader.fusionRenderSegments = segmentCount;
  follower.fusionRenderSegments = 1;
  recordEvent(world, {
    type: "formed", fusionId: fusion.id, topology: fusion.topology,
    members: [...fusion.members]
  });
  return fusion;
}

// 1B keeps both original heads but resolves the posterior anatomy into one shared,
// single-owner trunk. The trunk's segment provenance alternates between the members.
export function updateSharedTrunkFusion(world, dt = 1, {
  contactTicks = 180,
  contactDistance = 16,
  maxHeadingDifference = 0.52,
  maxSpeedRatio = 1.8,
  maxActiveFusions = 120
} = {}) {
  const step = Math.max(0, Number(dt) || 0);
  world.fusions ??= [];
  world.fusionContacts1B ??= {};
  let formed = 0, detached = 0, coordinated = 0;
  let activeCount = 0;
  let byId = null;

  const fusionsSnapshot = world.fusions.length ? [...world.fusions] : [];
  for (let fi = 0; fi < fusionsSnapshot.length; fi++) {
    const fusion = fusionsSnapshot[fi];
    if (fusion.topology !== "1B-shared-trunk" || fusion.state !== "active") continue;
    if (!byId) byId = new Map((world.agents || []).map(agent => [agent.id, agent]));
    const leader = byId.get(fusion.leaderId), follower = byId.get(fusion.followerId);
    if (!living(leader) || !living(follower)) {
      detachSharedTrunkFusion(world, fusion.id, "member-unavailable");
      detached++;
      continue;
    }
    if (leader.energy < 0.22 || follower.energy < 0.22
      || leader.health < 0.22 || follower.health < 0.22) {
      detachSharedTrunkFusion(world, fusion.id, "member-condition");
      detached++;
      continue;
    }

    activeCount++;
    fusion.age += step;
    const heading = Math.atan2(leader.vy || 0, leader.vx || 1);
    const sideX = -Math.sin(heading), sideY = Math.cos(heading);
    const centerX = (leader.x + follower.x) * 0.5;
    const centerY = (leader.y + follower.y) * 0.5;
    const gap = (radiusOf(leader) + radiusOf(follower)) * 0.68 + 1.2;
    const margin = Math.max(radiusOf(leader), radiusOf(follower)) * 1.5;
    const targets = [
      { agent: leader, x: centerX + sideX * gap * 0.5 * fusion.side, y: centerY + sideY * gap * 0.5 * fusion.side },
      { agent: follower, x: centerX - sideX * gap * 0.5 * fusion.side, y: centerY - sideY * gap * 0.5 * fusion.side }
    ];
    for (const target of targets) {
      const x = Number.isFinite(world.width) ? clamp(target.x, margin, Math.max(margin, world.width - margin)) : target.x;
      const y = Number.isFinite(world.height) ? clamp(target.y, margin, Math.max(margin, world.height - margin)) : target.y;
      const dx = x - target.agent.x, dy = y - target.agent.y;
      translateBody(target.agent, dx, dy);
      target.agent.x = x;
      target.agent.y = y;
      target.agent.vx = leader.vx;
      target.agent.vy = leader.vy;
    }
    const cost = 0.000024 * step / Math.max(0.35, coordinationOf(leader) + coordinationOf(follower));
    leader.energy = Math.max(0, leader.energy - cost);
    follower.energy = Math.max(0, follower.energy - cost);
    leader.fusionRenderSegments = fusion.sharedTrunk.segmentCount;
    follower.fusionRenderSegments = 1;
    coordinated++;
  }

  if (activeCount >= maxActiveFusions) return { active: activeCount, formed, detached, coordinated };

  const activeMembers = new Set();
  for (let fi = 0; fi < world.fusions.length; fi++) {
    const fusion = world.fusions[fi];
    if (fusion.state === "active") for (const id of fusion.members || []) activeMembers.add(id);
  }

  const { eligible, minArch, maxArch } = collectEligibleFreeAgents(world, activeMembers);

  let seen = null;
  if (eligible.length >= 2 && maxArch >= 0.34 && minArch < 0.67) {
    const cellSize = Math.max(24, contactDistance * 2);
    const gridInfo = buildFusionGrid(eligible, cellSize);
    seen = new Set();
    for (let i = 0; i < eligible.length; i++) {
      if (formed + activeCount >= maxActiveFusions) break;
      const first = eligible[i];
      if (first.fusionId != null || activeMembers.has(first.id)) continue;
      const a1 = architectureOf(first);
      const near = queryFusionGrid(gridInfo, eligible, first);
      for (let ni = 0; ni < near.length; ni++) {
        const second = eligible[near[ni]];
        if (second.id <= first.id || second.fusionId != null || activeMembers.has(second.id)) continue;
        const arch = (a1 + architectureOf(second)) * 0.5;
        if (arch < 0.34 || arch >= 0.67) continue;
        if (!fastPairKinematics(first, second, contactDistance, 7, maxHeadingDifference, maxSpeedRatio)) continue;

        const key = pairKey(first.id, second.id);
        seen.add(key);
        const contact = advancePairContact(world.fusionContacts1B, key, first, second, step, 60, contactTicks);
        if (contact) {
          formSharedTrunkFusion(world, first, second, contact);
          activeMembers.add(first.id);
          activeMembers.add(second.id);
          delete world.fusionContacts1B[key];
          formed++;
          if (formed + activeCount >= maxActiveFusions) break;
        }
      }
    }
  }

  decayContacts(world.fusionContacts1B, seen, step);
  return { active: activeCount + formed, formed, detached, coordinated };
}

export function updateSharedTrunkGeometry(world) {
  const byId = new Map((world.agents || []).map(agent => [agent.id, agent]));
  let updated = 0;
  for (const fusion of world.fusions || []) {
    if (fusion.topology !== "1B-shared-trunk" || fusion.state !== "active") continue;
    const leader = byId.get(fusion.leaderId), follower = byId.get(fusion.followerId);
    if (!living(leader) || !living(follower)) continue;
    const count = Math.max(2, Math.min(64, Math.round(((leader.segments || 1) + (follower.segments || 1)) * 0.5)));
    const spacing = Math.max(2, ((radiusOf(leader) + radiusOf(follower)) * 0.5) * 0.56);
    const heading = Math.atan2(leader.vy || 0, leader.vx || 1);
    const points = [{ x: leader.x, y: leader.y, angle: heading, ownerId: leader.id }];
    for (let index = 1; index < count; index++) {
      const a = sampleCentipedeTrail(leader.segmentTrail?.length ? leader.segmentTrail : [{ x: leader.x, y: leader.y }], index * spacing);
      const b = sampleCentipedeTrail(follower.segmentTrail?.length ? follower.segmentTrail : [{ x: follower.x, y: follower.y }], index * spacing);
      const x = (a.x + b.x) * 0.5, y = (a.y + b.y) * 0.5;
      const previous = points[points.length - 1];
      points.push({
        x, y, angle: Math.atan2(y - previous.y, x - previous.x),
        ownerId: index % 2 ? leader.id : follower.id
      });
    }
    fusion.sharedTrunk.segmentCount = points.length;
    fusion.sharedTrunk.points = points.slice(1);
    fusion.sharedTrunk.segmentOwners = points.slice(1).map(point => point.ownerId);
    leader.bodySegments = points;
    follower.bodySegments = [{ x: follower.x, y: follower.y, angle: heading }];
    leader.fusionRenderSegments = points.length;
    follower.fusionRenderSegments = 1;
    updated++;
  }
  return { updated };
}

function formHierarchicalFusion(world, first, second, contact) {
  world.fusions ??= [];
  world.nextFusionId ??= 1;
  const root = first.id < second.id ? first : second;
  const child = root === first ? second : first;
  const branch = {
    parentId: root.id,
    childId: child.id,
    depth: 1,
    side: ((root.id + child.id) % 2) ? 1 : -1,
    attachmentIndex: Math.max(1, Math.floor((root.segments || 1) * 0.42))
  };
  const fusion = {
    id: world.nextFusionId++,
    topology: "2C-hierarchical",
    rootId: root.id,
    members: [root.id, child.id],
    branches: [branch],
    anatomy: {
      nodes: [
        { id: root.id, organismId: root.id, role: "root", depth: 0 },
        { id: child.id, organismId: child.id, role: "branch", depth: 1 }
      ],
      edges: [{ from: root.id, to: child.id, type: "hierarchical-branch", depth: 1, attachmentIndex: branch.attachmentIndex }]
    },
    state: "active",
    formedAt: Number(world.tick) || 0,
    age: 0,
    contactTicks: contact.ticks,
    resourceMode: "independent",
    segmentOwnership: "per-member",
    strain: 0
  };
  world.fusions.push(fusion);
  root.fusionId = child.fusionId = fusion.id;
  root.fusionPartner = null;
  child.fusionPartner = root.id;
  root.fusionTopology = child.fusionTopology = fusion.topology;
  root.fusionRole = "root";
  child.fusionRole = "branch";
  recordEvent(world, {
    type: "formed", fusionId: fusion.id, topology: fusion.topology,
    members: [...fusion.members]
  });
  return fusion;
}

function addHierarchicalBranch(world, fusion, parent, candidate, contact) {
  const parentDepth = fusion.branches.find(edge => edge.childId === parent.id)?.depth ?? 0;
  const branch = {
    parentId: parent.id,
    childId: candidate.id,
    depth: parentDepth + 1,
    side: ((parent.id + candidate.id) % 2) ? 1 : -1,
    attachmentIndex: Math.max(1, Math.floor((parent.segments || 1) * 0.42))
  };
  fusion.members.push(candidate.id);
  fusion.branches.push(branch);
  rebuildHierarchicalAnatomy(fusion);
  candidate.fusionId = fusion.id;
  candidate.fusionPartner = parent.id;
  candidate.fusionTopology = fusion.topology;
  candidate.fusionRole = "branch";
  recordEvent(world, {
    type: "member-added", fusionId: fusion.id, topology: fusion.topology,
    parentId: parent.id, memberId: candidate.id, depth: branch.depth
  });
  return branch;
}

export function updateHierarchicalFusion(world, dt = 1, {
  contactTicks = 180,
  minContactTicks = 60,
  contactDistance = 16,
  maxHeadingDifference = 0.62,
  maxSpeedRatio = 2.1,
  maxMembers = 8,
  maxActiveFusions = 80
} = {}) {
  const step = Math.max(0, Number(dt) || 0);
  world.fusions ??= [];
  world.fusionContacts2C ??= {};
  let formed = 0, accreted = 0, detached = 0, coordinated = 0;
  let byId = null;

  // Maintain existing trees. A lost root is replaced by its first surviving child;
  // a lost branch is removed and its children are reparented to the branch's parent.
  const fusionsSnapshot = world.fusions.length ? [...world.fusions] : [];
  for (let fi = 0; fi < fusionsSnapshot.length; fi++) {
    const fusion = fusionsSnapshot[fi];
    if (fusion.topology !== "2C-hierarchical" || fusion.state !== "active") continue;
    if (!byId) byId = new Map((world.agents || []).map(agent => [agent.id, agent]));
    const memberCheckOrder = [...fusion.members].filter(id => id !== fusion.rootId).concat(fusion.rootId);
    for (const memberId of memberCheckOrder) {
      const member = byId.get(memberId);
      if (!living(member) || member.energy < 0.22 || member.health < 0.22) {
        if (detachHierarchicalMember(world, fusion.id, memberId, !living(member) ? "member-unavailable" : "member-condition")) detached++;
      }
    }
    if (!world.fusions.includes(fusion)) continue;
    const root = byId.get(fusion.rootId);
    if (!living(root)) {
      if (detachHierarchicalMember(world, fusion.id, fusion.rootId, "root-unavailable")) detached++;
    }
    if (!world.fusions.includes(fusion)) continue;

    const currentRoot = byId.get(fusion.rootId);
    if (!living(currentRoot)) continue;
    fusion.age += step;
    const heading = Math.atan2(currentRoot.vy || 0, currentRoot.vx || 1);
    const sideX = -Math.sin(heading), sideY = Math.cos(heading);
    const forwardX = Math.cos(heading), forwardY = Math.sin(heading);

    for (const branch of [...fusion.branches].sort((a, b) => a.depth - b.depth)) {
      const parent = byId.get(branch.parentId), child = byId.get(branch.childId);
      if (!living(parent) || !living(child)) continue;
      const spacing = Math.max(2, radiusOf(parent) * 0.56);
      const anchor = sampleCentipedeTrail(
        parent.segmentTrail?.length ? parent.segmentTrail : [{ x: parent.x, y: parent.y }],
        Math.max(1, branch.attachmentIndex) * spacing
      );
      const gap = radiusOf(parent) + radiusOf(child) + 1.5;
      const rawX = anchor.x + sideX * gap * branch.side + forwardX * gap * 0.2;
      const rawY = anchor.y + sideY * gap * branch.side + forwardY * gap * 0.2;
      const margin = radiusOf(child) * 1.5;
      const x = Number.isFinite(world.width) ? clamp(rawX, margin, Math.max(margin, world.width - margin)) : rawX;
      const y = Number.isFinite(world.height) ? clamp(rawY, margin, Math.max(margin, world.height - margin)) : rawY;
      const dx = x - child.x, dy = y - child.y;
      translateBody(child, dx, dy);
      child.x = x; child.y = y;
      child.vx = currentRoot.vx; child.vy = currentRoot.vy;
      child.fusionRole = "branch"; child.fusionPartner = parent.id;
    }

    for (const memberId of fusion.members) {
      const member = byId.get(memberId);
      if (!living(member)) continue;
      member.fusionId = fusion.id;
      member.fusionTopology = fusion.topology;
      member.fusionRole = memberId === fusion.rootId ? "root" : "branch";
      const cost = 0.000026 * step / Math.max(0.35, coordinationOf(member) * fusion.members.length);
      member.energy = Math.max(0, member.energy - cost);
      coordinated++;
    }
  }

  const activeGroups = [];
  for (let fi = 0; fi < world.fusions.length; fi++) {
    const fusion = world.fusions[fi];
    if (fusion.topology === "2C-hierarchical" && fusion.state === "active") activeGroups.push(fusion);
  }
  let activeGroupCount = activeGroups.length;

  const eligibleFree = [];
  const agents = world.agents || [];
  for (let i = 0; i < agents.length; i++) {
    const agent = agents[i];
    if (!isEligibleFreeAgent(agent)) continue;
    if (architectureOf(agent) < 0.34) continue;
    eligibleFree.push(agent);
  }

  const requiredTicks = (a, b) => Math.max(minContactTicks, contactTicks / Math.max(0.25, (affinityOf(a) + affinityOf(b)) * 0.5));
  let seen = null;
  const cellSize = Math.max(24, contactDistance * 2);

  // First form two-member roots from uncommitted organisms.
  if (eligibleFree.length >= 2 && activeGroupCount < maxActiveFusions) {
    seen = new Set();
    const gridInfo = buildFusionGrid(eligibleFree, cellSize);
    for (let i = 0; i < eligibleFree.length; i++) {
      if (activeGroupCount >= maxActiveFusions) break;
      const first = eligibleFree[i];
      if (first.fusionId != null) continue;
      const a1 = architectureOf(first);
      const near = queryFusionGrid(gridInfo, eligibleFree, first);
      for (let ni = 0; ni < near.length; ni++) {
        const second = eligibleFree[near[ni]];
        if (second.id <= first.id || second.fusionId != null) continue;
        const arch = (a1 + architectureOf(second)) * 0.5;
        if (arch < 0.67 || arch >= 0.86) continue;
        if (!fastPairKinematics(first, second, contactDistance, 7, maxHeadingDifference, maxSpeedRatio)) continue;
        const key = "pair:" + pairKey(first.id, second.id);
        seen.add(key);
        const contact = world.fusionContacts2C[key] || (world.fusionContacts2C[key] = {
          kind: "pair", firstId: first.id, secondId: second.id, ticks: 0
        });
        contact.ticks += step;
        if (contact.ticks >= requiredTicks(first, second)) {
          const created = formHierarchicalFusion(world, first, second, contact);
          activeGroups.push(created);
          delete world.fusionContacts2C[key];
          formed++;
          activeGroupCount++;
          break;
        }
      }
    }
  }

  // Then accrete free organisms onto the nearest compatible member of an existing tree.
  if (activeGroups.length > 0 && eligibleFree.length > 0) {
    if (!seen) seen = new Set();
    const groupByMember = new Map();
    const parentAgents = [];
    for (let gi = 0; gi < activeGroups.length; gi++) {
      const fusion = activeGroups[gi];
      if (fusion.members.length >= maxMembers) continue;
      for (const id of fusion.members) groupByMember.set(id, fusion);
    }
    if (groupByMember.size > 0) {
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        if (living(a) && a.fusionTopology === "2C-hierarchical" && groupByMember.has(a.id)) parentAgents.push(a);
      }
    }
    if (parentAgents.length > 0) {
      const parentGrid = buildFusionGrid(parentAgents, cellSize);
      for (let ci = 0; ci < eligibleFree.length; ci++) {
        const candidate = eligibleFree[ci];
        if (candidate.fusionId != null) continue;
        let best = null;
        const nearParents = queryFusionGrid(parentGrid, parentAgents, candidate);
        for (let ni = 0; ni < nearParents.length; ni++) {
          const parent = parentAgents[nearParents[ni]];
          const fusion = groupByMember.get(parent.id);
          if (!fusion || fusion.members.length >= maxMembers) continue;
          if ((architectureOf(parent) + architectureOf(candidate)) * 0.5 < 0.67) continue;
          if (!fastPairKinematics(parent, candidate, contactDistance, 7, maxHeadingDifference, maxSpeedRatio)) continue;
          if (!canAccreteHierarchical(parent, candidate, fusion, world).ok) continue;
          const distance = Math.hypot(candidate.x - parent.x, candidate.y - parent.y);
          if (!best || distance < best.distance) best = { parent, fusion, distance };
        }
        if (!best) continue;
        const key = "group:" + best.fusion.id + ":" + candidate.id;
        seen.add(key);
        const contact = world.fusionContacts2C[key] || (world.fusionContacts2C[key] = {
          kind: "accretion", fusionId: best.fusion.id, parentId: best.parent.id,
          candidateId: candidate.id, ticks: 0
        });
        if (contact.parentId !== best.parent.id) {
          contact.parentId = best.parent.id;
          contact.ticks = 0;
        }
        contact.ticks += step;
        if (contact.ticks >= requiredTicks(best.parent, candidate)) {
          addHierarchicalBranch(world, best.fusion, best.parent, candidate, contact);
          delete world.fusionContacts2C[key];
          accreted++;
        }
      }
    }
  }

  decayContacts(world.fusionContacts2C, seen, step);
  return { active: activeGroupCount, formed, accreted, detached, coordinated };
}

function rebuildSerialAnatomy(fusion) {
  fusion.links = fusion.members.slice(1).map((id, index) => ({
    parentId: fusion.members[index],
    childId: id,
    order: index + 1,
    type: "serial-head-to-tail"
  }));
  fusion.anatomy = {
    nodes: fusion.members.map((id, index) => ({
      id, organismId: id, role: index === 0 ? "lead" : index === fusion.members.length - 1 ? "terminal" : "transit",
      order: index
    })),
    edges: fusion.links.map(link => ({
      from: link.parentId, to: link.childId, type: link.type, order: link.order
    }))
  };
}

export function detachSerialMember(world, fusionId, memberId, reason = "detached") {
  const index = (world.fusions || []).findIndex(item => item.id === fusionId && item.topology === "4C-serial");
  if (index < 0) return false;
  const fusion = world.fusions[index];
  const memberIndex = fusion.members.indexOf(memberId);
  if (memberIndex < 0) return false;
  const member = (world.agents || []).find(agent => agent.id === memberId);
  fusion.members.splice(memberIndex, 1);
  clearMemberFusionFields(member, fusion.id);
  if (fusion.members.length < 2) {
    const agents = world.agents || [];
    for (const id of fusion.members) clearMemberFusionFields(agents.find(agent => agent.id === id), fusion.id);
    world.fusions.splice(index, 1);
    recordEvent(world, { type: "group-dissolved", fusionId, topology: fusion.topology, members: [memberId], reason });
    return true;
  }
  fusion.rootId = fusion.members[0];
  rebuildSerialAnatomy(fusion);
  const byId = new Map((world.agents || []).map(agent => [agent.id, agent]));
  fusion.members.forEach((id, order) => {
    const organism = byId.get(id);
    if (!organism) return;
    organism.fusionId = fusion.id;
    organism.fusionTopology = fusion.topology;
    organism.fusionRole = order === 0 ? "lead" : order === fusion.members.length - 1 ? "terminal" : "transit";
    organism.fusionPartner = order ? fusion.members[order - 1] : null;
  });
  recordEvent(world, {
    type: "member-detached", fusionId, topology: fusion.topology,
    memberId, members: [...fusion.members], newRootId: fusion.rootId, reason
  });
  return true;
}

function formSerialFusion(world, first, second, contact) {
  world.fusions ??= [];
  world.nextFusionId ??= 1;
  const ordered = first.id < second.id ? [first, second] : [second, first];
  const fusion = {
    id: world.nextFusionId++,
    topology: "4C-serial",
    rootId: ordered[0].id,
    members: ordered.map(agent => agent.id),
    links: [],
    anatomy: { nodes: [], edges: [] },
    state: "active",
    formedAt: Number(world.tick) || 0,
    age: 0,
    contactTicks: contact.ticks,
    resourceMode: "independent",
    segmentOwnership: "per-member",
    strain: 0
  };
  rebuildSerialAnatomy(fusion);
  world.fusions.push(fusion);
  ordered.forEach((agent, index) => {
    agent.fusionId = fusion.id;
    agent.fusionTopology = fusion.topology;
    agent.fusionRole = index === 0 ? "lead" : "terminal";
    agent.fusionPartner = index ? ordered[index - 1].id : null;
  });
  recordEvent(world, { type: "formed", fusionId: fusion.id, topology: fusion.topology, members: [...fusion.members] });
  return fusion;
}

function appendSerialMember(world, fusion, parent, candidate, contact) {
  fusion.members.push(candidate.id);
  rebuildSerialAnatomy(fusion);
  candidate.fusionId = fusion.id;
  candidate.fusionTopology = fusion.topology;
  candidate.fusionRole = "terminal";
  candidate.fusionPartner = parent.id;
  parent.fusionRole = "transit";
  recordEvent(world, {
    type: "member-added", fusionId: fusion.id, topology: fusion.topology,
    parentId: parent.id, memberId: candidate.id, order: fusion.members.length - 1,
    contactTicks: contact.ticks
  });
}

export function updateSerialFusion(world, dt = 1, {
  contactTicks = 210,
  minContactTicks = 70,
  contactDistance = 17,
  maxHeadingDifference = 0.5,
  maxSpeedRatio = 1.8,
  maxMembers = 8,
  maxActiveFusions = 80
} = {}) {
  const step = Math.max(0, Number(dt) || 0);
  world.fusions ??= [];
  world.fusionContacts4C ??= {};
  let formed = 0, accreted = 0, detached = 0, coordinated = 0;
  let byId = null;

  const fusionsSnapshot = world.fusions.length ? [...world.fusions] : [];
  for (let fi = 0; fi < fusionsSnapshot.length; fi++) {
    const fusion = fusionsSnapshot[fi];
    if (fusion.topology !== "4C-serial" || fusion.state !== "active") continue;
    if (!byId) byId = new Map((world.agents || []).map(agent => [agent.id, agent]));
    for (const memberId of [...fusion.members].slice(1).concat(fusion.members[0])) {
      const member = byId.get(memberId);
      if (!living(member) || member.energy < 0.22 || member.health < 0.22) {
        if (detachSerialMember(world, fusion.id, memberId, !living(member) ? "member-unavailable" : "member-condition")) detached++;
      }
    }
    if (!world.fusions.includes(fusion)) continue;
    fusion.age += step;
    for (let index = 1; index < fusion.members.length; index++) {
      const parent = byId.get(fusion.members[index - 1]), child = byId.get(fusion.members[index]);
      if (!living(parent) || !living(child)) continue;
      const spacing = Math.max(2, radiusOf(parent) * 0.56);
      const trail = parent.segmentTrail?.length ? parent.segmentTrail : [{ x: parent.x, y: parent.y }];
      const tail = sampleCentipedeTrail(trail, Math.max(1, Number(parent.segments) || 1) * spacing);
      const heading = Math.atan2(parent.vy || 0, parent.vx || 1);
      const gap = radiusOf(parent) + radiusOf(child) + 1.5;
      const targetX = tail.x - Math.cos(heading) * gap;
      const targetY = tail.y - Math.sin(heading) * gap;
      const margin = radiusOf(child) * 1.5;
      const x = Number.isFinite(world.width) ? clamp(targetX, margin, Math.max(margin, world.width - margin)) : targetX;
      const y = Number.isFinite(world.height) ? clamp(targetY, margin, Math.max(margin, world.height - margin)) : targetY;
      translateBody(child, x - child.x, y - child.y);
      child.x = x; child.y = y;
      child.vx = parent.vx; child.vy = parent.vy;
      child.fusionPartner = parent.id;
    }
    for (let index = 0; index < fusion.members.length; index++) {
      const member = byId.get(fusion.members[index]);
      if (!living(member)) continue;
      member.fusionId = fusion.id;
      member.fusionTopology = fusion.topology;
      member.fusionRole = index === 0 ? "lead" : index === fusion.members.length - 1 ? "terminal" : "transit";
      const cost = 0.00003 * step / Math.max(0.35, coordinationOf(member) * fusion.members.length);
      member.energy = Math.max(0, member.energy - cost);
      coordinated++;
    }
  }

  const activeGroups = [];
  for (let fi = 0; fi < world.fusions.length; fi++) {
    const fusion = world.fusions[fi];
    if (fusion.topology === "4C-serial" && fusion.state === "active") activeGroups.push(fusion);
  }
  let activeCount = activeGroups.length;

  const eligibleFree = [];
  const agents = world.agents || [];
  for (let i = 0; i < agents.length; i++) {
    const agent = agents[i];
    if (!isEligibleFreeAgent(agent)) continue;
    if (architectureOf(agent) < 0.72) continue;
    eligibleFree.push(agent);
  }

  const requiredTicks = (a, b) => Math.max(minContactTicks, contactTicks / Math.max(0.25, (affinityOf(a) + affinityOf(b)) * 0.5));
  let seen = null;
  const cellSize = Math.max(24, contactDistance * 2);

  if (eligibleFree.length >= 2 && activeCount < maxActiveFusions) {
    seen = new Set();
    const gridInfo = buildFusionGrid(eligibleFree, cellSize);
    for (let i = 0; i < eligibleFree.length; i++) {
      if (activeCount >= maxActiveFusions) break;
      const first = eligibleFree[i];
      if (first.fusionId != null) continue;
      const a1 = architectureOf(first);
      const near = queryFusionGrid(gridInfo, eligibleFree, first);
      for (let ni = 0; ni < near.length; ni++) {
        const second = eligibleFree[near[ni]];
        if (second.id <= first.id || second.fusionId != null) continue;
        const arch = (a1 + architectureOf(second)) * 0.5;
        if (arch < 0.86 || arch >= 0.94) continue;
        if (!fastPairKinematics(first, second, contactDistance, 7, maxHeadingDifference, maxSpeedRatio)) continue;
        const key = "pair:" + pairKey(first.id, second.id);
        seen.add(key);
        const contact = world.fusionContacts4C[key] || (world.fusionContacts4C[key] = {
          kind: "pair", firstId: first.id, secondId: second.id, ticks: 0
        });
        contact.ticks += step;
        if (contact.ticks >= requiredTicks(first, second)) {
          const created = formSerialFusion(world, first, second, contact);
          activeGroups.push(created);
          delete world.fusionContacts4C[key];
          formed++; activeCount++;
          break;
        }
      }
    }
  }

  if (activeGroups.length > 0 && eligibleFree.length > 0) {
    if (!seen) seen = new Set();
    const groupByTail = new Map();
    const tailAgents = [];
    for (let gi = 0; gi < activeGroups.length; gi++) {
      const fusion = activeGroups[gi];
      if (fusion.members.length >= maxMembers) continue;
      groupByTail.set(fusion.members[fusion.members.length - 1], fusion);
    }
    if (groupByTail.size > 0) {
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        if (living(a) && a.fusionTopology === "4C-serial" && groupByTail.has(a.id)) tailAgents.push(a);
      }
    }
    if (tailAgents.length > 0) {
      const tailGrid = buildFusionGrid(tailAgents, cellSize);
      for (let ci = 0; ci < eligibleFree.length; ci++) {
        const candidate = eligibleFree[ci];
        if (candidate.fusionId != null) continue;
        let best = null;
        const nearTails = queryFusionGrid(tailGrid, tailAgents, candidate);
        for (let ni = 0; ni < nearTails.length; ni++) {
          const parent = tailAgents[nearTails[ni]];
          const fusion = groupByTail.get(parent.id);
          if (!fusion || fusion.members.length >= maxMembers || fusion.members[fusion.members.length - 1] !== parent.id) continue;
          const arch = (architectureOf(parent) + architectureOf(candidate)) * 0.5;
          if (arch < 0.86 || arch >= 0.94) continue;
          if (!fastPairKinematics(parent, candidate, contactDistance, 7, maxHeadingDifference, maxSpeedRatio)) continue;
          if (!canAccreteSerial(parent, candidate, fusion, world).ok) continue;
          const distance = Math.hypot(candidate.x - parent.x, candidate.y - parent.y);
          if (!best || distance < best.distance) best = { parent, fusion, distance };
        }
        if (!best) continue;
        const key = "group:" + best.fusion.id + ":" + candidate.id;
        seen.add(key);
        const contact = world.fusionContacts4C[key] || (world.fusionContacts4C[key] = {
          kind: "serial-accretion", fusionId: best.fusion.id,
          parentId: best.parent.id, candidateId: candidate.id, ticks: 0
        });
        if (contact.parentId !== best.parent.id) {
          contact.parentId = best.parent.id; contact.ticks = 0;
        }
        contact.ticks += step;
        if (contact.ticks >= requiredTicks(best.parent, candidate)) {
          appendSerialMember(world, best.fusion, best.parent, candidate, contact);
          delete world.fusionContacts4C[key];
          accreted++;
        }
      }
    }
  }

  decayContacts(world.fusionContacts4C, seen, step);
  return { active: activeCount, formed, accreted, detached, coordinated };
}

const HEX_NEIGHBOURS = Object.freeze([
  [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]
]);
const axialKey = (q, r) => q + ":" + r;
const axialDistance = (a, b) => Math.max(
  Math.abs(a.q - b.q), Math.abs(a.r - b.r),
  Math.abs((a.q + a.r) - (b.q + b.r))
);

function rebuildModularAnatomy(fusion) {
  fusion.members = fusion.modules.map(module => module.id);
  const edges = [];
  for (let i = 0; i < fusion.modules.length; i++) {
    for (let j = i + 1; j < fusion.modules.length; j++) {
      const a = fusion.modules[i], b = fusion.modules[j];
      if (axialDistance(a, b) === 1) {
        edges.push({ from: a.id, to: b.id, type: "hex-neighbour", length: 1 });
      }
    }
  }
  // A removed module must not leave an isolated sub-colony. Add the shortest
  // deterministic flexible bridge between disconnected components.
  const connected = new Set([fusion.rootId]);
  const expandConnected = () => {
    let changed = true;
    while (changed) {
      changed = false;
      for (const edge of edges) {
        if (connected.has(edge.from) && !connected.has(edge.to)) {
          connected.add(edge.to); changed = true;
        } else if (connected.has(edge.to) && !connected.has(edge.from)) {
          connected.add(edge.from); changed = true;
        }
      }
    }
  };
  expandConnected();
  while (connected.size < fusion.modules.length) {
    let best = null;
    for (const a of fusion.modules) {
      if (!connected.has(a.id)) continue;
      for (const b of fusion.modules) {
        if (connected.has(b.id)) continue;
        const distance = axialDistance(a, b);
        if (!best || distance < best.distance
          || (distance === best.distance && (a.id < best.a.id || (a.id === best.a.id && b.id < best.b.id)))) {
          best = { a, b, distance };
        }
      }
    }
    if (!best) break;
    edges.push({ from: best.a.id, to: best.b.id, type: "flexible-bridge", length: best.distance });
    connected.add(best.b.id);
    expandConnected();
  }
  fusion.edges = edges;
  fusion.anatomy = {
    nodes: fusion.modules.map(module => ({
      id: module.id, organismId: module.id, role: module.id === fusion.rootId ? "anchor" : "module",
      q: module.q, r: module.r, order: module.order
    })),
    edges: edges.map(edge => ({ ...edge }))
  };
}

function modularWorldPosition(fusion, module, root, spacing) {
  const heading = Math.atan2(root.vy || 0, root.vx || 1);
  const localX = spacing * (module.q + module.r * 0.5);
  const localY = spacing * (Math.sqrt(3) * 0.5 * module.r);
  const cos = Math.cos(heading), sin = Math.sin(heading);
  return {
    x: root.x + localX * cos - localY * sin,
    y: root.y + localX * sin + localY * cos
  };
}

function addModularMember(world, fusion, candidate, q, r, parentId, contact) {
  const order = Math.max(0, ...fusion.modules.map(module => module.order)) + 1;
  fusion.modules.push({ id: candidate.id, q, r, order, joinedAt: Number(world.tick) || 0, parentId });
  candidate.fusionId = fusion.id;
  candidate.fusionTopology = fusion.topology;
  candidate.fusionRole = "module";
  candidate.fusionPartner = parentId;
  rebuildModularAnatomy(fusion);
  recordEvent(world, {
    type: "module-added", fusionId: fusion.id, topology: fusion.topology,
    memberId: candidate.id, parentId, q, r, order, contactTicks: contact?.ticks ?? 0
  });
}

export function replaceModularMember(world, fusionId, formerMemberId, candidate) {
  const fusion = (world.fusions || []).find(item => item.id === fusionId && item.topology === "7C-modular" && item.state === "active");
  const vacancyIndex = fusion?.vacancies?.findIndex(vacancy => vacancy.formerMemberId === formerMemberId) ?? -1;
  if (!fusion || vacancyIndex < 0 || !living(candidate) || candidate.fusionId != null) return false;
  const vacancy = fusion.vacancies[vacancyIndex];
  const parent = fusion.modules
    .filter(module => axialDistance(module, vacancy) === 1)
    .map(module => (world.agents || []).find(agent => agent.id === module.id))
    .filter(Boolean)
    .sort((a, b) => a.id - b.id)[0];
  if (!parent || !canAccreteModular(parent, candidate, fusion, world).ok) return false;
  fusion.vacancies.splice(vacancyIndex, 1);
  addModularMember(world, fusion, candidate, vacancy.q, vacancy.r, parent.id, null);
  return true;
}

export function detachModularMember(world, fusionId, memberId, reason = "detached") {
  const index = (world.fusions || []).findIndex(item => item.id === fusionId && item.topology === "7C-modular");
  if (index < 0) return false;
  const fusion = world.fusions[index];
  const moduleIndex = fusion.modules.findIndex(module => module.id === memberId);
  if (moduleIndex < 0) return false;
  const [module] = fusion.modules.splice(moduleIndex, 1);
  const member = (world.agents || []).find(agent => agent.id === memberId);
  clearMemberFusionFields(member, fusion.id);
  if (fusion.modules.length < 2) {
    const agents = world.agents || [];
    for (const remaining of fusion.modules) clearMemberFusionFields(agents.find(agent => agent.id === remaining.id), fusion.id);
    world.fusions.splice(index, 1);
    recordEvent(world, { type: "colony-dissolved", fusionId, topology: fusion.topology, memberId, reason });
    return true;
  }
  fusion.vacancies ??= [];
  fusion.vacancies.push({ q: module.q, r: module.r, formerMemberId: memberId, age: 0 });
  if (memberId === fusion.rootId) {
    const nextRoot = [...fusion.modules].sort((a, b) => a.order - b.order || a.id - b.id)[0];
    const dq = nextRoot.q, dr = nextRoot.r;
    fusion.rootId = nextRoot.id;
    for (const item of fusion.modules) { item.q -= dq; item.r -= dr; }
    for (const vacancy of fusion.vacancies) { vacancy.q -= dq; vacancy.r -= dr; }
    nextRoot.q = 0; nextRoot.r = 0;
  }
  rebuildModularAnatomy(fusion);
  const byId = new Map((world.agents || []).map(agent => [agent.id, agent]));
  for (const item of fusion.modules) {
    const organism = byId.get(item.id);
    if (!organism) continue;
    organism.fusionId = fusion.id; organism.fusionTopology = fusion.topology;
    organism.fusionRole = item.id === fusion.rootId ? "anchor" : "module";
    organism.fusionPartner = item.parentId ?? fusion.rootId;
  }
  recordEvent(world, {
    type: "module-detached", fusionId, topology: fusion.topology, memberId,
    rootId: fusion.rootId, members: [...fusion.members], vacancy: { q: module.q, r: module.r }, reason
  });
  return true;
}

function formModularFusion(world, first, second, contact) {
  world.fusions ??= [];
  world.nextFusionId ??= 1;
  const root = first.id < second.id ? first : second;
  const child = root === first ? second : first;
  const fusion = {
    id: world.nextFusionId++, topology: "7C-modular", rootId: root.id,
    members: [root.id, child.id],
    modules: [
      { id: root.id, q: 0, r: 0, order: 0, joinedAt: Number(world.tick) || 0 },
      { id: child.id, q: 1, r: 0, order: 1, joinedAt: Number(world.tick) || 0, parentId: root.id }
    ],
    edges: [], vacancies: [], state: "active", formedAt: Number(world.tick) || 0,
    age: 0, contactTicks: contact.ticks, resourceMode: "independent",
    segmentOwnership: "per-module", strain: 0
  };
  rebuildModularAnatomy(fusion);
  world.fusions.push(fusion);
  for (const [index, organism] of [root, child].entries()) {
    organism.fusionId = fusion.id; organism.fusionTopology = fusion.topology;
    organism.fusionRole = index === 0 ? "anchor" : "module";
    organism.fusionPartner = index ? root.id : null;
  }
  recordEvent(world, { type: "formed", fusionId: fusion.id, topology: fusion.topology, members: [...fusion.members] });
  return fusion;
}

export function updateModularFusion(world, dt = 1, {
  contactTicks = 240, minContactTicks = 80, contactDistance = 22,
  maxHeadingDifference = 0.72, maxSpeedRatio = 2.2,
  maxMembers = 19, maxActiveFusions = 48, vacancyLifetime = 1800
} = {}) {
  const step = Math.max(0, Number(dt) || 0);
  world.fusions ??= [];
  world.fusionContacts7C ??= {};
  let formed = 0, joined = 0, replaced = 0, detached = 0, coordinated = 0;
  let byId = null;

  const fusionsSnapshot = world.fusions.length ? [...world.fusions] : [];
  for (let fi = 0; fi < fusionsSnapshot.length; fi++) {
    const fusion = fusionsSnapshot[fi];
    if (fusion.topology !== "7C-modular" || fusion.state !== "active") continue;
    if (!byId) byId = new Map((world.agents || []).map(agent => [agent.id, agent]));
    for (const moduleId of fusion.modules.map(module => module.id).filter(id => id !== fusion.rootId).concat(fusion.rootId)) {
      const organism = byId.get(moduleId);
      if (!living(organism) || organism.energy < 0.22 || organism.health < 0.22) {
        if (detachModularMember(world, fusion.id, moduleId, !living(organism) ? "module-unavailable" : "module-condition")) detached++;
      }
    }
    if (!world.fusions.includes(fusion)) continue;
    fusion.age += step;
    for (const vacancy of fusion.vacancies || []) vacancy.age += step;
    fusion.vacancies = (fusion.vacancies || []).filter(vacancy => vacancy.age <= vacancyLifetime);
    const root = byId.get(fusion.rootId);
    if (!living(root)) continue;
    const spacing = Math.max(4, radiusOf(root) * 3.2);
    for (const module of fusion.modules) {
      const organism = byId.get(module.id);
      if (!living(organism) || module.id === fusion.rootId) continue;
      const target = modularWorldPosition(fusion, module, root, spacing);
      const margin = radiusOf(organism) * 1.5;
      const x = Number.isFinite(world.width) ? clamp(target.x, margin, Math.max(margin, world.width - margin)) : target.x;
      const y = Number.isFinite(world.height) ? clamp(target.y, margin, Math.max(margin, world.height - margin)) : target.y;
      translateBody(organism, x - organism.x, y - organism.y);
      organism.x = x; organism.y = y; organism.vx = root.vx; organism.vy = root.vy;
      organism.fusionPartner = module.parentId ?? fusion.rootId;
    }
    for (const module of fusion.modules) {
      const organism = byId.get(module.id);
      if (!living(organism)) continue;
      organism.fusionId = fusion.id; organism.fusionTopology = fusion.topology;
      organism.fusionRole = module.id === fusion.rootId ? "anchor" : "module";
      organism.energy = Math.max(0, organism.energy - 0.000034 * step / Math.max(0.35, coordinationOf(organism) * fusion.modules.length));
      coordinated++;
    }
  }

  const activeGroups = [];
  for (let fi = 0; fi < world.fusions.length; fi++) {
    const fusion = world.fusions[fi];
    if (fusion.topology === "7C-modular" && fusion.state === "active") activeGroups.push(fusion);
  }
  let activeCount = activeGroups.length;

  const eligibleFree = [];
  const agents = world.agents || [];
  for (let i = 0; i < agents.length; i++) {
    const agent = agents[i];
    if (!isEligibleFreeAgent(agent)) continue;
    if (architectureOf(agent) < 0.88) continue;
    eligibleFree.push(agent);
  }

  const requiredTicks = (a, b) => Math.max(minContactTicks, contactTicks / Math.max(0.25, (affinityOf(a) + affinityOf(b)) * 0.5));
  let seen = null;
  const cellSize = Math.max(28, contactDistance * 2);

  if (eligibleFree.length >= 2 && activeCount < maxActiveFusions) {
    seen = new Set();
    const gridInfo = buildFusionGrid(eligibleFree, cellSize);
    for (let i = 0; i < eligibleFree.length; i++) {
      if (activeCount >= maxActiveFusions) break;
      const first = eligibleFree[i];
      if (first.fusionId != null) continue;
      const a1 = architectureOf(first);
      const near = queryFusionGrid(gridInfo, eligibleFree, first);
      for (let ni = 0; ni < near.length; ni++) {
        const second = eligibleFree[near[ni]];
        if (second.id <= first.id || second.fusionId != null) continue;
        if ((a1 + architectureOf(second)) * 0.5 < 0.94) continue;
        if (!fastPairKinematics(first, second, contactDistance, 8, maxHeadingDifference, maxSpeedRatio)) continue;
        const key = "pair:" + pairKey(first.id, second.id);
        seen.add(key);
        const contact = world.fusionContacts7C[key] || (world.fusionContacts7C[key] = { kind: "pair", firstId: first.id, secondId: second.id, ticks: 0 });
        contact.ticks += step;
        if (contact.ticks >= requiredTicks(first, second)) {
          const created = formModularFusion(world, first, second, contact);
          activeGroups.push(created);
          delete world.fusionContacts7C[key];
          formed++; activeCount++;
          break;
        }
      }
    }
  }

  if (activeGroups.length > 0 && eligibleFree.length > 0) {
    if (!seen) seen = new Set();
    if (!byId) byId = new Map(agents.map(agent => [agent.id, agent]));
    for (let ci = 0; ci < eligibleFree.length; ci++) {
      const candidate = eligibleFree[ci];
      if (candidate.fusionId != null) continue;
      let best = null;
      for (let gi = 0; gi < activeGroups.length; gi++) {
        const fusion = activeGroups[gi];
        if (fusion.modules.length >= maxMembers) continue;
        const root = byId.get(fusion.rootId);
        if (!living(root)) continue;
        const spacing = Math.max(4, radiusOf(root) * 3.2);
        const occupied = new Set(fusion.modules.map(module => axialKey(module.q, module.r)));
        for (const module of fusion.modules) {
          const parent = byId.get(module.id);
          if (!living(parent)) continue;
          if ((architectureOf(parent) + architectureOf(candidate)) * 0.5 < 0.94) continue;
          if (!fastPairKinematics(parent, candidate, contactDistance, 8, maxHeadingDifference, maxSpeedRatio)) continue;
          if (!canAccreteModular(parent, candidate, fusion, world).ok) continue;
          for (const [dq, dr] of HEX_NEIGHBOURS) {
            const q = module.q + dq, r = module.r + dr, key = axialKey(q, r);
            if (occupied.has(key)) continue;
            const vacancy = fusion.vacancies.find(item => axialKey(item.q, item.r) === key);
            if (vacancy && vacancy.age > vacancyLifetime) continue;
            const slot = { q, r, parentId: module.id, vacancy };
            const projected = modularWorldPosition(fusion, slot, root, spacing);
            const distance = Math.hypot(candidate.x - projected.x, candidate.y - projected.y);
            if (distance > contactDistance * 1.4) continue;
            if (!best || distance < best.distance || (distance === best.distance && fusion.id < best.fusion.id)) {
              best = { fusion, slot, parent, distance };
            }
          }
        }
      }
      if (!best) continue;
      const key = "group:" + best.fusion.id + ":" + candidate.id;
      seen.add(key);
      const contact = world.fusionContacts7C[key] || (world.fusionContacts7C[key] = {
        kind: "module-accretion", fusionId: best.fusion.id, parentId: best.parent.id,
        candidateId: candidate.id, q: best.slot.q, r: best.slot.r, ticks: 0
      });
      if (contact.parentId !== best.parent.id || contact.q !== best.slot.q || contact.r !== best.slot.r) {
        contact.parentId = best.parent.id; contact.q = best.slot.q; contact.r = best.slot.r; contact.ticks = 0;
      }
      contact.ticks += step;
      if (contact.ticks >= requiredTicks(best.parent, candidate)) {
        if (best.slot.vacancy) {
          const vacancyIndex = best.fusion.vacancies.findIndex(item => item.formerMemberId === best.slot.vacancy.formerMemberId);
          if (vacancyIndex >= 0) best.fusion.vacancies.splice(vacancyIndex, 1);
        }
        addModularMember(world, best.fusion, candidate, best.slot.q, best.slot.r, best.parent.id, contact);
        joined++;
        if (best.slot.vacancy) replaced++;
        delete world.fusionContacts7C[key];
      }
    }
  }

  decayContacts(world.fusionContacts7C, seen, step);
  return { active: activeCount, formed, joined, replaced, detached, coordinated };
}

export function drawParallelFusionLinks(context, world) {
  const byId = new Map((world.agents || []).map(agent => [agent.id, agent]));
  for (const fusion of world.fusions || []) {
    if (fusion.state !== "active") continue;
    if (fusion.topology === "2C-hierarchical") {
      context.save();
      context.strokeStyle = "rgba(152, 205, 255, 0.62)";
      context.fillStyle = "rgba(152, 205, 255, 0.32)";
      context.lineWidth = 1.5;
      for (const branch of fusion.branches || []) {
        const parent = byId.get(branch.parentId), child = byId.get(branch.childId);
        if (!living(parent) || !living(child)) continue;
        const anchor = parent.bodySegments?.[Math.min(branch.attachmentIndex, (parent.bodySegments?.length || 1) - 1)]
          || sampleCentipedeTrail(parent.segmentTrail?.length ? parent.segmentTrail : [{ x: parent.x, y: parent.y }], branch.attachmentIndex * Math.max(2, radiusOf(parent) * 0.56));
        context.beginPath(); context.moveTo(child.x, child.y); context.lineTo(anchor.x, anchor.y); context.stroke();
        context.beginPath(); context.arc(anchor.x, anchor.y, 1.7, 0, Math.PI * 2); context.fill();
      }
      context.restore();
      continue;
    }
    if (fusion.topology === "1B-shared-trunk") {
      const leader = byId.get(fusion.leaderId), follower = byId.get(fusion.followerId);
      const junction = leader?.bodySegments?.[1];
      if (!living(leader) || !living(follower) || !junction) continue;
      context.save(); context.strokeStyle = "rgba(113, 231, 196, 0.68)"; context.lineWidth = 1.8;
      context.beginPath(); context.moveTo(follower.x, follower.y); context.lineTo(junction.x, junction.y); context.stroke();
      context.restore();
      continue;
    }
    if (fusion.topology === "7C-modular") {
      context.save(); context.strokeStyle = "rgba(192, 160, 255, 0.7)";
      context.fillStyle = "rgba(192, 160, 255, 0.18)"; context.lineWidth = 1.25;
      for (const edge of fusion.edges || []) {
        const a = byId.get(edge.from), b = byId.get(edge.to);
        if (!living(a) || !living(b)) continue;
        context.beginPath(); context.moveTo(a.x, a.y); context.lineTo(b.x, b.y); context.stroke();
      }
      for (const module of fusion.modules || []) {
        const organism = byId.get(module.id);
        if (!living(organism)) continue;
        context.beginPath(); context.arc(organism.x, organism.y, Math.max(2, radiusOf(organism) * 1.2), 0, Math.PI * 2); context.fill();
      }
      context.restore();
      continue;
    }
    if (fusion.topology === "4C-serial") {
      context.save(); context.strokeStyle = "rgba(255, 190, 112, 0.72)"; context.lineWidth = 1.7;
      for (const link of fusion.links || []) {
        const parent = byId.get(link.parentId), child = byId.get(link.childId);
        if (!living(parent) || !living(child)) continue;
        const heading = Math.atan2(parent.vy || 0, parent.vx || 1);
        const spacing = Math.max(2, radiusOf(parent) * 0.56);
        const tail = sampleCentipedeTrail(parent.segmentTrail?.length ? parent.segmentTrail : [{ x: parent.x, y: parent.y }], Math.max(1, Number(parent.segments) || 1) * spacing);
        context.beginPath(); context.moveTo(tail.x, tail.y);
        context.lineTo(child.x + Math.cos(heading) * radiusOf(child), child.y + Math.sin(heading) * radiusOf(child));
        context.stroke();
      }
      context.restore();
      continue;
    }
    if (fusion.topology !== "1A-parallel") continue;
    const first = byId.get(fusion.leaderId), second = byId.get(fusion.followerId);
    if (!living(first) || !living(second)) continue;
    const a = first.bodySegments || [], b = second.bodySegments || [];
    const count = Math.min(a.length, b.length);
    if (!count) continue;
    context.save();
    context.strokeStyle = "rgba(113, 231, 196, 0.42)";
    context.fillStyle = "rgba(113, 231, 196, 0.22)";
    context.lineWidth = 1.1;
    for (let index = 0; index < count; index += 2) {
      context.beginPath();
      context.moveTo(a[index].x, a[index].y);
      context.lineTo(b[index].x, b[index].y);
      context.stroke();
      if (index > 0 && index % 4 === 0) {
        context.beginPath();
        context.arc((a[index].x + b[index].x) * 0.5, (a[index].y + b[index].y) * 0.5, 1.35, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.restore();
  }
}

export function parallelFusionSummary(world) {
  const active = (world.fusions || []).filter(fusion => fusion.topology === "1A-parallel" && fusion.state === "active");
  return {
    active: active.length,
    members: active.reduce((sum, fusion) => sum + (fusion.members?.length || 0), 0),
    contacts: Object.keys(world.fusionContacts1A || {}).length
  };
}
