// Physical combat, buffered centipede health/armor, per-segment damage & snap bursts,
// mandible-lock neck wrestling, constriction, carnivory activation, and timed meat decay.
import { getCombatIntent, clearCombatIntent, canEngageCombat } from "./combat.js";
import {
  effectiveBodyPower,
  impactDisplacementShare,
  triggerCentipedeWave,
  centipedeArmorFactor,
  centipedeMaxHealth,
  ensureSegmentHealth
} from "./centipedes.js";
import { decodeChromosome, encodeChromosome } from "./genome.js";
import { phenotype } from "./genetics.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const radius = a => Math.max(2, (a.radius || a.traits?.size || 3) * (a.massScale || 1));
const randOf = rng => rng();
let combatPairStamp = new Int32Array(0);
let combatAgentRad = new Float64Array(0);

const MEAT_CHUNK_PHASE_DURATIONS = Object.freeze({
  fresh: 360,
  spoiled: 360,
  brown: 360
});

function initMeatChunkState(chunk) {
  if (!chunk) return chunk;
  if (!chunk.stage) chunk.stage = "fresh";
  const dur = MEAT_CHUNK_PHASE_DURATIONS[chunk.stage] || MEAT_CHUNK_PHASE_DURATIONS.fresh;
  if (!Number.isFinite(chunk.phaseDuration) || chunk.phaseDuration <= 0) chunk.phaseDuration = dur;
  if (!Number.isFinite(chunk.phaseRemaining)) chunk.phaseRemaining = chunk.phaseDuration;
  chunk.initialMass ??= chunk.mass;
  return chunk;
}

function ensureVitality(agent) {
  if (!agent) return;
  const maxHp = agent.kind === "centipede"
    ? centipedeMaxHealth(agent)
    : Math.max(1.2, Number(agent.maxHp) || 1.6);
  if (!Number.isFinite(agent.maxHp) || agent.maxHp <= 0) {
    agent.maxHp = maxHp;
  } else if (agent.kind === "centipede") {
    agent.maxHp = maxHp;
  }
  if (!Number.isFinite(agent.hp)) {
    agent.hp = clamp((agent.health ?? 1) * agent.maxHp, 0, agent.maxHp);
  } else {
    agent.hp = clamp(agent.hp, 0, agent.maxHp);
  }
  agent.health = clamp(agent.hp / Math.max(0.01, agent.maxHp), 0, 1);
  if (agent.kind === "centipede") {
    ensureSegmentHealth(agent);
  }
}

export function activateCarnivoryGene(agent, world = null, random = Math.random, minStrength = 0.34) {
  if (!agent || agent.dead) return false;
  const current = Number(agent.traits?.carnivory) || 0;
  if (current >= 0.28) return false;

  const newCarn = clamp(Math.max(minStrength, 0.3 + random() * 0.36), 0.28, 1.0);
  const newAgg = clamp(Math.max(Number(agent.traits?.aggression) || 0.2, 0.48 + random() * 0.22), 0, 2);
  const newAtk = clamp(Math.max(Number(agent.traits?.attack) || 0.55, 0.72), 0.15, 2.5);
  const wasFrozen = Boolean(agent.traits && Object.isFrozen(agent.traits));
  const updated = {
    ...(agent.traits || {}),
    carnivory: newCarn,
    aggression: newAgg,
    attack: newAtk
  };
  agent.traits = wasFrozen ? Object.freeze(updated) : updated;
  agent.phenotype = phenotype(agent.traits);
  agent.phenotypeTraitsRef = agent.traits;

  if (typeof agent.genome === "string" && agent.genome.length >= 10) {
    try {
      const genes = decodeChromosome(agent.genome);
      let hasCarn = false;
      let hasAgg = false;
      for (let i = 0; i < genes.length; i++) {
        const g = genes[i];
        if (g.type === "trait" && g.name === "carnivory") { g.value = newCarn; hasCarn = true; }
        if (g.type === "trait" && g.name === "aggression") { g.value = newAgg; hasAgg = true; }
      }
      if (!hasCarn) genes.push({ type: "trait", locus: genes.length, name: "carnivory", value: newCarn });
      if (!hasAgg) genes.push({ type: "trait", locus: genes.length, name: "aggression", value: newAgg });
      agent.genome = encodeChromosome(genes);
    } catch {
      // Non-chromosome test strings safely ignored
    }
  }

  agent.carnivoryActivatedTick = world?.tick ?? 0;
  if (world) world.carnivoryActivations = (world.carnivoryActivations || 0) + 1;
  return true;
}

function updateConstriction(world, agents, dt, random) {
  const count = agents.length;
  for (let i = 0; i < count; i++) {
    const a = agents[i];
    a.constrictedBy = null;
    a.constrictSectors = 0;
    a.constrictingId = null;
  }

  for (let pi = 0; pi < count; pi++) {
    const pred = agents[pi];
    if (!pred || pred.dead || pred.kind !== "centipede") continue;
    const pSegs = pred.bodySegments;
    const pCount = pSegs ? pSegs.length : 0;
    if (pCount < 6 || (pred.segments || 1) < 6) continue;
    const carn = Number(pred.traits?.carnivory) || 0;
    const agg = Number(pred.traits?.aggression) || 0;
    if (carn <= 0.12 && agg <= 0.32 && pred.activity !== "constricting") continue;

    const predMass = Math.max(0.1, pred.mass || 1);
    const predRad = radius(pred);

    for (let vi = 0; vi < count; vi++) {
      if (vi === pi) continue;
      const prey = agents[vi];
      if (!prey || prey.dead || prey.ridingParentId != null) continue;
      if (prey.nestId != null && prey.nestId === pred.nestId) continue;
      const preyMass = Math.max(0.1, prey.mass || 1);
      const preySegs = Math.max(1, prey.segments || 1);
      // Only larger / longer centipedes can constrict smaller ones
      if (!(predMass >= preyMass * 1.12 || pCount >= preySegs * 1.35)) continue;

      const preyRad = radius(prey);
      const wrapR = Math.max(preyRad * 3.4 + predRad * 1.5, 34);
      const wrapR2 = wrapR * wrapR;
      const ddx = pred.x - prey.x, ddy = pred.y - prey.y;
      if (ddx * ddx + ddy * ddy > (wrapR + pCount * predRad * 0.65) ** 2) continue;

      let sectorMask = 0;
      let nearSegs = 0;
      let sumX = 0, sumY = 0;
      for (let si = 0; si < pCount; si++) {
        const pt = pSegs[si];
        const rx = pt.x - prey.x, ry = pt.y - prey.y;
        const d2 = rx * rx + ry * ry;
        if (d2 <= wrapR2) {
          nearSegs++;
          sumX += pt.x;
          sumY += pt.y;
          const ang = Math.atan2(ry, rx);
          const sector = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 8) & 7;
          sectorMask |= (1 << sector);
        }
      }
      let sectorsCovered = 0;
      for (let b = 0; b < 8; b++) if (sectorMask & (1 << b)) sectorsCovered++;

      if (sectorsCovered >= 4 && nearSegs >= 4) {
        prey.constrictedBy = pred.id;
        prey.constrictSectors = sectorsCovered;
        pred.constrictingId = prey.id;

        const cx = sumX / nearSegs;
        const cy = sumY / nearSegs;
        // Pin and immobilize prey inside the constricting coil
        const pinDamp = dt === 1 ? 0.62 : Math.pow(0.62, dt);
        prey.vx = (prey.vx || 0) * pinDamp + (cx - prey.x) * 0.08 * dt;
        prey.vy = (prey.vy || 0) * pinDamp + (cy - prey.y) * 0.08 * dt;

        // Tighten coiling body segments inward slightly around prey
        for (let si = 1; si < pCount; si++) {
          const pt = pSegs[si];
          const rx = pt.x - prey.x, ry = pt.y - prey.y;
          const d = Math.hypot(rx, ry);
          const targetR = preyRad + predRad * 0.8;
          if (d > targetR && d <= wrapR) {
            const pull = Math.min(0.45, (d - targetR) * 0.06) * dt;
            pt.x -= (rx / d) * pull;
            pt.y -= (ry / d) * pull;
          }
        }

        ensureVitality(prey);
        const sizeAdv = clamp(predMass / preyMass, 1.1, 4.0);
        const coverage = sectorsCovered / 8;
        const armor = prey.kind === "centipede" ? centipedeArmorFactor(prey) : 1.25;
        const squeezeDamage = (0.28 * coverage * Math.sqrt(sizeAdv) * (0.7 + (pred.traits?.attack || 1) * 0.35) * dt) / Math.max(1, armor * 0.52);

        prey.hp = Math.max(0, prey.hp - squeezeDamage);
        prey.health = clamp(prey.hp / Math.max(0.01, prey.maxHp), 0, 1);
        prey.injury = Math.min(1, (prey.injury || 0) + squeezeDamage * 0.16);
        prey.lastDamage = squeezeDamage;
        prey.lastAttacker = pred.id;

        // Constriction also crushes internal segment armor plates
        if (prey.kind === "centipede" && (prey.segments || 1) > 1 && Array.isArray(prey.segmentHealth)) {
          const crushIdx = clamp(Math.floor(prey.segments * (0.35 + random() * 0.55)), 1, prey.segments - 1);
          prey.segmentHealth[crushIdx] = Math.max(0, prey.segmentHealth[crushIdx] - squeezeDamage * 0.35);
          if (prey.segmentHealth[crushIdx] <= 0) {
            const sev = damageBody(prey, pred, squeezeDamage, world, crushIdx);
            if (sev) markSevered(world, prey, sev, world.tick);
          }
        }

        if (world && ((Math.floor(world.tick || 0) + prey.id) % 5 === 0)) {
          world.combatEvents ??= [];
          world.combatEvents.push({
            x: prey.x,
            y: prey.y,
            tick: world.tick || 0,
            motive: "predation",
            constrict: true,
            attackerId: pred.id,
            targetId: prey.id,
            damage: squeezeDamage,
            radius: Math.max(6, preyRad * 1.35),
            angle: Math.atan2(prey.y - pred.y, prey.x - pred.x),
            severed: false
          });
        }
        break;
      }
    }
  }
}

