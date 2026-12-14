// Nests, edible eggs, parental curling incubation & hostile perimeter patrol,
// hatching into infant stage, and dorsal infant riding on parents until juvenile.
import { requestCombatIntent } from "./combat.js";
import { applyCentipedeAscension, triggerCentipedeWave } from "./centipedes.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createNestWithEggs(world, mother, father, site, clutchSpecs, random = Math.random) {
  if (!world || !mother || !Array.isArray(clutchSpecs) || !clutchSpecs.length) return null;
  world.nests ??= [];
  world.eggs ??= [];
  const nestId = world.nextNestId = (world.nextNestId || 0) + 1;
  const radius = clamp(Math.max(18, (mother.radius || 3) * (mother.massScale || 1) * 1.65), 18, 44);
  const nx = clamp(Number(site?.x ?? mother.x) || 0, radius + 6, Math.max(radius + 6, (world.width || 1000) - radius - 6));
  const ny = clamp(Number(site?.y ?? mother.y) || 0, radius + 6, Math.max(radius + 6, (world.height || 1000) - radius - 6));

  const livingFather = father && !father.dead ? father : null;
  const incubatorId = mother.id;
  const guardianId = livingFather ? livingFather.id : null;

  const nest = {
    id: nestId,
    x: nx,
    y: ny,
    radius,
    motherId: mother.id,
    fatherId: father?.id ?? mother.id,
    incubatorId,
    guardianId,
    hue: mother.traits?.hue ?? 160,
    warmth: 0.72,
    createdAt: world.tick || 0,
    eggCount: clutchSpecs.length,
    patrolPhase: random() * Math.PI * 2,
    alertTick: -999
  };

  mother.nestId = nestId;
  mother.nestRole = "incubator";
  mother.reproductiveState = "incubating";
  mother.activity = "incubating";
  mother.nesting = true;

  if (livingFather) {
    livingFather.nestId = nestId;
    livingFather.nestRole = "guardian";
    livingFather.reproductiveState = "patrolling";
    livingFather.activity = "patrolling";
  }

  const durBase = Math.max(280, Math.round(420 * clamp(mother.traits?.gestation ?? 1, 0.7, 1.4)));
  for (let i = 0; i < clutchSpecs.length; i++) {
    const spec = clutchSpecs[i];
    const ang = (i / clutchSpecs.length) * Math.PI * 2 + random() * 0.45;
    const dist = Math.min(radius * 0.48, 4 + (i % 3) * 3.8);
    const ex = clamp(nx + Math.cos(ang) * dist, 4, (world.width || 1000) - 4);
    const ey = clamp(ny + Math.sin(ang) * dist, 4, (world.height || 1000) - 4);
    const eggMass = 0.28 + clamp(Number(spec.traits?.size ?? 1), 0.5, 2) * 0.1;
    world.eggs.push({
      id: world.nextEggId = (world.nextEggId || 0) + 1,
      nestId,
      x: ex,
      y: ey,
      vx: (random() - 0.5) * 0.15,
      vy: (random() - 0.5) * 0.15,
      radius: clamp(3.4 + (spec.traits?.size ?? 1) * 0.85, 3.2, 6.2),
      mass: eggMass,
      initialMass: eggMass,
      age: 0,
      incubationProgress: 0,
      incubationDuration: durBase + Math.round((random() - 0.5) * 50),
      warmth: 0.7,
      hue: spec.traits?.hue ?? nest.hue,
      motherId: mother.id,
      fatherId: father?.id ?? mother.id,
      parents: [mother.id, father?.id ?? mother.id],
      spec
    });
  }

  world.nests.push(nest);
  return nest;
}

