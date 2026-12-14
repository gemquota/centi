// Physics & collision interactions: full-body cage/wall contacts, fluid current & slope physics,
// meat chunk & skeletal carcass collisions, fallen fruit pods, seismic tremors, storm gusts,
// antenna feeler probes, parasite scrape-off, and canopy scent obstruction.
import { triggerCentipedeWave, ensureSegmentDisplacements } from "./centipedes.js";
import { getPlantCollisionRadii, spawnFloraParticle } from "./flora_physics.js";
import { sampleEnvCell } from "./environment.js";
import { pointInPolygon, polygonWinding, nearestPolygonProjection } from "../core/scenarios.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function sampleElevationGrad(habitat, x, y) {
  if (!habitat?.fields?.length) return { gx: 0, gy: 0, elev: 0.5 };
  const eps = Math.max(18, (habitat.width || 1000) / Math.max(8, habitat.cols || 24));
  const eC = sampleEnvCell(habitat, x, y)?.elevation ?? 0.5;
  const eL = sampleEnvCell(habitat, x - eps, y)?.elevation ?? eC;
  const eR = sampleEnvCell(habitat, x + eps, y)?.elevation ?? eC;
  const eU = sampleEnvCell(habitat, x, y - eps)?.elevation ?? eC;
  const eD = sampleEnvCell(habitat, x, y + eps)?.elevation ?? eC;
  return {
    gx: (eR - eL) / (2 * eps),
    gy: (eD - eU) / (2 * eps),
    elev: eC
  };
}

export function spawnTremor(world, x, y, strength = 1, radius = 64, life = 22) {
  if (!world) return null;
  const pool = world.tremors || (world.tremors = []);
  if (pool.length >= 64) pool.shift();
  const tremor = { x, y, strength: clamp(strength, 0.1, 4), radius, life, maxLife: life };
  pool.push(tremor);
  return tremor;
}

function spawnSplashDroplet(world, x, y, vx, vy, size = 2, life = 18) {
  if (!world) return null;
  const pool = world.splashDroplets || (world.splashDroplets = []);
  let slot = null;
  if (pool.length < 240) {
    slot = {};
    pool.push(slot);
  } else {
    const idx = (world._splashCursor || 0) % 240;
    world._splashCursor = idx + 1;
    slot = pool[idx];
  }
  slot.x = x;
  slot.y = y;
  slot.vx = vx;
  slot.vy = vy;
  slot.size = size;
  slot.life = life;
  slot.maxLife = life;
  return slot;
}