export function updateCombat(world, dt = 1, {
  random = Math.random,
  collisionRestitution = .42,
  injuryRecovery = .0016,
  consumeRate = .012,
  onNutrientRelease = null,
  environmentAt = null,
  getDecomposerBoost = null,
  onDecomposeStage = null,
  onCarcassComplete = null,
  onChunkDisintegrate = null
} = {}) {
  const agents = world.agents;
  const count = agents.length;
  const events = world.combatEvents || (world.combatEvents = []);
  let hits = 0, kills = 0, consumed = 0;
  world.detritus ??= 0;
  world.sicknessEvents ??= 0;
  world.meatChunks ??= [];
  const meatChunks = world.meatChunks;
  const w = world.width, h = world.height, halfW = w * 0.5, halfH = h * 0.5;
  const cell = 28, invCell = 1 / cell;
  const cols = Math.max(1, Math.ceil(w * invCell));
  const rows = Math.max(1, Math.ceil(h * invCell));
  const totalCells = cols * rows;

  if (combatPairStamp.length < count) {
    combatPairStamp = new Int32Array(Math.max(count, combatPairStamp.length * 2 || 256));
    combatAgentRad = new Float64Array(combatPairStamp.length);
  }
  const byId = new Map();
  const grid = new Array(totalCells);
  const addPoint = (x, y, idx) => {
    let gx = Math.floor(x * invCell) % cols; if (gx < 0) gx += cols;
    let gy = Math.floor(y * invCell) % rows; if (gy < 0) gy += rows;
    const ci = gy * cols + gx;
    let bucket = grid[ci];
    if (!bucket) { bucket = []; grid[ci] = bucket; }
    bucket.push(idx);
  };
  for (let i = 0; i < count; i++) {
    const a = agents[i];
    byId.set(a.id, a);
    combatAgentRad[i] = radius(a);
    if (a.dead) continue;
    ensureVitality(a);
    addPoint(a.x, a.y, i);
    const segs = a.bodySegments;
    if (segs) {
      for (let s = 0; s < segs.length; s++) addPoint(segs[s].x, segs[s].y, i);
    }
  }

  for (let i = 0; i < count; i++) {
    const a = agents[i];
    a.health ??= 1; a.injury ??= 0; a.dead ??= false;
    a.attackCooldown = Math.max(0, (a.attackCooldown || 0) - dt);
    if (a.dead) {
      a.vx = 0; a.vy = 0; a.energy = 0; a.rot ??= 0; a.sickness ??= 0;
      a.jawLatch = null; a.jawLatchId = null;
      if (a.consumedBy != null && a.consumedBy !== -1) {
        const killer = byId.get(a.consumedBy);
        if (killer) {
          a.headMass ??= (a.initialMass || a.mass || 1) * .12;
          const bite = Math.min(a.mass || 1, consumeRate * dt * (killer.traits?.attackSpeed || 1));
          const headBite = Math.min(a.headMass, bite);
          a.headMass = Math.max(0, a.headMass - headBite);
          a.mass = Math.max(0, (a.mass || 1) - bite);
          killer.acquiredMass = (killer.acquiredMass || 0) + bite * .82;
          killer.mass = (killer.mass || 1) + bite * .82;
          killer.massScale = Math.cbrt(killer.mass / Math.max(.01, killer.baseMass || 1));
          killer.energy = Math.min(3, (killer.energy || 0) + bite * .72);
          if (killer.maxHp) {
            killer.hp = Math.min(killer.maxHp, (killer.hp ?? killer.maxHp) + bite * 0.25);
            killer.health = clamp(killer.hp / killer.maxHp, 0, 1);
          } else {
            killer.health = Math.min(1, (killer.health || 1) + bite * .08);
          }
          killer.eatAnim = 1;
          killer.eatPhase = (killer.eatPhase || 0) + .9;
          killer.eatColor = "#ff7d73";
          consumed += bite;
          if (a.kind === "centipede" && !a.headConsumed && a.headMass <= .0001) {
            a.headConsumed = true; assimilateHead(killer, a);
            killer.headMeals = (killer.headMeals || 0) + 1; world.headMeals = (world.headMeals || 0) + 1;
          }
          if (a.mass <= .015) {
            killer.consumedMass = (killer.consumedMass || 0) + (a.initialMass || 1);
            killer.attachedPrey = null; a.consumedBy = -1;
          }
        }
      }
      if (a.consumedBy == null && a.mass > .015 && world.tick - (a.deathTick || world.tick) < 900) {
        const ra = combatAgentRad[i], rSearch = ra + 12;
        const gy0 = Math.floor((a.y - rSearch) * invCell), gy1 = Math.floor((a.y + rSearch) * invCell);
        const gx0 = Math.floor((a.x - rSearch) * invCell), gx1 = Math.floor((a.x + rSearch) * invCell);
        let scavenger = null;
        for (let gy = gy0; gy <= gy1 && !scavenger; gy++) {
          let wy = gy % rows; if (wy < 0) wy += rows;
          const rowOff = wy * cols;
          for (let gx = gx0; gx <= gx1 && !scavenger; gx++) {
            let wx = gx % cols; if (wx < 0) wx += cols;
            const bucket = grid[rowOff + wx];
            if (!bucket) continue;
            for (let k = 0; k < bucket.length; k++) {
              const ki = bucket[k], cand = agents[ki];
              if (cand.dead || cand.id === a.id) continue;
              const thresh = combatAgentRad[ki] + ra + 5;
              const dx = cand.x - a.x, dy = cand.y - a.y;
              if (dx * dx + dy * dy < thresh * thresh) { scavenger = cand; break; }
            }
          }
        }
        if (scavenger) {
          const bite = Math.min(a.mass, .006 * dt * (scavenger.traits?.tracking || 1));
          a.mass -= bite;
          scavenger.energy = Math.min(3, (scavenger.energy || 0) + bite * .62);
          scavenger.mass = (scavenger.mass || 1) + bite * .3;
          scavenger.massScale = Math.cbrt(scavenger.mass / Math.max(.01, scavenger.baseMass || 1));
          scavenger.eatAnim = 1;
          scavenger.eatPhase = (scavenger.eatPhase || 0) + .85;
          scavenger.eatColor = "#ff8a7a";
          if ((scavenger.traits?.carnivory || 0) <= 0.18 && bite > 0 && random() < clamp(bite * 4.5, 0.04, 0.25)) {
            activateCarnivoryGene(scavenger, world, random);
          }
          consumed += bite;
        }
      }
      const age = Math.max(0, world.tick - (a.deathTick ?? world.tick));
      const env = environmentAt ? environmentAt(a.x, a.y) : null;
      const fungalBoost = getDecomposerBoost ? clamp(getDecomposerBoost(a.x, a.y), 0, 1.5) : 0;
      const moistureMult = env ? (.55 + clamp(env.moisture ?? .5, 0, 1) * .9) : 1;
      const tempMult = env ? (.65 + clamp(env.temperature ?? .5, 0, 1) * .75) : 1;
      const decompRateMult = moistureMult * tempMult * (1 + fungalBoost * 1.4);
      if (age >= 900 || (a.rot || 0) > 0) {
        if (a.decompClock == null) a.decompClock = Math.max(0, age - 900);
        else a.decompClock += dt * decompRateMult;
      } else {
        a.decompClock = 0;
      }
      a.rot = Math.min(1, Math.max(0, (a.decompClock || 0) / 5200));
      a.fungalColonized = clamp((a.fungalColonized || 0) + (a.rot > .14 ? (.00035 + fungalBoost * .0012) * dt : 0), 0, 1);
      const stage = a.rot >= .76 ? "skeletal"
        : (a.rot >= .34 || a.fungalColonized >= .25) ? "fungal-decay"
        : (a.rot >= .08 || age >= 320) ? "autolysis"
        : "fresh";
      const prevStage = a.decompStage || "fresh";
      a.decompStage = stage;
      a.fungalSeed ??= ((a.id * 2654435761) >>> 0) / 4294967296;
      if (onDecomposeStage && stage !== prevStage) onDecomposeStage(a, stage, env);
      if (a.rot > 0) {
        const decay = Math.min(a.mass || 0, (a.initialMass || 1) * (.000025 + .00011 * a.rot) * decompRateMult * dt);
        a.mass = Math.max(0, (a.mass || 0) - decay);
        world.detritus += decay;
        if (onNutrientRelease && decay > 0) onNutrientRelease(a.x, a.y, decay * 2.4);
        if (a.mass <= .01 && !a.decomposed) {
          a.consumedBy = -1;
          a.decomposed = true;
          if (onCarcassComplete) onCarcassComplete(a, env);
        }
      }
      if (a.rot > .12 && random() < (.000015 + a.rot * .00012) * dt) {
        a.sickness = Math.min(1, (a.sickness || 0) + .12); world.sicknessEvents++;
      }
      continue;
    }

    a.injury = Math.max(0, a.injury - injuryRecovery * dt);
    if (a.maxHp) {
      a.hp = Math.min(a.maxHp, (a.hp ?? a.maxHp) + injuryRecovery * 0.45 * dt);
      a.health = clamp(a.hp / a.maxHp, 0, 1);
    } else {
      a.health = Math.min(1, a.health + injuryRecovery * .30 * dt);
    }
    if (Array.isArray(a.segmentHealth) && a.energy > 0.55) {
      for (let si = 1; si < a.segmentHealth.length; si++) {
        if (a.segmentHealth[si] < 1) {
          a.segmentHealth[si] = Math.min(1, a.segmentHealth[si] + 0.0005 * dt);
        }
      }
    }
    a.headSenseBoost = Math.max(0, (a.headSenseBoost || 0) - dt);
    if (a.kind === "centipede" && (a.segments || 1) > 1 && a.energy < .16) {
      a.starvationShedding = (a.starvationShedding || 0) + dt;
      const interval = clamp(34 + Math.max(0, a.energy) * 110, 34, 52);
      if (a.starvationShedding >= interval) { a.starvationShedding -= interval; dropTailSegments(world, a, 1, true); }
    } else a.starvationShedding = Math.max(0, (a.starvationShedding || 0) - dt * .5);

    if (meatChunks.length > 0) {
      const ra = combatAgentRad[i];
      for (let m = meatChunks.length - 1; m >= 0; m--) {
        const chunk = initMeatChunkState(meatChunks[m]), thresh = ra + chunk.radius;
        const dx = a.x - chunk.x, dy = a.y - chunk.y;
        if (dx * dx + dy * dy <= thresh * thresh) {
          const bite = Math.min(chunk.mass, .018 * dt * (a.traits?.attackSpeed || 1));
          const stage = chunk.stage || "fresh";
          const nutrMult = stage === "brown" ? .45 : stage === "spoiled" ? .72 : 1;
          chunk.mass -= bite;
          a.energy = Math.min(2.8, (a.energy || 0) + bite * .8 * nutrMult);
          a.mass = (a.mass || a.baseMass || 1) + bite * .65 * nutrMult;
          a.acquiredMass = (a.acquiredMass || 0) + bite * .65 * nutrMult;
          a.massScale = Math.cbrt(a.mass / Math.max(.01, a.baseMass || 1));
          a.eatAnim = 1;
          a.eatPhase = (a.eatPhase || 0) + .9;
          a.eatColor = stage === "brown" ? "#c48d56" : stage === "spoiled" ? "#83ec6b" : "#ff7d73";
          a.meatEatenMass = (a.meatEatenMass || 0) + bite;
          if ((a.traits?.carnivory || 0) <= 0.2 && bite > 0) {
            const baseChance = stage === "fresh" ? 0.34 : stage === "spoiled" ? 0.22 : 0.14;
            const activateProb = clamp(baseChance * Math.max(0.5, bite / 0.014), 0.08, 0.55);
            if (random() < activateProb) {
              activateCarnivoryGene(a, world, random, 0.32 + random() * 0.36);
              a.eatColor = "#ff4258";
            }
          }
          if (stage !== "fresh") {
            const resist = clamp(a.traits?.toxinResistance ?? .35, 0, 1.5);
            const risk = (stage === "spoiled" ? .14 : .08) * Math.max(.15, 1 - resist * .65);
            a.sickness = Math.min(1, (a.sickness || 0) + bite * risk);
          }
          consumed += bite;
          if (chunk.mass <= .002) meatChunks.splice(m, 1);
        }
      }
    }
    if (a.attachedPrey != null) {
      const corpse = byId.get(a.attachedPrey);
      if (corpse?.dead) { a.x = corpse.x; a.y = corpse.y; a.vx = 0; a.vy = 0; }
      else a.attachedPrey = null;
    }

    // Mandible lock & neck-biting wrestling resolution
    if (a.jawLatch) {
      const latched = byId.get(a.jawLatch.targetId);
      if (!latched || latched.dead || a.jawLatch.remaining <= 0) {
        a.jawLatch = null;
        a.jawLatchId = null;
      } else {
        a.jawLatchId = latched.id;
        a.jawLatch.age = (a.jawLatch.age || 0) + dt;
        const isWrestle = a.jawLatch.mode === "wrestle";
        const targetPt = isWrestle
          ? latched
          : (latched.bodySegments?.[Math.min((latched.bodySegments.length || 1) - 1, a.jawLatch.segIdx || 0)] || latched);
        const ldx = targetPt.x - a.x, ldy = targetPt.y - a.y;
        const ld = Math.hypot(ldx, ldy) || 0.01;
        const maxStretch = radius(a) + radius(latched) + (isWrestle ? 28 : 22);
        if (ld > maxStretch * 1.55) {
          a.jawLatch = null;
          a.jawLatchId = null;
        } else {
          const ux = ldx / ld, uy = ldy / ld;
          const mA = Math.max(0.2, a.mass || 1), mB = Math.max(0.2, latched.mass || 1);
          const tot = mA + mB;
          const targetSep = isWrestle ? (radius(a) + radius(latched)) * 0.92 : radius(a) * 0.72;
          const pull = clamp((ld - targetSep) * 0.06, -0.35, 0.55) * dt;
          a.vx = (a.vx || 0) + ux * pull * (mB / tot);
          a.vy = (a.vy || 0) + uy * pull * (mB / tot);
          latched.vx = (latched.vx || 0) - ux * pull * (mA / tot);
          latched.vy = (latched.vy || 0) - uy * pull * (mA / tot);

          if (isWrestle) {
            // Lateral wrestling thrashing & neck-twist struggle
            const thrash = Math.sin((world.tick || 0) * 0.65 + a.id * 0.9) * 0.14;
            a.spin = (a.spin || 0) + thrash * 0.28 * dt;
            a.eatAnim = Math.max(a.eatAnim || 0, 0.65);
            a.eatColor = "#ff9652";
            if (a.jawLatch.initiator) {
              const prevCycle = Math.floor((a.jawLatch.age - dt) / 5);
              const nextCycle = Math.floor(a.jawLatch.age / 5);
              if (nextCycle > prevCycle) {
                const powA = (a.traits?.attack || 1) * mA * (0.65 + random() * 0.7);
                const powB = (latched.traits?.attack || 1) * mB * (0.65 + random() * 0.7);
                const winner = powA >= powB ? a : latched;
                const loser = winner === a ? latched : a;
                const neckIdx = Math.min(1, Math.max(0, (loser.segments || 1) - 1));
                strike(winner, loser, random, 2.05, world.tick, world, "predation");
                const neckSev = damageBody(loser, winner, loser.lastDamage || 0, world, neckIdx);
                if (neckSev) markSevered(world, loser, neckSev, world.tick);
                // Sideways wrench wave down loser's spine
                const tx = -uy, ty = ux;
                const sign = powA >= powB ? 1 : -1;
                if (loser.kind === "centipede" && (loser.segments || 1) > 1) {
                  triggerCentipedeWave(loser, neckIdx, tx * sign, ty * sign, Math.min(radius(loser) * 1.35, 3.2), { radius: radius(loser), force: true });
                }
                world.combatEvents.push({
                  x: (winner.x + loser.x) * 0.5,
                  y: (winner.y + loser.y) * 0.5,
                  tick: world.tick || 0,
                  motive: "predation",
                  wrestleNeckBite: true,
                  attackerId: winner.id,
                  targetId: loser.id,
                  damage: loser.lastDamage || 0.2,
                  radius: Math.max(6, radius(loser) * 1.25),
                  angle: Math.atan2(loser.y - winner.y, loser.x - winner.x),
                  severed: !!neckSev
                });
                hits++;
              }
            }
          }
          a.jawLatch.remaining -= dt;
        }
      }
    } else {
      a.jawLatchId = null;
    }
  }

  // Spatial hash prevents an all-pairs cost as the ecosystem grows.
  let stamp = 0;
  combatPairStamp.fill(0, 0, count);
  for (let ai = 0; ai < count; ai++) {
    const a = agents[ai];
    if (a.dead) continue;
    stamp++;
    const gx = Math.floor(a.x * invCell), gy = Math.floor(a.y * invCell);
    const ra = combatAgentRad[ai];
    const aSegs = a.bodySegments;
    const aSegLen = aSegs ? aSegs.length : 0;
    for (let y = gy - 1; y <= gy + 1; y++) {
      let wy = y % rows; if (wy < 0) wy += rows;
      const rowOff = wy * cols;
      for (let x = gx - 1; x <= gx + 1; x++) {
        let wx = x % cols; if (wx < 0) wx += cols;
        const bucket = grid[rowOff + wx];
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const bi = bucket[k];
          if (combatPairStamp[bi] === stamp) continue;
          const b = agents[bi];
          if (a.id >= b.id) continue;
          combatPairStamp[bi] = stamp;

          let dx = b.x - a.x, dy = b.y - a.y;
          if (dx > halfW) dx -= w; else if (dx < -halfW) dx += w;
          if (dy > halfH) dy -= h; else if (dy < -halfH) dy += h;
          const rb = combatAgentRad[bi], min = ra + rb;
          const d2 = dx * dx + dy * dy;
          let d = d2 < min * min ? (Math.sqrt(d2) || .001) : min + 1;
          let aBodyContact = false, bBodyContact = false;
          const bSegs = b.bodySegments, bSegLen = bSegs ? bSegs.length : 0;
          if (bSegLen > 1) {
            const thresh = ra + rb * .72, thresh2 = thresh * thresh;
            for (let s = 1; s < bSegLen; s++) {
              const part = bSegs[s], pdx = part.x - a.x, pdy = part.y - a.y;
              if (pdx * pdx + pdy * pdy < thresh2) { aBodyContact = true; break; }
            }
          }
          if (aSegLen > 1) {
            const thresh = rb + ra * .72, thresh2 = thresh * thresh;
            for (let s = 1; s < aSegLen; s++) {
              const part = aSegs[s], pdx = part.x - b.x, pdy = part.y - b.y;
              if (pdx * pdx + pdy * pdy < thresh2) { bBodyContact = true; break; }
            }
          }
          if (d >= min) {
            if (!(aBodyContact || bBodyContact)) continue;
            d = min - .001;
          }
          const nx = dx / (Math.sqrt(d2) || .001), ny = dy / (Math.sqrt(d2) || .001), overlap = min - d;
          const ma = Math.max(.2, a.mass || 1), mb = Math.max(.2, b.mass || 1);
          const pA = effectiveBodyPower(a), pB = effectiveBodyPower(b);
          const aShare = impactDisplacementShare(pB.offense, pA.resistance), bShare = 1 - aShare;
          a.x -= nx * overlap * aShare; a.y -= ny * overlap * aShare;
          b.x += nx * overlap * bShare; b.y += ny * overlap * bShare;
          a.x = (a.x + w) % w; a.y = (a.y + h) % h;
          b.x = (b.x + w) % w; b.y = (b.y + h) % h;
          const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rel < 0) {
            const impulse = -(1 + collisionRestitution) * rel / (1 / ma + 1 / mb);
            a.vx -= impulse * nx / ma * (aShare * 2); a.vy -= impulse * ny / ma * (aShare * 2);
            b.vx += impulse * nx / mb * (bShare * 2); b.vy += impulse * ny / mb * (bShare * 2);
          }
          const ta = a.traits || {}, tb = b.traits || {};
          let aTarget = false, bTarget = false;
          const aSenses = a.senses;
          if (aSenses) for (let s = 0; s < aSenses.length; s++) if (aSenses[s].visible && aSenses[s].targetId === b.id) { aTarget = true; break; }
          const bSenses = b.senses;
          if (bSenses) for (let s = 0; s < bSenses.length; s++) if (bSenses[s].visible && bSenses[s].targetId === a.id) { bTarget = true; break; }
          const aAgg = ta.aggression || 0, bAgg = tb.aggression || 0;
          const aIntent = getCombatIntent(a, b, world.tick), bIntent = getCombatIntent(b, a, world.tick);
          const aPredation = (aTarget || aBodyContact) && (ta.carnivory || 0) > .18;
          const bPredation = (bTarget || bBodyContact) && (tb.carnivory || 0) > .18;
          if ((aPredation || canEngageCombat(a, b, aIntent, world.tick)) && a.attackCooldown <= 0 && !b.dead) {
            strike(a, b, random, 1, world.tick, world, aIntent?.motive || "predation");
            const severed = damageBody(b, a, b.lastDamage || 0, world, b.lastHitSegIdx);
            if (severed) markSevered(world, b, severed, world.tick);
            a.attackCooldown = 1 / Math.max(.2, ta.attackSpeed || 1);
            if (aIntent) clearCombatIntent(a, b.id);
            hits++;
          }
          if ((bPredation || canEngageCombat(b, a, bIntent, world.tick)) && b.attackCooldown <= 0 && !a.dead) {
            strike(b, a, random, 1, world.tick, world, bIntent?.motive || "predation");
            const severed = damageBody(a, b, a.lastDamage || 0, world, a.lastHitSegIdx);
            if (severed) markSevered(world, a, severed, world.tick);
            b.attackCooldown = 1 / Math.max(.2, tb.attackSpeed || 1);
            if (bIntent) clearCombatIntent(b, a.id);
            hits++;
          }
          if ((ta.carnivory || 0) > .18 && (tb.carnivory || 0) > .18 && aAgg > .55 && bAgg > .55
            && ((a.vx * nx + a.vy * ny) / (Math.hypot(a.vx, a.vy) || 1) > .5)
            && ((b.vx * -nx + b.vy * -ny) / (Math.hypot(b.vx, b.vy) || 1) > .5)
            && randOf(random) < .22) {
            const sa = (ta.attack || 1) * (0.5 + randOf(random)) - (tb.defense || 1) * .35;
            const sb = (tb.attack || 1) * (0.5 + randOf(random)) - (ta.defense || 1) * .35;
            if (sa > sb) {
              strike(a, b, random, .65, world.tick, world);
              const severed = damageBody(b, a, b.lastDamage || 0, world, b.lastHitSegIdx);
              if (severed) markSevered(world, b, severed, world.tick);
            } else if (sb > sa) {
              strike(b, a, random, .65, world.tick, world);
              const severed = damageBody(a, b, a.lastDamage || 0, world, a.lastHitSegIdx);
              if (severed) markSevered(world, a, severed, world.tick);
            } else {
              strike(a, b, random, .3, world.tick, world);
              const severedA = damageBody(b, a, b.lastDamage || 0, world, b.lastHitSegIdx);
              if (severedA) markSevered(world, b, severedA, world.tick);
              strike(b, a, random, .3, world.tick, world);
              const severedB = damageBody(a, b, a.lastDamage || 0, world, a.lastHitSegIdx);
              if (severedB) markSevered(world, a, severedB, world.tick);
            }
            hits++;
          }
        }
      }
    }
  }

  // Surround & constrict smaller centipedes
  updateConstriction(world, agents, dt, random);

  let corpseGrid = null;
  for (let i = 0; i < count; i++) {
    const corpse = agents[i];
    if (!corpse.dead || corpse.rot <= .12) continue;
    if (!corpseGrid) corpseGrid = new Array(totalCells);
    let gx = Math.floor(corpse.x * invCell) % cols; if (gx < 0) gx += cols;
    let gy = Math.floor(corpse.y * invCell) % rows; if (gy < 0) gy += rows;
    const ci = gy * cols + gx;
    let bucket = corpseGrid[ci];
    if (!bucket) { bucket = []; corpseGrid[ci] = bucket; }
    bucket.push(corpse);
  }
  const hasNearbyCorpse = (x, y) => {
    const gy0 = Math.floor((y - 18) * invCell), gy1 = Math.floor((y + 18) * invCell);
    const gx0 = Math.floor((x - 18) * invCell), gx1 = Math.floor((x + 18) * invCell);
    for (let gy = gy0; gy <= gy1; gy++) {
      let wy = gy % rows; if (wy < 0) wy += rows;
      const rowOff = wy * cols;
      for (let gx = gx0; gx <= gx1; gx++) {
        let wx = gx % cols; if (wx < 0) wx += cols;
        const bucket = corpseGrid[rowOff + wx];
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const corpse = bucket[k], dx = corpse.x - x, dy = corpse.y - y;
          if (dx * dx + dy * dy < 324) return true;
        }
      }
    }
    return false;
  };
  let killerByTarget = null;
  let livingPop = 0, injuredCount = 0, deadBiomass = 0;
  for (let i = 0; i < count; i++) {
    const a = agents[i];
    if (!a.dead && corpseGrid && hasNearbyCorpse(a.x, a.y) && random() < .000018 * dt) {
      a.sickness = Math.min(1, (a.sickness || 0) + .08);
      if (a.maxHp) {
        a.hp = Math.max(0, (a.hp ?? a.maxHp) - .008);
        a.health = clamp(a.hp / a.maxHp, 0, 1);
      } else {
        a.health = Math.max(0, (a.health || 1) - .003);
      }
    }
    if (a.sickness > .05 && !a.dead) {
      const sickDmg = a.sickness * .00008 * dt;
      if (a.maxHp) {
        a.hp = Math.max(0, (a.hp ?? a.maxHp) - sickDmg * a.maxHp);
        a.health = clamp(a.hp / a.maxHp, 0, 1);
      } else {
        a.health = Math.max(0, (a.health || 1) - sickDmg);
      }
      a.energy = Math.max(0, (a.energy || 0) - a.sickness * .00012 * dt);
    }
    if (a.toxinLoad > .01 && !a.dead) {
      const toxDmg = a.toxinLoad * .00035 * dt;
      if (a.maxHp) {
        a.hp = Math.max(a.maxHp * .05, (a.hp ?? a.maxHp) - toxDmg * a.maxHp);
        a.health = clamp(a.hp / a.maxHp, 0, 1);
      } else {
        a.health = Math.max(.05, (a.health || 1) - toxDmg);
      }
      a.energy = Math.max(0, (a.energy || 0) - a.toxinLoad * .0009 * dt);
      a.toxinLoad = Math.max(0, a.toxinLoad - .0025 * dt);
    }
    if (a.health <= 0 && !a.dead) {
      if (!killerByTarget) {
        killerByTarget = new Map();
        for (let hIdx = 0; hIdx < count; hIdx++) {
          const hunter = agents[hIdx];
          if (hunter.dead || !hunter.senses) continue;
          for (let s = 0; s < hunter.senses.length; s++) {
            const sense = hunter.senses[s];
            if (sense.visible) killerByTarget.set(sense.targetId, hunter);
          }
        }
      }
      if (a.kind === "centipede") {
        // Burst any remaining tail segments on death? Leave corpse carcass cleanly
        a.segments = 1;
        a.bodySegments = (a.bodySegments || []).slice(0, 1);
        a.segmentTrail = (a.segmentTrail || []).slice(0, 2);
        a.segmentHealth = (a.segmentHealth || [0]).slice(0, 1);
      }
      a.dead = true; a.vx = 0; a.vy = 0; a.deathTick = world.tick; a.rot = 0;
      a.jawLatch = null; a.jawLatchId = null; a.constrictedBy = null;
      a.sickness ??= 0; a.mass ??= 1; a.initialMass ??= a.mass; a.initialSegments ??= Math.max(1, a.segments || 1);
      a.headMass ??= a.kind === "centipede" ? a.initialMass * .12 : 0;
      world.deaths = (world.deaths || 0) + 1; kills++;
      const killer = byId.get(a.lastAttacker) || killerByTarget.get(a.id);
      if (killer && !killer.dead) {
        a.consumedBy = killer.id; killer.attachedPrey = a.id;
        killer.energy = Math.min(3, killer.energy + .28);
      }
    }
    if (a.dead) deadBiomass += (a.mass || 0);
    else { livingPop++; if (a.injury > .05) injuredCount++; }
  }

  let mWrite = 0;
  for (let i = 0; i < meatChunks.length; i++) {
    const chunk = initMeatChunkState(meatChunks[i]);
    chunk.x += chunk.vx || 0; chunk.y += chunk.vy || 0;
    chunk.vx = (chunk.vx || 0) * .94; chunk.vy = (chunk.vy || 0) * .94;
    chunk.age = (chunk.age || 0) + dt;
    const chunkEnv = environmentAt ? environmentAt(chunk.x, chunk.y) : null;
    const fungalBoost = getDecomposerBoost ? clamp(getDecomposerBoost(chunk.x, chunk.y), 0, 1) : 0;
    const chunkDecompMult = (chunkEnv ? (.78 + (chunkEnv.moisture ?? .5) * .35 + (chunkEnv.temperature ?? .5) * .22) : 1)
      * (chunk.stage === "fresh" ? 1 : 1 + fungalBoost * .35);
    chunk.phaseRemaining -= dt * chunkDecompMult;
    let disintegrated = false;
    while (chunk.phaseRemaining <= 0) {
      const overshoot = -chunk.phaseRemaining;
      if (chunk.stage === "fresh") {
        chunk.stage = "spoiled";
        chunk.phaseDuration = MEAT_CHUNK_PHASE_DURATIONS.spoiled;
        chunk.phaseRemaining = chunk.phaseDuration - overshoot;
      } else if (chunk.stage === "spoiled") {
        chunk.stage = "brown";
        chunk.phaseDuration = MEAT_CHUNK_PHASE_DURATIONS.brown;
        chunk.phaseRemaining = chunk.phaseDuration - overshoot;
      } else {
        chunk.phaseRemaining = 0;
        disintegrated = true;
        break;
      }
    }
    const phaseProg = 1 - clamp(chunk.phaseRemaining / Math.max(1, chunk.phaseDuration || 360), 0, 1);
    chunk.rot = chunk.stage === "fresh" ? phaseProg * .333
      : chunk.stage === "spoiled" ? .333 + phaseProg * .334
      : disintegrated ? 1 : .667 + phaseProg * .333;
    const minPreservedMass = Math.min(chunk.mass, Math.max(.004, (chunk.initialMass || chunk.mass) * .25));
    const passiveDecayCap = Math.max(0, chunk.mass - minPreservedMass);
    const chunkDecay = Math.min(passiveDecayCap, (.000018 + .00005 * chunk.rot) * chunkDecompMult * dt);
    if (chunkDecay > 0) {
      chunk.mass -= chunkDecay;
      world.detritus += chunkDecay;
      if (onNutrientRelease) onNutrientRelease(chunk.x, chunk.y, chunkDecay * 1.8);
    }
    if (!disintegrated && chunk.mass > .002) {
      meatChunks[mWrite++] = chunk;
    } else {
      if (chunk.mass > 0) {
        world.detritus += chunk.mass;
        if (onNutrientRelease) onNutrientRelease(chunk.x, chunk.y, chunk.mass * 1.8);
      }
      if (disintegrated && onChunkDisintegrate) onChunkDisintegrate(chunk, chunkEnv);
      if (onCarcassComplete && (chunk.initialMass || 0) > .015) {
        onCarcassComplete({ x: chunk.x, y: chunk.y, initialMass: chunk.initialMass, radius: chunk.radius, isChunk: true, id: chunk.id || 1 }, chunkEnv);
      }
    }
  }
  meatChunks.length = mWrite;

  world.totalPredation = (world.totalPredation || 0) + hits;
  world.totalKills = (world.totalKills || 0) + kills;
  world.totalConsumed = (world.totalConsumed || 0) + consumed;
  world.combat = { hits, kills, consumed, totalPredation: world.totalPredation, totalKills: world.totalKills, population: livingPop, injured: injuredCount, biomass: deadBiomass };
  for (let i = events.length - 1; i >= 0; i--) if (world.tick - events[i].tick > 24) events.splice(i, 1);
  if (events.length > 500) events.splice(0, events.length - 500);
  return world.combat;
}