export function steerNestParents(agent, world, maxTurnRate = 0.12, tick = 0) {
  if (!agent || agent.dead || !agent.nestId || !Array.isArray(world?.nests)) return null;
  const nest = world.nests.find(n => n.id === agent.nestId);
  if (!nest) {
    agent.nestId = null;
    agent.nestRole = null;
    agent.nesting = false;
    return null;
  }

  const dx = nest.x - agent.x;
  const dy = nest.y - agent.y;
  const dist = Math.hypot(dx, dy);
  const toNestAngle = Math.atan2(dy, dx);

  if (agent.nestRole === "incubator") {
    // Curl tightly onto and around the egg clutch, keeping body wrapped around the cup center
    const curlR = Math.max(4.5, Math.min(nest.radius * 0.48, (agent.radius || 3) * (agent.massScale || 1) * 1.15));
    const orbitAng = toNestAngle + (dist > curlR + 6 ? 0.15 : (Math.PI * 0.52 + 0.18));
    const thrust = dist > curlR + 18 ? 0.88 : dist > curlR * 0.65 ? 0.44 : 0.34;
    return {
      turn: orbitAng,
      thrust,
      stop: false,
      activity: "incubating",
      nesting: true
    };
  }

  if (agent.nestRole === "guardian") {
    // Scan for any approaching non-parent centipede near the nest and attack aggressively!
    const alertR = nest.radius + 94;
    const alertR2 = alertR * alertR;
    let closestIntruder = null;
    let closestD2 = Infinity;
    const agents = world.agents || [];
    for (let i = 0; i < agents.length; i++) {
      const other = agents[i];
      if (!other || other.dead || other.id === agent.id || other.id === nest.incubatorId) continue;
      if (other.nestId === nest.id || other.ridingParentId === agent.id || other.ridingParentId === nest.incubatorId) continue;
      if (Array.isArray(other.parents) && (other.parents.includes(nest.motherId) || other.parents.includes(nest.fatherId))) continue;
      const odx = other.x - nest.x;
      const ody = other.y - nest.y;
      const d2 = odx * odx + ody * ody;
      if (d2 < alertR2 && d2 < closestD2) {
        closestD2 = d2;
        closestIntruder = other;
      }
    }

    if (closestIntruder) {
      nest.alertTick = tick;
      requestCombatIntent(agent, closestIntruder, "defense", tick, 90);
      const interceptAng = Math.atan2(closestIntruder.y - agent.y, closestIntruder.x - agent.x);
      return {
        turn: interceptAng,
        thrust: 1.42,
        stop: false,
        activity: "patrolling",
        nesting: false
      };
    }

    // Circle patrol ring around the nest perimeter
    const patrolR = nest.radius + Math.max(16, (agent.radius || 3) * (agent.massScale || 1) * 1.4);
    const dir = nest.id % 2 === 0 ? 1 : -1;
    const radialErr = clamp((dist - patrolR) / Math.max(12, patrolR * 0.55), -1, 1);
    const tangent = Math.atan2(agent.y - nest.y, agent.x - nest.x) + dir * (Math.PI * 0.5);
    const steerAng = dist > patrolR * 2.1
      ? toNestAngle
      : Math.atan2(
          Math.sin(tangent) + Math.sin(toNestAngle) * radialErr * 0.85,
          Math.cos(tangent) + Math.cos(toNestAngle) * radialErr * 0.85
        );
    return {
      turn: steerAng,
      thrust: dist > patrolR * 1.6 ? 1.05 : 0.72,
      stop: false,
      activity: "patrolling",
      nesting: false
    };
  }

  return null;
}