export function resolveAllBodyWallCollisions(agents, polygon = null, worldW = Infinity, worldH = Infinity, dt = 1, tick = 0, world = null, { headOnly = false } = {}) {
  if (!Array.isArray(agents) || !agents.length) return 0;
  const hasPoly = Array.isArray(polygon) && polygon.length >= 3;
  const winding = hasPoly ? polygonWinding(polygon) : 1;

  let wallHits = 0;
  for (let ai = 0; ai < agents.length; ai++) {
    const a = agents[ai];
    if (!a || a.dead) continue;
    const pts = (headOnly || !a.bodySegments?.length) ? [{ x: a.x, y: a.y }] : a.bodySegments;
    const len = pts.length;
    const headR = Math.max(2, (a.radius || 2.5) * (a.massScale || 1));
    const stride = len > 32 ? 2 : 1;

    for (let si = 0; si < len; si += stride) {
      const pt = pts[si];
      const segR = si === 0 ? headR : Math.max(1.5, headR * 0.42);
      let hit = false;
      let hitNx = 0, hitNy = 0, pushX = pt.x, pushY = pt.y;

      if (hasPoly) {
        const { inside, d2, qx, qy, nx, ny } = nearestPolygonProjection(pt.x, pt.y, polygon, winding);
        if (!inside || d2 < segR * segR) {
          hit = true;
          hitNx = nx; hitNy = ny;
          pushX = qx + nx * segR;
          pushY = qy + ny * segR;
        }
      } else if (Number.isFinite(worldW) && Number.isFinite(worldH)) {
        if (pt.x < segR) { hit = true; hitNx = 1; hitNy = 0; pushX = segR; }
        else if (pt.x > worldW - segR) { hit = true; hitNx = -1; hitNy = 0; pushX = worldW - segR; }
        if (pt.y < segR) { hit = true; hitNy = 1; if (!hitNx) hitNx = 0; pushY = segR; }
        else if (pt.y > worldH - segR) { hit = true; hitNy = -1; if (!hitNx) hitNx = 0; pushY = worldH - segR; }
      }

      if (!hit) continue;
      wallHits++;
      const dx = pushX - pt.x, dy = pushY - pt.y;
      pt.x = pushX;
      pt.y = pushY;
      a.lastWallHitTick = tick;
      a.wallNormalX = hitNx;
      a.wallNormalY = hitNy;

      if (si === 0) {
        a.x = pushX;
        a.y = pushY;
        const vn = (a.vx || 0) * hitNx + (a.vy || 0) * hitNy;
        if (vn < 0) {
          const speedImpact = -vn;
          a.vx = (a.vx || 0) - 1.55 * vn * hitNx;
          a.vy = (a.vy || 0) - 1.55 * vn * hitNy;
          // Tangential wall scraping friction
          const tx = -hitNy, ty = hitNx;
          const vt = (a.vx || 0) * tx + (a.vy || 0) * ty;
          a.vx -= vt * 0.08 * tx;
          a.vy -= vt * 0.08 * ty;
          if (speedImpact > 0.35 && len > 2) {
            triggerCentipedeWave(a, 0, hitNx, hitNy, Math.min(headR * 1.4, speedImpact * 2.2), { radius: headR });
            if (world && (a.mass || 1) > 4 && speedImpact > 0.85) {
              spawnTremor(world, pushX, pushY, Math.min(2.2, (a.mass || 1) * 0.08 * speedImpact), Math.max(42, headR * 4.5), 18);
            }
          }
        }
      } else {
        ensureSegmentDisplacements(a, len);
        a.segDispX[si] = clamp((a.segDispX[si] || 0) + dx * 0.8, -headR * 2.5, headR * 2.5);
        a.segDispY[si] = clamp((a.segDispY[si] || 0) + dy * 0.8, -headR * 2.5, headR * 2.5);
        const penMag = Math.hypot(dx, dy);
        if (penMag > 0.45 && (a._lastWallWaveTick || -99) < tick - 3) {
          a._lastWallWaveTick = tick;
          triggerCentipedeWave(a, si, hitNx, hitNy, Math.min(headR * 1.15, penMag * 0.85), { radius: headR });
        }
      }
    }
  }
  return wallHits;
}