function strike(attacker, prey, random, multiplier = 1, tick = 0, world = null, motive = "predation") {
  ensureVitality(prey);
  const pinned = ((prey.lastWallHitTick ?? -99) >= tick - 6 || (prey.lastTrunkPinTick ?? -99) >= tick - 6) ? 1.32 : 1;
  const at = attacker.traits || {}, pt = prey.traits || {};
  const fusionProtection = prey.fusionTopology === "7C-modular" ? 0.72
    : prey.fusionTopology === "4C-serial" ? 0.76
    : prey.fusionTopology === "2C-hierarchical" ? 0.78
    : prey.fusionTopology === "1B-shared-trunk" ? 0.82
    : prey.fusionTopology === "1A-parallel" ? 0.88 : 1;
  const ascAttack = attacker.ascensionTier >= 3 ? 1.4 : attacker.ascensionTier === 2 ? 1.2 : 1;
  const armorDiv = prey.kind === "centipede" ? centipedeArmorFactor(prey) : (1.35 + (pt.defense || 1) * 0.75);
  const hpDamage = Math.max(.015, (at.damage || .4) * (at.attack || 1) * multiplier * pinned * ascAttack * 0.95 * fusionProtection / Math.max(0.8, armorDiv * 0.82));

  prey.hp = Math.max(0, (prey.hp ?? prey.maxHp ?? 1) - hpDamage);
  prey.health = clamp(prey.hp / Math.max(0.01, prey.maxHp || 1), 0, 1);
  const normFrac = hpDamage / Math.max(0.25, prey.maxHp || 1);
  prey.injury = Math.min(1, (prey.injury || 0) + normFrac * 1.45);
  prey.lastDamage = hpDamage;
  prey.lastAttacker = attacker.id;
  attacker.eatAnim = 1; attacker.eatPhase = (attacker.eatPhase || 0) + .95; attacker.eatColor = "#ff8478";

  const dx = prey.x - attacker.x, dy = prey.y - attacker.y, distance = Math.hypot(dx, dy) || 1, nx = dx / distance, ny = dy / distance;
  const attackerMass = Math.max(.1, attacker.mass || 1), preyMass = Math.max(.1, prey.mass || 1), closing = Math.max(0, -((prey.vx || 0) - (attacker.vx || 0)) * nx - ((prey.vy || 0) - (attacker.vy || 0)) * ny);
  const aPow = effectiveBodyPower(attacker), pPow = effectiveBodyPower(prey);
  const preyShare = impactDisplacementShare(aPow.offense * (.85 + multiplier * .35), pPow.resistance);
  const attackerShare = 1 - preyShare;
  const preyScale = Math.min(1.65, preyShare * 2), attackerScale = Math.min(1.65, attackerShare * 2);
  const baseImpulse = Math.min(2.2, hpDamage * 1.35) * (.36 + Math.min(5, closing) * .18) * Math.max(attackerMass, preyMass) * .45;
  prey.vx = (prey.vx || 0) + nx * (baseImpulse * preyScale) / preyMass; prey.vy = (prey.vy || 0) + ny * (baseImpulse * preyScale) / preyMass;
  attacker.vx = (attacker.vx || 0) - nx * (baseImpulse * attackerScale) / attackerMass; attacker.vy = (attacker.vy || 0) - ny * (baseImpulse * attackerScale) / attackerMass;

  const segs = prey.bodySegments || [];
  let contact = null, hitSegIdx = 0, bestD = Infinity;
  for (let i = 0; i < segs.length; i++) {
    const part = segs[i], d = Math.hypot(part.x - attacker.x, part.y - attacker.y);
    if (d < bestD) { bestD = d; contact = part; hitSegIdx = i; }
  }
  prey.lastHitSegIdx = hitSegIdx;

  const preyRad = Math.max(2, (prey.radius || 3) * (prey.massScale || 1));
  const attackerRad = Math.max(2, (attacker.radius || 3) * (attacker.massScale || 1));
  if (preyScale > .06) {
    if (contact) {
      const armX = contact.x - prey.x, armY = contact.y - prey.y, inertia = Math.max(.05, preyMass * Math.max(4, (prey.segments || 1) * preyRad * preyRad) / 12);
      prey.spin = (prey.spin || 0) + ((armX * (ny * baseImpulse * preyScale) - armY * (nx * baseImpulse * preyScale)) / inertia) * 1.35;
    }
    const heading = Math.atan2(prey.vy || 0, prey.vx || 1), side = Math.sin(Math.atan2(ny, nx) - heading);
    prey.spin = (prey.spin || 0) + side * normFrac * (contact ? .22 : .1) * preyScale;
    if (prey.kind === "centipede" && (prey.segments || 1) > 1) {
      const waveAmp = Math.min(preyRad * 1.65, (.9 + hpDamage * 1.4) * preyScale * Math.max(.6, preyRad * .35));
      triggerCentipedeWave(prey, hitSegIdx, nx, ny, waveAmp, { radius: preyRad, force: true });
    }
  }

  // Mandible-lock wrestling initiation on front/neck clash between live combat rivals
  if (!attacker.jawLatch && !prey.jawLatch && hitSegIdx <= 2 && (prey.segments || 1) >= 2 && (attacker.segments || 1) >= 2
      && prey.health > 0 && attackerMass <= preyMass * 4 && preyMass <= attackerMass * 4 && random() < 0.36) {
    const dur = 26 + Math.round(random() * 14);
    const neckIdx = Math.min(1, Math.max(0, (prey.segments || 1) - 1));
    attacker.jawLatch = { targetId: prey.id, segIdx: neckIdx, mode: "wrestle", remaining: dur, age: 0, initiator: true };
    prey.jawLatch = { targetId: attacker.id, segIdx: Math.min(1, Math.max(0, (attacker.segments || 1) - 1)), mode: "wrestle", remaining: dur, age: 0, initiator: false };
    attacker.jawLatchId = prey.id;
    prey.jawLatchId = attacker.id;
  } else if (motive === "predation" && (at.carnivory || 0) > .22 && !attacker.jawLatch && (prey.segments || 1) > 2 && prey.health > 0 && attackerMass <= preyMass * 3.5 && random() < .35) {
    attacker.jawLatch = { targetId: prey.id, segIdx: hitSegIdx, mode: "grip", remaining: 16 + Math.round(random() * 10), age: 0 };
    attacker.jawLatchId = prey.id;
  }

  // Tail-whip counter-strike when rear of a large prey is attacked
  if (hitSegIdx >= Math.max(2, Math.floor(segs.length * .6)) && (prey.segments || 1) >= 6 && preyMass >= attackerMass * .65 && prey.health > 0) {
    const whipAmp = Math.min(preyRad * 1.35, .8 + preyRad * .28);
    triggerCentipedeWave(prey, segs.length - 1, -nx, -ny, whipAmp, { radius: preyRad });
    attacker.vx = (attacker.vx || 0) - nx * .32;
    attacker.vy = (attacker.vy || 0) - ny * .32;
  }

  if (attacker.kind === "centipede" && (attacker.segments || 1) > 1 && attackerScale > .08) {
    const recoilWave = Math.min(attackerRad * 1.4, (.5 + hpDamage * 0.9) * attackerScale * Math.max(.5, attackerRad * .3));
    triggerCentipedeWave(attacker, 0, -nx, -ny, recoilWave, { radius: attackerRad });
  }
  if (world) recordImpact(world, attacker, prey, hpDamage, tick, motive);
  const flee = Math.max(0, (pt.flee || 1) * (pt.speed || 1) - at.tracking * .2);
  if (random() < clamp(.18 + flee * .13, 0, .78)) { prey.fleeing = true; prey.vx += (prey.x - attacker.x) * .012 * preyScale; prey.vy += (prey.y - attacker.y) * .012 * preyScale; }
  attacker.energy = Math.max(0, attacker.energy - .00035 * (at.attackCost || 1)); attacker.lastAttack = prey.id; attacker.lastAttackTick = tick;
}