export function updateNestsAndEggs(world, habitat = null, dt = 1, {
  random = Math.random,
  maxPopulation = 900,
  onHatch = null,
  onEggDust = null,
  environmentAt = null
} = {}) {
  if (!world) return { nests: 0, eggs: 0, hatched: 0 };
  world.nests ??= [];
  world.eggs ??= [];
  const agents = world.agents || [];
  const byId = new Map();
  let livingCount = 0;
  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    if (a) byId.set(a.id, a);
    if (a && !a.dead) livingCount++;
  }

  // Reassign nest roles cleanly if one parent dies while eggs remain
  for (let ni = 0; ni < world.nests.length; ni++) {
    const nest = world.nests[ni];
    const inc = nest.incubatorId != null ? byId.get(nest.incubatorId) : null;
    const grd = nest.guardianId != null ? byId.get(nest.guardianId) : null;
    const incAlive = inc && !inc.dead;
    const grdAlive = grd && !grd.dead;
    if (!incAlive && grdAlive) {
      nest.incubatorId = grd.id;
      nest.guardianId = null;
      grd.nestRole = "incubator";
      grd.reproductiveState = "incubating";
    } else if (incAlive && !grdAlive) {
      nest.guardianId = null;
    }

    // Check warmth from curling incubator proximity
    const activeInc = nest.incubatorId != null ? byId.get(nest.incubatorId) : null;
    let incWarm = false;
    if (activeInc && !activeInc.dead) {
      const dx = activeInc.x - nest.x;
      const dy = activeInc.y - nest.y;
      if (dx * dx + dy * dy <= (nest.radius + 26) ** 2) {
        incWarm = true;
      } else {
        const segs = activeInc.bodySegments;
        if (segs) {
          for (let s = 1; s < segs.length; s += 2) {
            const sdx = segs[s].x - nest.x;
            const sdy = segs[s].y - nest.y;
            if (sdx * sdx + sdy * sdy <= (nest.radius + 14) ** 2) {
              incWarm = true;
              break;
            }
          }
        }
      }
    }
    const targetWarmth = incWarm ? 1 : 0.28;
    nest.warmth += (targetWarmth - (nest.warmth ?? 0.5)) * Math.min(1, 0.08 * dt);
    nest.patrolPhase = (nest.patrolPhase || 0) + 0.05 * dt;
  }

  const nestById = new Map(world.nests.map(n => [n.id, n]));
  const eggs = world.eggs;
  const eggCounts = new Map();
  let hatched = 0;
  let write = 0;

  for (let ei = 0; ei < eggs.length; ei++) {
    const egg = eggs[ei];
    if (!egg || egg.mass <= 0.004) continue;
    const nest = nestById.get(egg.nestId);
    const env = environmentAt ? environmentAt(egg.x, egg.y) : null;
    const ambientTemp = env ? clamp(env.temperature ?? 0.5, 0, 1) : 0.5;
    const warmth = nest ? nest.warmth : 0.35;
    egg.warmth = warmth;
    egg.age = (egg.age || 0) + dt;

    // Gentle nest cup containment + egg-to-egg repulsion
    egg.x += (egg.vx || 0) * dt;
    egg.y += (egg.vy || 0) * dt;
    egg.vx = (egg.vx || 0) * 0.88;
    egg.vy = (egg.vy || 0) * 0.88;
    if (nest) {
      const dx = egg.x - nest.x;
      const dy = egg.y - nest.y;
      const d = Math.hypot(dx, dy);
      const maxCup = Math.max(6, nest.radius * 0.56);
      if (d > maxCup && d > 0.001) {
        const pull = (d - maxCup) * 0.35;
        egg.x -= (dx / d) * pull;
        egg.y -= (dy / d) * pull;
      }
    }
    for (let oj = ei + 1; oj < eggs.length; oj++) {
      const other = eggs[oj];
      if (!other || other.mass <= 0.004) continue;
      const dx = other.x - egg.x;
      const dy = other.y - egg.y;
      const minD = (egg.radius || 4) + (other.radius || 4) + 0.5;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD * minD) {
        const d = Math.sqrt(d2) || 0.01;
        const push = (minD - d) * 0.4;
        const nx = dx / d, ny = dy / d;
        egg.x -= nx * push; egg.y -= ny * push;
        other.x += nx * push; other.y += ny * push;
      }
    }

    // Incubation advances much faster when curled parent warms the clutch
    const speedMult = (0.42 + warmth * 1.45) * (0.7 + ambientTemp * 0.6);
    egg.incubationProgress = (egg.incubationProgress || 0) + (dt * speedMult) / Math.max(120, egg.incubationDuration || 420);

    if (egg.incubationProgress >= 1 && livingCount < maxPopulation) {
      const mother = byId.get(egg.motherId);
      const father = byId.get(egg.fatherId);
      const carrier = (mother && !mother.dead) ? mother : (father && !father.dead ? father : null);
      const spec = egg.spec || {};
      const slot = Math.abs(egg.id) % 5;
      const rideSegRatio = 0.22 + slot * 0.14;
      const traits = spec.traits || mother?.traits || { speed: 1, perception: 1, metabolism: 1, fertility: 1, size: 1, hue: egg.hue ?? 160 };
      const hatchAng = random() * Math.PI * 2;
      const child = {
        ...(mother || {}),
        ...(spec.inherited || {}),
        id: world.nextId++,
        kind: "centipede",
        x: egg.x,
        y: egg.y,
        vx: (carrier?.vx || 0) * 0.5 + Math.cos(hatchAng) * 0.12,
        vy: (carrier?.vy || 0) * 0.5 + Math.sin(hatchAng) * 0.12,
        energy: 0.78,
        health: 1,
        injury: 0,
        dead: false,
        age: 0,
        segments: 1,
        segmentAges: [0],
        lifeStage: "infant",
        ascensionTier: 0,
        ascensionScale: 0.48,
        traits,
        parents: egg.parents || [egg.motherId, egg.fatherId],
        motherId: egg.motherId,
        fatherId: egg.fatherId,
        inbreedingCoefficient: spec.inbreedingCoefficient ?? 0,
        sex: spec.sex || (random() < 0.5 ? "female" : "male"),
        pregnancy: null,
        matePartner: null,
        courtshipProgress: 0,
        reproductiveTarget: null,
        reproductiveState: "infant",
        reproductiveCooldown: 0,
        nestId: null,
        nestRole: null,
        ridingParentId: carrier ? carrier.id : null,
        rideSegRatio: carrier ? rideSegRatio : null,
        rideSide: (egg.id % 2 === 0 ? 1 : -1),
        careUntil: 1400,
        juvenileScale: 0.42,
        massScale: 0.48,
        bornInitialized: false,
        activity: carrier ? "riding" : null,
        activityTarget: null,
        activityNodeTarget: null,
        carriedSeeds: []
      };
      applyCentipedeAscension(child, world);
      agents.push(child);
      byId.set(child.id, child);
      livingCount++;
      hatched++;
      world.births = (world.births || 0) + 1;
      world.eggsHatched = (world.eggsHatched || 0) + 1;
      if (onHatch) onHatch(child, egg, nest);
      if (onEggDust) onEggDust(egg);
      continue;
    }

    eggs[write++] = egg;
    if (nest) eggCounts.set(nest.id, (eggCounts.get(nest.id) || 0) + 1);
  }
  eggs.length = write;

  // Clean up empty nests and release parents back into free foraging/reproduction
  let nWrite = 0;
  for (let ni = 0; ni < world.nests.length; ni++) {
    const nest = world.nests[ni];
    const remaining = eggCounts.get(nest.id) || 0;
    const inc = nest.incubatorId != null ? byId.get(nest.incubatorId) : null;
    const grd = nest.guardianId != null ? byId.get(nest.guardianId) : null;
    const anyParentAlive = (inc && !inc.dead) || (grd && !grd.dead);
    const expired = (world.tick - (nest.createdAt || 0)) > 2400 && !anyParentAlive;
    if (remaining > 0 && !expired) {
      nest.eggCount = remaining;
      world.nests[nWrite++] = nest;
    } else {
      for (const p of [inc, grd]) {
        if (p && p.nestId === nest.id) {
          p.nestId = null;
          p.nestRole = null;
          p.nesting = false;
          if (p.activity === "incubating" || p.activity === "patrolling") p.activity = null;
          if (p.reproductiveState === "incubating" || p.reproductiveState === "patrolling") p.reproductiveState = "parent";
        }
      }
    }
  }
  world.nests.length = nWrite;

  return { nests: world.nests.length, eggs: world.eggs.length, hatched };
}