export function updateFluidAndTerrainPhysics(agents, habitat, world = null, dt = 1, { sampleFlow = null } = {}) {
  if (!Array.isArray(agents) || !agents.length || !habitat) return 0;
  let affected = 0;

  for (let ai = 0; ai < agents.length; ai++) {
    const a = agents[ai];
    if (!a || a.dead || a.ridingParentId != null) continue;
    const headEnv = sampleEnvCell(habitat, a.x, a.y);
    if (!headEnv) continue;

    const headR = Math.max(2, (a.radius || 2.5) * (a.massScale || 1));
    const pts = a.bodySegments && a.bodySegments.length ? a.bodySegments : [{ x: a.x, y: a.y }];
    const segLen = pts.length;
    const isAquaticBranch = a.morphology?.branch === 1; // Swept paddle fins and legs
    const spd = Math.hypot(a.vx || 0, a.vy || 0);

    // 1. Per-segment water immersion: river flow sweeping + water drag / aquatic fin boost + splash droplets
    let wetSegments = 0;
    let totalFlowX = 0, totalFlowY = 0;
    const stride = segLen > 24 ? 3 : segLen > 10 ? 2 : 1;
    let sampledSegs = 0;
    for (let si = 0; si < segLen; si += stride) {
      const pt = pts[si];
      const env = si === 0 ? headEnv : sampleEnvCell(habitat, pt.x, pt.y);
      sampledSegs++;
      if (env?.water) {
        wetSegments++;
        const flow = sampleFlow ? sampleFlow(habitat, pt.x, pt.y) : { vx: env.flowX || 0, vy: env.flowY || 0 };
        const pushScale = si === 0 ? 0.14 : 0.28;
        totalFlowX += (flow.vx || 0) * pushScale;
        totalFlowY += (flow.vy || 0) * pushScale;
        if (si > 0 && (Math.abs(flow.vx) > 0.04 || Math.abs(flow.vy) > 0.04)) {
          pt.x += flow.vx * 0.45 * dt;
          pt.y += flow.vy * 0.45 * dt;
        }
      }
    }

    const wetFrac = wetSegments / Math.max(1, sampledSegs);
    const wasInWater = Boolean(a._inWaterPrev);
    a._inWaterPrev = Boolean(headEnv.water);

    if (headEnv.water && !wasInWater && spd > 0.25 && world) {
      // Splash entry braking & water droplets
      a.vx *= 0.72;
      a.vy *= 0.72;
      const drops = isAquaticBranch ? 3 : 5;
      for (let d = 0; d < drops; d++) {
        const ang = (d / drops) * Math.PI * 2 + (a.id % 7) * 0.4;
        const pSpd = 0.35 + spd * 0.55;
        spawnSplashDroplet(world, a.x, a.y, Math.cos(ang) * pSpd, Math.sin(ang) * pSpd, clamp(headR * 0.3, 1.4, 3.6), 18);
      }
    }

    if (wetFrac > 0) {
      affected++;
      const invS = 1 / Math.max(1, wetSegments);
      a.vx = (a.vx || 0) + totalFlowX * invS * dt * 0.28;
      a.vy = (a.vy || 0) + totalFlowY * invS * dt * 0.28;
      if (isAquaticBranch) {
        // Paddle fins swim faster in water and feel minimal drag
        const boost = 1 + 0.045 * wetFrac * dt;
        a.vx *= Math.min(1.06, boost);
        a.vy *= Math.min(1.06, boost);
      } else {
        const drag = dt === 1 ? (1 - 0.12 * wetFrac) : Math.pow(1 - 0.12 * wetFrac, dt);
        a.vx *= drag;
        a.vy *= drag;
      }
    } else {
      // 2. Elevation gradient (downhill momentum boost / uphill climb effort)
      const grad = sampleElevationGrad(habitat, a.x, a.y);
      const slopePower = clamp(0.45 + (a.mass || 1) * 0.04, 0.4, 1.6);
      a.vx = (a.vx || 0) - grad.gx * 6.5 * slopePower * dt;
      a.vy = (a.vy || 0) - grad.gy * 6.5 * slopePower * dt;

      // 3. Shoreline loose footing slight drift vs humus rich traction & wave cushioning
      if (headEnv.shoreline && spd > 0.35) {
        const drift = Math.sin((world?.tick || 0) * 0.17 + a.id) * 0.015 * dt;
        a.vx += - (a.vy || 0) * drift;
        a.vy += (a.vx || 0) * drift;
      }
      if ((headEnv.humus || 0) > 0.35 && a.bodyWaves?.length) {
        // Humus cushion gently dampens sharp impact ringing
        for (let wi = 0; wi < a.bodyWaves.length; wi++) {
          a.bodyWaves[wi].amp *= (1 - Math.min(0.06, (headEnv.humus - 0.3) * 0.08 * dt));
        }
      }
    }

    // Heavy Elder/Ancient footstep tremors when sprinting rapidly
    if (world && !headEnv.water && (a.ascensionTier || 0) >= 2 && spd > 0.72 && ((world.tick || 0) + a.id) % 24 === 0) {
      spawnTremor(world, a.x, a.y, clamp((a.mass || 4) * 0.045, 0.35, 1.5), Math.max(48, headR * 4), 16);
    }
  }

  // Decay splash droplets
  const splashes = world?.splashDroplets;
  if (Array.isArray(splashes) && splashes.length) {
    for (let i = 0; i < splashes.length; i++) {
      const sp = splashes[i];
      if (!sp || !(sp.life > 0)) continue;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vx *= 0.9;
      sp.vy *= 0.9;
      sp.life -= dt;
    }
  }
  return affected;
}