function recordImpact(world, attacker, prey, damage, tick, motive = "predation") {
  const parts = prey.bodySegments || []; let point = null, best = Infinity;
  for (let i = 1; i < parts.length; i++) {
    const d = Math.hypot(parts[i].x - attacker.x, parts[i].y - attacker.y);
    if (d < best) { best = d; point = parts[i]; }
  }
  const x = point?.x ?? (attacker.x + prey.x) * .5, y = point?.y ?? (attacker.y + prey.y) * .5;
  world.combatEvents ??= [];
  world.combatEvents.push({ x, y, tick, motive, attackerId: attacker.id, targetId: prey.id, damage, radius: Math.max(4, (prey.radius || 3) * .9), angle: Math.atan2(prey.y - attacker.y, prey.x - attacker.x), severed: false });
}

function markSevered(world, prey, count, tick) {
  const event = [...(world.combatEvents || [])].reverse().find(e => e.targetId === prey.id && e.tick === tick);
  if (event) { event.severed = true; event.segments = count; event.radius *= 1.45; }
}

function assimilateHead(killer, prey) {
  const candidates = ["tracking", "perception", "visionRange", "attack", "defense", "maneuverability"];
  const key = candidates.filter(k => Number.isFinite(prey.traits?.[k])).sort((a, b) => (prey.traits[b] || 0) - (prey.traits[a] || 0))[0];
  if (key) {
    const current = killer.traits?.[key] ?? 1, donor = prey.traits[key], gain = Math.max(0, donor - current) * .22;
    if (gain > 0) {
      const nextVal = Math.min(key === "attack" ? 2.5 : key === "defense" ? 2.5 : 2.2, current + gain);
      if (!killer.traits || Object.isFrozen(killer.traits) || !Object.isExtensible(killer.traits)) {
        const wasFrozen = Boolean(killer.traits && Object.isFrozen(killer.traits));
        const updated = { ...(killer.traits || {}), [key]: nextVal };
        killer.traits = wasFrozen ? Object.freeze(updated) : updated;
      } else killer.traits[key] = nextVal;
      killer.headTraitAssimilation = key; killer.headTraitAssimilations = (killer.headTraitAssimilations || 0) + 1;
    }
  }
  killer.headSenseBoost = Math.max(killer.headSenseBoost || 0, 2400);
}