export function forageEggs(world, dt = 1) {
  const eggs = world?.eggs;
  const agents = world?.agents;
  if (!Array.isArray(eggs) || !eggs.length || !Array.isArray(agents) || !agents.length) return 0;

  let bites = 0;
  for (let ai = 0; ai < agents.length; ai++) {
    const a = agents[ai];
    if (!a || a.dead || a.lifeStage === "infant" || a.ridingParentId != null) continue;
    if (a.energy >= 2.75) continue;

    const headR = Math.max(2, (a.radius || 3) * (a.massScale || 1));
    for (let ei = eggs.length - 1; ei >= 0; ei--) {
      const egg = eggs[ei];
      if (!egg || egg.mass <= 0.004) continue;
      // Parents never eat their own eggs; older siblings from the same mother avoid eating unguarded nestmates while dependent
      if (egg.nestId === a.nestId && a.nestId != null) continue;
      if (egg.motherId === a.id || egg.fatherId === a.id) continue;

      const reach = headR + (egg.radius || 4) + 3;
      const dx = egg.x - a.x;
      const dy = egg.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > reach * reach) continue;

      const bite = Math.min(egg.mass, 0.045 * dt * (a.traits?.attackSpeed || 1));
      if (bite <= 0) continue;
      egg.mass -= bite;
      const nutrition = bite * 1.65;
      a.energy = Math.min(2.9, (a.energy || 0) + nutrition);
      a.mass = (a.mass || a.baseMass || 1) + bite * 0.55;
      a.acquiredMass = (a.acquiredMass || 0) + bite * 0.55;
      a.massScale = Math.cbrt(a.mass / Math.max(0.01, a.baseMass || 1));
      a.eatAnim = 1;
      a.eatPhase = (a.eatPhase || 0) + 0.9;
      a.eatColor = "#ffe58f";
      egg.vx = (egg.vx || 0) + (dx / (Math.sqrt(d2) || 1)) * 0.25;
      egg.vy = (egg.vy || 0) + (dy / (Math.sqrt(d2) || 1)) * 0.25;
      bites++;

      if (egg.mass <= 0.004) {
        eggs.splice(ei, 1);
        world.eggsEaten = (world.eggsEaten || 0) + 1;
      }
      break;
    }
  }
  return bites;
}