export function dropFruitPod(world, plant, node, vx = 0, vy = 0, plantScale = 7.2) {
  if (!world || !plant || !node?.fruit) return null;
  world.fallenFruits ??= [];
  if (world.fallenFruits.length >= 180) return null;
  const x = clamp(plant.x + (node.x || 0) * plantScale, 4, (world.width || 1000) - 4);
  const y = clamp(plant.y + (node.y || 0) * plantScale, 4, (world.height || 1000) - 4);
  const pod = {
    id: world.nextFruitId = (world.nextFruitId || 0) + 1,
    x,
    y,
    vx,
    vy,
    radius: 4.4,
    food: Math.max(0.18, Number(node.fruit.food) || 0.32),
    energy: Number(node.fruit.energy) || 4.2,
    hue: plant.traits?.pigment ?? 44,
    age: 0,
    maxAge: 1400,
    genome: plant.genome || null
  };
  node.fruit = null;
  world.fallenFruits.push(pod);
  return pod;
}

export function updateFallenFruits(world, habitat = null, plants = [], cagePoly = null, dt = 1, { random = Math.random, onDecay = null, onEaten = null } = {}) {
  const fruits = world?.fallenFruits;
  if (!Array.isArray(fruits) || !fruits.length) return 0;
  const agents = world.agents || [];
  let eaten = 0;
  let write = 0;

  for (let i = 0; i < fruits.length; i++) {
    const f = fruits[i];
    if (!f || f.food <= 0.01) continue;
    f.age = (f.age || 0) + dt;
    if (f.age >= (f.maxAge || 1400)) {
      if (onDecay) onDecay(f);
      continue;
    }

    // Downhill terrain slope + stream drift
    if (habitat) {
      const grad = sampleElevationGrad(habitat, f.x, f.y);
      f.vx = (f.vx || 0) - grad.gx * 5.2 * dt;
      f.vy = (f.vy || 0) - grad.gy * 5.2 * dt;
      const env = sampleEnvCell(habitat, f.x, f.y);
      if (env?.water) {
        f.vx += (env.flowX || 0) * 0.25 * dt;
        f.vy += (env.flowY || 0) * 0.25 * dt;
      }
    }

    f.x += (f.vx || 0) * dt;
    f.y += (f.vy || 0) * dt;
    f.vx = (f.vx || 0) * 0.92;
    f.vy = (f.vy || 0) * 0.92;

    const w = world.width || 1000, h = world.height || 1000;
    if (f.x < f.radius || f.x > w - f.radius) { f.x = clamp(f.x, f.radius, w - f.radius); f.vx = -(f.vx || 0) * 0.7; }
    if (f.y < f.radius || f.y > h - f.radius) { f.y = clamp(f.y, f.radius, h - f.radius); f.vy = -(f.vy || 0) * 0.7; }

    // Batted/scattered or eaten by passing centipedes
    let removed = false;
    for (let ai = 0; ai < agents.length; ai++) {
      const a = agents[ai];
      if (!a || a.dead || a.lifeStage === "infant") continue;
      const headR = Math.max(2, (a.radius || 2.5) * (a.massScale || 1));
      const hdx = f.x - a.x, hdy = f.y - a.y;
      const eatR = headR + f.radius + 2.5;
      if (hdx * hdx + hdy * hdy <= eatR * eatR && (a.energy || 0) < 2.75) {
        const bite = Math.min(f.food, 0.08 * dt * (0.7 + (a.traits?.frugivory ?? 0.45) * 0.6));
        f.food -= bite;
        const nutr = bite * (f.energy || 3.8);
        a.energy = Math.min(2.8, (a.energy || 0) + nutr);
        a.eatAnim = 1;
        a.eatPhase = (a.eatPhase || 0) + 0.85;
        a.eatColor = "#ffd166";
        a.growthAccumulator = (a.growthAccumulator || 0) + nutr;
        eaten++;
        if (onEaten) onEaten(a, f, nutr);
        if (f.food <= 0.01) { removed = true; break; }
      }
      const pts = a.bodySegments;
      if (pts && pts.length > 1) {
        for (let si = 1; si < pts.length; si += 2) {
          const seg = pts[si];
          const dx = f.x - seg.x, dy = f.y - seg.y;
          const minD = headR * 0.42 + f.radius;
          const d2 = dx * dx + dy * dy;
          if (d2 < minD * minD) {
            const d = Math.sqrt(d2) || 0.01;
            const nx = dx / d, ny = dy / d;
            f.x += nx * (minD - d) * 0.6;
            f.y += ny * (minD - d) * 0.6;
            f.vx += nx * 0.35 + (a.vx || 0) * 0.25;
            f.vy += ny * 0.35 + (a.vy || 0) * 0.25;
          }
        }
      }
    }

    if (!removed && f.food > 0.01) fruits[write++] = f;
  }
  fruits.length = write;
  return eaten;
}