function dropTailSegments(world, prey, count = 1, selfConsume = false) {
  const before = Math.max(1, prey.segments || 1);
  const loss = Math.min(before - 1, Math.max(1, count));
  if (!loss) return 0;

  const points = prey.bodySegments || [];
  const keep = Math.max(1, before - loss);
  const scale = Math.max(.35, prey.juvenileScale || 1);
  const unitMass = Math.max(.014, (prey.baseMass || prey.mass || 1) * .055 * scale ** 3);
  const segRadius = Math.max(2, (prey.radius || 3) * .36);
  let droppedTotalMass = 0;

  if (!selfConsume) {
    world.meatChunks ??= [];
    const baseAngle = Math.atan2(prey.vy || 0, prey.vx || 1) + Math.PI;
    for (let i = 0; i < loss; i++) {
      const segIdx = keep + i;
      const pt = points[segIdx] || points[points.length - 1] || {
        x: prey.x + Math.cos(baseAngle) * (i + 1) * segRadius * 1.6,
        y: prey.y + Math.sin(baseAngle) * (i + 1) * segRadius * 1.6
      };
      const burstAng = baseAngle + (i - loss * 0.5) * 0.55 + (i % 2 ? 0.65 : -0.65);
      const burstSpd = 0.28 + (i % 3) * 0.14;
      const taperMass = unitMass * (0.95 - 0.25 * (segIdx / Math.max(1, before - 1)));
      const chunkMass = Math.max(0.012, taperMass);
      droppedTotalMass += chunkMass;

      if (world.meatChunks.length >= 300) {
        // Merge mass into oldest small chunk rather than spilling unbounded chunks
        const oldest = world.meatChunks[0];
        if (oldest) {
          oldest.mass += chunkMass;
          oldest.initialMass = (oldest.initialMass || oldest.mass) + chunkMass;
          oldest.radius = Math.min(8, (oldest.radius || 2.5) + 0.18);
          continue;
        }
      }

      world.meatChunks.push({
        id: world.nextMeatId = (world.nextMeatId || 0) + 1,
        x: pt.x + Math.cos(burstAng) * 1.6,
        y: pt.y + Math.sin(burstAng) * 1.6,
        vx: (prey.vx || 0) * .25 + Math.cos(burstAng) * burstSpd,
        vy: (prey.vy || 0) * .25 + Math.sin(burstAng) * burstSpd,
        mass: chunkMass,
        initialMass: chunkMass,
        radius: Math.max(1.8, segRadius * (0.95 - 0.22 * (segIdx / Math.max(1, before - 1)))),
        age: 0,
        rot: 0,
        stage: "fresh",
        phaseDuration: MEAT_CHUNK_PHASE_DURATIONS.fresh,
        phaseRemaining: MEAT_CHUNK_PHASE_DURATIONS.fresh,
        sourceId: prey.id
      });
    }
  } else {
    droppedTotalMass = unitMass * loss;
  }

  prey.segments = keep;
  prey.lostSegments = (prey.lostSegments || 0) + loss;
  prey.mass = Math.max(.02, (prey.mass || prey.baseMass || 1) - droppedTotalMass);
  prey.acquiredMass = Math.max(0, (prey.acquiredMass || 0) - droppedTotalMass);
  prey.segmentTrail = prey.segmentTrail?.slice(0, Math.max(2, Math.floor(prey.segmentTrail.length * keep / before)));
  prey.bodySegments = points.slice(0, keep);
  if (Array.isArray(prey.segmentHealth)) {
    prey.segmentHealth = prey.segmentHealth.slice(0, keep);
  }
  if (Array.isArray(prey.segmentAges)) {
    prey.segmentAges = prey.segmentAges.slice(0, keep);
  }
  if (prey.kind === "centipede") {
    prey.maxHp = centipedeMaxHealth(prey);
    prey.hp = clamp(prey.hp ?? prey.maxHp, 0, prey.maxHp);
    prey.health = clamp(prey.hp / prey.maxHp, 0, 1);
  }
  if (selfConsume) {
    prey.energy = Math.min(.24, (prey.energy || 0) + droppedTotalMass * .8);
    prey.selfCannibalisedMass = (prey.selfCannibalisedMass || 0) + droppedTotalMass;
  }
  return loss;
}