export function findNearestEdibleEgg(agent, world, maxDist = 220) {
  const eggs = world?.eggs;
  if (!agent || agent.dead || agent.lifeStage === "infant" || !Array.isArray(eggs) || !eggs.length) return null;
  let best = null;
  let bestD2 = maxDist * maxDist;
  for (let i = 0; i < eggs.length; i++) {
    const egg = eggs[i];
    if (!egg || egg.mass <= 0.004) continue;
    if (egg.motherId === agent.id || egg.fatherId === agent.id) continue;
    if (egg.nestId != null && egg.nestId === agent.nestId) continue;
    const dx = egg.x - agent.x;
    const dy = egg.y - agent.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = egg;
    }
  }
  return best;
}

export function updateInfantRiders(world, dt = 1) {
  const agents = world?.agents;
  if (!Array.isArray(agents) || !agents.length) return 0;
  const byId = new Map();
  for (let i = 0; i < agents.length; i++) byId.set(agents[i].id, agents[i]);

  let riders = 0;
  for (let i = 0; i < agents.length; i++) {
    const child = agents[i];
    if (!child || child.dead) continue;
    if (child.ridingParentId == null) continue;

    const stage = child.lifeStage || "infant";
    if (stage !== "infant") {
      // Dismount once promoted to juvenile!
      const parent = byId.get(child.ridingParentId);
      child.ridingParentId = null;
      child.rideSegRatio = null;
      if (child.activity === "riding") child.activity = null;
      if (parent && !parent.dead) {
        const pAng = Math.atan2(parent.vy || 0, parent.vx || 1);
        const hopSide = child.rideSide || 1;
        const hopR = Math.max(4, (parent.radius || 3) * (parent.massScale || 1) * 1.45);
        child.x = clamp(child.x - Math.sin(pAng) * hopSide * hopR, 2, (world.width || 1000) - 2);
        child.y = clamp(child.y + Math.cos(pAng) * hopSide * hopR, 2, (world.height || 1000) - 2);
        child.vx = (parent.vx || 0) * 0.4 - Math.sin(pAng) * hopSide * 0.45;
        child.vy = (parent.vy || 0) * 0.4 + Math.cos(pAng) * hopSide * 0.45;
        triggerCentipedeWave(parent, Math.floor((parent.segments || 1) * 0.4), -Math.sin(pAng) * hopSide, Math.cos(pAng) * hopSide, 0.8);
      }
      continue;
    }

    let parent = byId.get(child.ridingParentId);
    if (!parent || parent.dead) {
      // Fall back to co-parent if alive nearby; otherwise dismount gracefully
      const altId = child.parents?.find(pid => pid !== child.ridingParentId);
      const alt = altId != null ? byId.get(altId) : null;
      if (alt && !alt.dead && Math.hypot(alt.x - child.x, alt.y - child.y) < 160) {
        parent = alt;
        child.ridingParentId = alt.id;
      } else {
        child.ridingParentId = null;
        child.rideSegRatio = null;
        if (child.activity === "riding") child.activity = null;
        continue;
      }
    }

    const pts = parent.bodySegments;
    const ratio = clamp(Number(child.rideSegRatio) || 0.35, 0.1, 0.85);
    const parentR = Math.max(2, (parent.radius || 3) * (parent.massScale || 1));
    let anchorX = parent.x;
    let anchorY = parent.y;
    let anchorAng = Math.atan2(parent.vy || 0, parent.vx || 1);
    if (Array.isArray(pts) && pts.length > 1) {
      const idx = clamp(Math.round(ratio * (pts.length - 1)), 1, pts.length - 1);
      const pt = pts[idx];
      anchorX = pt.x;
      anchorY = pt.y;
      anchorAng = pt.angle != null ? pt.angle + Math.PI : anchorAng;
    }

    const latOffset = (child.rideSide || 1) * Math.min(parentR * 0.24, 3.5);
    const targetX = clamp(anchorX - Math.sin(anchorAng) * latOffset, 2, (world.width || 1000) - 2);
    const targetY = clamp(anchorY + Math.cos(anchorAng) * latOffset, 2, (world.height || 1000) - 2);

    child.x = targetX;
    child.y = targetY;
    child.vx = parent.vx || 0;
    child.vy = parent.vy || 0;
    child.activity = "riding";
    child.coldStress = Math.max(0, (child.coldStress || 0) - 0.02 * dt);

    // Maternal / parental nursing boost helps infant grow segments smoothly toward juvenile dismount
    if ((parent.energy || 0) > 0.6) {
      const nursed = Math.min(0.0022 * dt, parent.energy - 0.5);
      child.energy = Math.min(1.6, (child.energy || 0) + nursed);
      parent.energy -= nursed * 0.25;
      child.growthAccumulator = (child.growthAccumulator || 0) + nursed * 0.85;
    }

    if (Array.isArray(child.segmentTrail) && child.segmentTrail.length) {
      child.segmentTrail[0].x = targetX;
      child.segmentTrail[0].y = targetY;
    } else {
      child.segmentTrail = [{ x: targetX, y: targetY }, { x: targetX - Math.cos(anchorAng) * 2, y: targetY - Math.sin(anchorAng) * 2 }];
    }
    riders++;
  }
  return riders;
}