export function updateMeatChunkAndCarcassCollisions(world, plants = [], cagePoly = null, dt = 1, { onSkeletalCrush = null } = {}) {
  if (!world) return 0;
  const chunks = world.meatChunks || [];
  const agents = world.agents || [];
  let interactions = 0;
  const w = world.width || Infinity, h = world.height || Infinity;

  // 1. MeatChunk-to-MeatChunk repulsion so severed scraps spread cleanly
  for (let i = 0; i < chunks.length; i++) {
    const a = chunks[i];
    if (!a) continue;
    for (let j = i + 1; j < chunks.length; j++) {
      const b = chunks[j];
      if (!b) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const minD = (a.radius || 2) + (b.radius || 2) + 0.8;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD * minD) {
        const d = Math.sqrt(d2) || 0.01;
        const push = (minD - d) * 0.45;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        a.vx = (a.vx || 0) - nx * 0.08; a.vy = (a.vy || 0) - ny * 0.08;
        b.vx = (b.vx || 0) + nx * 0.08; b.vy = (b.vy || 0) + ny * 0.08;
        interactions++;
      }
    }
    if (Number.isFinite(w) && Number.isFinite(h)) {
      const r = a.radius || 2;
      if (a.x < r || a.x > w - r) { a.x = clamp(a.x, r, w - r); a.vx = -(a.vx || 0) * 0.6; }
      if (a.y < r || a.y > h - r) { a.y = clamp(a.y, r, h - r); a.vy = -(a.vy || 0) * 0.6; }
    }
  }

  // 2. Centipedes push meat chunks aside & interact physically with decaying / skeletal carcasses
  const skeletonsCrushed = [];
  for (let ai = 0; ai < agents.length; ai++) {
    const a = agents[ai];
    if (!a || a.dead || a.ridingParentId != null) continue;
    const headR = Math.max(2, (a.radius || 2.5) * (a.massScale || 1));
    const pts = a.bodySegments && a.bodySegments.length ? a.bodySegments : [{ x: a.x, y: a.y }];

    for (let ci = 0; ci < chunks.length; ci++) {
      const c = chunks[ci];
      const dx = c.x - a.x, dy = c.y - a.y;
      const maxReach = headR * (pts.length > 4 ? 2.5 : 1.5) + (c.radius || 2) + 12;
      if (Math.abs(dx) > maxReach || Math.abs(dy) > maxReach) continue;
      for (let si = 0; si < pts.length; si += 2) {
        const seg = pts[si];
        const sdx = c.x - seg.x, sdy = c.y - seg.y;
        const minD = (si === 0 ? headR * 0.9 : headR * 0.42) + (c.radius || 2);
        const d2 = sdx * sdx + sdy * sdy;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2) || 0.01;
          const nx = sdx / d, ny = sdy / d;
          c.x += nx * (minD - d) * 0.65;
          c.y += ny * (minD - d) * 0.65;
          c.vx = clamp((c.vx || 0) + nx * 0.28 + (a.vx || 0) * 0.35, -3.5, 3.5);
          c.vy = clamp((c.vy || 0) + ny * 0.28 + (a.vy || 0) * 0.35, -3.5, 3.5);
          interactions++;
          break;
        }
      }
    }

    // Dead carcass interactions: skeletal deflection for juveniles vs crushing shatter by Elders/Ancients
    for (let di = 0; di < agents.length; di++) {
      const corpse = agents[di];
      if (!corpse || !corpse.dead || corpse.consumedBy === -1 || corpse.decomposed) continue;
      const cRad = Math.max(2.5, (corpse.radius || 3) * (corpse.massScale || 1) * 0.72);
      const dx = a.x - corpse.x, dy = a.y - corpse.y;
      const minD = headR + cRad;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) continue;
      const isSkeletal = corpse.decompStage === "skeletal" || (corpse.rot || 0) >= 0.76;
      if (isSkeletal && (a.ascensionTier || 0) >= 2 && (a.mass || 1) > (corpse.initialMass || 1) * 1.15) {
        // Elder / Ancient crushes fragile sun-bleached skeleton cleanly!
        skeletonsCrushed.push(corpse);
        spawnTremor(world, corpse.x, corpse.y, 0.55, 40, 14);
        for (let b = 0; b < 5; b++) {
          const ang = (b / 5) * Math.PI * 2 + (corpse.id % 5);
          spawnFloraParticle(world, corpse.x, corpse.y, Math.cos(ang) * 0.85, Math.sin(ang) * 0.85, 58, 2.2, 24, "bone");
        }
        interactions++;
      } else if (isSkeletal) {
        // Brittle skeletal ribcage deflects smaller centipedes & deals minor scraping abrasion at high speed
        const d = Math.sqrt(d2) || 0.01;
        const nx = dx / d, ny = dy / d;
        const overlap = minD - d;
        a.x += nx * Math.min(overlap, 3.2);
        a.y += ny * Math.min(overlap, 3.2);
        const inward = (a.vx || 0) * nx + (a.vy || 0) * ny;
        if (inward < 0) {
          a.vx -= nx * inward * 1.35;
          a.vy -= ny * inward * 1.35;
          if (Math.hypot(a.vx, a.vy) > 0.75) {
            a.injury = Math.min(1, (a.injury || 0) + 0.004 * dt);
          }
        }
        interactions++;
      }
    }
  }

  for (let i = 0; i < skeletonsCrushed.length; i++) {
    const corpse = skeletonsCrushed[i];
    if (corpse.decomposed) continue;
    corpse.mass = 0;
    corpse.consumedBy = -1;
    corpse.decomposed = true;
    world.detritus = (world.detritus || 0) + Math.max(0.05, corpse.initialMass || 0.25);
    if (onSkeletalCrush) onSkeletalCrush(corpse);
  }

  // 3. MeatChunk-to-tree trunk soft bounce
  if (Array.isArray(plants) && plants.length && chunks.length) {
    for (let ci = 0; ci < chunks.length; ci++) {
      const c = chunks[ci];
      for (let pi = 0; pi < plants.length; pi++) {
        const p = plants[pi];
        const { trunkR } = getPlantCollisionRadii(p);
        if (trunkR <= 0) continue;
        const dx = c.x - p.x, dy = c.y - p.y;
        const minD = trunkR + (c.radius || 2);
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2) || 0.01;
          const nx = dx / d, ny = dy / d;
          c.x = p.x + nx * minD;
          c.y = p.y + ny * minD;
          c.vx = (c.vx || 0) + nx * 0.2;
          c.vy = (c.vy || 0) + ny * 0.2;
        }
      }
    }
  }

  return interactions;
}