function damageBody(prey, attacker, damage, world, hitSegIdx = null) {
  if (prey.kind !== "centipede" || (prey.segments || 1) <= 1) return 0;
  const segs = prey.segments;
  const sh = ensureSegmentHealth(prey);
  let targetIdx = Number.isInteger(hitSegIdx) ? clamp(hitSegIdx, 0, segs - 1) : (segs - 1);
  // Head bites wear down the first neck segment moderately instead of immediately snapping the tail tip
  const headFocusMult = targetIdx === 0 ? 0.42 : 1.0;
  if (targetIdx === 0) targetIdx = Math.min(segs - 1, 1);

  // Segment toughness increases closer to the head, while thin rear segments fracture sooner under repeated hits
  const frontFactor = 1 + (1 - targetIdx / Math.max(2, segs)) * 0.9;
  const armorRes = centipedeArmorFactor(prey) * frontFactor;
  const segWear = Math.max(0.035, (damage * 1.65 * headFocusMult) / Math.max(0.9, armorRes * 0.52));

  sh[targetIdx] = Math.max(0, (sh[targetIdx] ?? 1) - segWear);
  if (targetIdx > 1) sh[targetIdx - 1] = Math.max(0.05, (sh[targetIdx - 1] ?? 1) - segWear * 0.25);
  if (targetIdx + 1 < segs) sh[targetIdx + 1] = Math.max(0.05, (sh[targetIdx + 1] ?? 1) - segWear * 0.25);

  // Only sever once an individual non-head segment's health is depleted to 0
  let breakIdx = -1;
  for (let k = 1; k < segs; k++) {
    if (sh[k] <= 0) {
      breakIdx = k;
      break;
    }
  }
  if (breakIdx === -1) return 0;
  const loss = segs - breakIdx;
  return dropTailSegments(world, prey, loss, false);
}

export function combatSummary(agents) {
  const living = agents.filter(a => !a.dead), dead = agents.filter(a => a.dead);
  const mean = k => living.length ? living.reduce((n, a) => n + (a.traits?.[k] || 0), 0) / living.length : 0;
  return {
    living: living.length,
    dead: dead.length,
    injured: living.filter(a => a.injury > .05).length,
    meanHealth: living.length ? living.reduce((n, a) => n + (a.health ?? 1), 0) / living.length : 0,
    meanAttack: mean("attack"),
    meanDefense: mean("defense"),
    meanAggression: mean("aggression")
  };
}