export function updateTremors(world, agents = [], plants = [], dt = 1) {
  const list = world?.tremors;
  if (!Array.isArray(list) || !list.length) return 0;
  const chunks = world.meatChunks || [];
  const fruits = world.fallenFruits || [];
  let write = 0;

  for (let ti = 0; ti < list.length; ti++) {
    const tr = list[ti];
    if (!tr || tr.life <= 0) continue;
    const r2 = tr.radius * tr.radius;
    const pulse = (tr.strength || 1) * (tr.life / Math.max(1, tr.maxLife || 20));

    // Nudge meat chunks & fallen fruits outward
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      const dx = c.x - tr.x, dy = c.y - tr.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < r2 && d2 > 1) {
        const d = Math.sqrt(d2);
        const f = (1 - d / tr.radius) * pulse * 0.14 * dt;
        c.vx = (c.vx || 0) + (dx / d) * f;
        c.vy = (c.vy || 0) + (dy / d) * f;
      }
    }
    for (let i = 0; i < fruits.length; i++) {
      const fr = fruits[i];
      const dx = fr.x - tr.x, dy = fr.y - tr.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < r2 && d2 > 1) {
        const d = Math.sqrt(d2);
        const f = (1 - d / tr.radius) * pulse * 0.18 * dt;
        fr.vx = (fr.vx || 0) + (dx / d) * f;
        fr.vy = (fr.vy || 0) + (dy / d) * f;
      }
    }
    // Shake nearby plants
    for (let pi = 0; pi < plants.length; pi++) {
      const p = plants[pi];
      const dx = p.x - tr.x, dy = p.y - tr.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < r2 && d2 > 1) {
        const d = Math.sqrt(d2);
        const f = (1 - d / tr.radius) * pulse * 0.35 * dt;
        p.rustleVx = clamp((p.rustleVx || 0) + (dx / d) * f, -4.5, 4.5);
        p.rustleVy = clamp((p.rustleVy || 0) + (dy / d) * f, -4.5, 4.5);
        p.rustleIntensity = Math.max(p.rustleIntensity || 0, Math.min(1, pulse * 0.45));
      }
    }
    // Gently startle tiny juveniles away from heavy elder stomps
    for (let ai = 0; ai < agents.length; ai++) {
      const a = agents[ai];
      if (!a || a.dead || (a.ascensionTier || 0) >= 1 || a.ridingParentId != null) continue;
      const dx = a.x - tr.x, dy = a.y - tr.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < r2 && d2 > 4) {
        const d = Math.sqrt(d2);
        const f = (1 - d / tr.radius) * pulse * 0.08 * dt;
        a.vx = (a.vx || 0) + (dx / d) * f;
        a.vy = (a.vy || 0) + (dy / d) * f;
      }
    }

    tr.life -= dt;
    if (tr.life > 0) list[write++] = tr;
  }
  list.length = write;
  return list.length;
}

export function updateStormBodyAndFloraForces(agents, plants, world, habitat, dt = 1, { onDropFruit = null } = {}) {
  const storms = habitat?.storms;
  if (!Array.isArray(storms) || !storms.length) return 0;
  const wind = habitat.wind || { vx: 0.1, vy: 0.04 };
  let hits = 0;

  for (let si = 0; si < storms.length; si++) {
    const st = storms[si];
    if (!st || !(st.life > 0)) continue;
    const r = st.radius || 180;
    const r2 = r * r;
    const gust = (st.intensity || 0.7) * 0.85;

    // Gust-lean flora canopies and shake loose ripe pods
    for (let pi = 0; pi < plants.length; pi++) {
      const p = plants[pi];
      const dx = p.x - st.x, dy = p.y - st.y;
      if (dx * dx + dy * dy > r2) continue;
      p.rustleVx = clamp((p.rustleVx || 0) + wind.vx * gust * 0.85 * dt, -4.5, 4.5);
      p.rustleVy = clamp((p.rustleVy || 0) + wind.vy * gust * 0.85 * dt, -4.5, 4.5);
      p.rustleIntensity = Math.max(p.rustleIntensity || 0, Math.min(1.2, gust * 0.7));
      hits++;
      if (onDropFruit && gust > 0.65 && (p._nextStormFruitTick || 0) <= (world.tick || 0)) {
        const fruited = p.nodes?.find(n => n.fruit && n.fruit.food > 0.015);
        if (fruited) {
          p._nextStormFruitTick = (world.tick || 0) + 95;
          onDropFruit(p, fruited, wind.vx * 1.4, wind.vy * 1.4);
        }
      }
    }

    // Nudge lightweight juveniles
    for (let ai = 0; ai < agents.length; ai++) {
      const a = agents[ai];
      if (!a || a.dead || (a.mass || 1) > 2.2 || a.ridingParentId != null) continue;
      const dx = a.x - st.x, dy = a.y - st.y;
      if (dx * dx + dy * dy > r2) continue;
      a.vx = (a.vx || 0) + wind.vx * gust * 0.06 * dt;
      a.vy = (a.vy || 0) + wind.vy * gust * 0.06 * dt;
    }

    // Rain washes out dry-land footprints faster and slightly accelerates spoilage
    const fps = world?.footprints;
    if (Array.isArray(fps)) {
      for (let fi = 0; fi < fps.length; fi++) {
        const fp = fps[fi];
        if (!fp || fp.life <= 0) continue;
        const dx = fp.x - st.x, dy = fp.y - st.y;
        if (dx * dx + dy * dy <= r2) fp.life -= dt * 1.45;
      }
    }
    const chunks = world?.meatChunks;
    if (Array.isArray(chunks)) {
      for (let ci = 0; ci < chunks.length; ci++) {
        const ch = chunks[ci];
        const dx = ch.x - st.x, dy = ch.y - st.y;
        if (dx * dx + dy * dy <= r2) ch.phaseRemaining = (ch.phaseRemaining ?? 360) - dt * 0.25 * gust;
      }
    }
  }
  return hits;
}

export function updatePreCollisionFeelers(agents, plants = [], plantGrid = null, gridNearby = null, cagePoly = null, worldW = Infinity, worldH = Infinity) {
  if (!Array.isArray(agents) || !agents.length) return;
  for (let ai = 0; ai < agents.length; ai++) {
    const a = agents[ai];
    if (!a || a.dead || a.ridingParentId != null) { if (a) a.feelerTurn = 0; continue; }
    const headR = Math.max(2, (a.radius || 2.5) * (a.massScale || 1));
    const heading = Math.atan2(a.vy || 0, a.vx || 1);
    const probeDist = headR * 2.1 + 10;
    const spread = 0.52; // ~30 degrees
    const lx = a.x + Math.cos(heading - spread) * probeDist;
    const ly = a.y + Math.sin(heading - spread) * probeDist;
    const rx = a.x + Math.cos(heading + spread) * probeDist;
    const ry = a.y + Math.sin(heading + spread) * probeDist;

    let leftBlock = 0, rightBlock = 0;
    // Check world borders
    if (Number.isFinite(worldW) && Number.isFinite(worldH)) {
      if (lx < headR + 4 || lx > worldW - headR - 4 || ly < headR + 4 || ly > worldH - headR - 4) leftBlock += 1;
      if (rx < headR + 4 || rx > worldW - headR - 4 || ry < headR + 4 || ry > worldH - headR - 4) rightBlock += 1;
    }
    // Check cage wall polygon if active
    if (Array.isArray(cagePoly) && cagePoly.length >= 3) {
      if (!pointInPolygon(lx, ly, cagePoly)) leftBlock += 1.2;
      if (!pointInPolygon(rx, ry, cagePoly)) rightBlock += 1.2;
    }
    // Check nearby woody trunks & thornbriars
    const nearP = (plantGrid && gridNearby) ? gridNearby(plantGrid, a.x, a.y, probeDist + 28) : plants;
    for (let pi = 0; pi < nearP.length; pi++) {
      const p = nearP[pi];
      const { trunkR } = getPlantCollisionRadii(p);
      if (trunkR <= 0) continue;
      const avoidR = trunkR + headR * 0.7;
      const avoidR2 = avoidR * avoidR;
      if ((lx - p.x) ** 2 + (ly - p.y) ** 2 < avoidR2) leftBlock += 0.9;
      if ((rx - p.x) ** 2 + (ry - p.y) ** 2 < avoidR2) rightBlock += 0.9;
    }

    const perc = clamp(a.traits?.perception ?? 1, 0.4, 2);
    // Steer away from whichever feeler encountered blockage
    a.feelerTurn = clamp((leftBlock - rightBlock) * 0.24 * perc, -0.45, 0.45);
  }
}

export function shearParasitesOnObstacles(world, plants = [], dt = 1) {
  const list = world?.attachments;
  if (!Array.isArray(list) || !list.length) return 0;
  const agentsById = new Map((world.agents || []).map(a => [a.id, a]));
  let detached = 0;

  for (let i = list.length - 1; i >= 0; i--) {
    const att = list[i];
    const host = agentsById.get(att.hostId);
    if (!host || host.dead) continue;
    const spd = Math.hypot(host.vx || 0, host.vy || 0);
    if (spd < 0.35) continue;

    // Scraping against a cage wall or thorny trunk/woody trunk sheds attached parasites!
    let scraped = (world.tick - (host.lastWallHitTick ?? -99)) <= 3 && spd > 0.55;
    if (!scraped && plants.length) {
      for (let pi = 0; pi < plants.length; pi++) {
        const p = plants[pi];
        const { trunkR, guild } = getPlantCollisionRadii(p);
        if (trunkR <= 0 && guild !== "thornbriar") continue;
        const r = Math.max(trunkR + 8, guild === "thornbriar" ? 26 : 0);
        const dx = host.x - p.x, dy = host.y - p.y;
        if (dx * dx + dy * dy <= r * r) { scraped = true; break; }
      }
    }
    if (scraped) {
      att.energy = (att.energy || 0.2) - 0.12 * dt;
      list.splice(i, 1);
      detached++;
    }
  }
  return detached;
}
