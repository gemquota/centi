// Interactive plant collision, spring-damped leaf rustle/bend physics,
// pooled ephemeral centipede footprints, and saprotrophic decomposition patches.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const MAX_FOOTPRINTS = 1500;
const MAX_FLORA_PARTICLES = 420;
const MAX_HUMUS_PATCHES = 220;

export function getPlantCollisionRadii(plant, plantScale = 7.2) {
  const t = plant?.traits || {};
  const guild = plant?.guild || "lantern-canopy";
  const stageFactor = Math.min(1.15, 0.32 + Math.min(18, plant?.nodes?.length || 1) * 0.055);
  const leaf = Math.max(0.45, Number(t.leafSize) || 0.7);
  const canopyTrait = Math.max(0.25, Number(t.canopyHeight) || 0.75);

  let maxNodeDist = 6;
  const nodes = plant?.nodes;
  if (Array.isArray(nodes)) {
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      const d = Math.hypot(nd.x || 0, nd.y || 0);
      if (d > maxNodeDist) maxNodeDist = d;
    }
  }
  const canopyR = clamp(maxNodeDist * plantScale * 0.75 + leaf * 22 * stageFactor, 18, 92);

  let trunkR = 0;
  let stiffness = 0.24;
  if (guild === "lantern-canopy" || guild === "star-cypress") {
    trunkR = clamp(6.5 + canopyTrait * 5.2 * stageFactor, 6, 15);
    stiffness = 0.65;
  } else if (guild === "salt-mangrove") {
    trunkR = clamp(5.2 + stageFactor * 4.5, 5, 11);
    stiffness = 0.42;
  } else if (guild === "thornbriar") {
    trunkR = clamp(4.8 + stageFactor * 4.2, 4.5, 10.5);
    stiffness = 0.55;
  } else if (guild === "nectarbulb") {
    trunkR = clamp(3.5 + stageFactor * 3.2, 3.5, 8.5);
    stiffness = 0.34;
  } else if (guild === "tide-reed" || guild === "venomfern") {
    trunkR = 0;
    stiffness = 0.18;
  } else {
    // Mushrooms & shelf fungi: soft elastic caps & hyphae
    trunkR = 0;
    stiffness = 0.22;
  }

  return { trunkR, canopyR, stiffness, guild };
}

export function spawnFloraParticle(world, x, y, vx, vy, hue = 152, size = 2.2, life = 34, kind = "leaf") {
  if (!world) return null;
  const pool = world.floraParticles || (world.floraParticles = []);
  let slot = null;
  if (pool.length < MAX_FLORA_PARTICLES) {
    slot = {};
    pool.push(slot);
  } else {
    const idx = (world._floraParticleCursor || 0) % MAX_FLORA_PARTICLES;
    world._floraParticleCursor = idx + 1;
    slot = pool[idx];
  }
  slot.x = x;
  slot.y = y;
  slot.vx = vx;
  slot.vy = vy;
  slot.hue = hue;
  slot.size = size;
  slot.life = life;
  slot.maxLife = life;
  slot.kind = kind;
  slot.rot = Math.atan2(vy, vx);
  slot.spin = ((vx * 7 + vy * 11) % 0.35) - 0.17;
  return slot;
}

import { triggerCentipedeWave, ensureSegmentDisplacements } from "./centipedes.js";
import { sampleEnvCell } from "./environment.js";

export function updatePlantCollisionsAndRustle(agents, plants, plantGrid, world, dt = 1, {
  plantScale = 7.2,
  gridNearby = null,
  worldW = world?.width || Infinity,
  worldH = world?.height || Infinity,
  spores = null,
  onDropFruit = null
} = {}) {
  if (!Array.isArray(plants) || !plants.length) return 0;
  const tick = world?.tick || 0;
  let rustledCount = 0;

  if (Array.isArray(agents) && agents.length && gridNearby) {
    for (let ai = 0; ai < agents.length; ai++) {
      const a = agents[ai];
      if (!a || a.dead || a.ridingParentId != null) continue;
      const headR = Math.max(2, (a.radius || 3) * (a.massScale || 1));
      const spd = Math.hypot(a.vx || 0, a.vy || 0) + Math.hypot(a.waveVx || 0, a.waveVy || 0);
      const searchR = headR + 86;
      const near = gridNearby(plantGrid, a.x, a.y, searchR);
      if (!near || !near.length) continue;

      const pts = a.bodySegments && a.bodySegments.length ? a.bodySegments : [{ x: a.x, y: a.y }];
      const segCount = pts.length;
      const stride = segCount > 36 ? 3 : segCount > 16 ? 2 : 1;

      for (let pi = 0; pi < near.length; pi++) {
        const p = near[pi];
        const { trunkR, canopyR, stiffness, guild } = getPlantCollisionRadii(p, plantScale);
        const reach = canopyR + headR;
        const reach2 = reach * reach;

        let bestDx = 0, bestDy = 0, bestDist2 = Infinity;
        let hitSegIdx = 0;
        for (let si = 0; si < segCount; si += stride) {
          const seg = pts[si];
          const dx = seg.x - p.x;
          const dy = seg.y - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < reach2 && d2 < bestDist2) {
            bestDist2 = d2;
            bestDx = dx;
            bestDy = dy;
            hitSegIdx = si;
          }
          // Full-body solid trunk wrapping & deflection (not only head!)
          if (trunkR > 0) {
            const segRad = si === 0 ? headR * 0.68 : Math.max(1.4, headR * 0.36);
            const minD = trunkR + segRad;
            if (d2 < minD * minD) {
              const dist = Math.sqrt(d2) || 0.001;
              const tnx = dx / dist, tny = dy / dist;
              const overlap = minD - dist;
              const push = Math.min(overlap, si === 0 ? 4.5 : 3.2);
              a.lastTrunkPinTick = tick;
              if (si === 0) {
                a.x = clamp(a.x + tnx * push, 0, worldW);
                a.y = clamp(a.y + tny * push, 0, worldH);
                seg.x = a.x; seg.y = a.y;
                const inward = (a.vx || 0) * tnx + (a.vy || 0) * tny;
                if (inward < 0) {
                  a.vx = (a.vx || 0) - tnx * inward * (1.15 * stiffness + 0.35);
                  a.vy = (a.vy || 0) - tny * inward * (1.15 * stiffness + 0.35);
                  if (spd > 0.45 && segCount > 2) {
                    triggerCentipedeWave(a, 0, tnx, tny, Math.min(headR * 1.1, spd * 1.6), { radius: headR });
                  }
                }
              } else {
                // Body segment wraps smoothly around trunk curvature like a capstan
                seg.x += tnx * push;
                seg.y += tny * push;
                ensureSegmentDisplacements(a, segCount);
                a.segDispX[si] = clamp((a.segDispX[si] || 0) + tnx * push * 0.78, -headR * 2.5, headR * 2.5);
                a.segDispY[si] = clamp((a.segDispY[si] || 0) + tny * push * 0.78, -headR * 2.5, headR * 2.5);
                if (overlap > 0.6 && (a._lastTrunkWaveTick || -99) < tick - 4) {
                  a._lastTrunkWaveTick = tick;
                  triggerCentipedeWave(a, si, tnx, tny, Math.min(headR, overlap * 0.85), { radius: headR, noDrift: true });
                }
              }
              if (guild === "thornbriar" && (p.traits?.thorns ?? 0.25) > 0.7 && spd > 0.45 && a.activity !== "feeding") {
                const armor = Math.max(0.4, a.traits?.defense ?? 1);
                if (armor < 1.35) a.injury = Math.min(1, (a.injury || 0) + 0.0014 * dt);
                if (si > 0) {
                  a.vx = (a.vx || 0) * 0.96;
                  a.vy = (a.vy || 0) * 0.96;
                }
              }
            }
          } else if (guild === "salt-mangrove" && d2 < 21 * 21 && (a.mass || 1) < 3.5 && spd > 0.2) {
            // Mangrove prop-root entanglement gently slows lightweight bodies threading through roots
            a.vx = (a.vx || 0) * 0.97;
            a.vy = (a.vy || 0) * 0.97;
          }
        }
        if (bestDist2 === Infinity) continue;

        const dist = Math.sqrt(bestDist2) || 0.001;
        const nx = bestDx / dist;
        const ny = bestDy / dist;

        // 1. Leaf & branch bend away from passing organism
        const penetration = clamp(1 - dist / reach, 0, 1);
        const moveX = (a.vx || 0) + (a.waveVx || 0);
        const moveY = (a.vy || 0) + (a.waveVy || 0);
        const pushStrength = (0.35 + Math.min(2.6, spd * 1.1)) * (0.35 + penetration * 0.9);
        const bendDirX = -nx * 0.72 + (spd > 0.05 ? (moveX / spd) * 0.45 : 0);
        const bendDirY = -ny * 0.72 + (spd > 0.05 ? (moveY / spd) * 0.45 : 0);
        const magBend = Math.hypot(bendDirX, bendDirY) || 1;

        p.rustleVx = clamp((p.rustleVx || 0) + (bendDirX / magBend) * pushStrength * (1.25 - stiffness * 0.6) * dt, -4.5, 4.5);
        p.rustleVy = clamp((p.rustleVy || 0) + (bendDirY / magBend) * pushStrength * (1.25 - stiffness * 0.6) * dt, -4.5, 4.5);
        p.rustleIntensity = clamp(Math.max(p.rustleIntensity || 0, penetration * (0.45 + Math.min(0.8, spd * 0.45))), 0, 1.5);
        p.rustleAngle = Math.atan2(bendDirY, bendDirX);
        p.lastRustleTick = tick;
        rustledCount++;

        // Drop ripe fruit pod if rustled violently
        if (onDropFruit && p.rustleIntensity > 0.85 && spd > 0.42 && (p._nextFruitDropTick || 0) <= tick) {
          const fruited = p.nodes?.find(nd => nd.fruit && nd.fruit.food > 0.015);
          if (fruited) {
            p._nextFruitDropTick = tick + 75;
            onDropFruit(p, fruited, moveX * 0.45, moveY * 0.45);
          }
        }

        // Shed rustling leaf/spore/pollen flecks when moving briskly through foliage
        if (world && spd > 0.22 && (p._nextLeafTick || 0) <= tick) {
          p._nextLeafTick = tick + 6;
          const burst = guild === "sporecap-fungus" || guild === "shelf-mycelium" ? 2 : 1;
          const baseHue = p.traits?.pigment ?? 150;
          for (let b = 0; b < burst; b++) {
            const jitterAng = p.rustleAngle + (b - 0.5) * 1.1;
            const pSpd = 0.28 + Math.min(1.1, spd * 0.42);
            const pKind = (guild === "sporecap-fungus" || guild === "shelf-mycelium" || guild === "venomfern") ? "spore"
              : guild === "nectarbulb" ? "petal" : "leaf";
            spawnFloraParticle(
              world,
              p.x + nx * Math.min(canopyR * 0.55, dist * 0.6),
              p.y + ny * Math.min(canopyR * 0.55, dist * 0.6),
              Math.cos(jitterAng) * pSpd + moveX * 0.25,
              Math.sin(jitterAng) * pSpd + moveY * 0.25,
              pKind === "petal" ? 44 : pKind === "spore" ? (guild === "venomfern" ? 282 : baseHue) : baseHue,
              pKind === "spore" ? 1.8 : 2.6,
              28 + (b * 8),
              pKind
            );
          }
        }
      }

      // 2. Decaying tree-stump obstacles in world.humusPatches
      const stumps = world?.humusPatches;
      if (Array.isArray(stumps) && stumps.length) {
        for (let hi = 0; hi < stumps.length; hi++) {
          const hp = stumps[hi];
          if (!hp || hp.kind !== "stump") continue;
          const stumpR = Math.max(5, (hp.radius || 20) * 0.28);
          const dx = a.x - hp.x, dy = a.y - hp.y;
          const minD = stumpR + headR * 0.65;
          const d2 = dx * dx + dy * dy;
          if (d2 < minD * minD) {
            const d = Math.sqrt(d2) || 0.01;
            const tnx = dx / d, tny = dy / d;
            const push = Math.min(minD - d, 3.6);
            a.x = clamp(a.x + tnx * push, 0, worldW);
            a.y = clamp(a.y + tny * push, 0, worldH);
            const vn = (a.vx || 0) * tnx + (a.vy || 0) * tny;
            if (vn < 0) {
              a.vx -= tnx * vn * 1.15;
              a.vy -= tny * vn * 1.15;
            }
          }
        }
      }

      // 3. Trailing wake vortices stirring nearby drifting leaves & spores
      if (spd > 0.35 && segCount > 2) {
        const tailPt = pts[segCount - 1];
        const parts = world?.floraParticles;
        if (Array.isArray(parts) && parts.length) {
          for (let fi = 0; fi < parts.length; fi++) {
            const fp = parts[fi];
            if (!fp || !(fp.life > 0)) continue;
            const dx = fp.x - tailPt.x, dy = fp.y - tailPt.y;
            if (dx * dx + dy * dy < 900) {
              fp.vx += (a.vx || 0) * 0.08 * dt - dy * 0.008 * dt;
              fp.vy += (a.vy || 0) * 0.08 * dt + dx * 0.008 * dt;
            }
          }
        }
        if (Array.isArray(spores) && spores.length) {
          for (let si = 0; si < spores.length; si += 2) {
            const sp = spores[si];
            const dx = sp.x - tailPt.x, dy = sp.y - tailPt.y;
            if (dx * dx + dy * dy < 900) {
              sp.vx += (a.vx || 0) * 0.05 * dt;
              sp.vy += (a.vy || 0) * 0.05 * dt;
            }
          }
        }
      }
    }
  }

  // Plant-to-plant canopy rustle cascade & spring-damper relaxation
  const damp = dt === 1 ? 0.82 : Math.pow(0.82, dt);
  const intDecay = dt === 1 ? 0.92 : Math.pow(0.92, dt);
  for (let pi = 0; pi < plants.length; pi++) {
    const p = plants[pi];
    if (!p.rustleX && !p.rustleY && !p.rustleVx && !p.rustleVy && !p.rustleIntensity) continue;
    if ((p.rustleIntensity || 0) > 0.42 && gridNearby && plantGrid && ((p.lastRustleTick || 0) >= tick - 1)) {
      const cascade = gridNearby(plantGrid, p.x, p.y, 72);
      for (let ci = 0; ci < cascade.length; ci++) {
        const nb = cascade[ci];
        if (nb === p) continue;
        const d2 = (nb.x - p.x) ** 2 + (nb.y - p.y) ** 2;
        if (d2 < 4900) {
          nb.rustleVx = clamp((nb.rustleVx || 0) + (p.rustleVx || 0) * 0.16 * dt, -4.5, 4.5);
          nb.rustleVy = clamp((nb.rustleVy || 0) + (p.rustleVy || 0) * 0.16 * dt, -4.5, 4.5);
          nb.rustleIntensity = Math.max(nb.rustleIntensity || 0, (p.rustleIntensity || 0) * 0.42);
        }
      }
    }
    const rx = p.rustleX || 0;
    const ry = p.rustleY || 0;
    const vx = ((p.rustleVx || 0) - rx * 0.19 * dt) * damp;
    const vy = ((p.rustleVy || 0) - ry * 0.19 * dt) * damp;
    const nx = clamp(rx + vx * dt, -18, 18);
    const ny = clamp(ry + vy * dt, -18, 18);
    const ri = (p.rustleIntensity || 0) * intDecay;
    if (Math.abs(nx) < 0.01 && Math.abs(ny) < 0.01 && Math.abs(vx) < 0.01 && Math.abs(vy) < 0.01 && ri < 0.01) {
      p.rustleX = 0; p.rustleY = 0; p.rustleVx = 0; p.rustleVy = 0; p.rustleIntensity = 0;
    } else {
      p.rustleX = nx; p.rustleY = ny; p.rustleVx = vx; p.rustleVy = vy; p.rustleIntensity = ri;
    }
  }

  // Decay flora rustle particles
  const parts = world?.floraParticles;
  if (Array.isArray(parts) && parts.length) {
    for (let i = 0; i < parts.length; i++) {
      const fp = parts[i];
      if (!fp || !(fp.life > 0)) continue;
      fp.x += (fp.vx || 0) * dt;
      fp.y += (fp.vy || 0) * dt;
      fp.vx = (fp.vx || 0) * 0.96;
      fp.vy = (fp.vy || 0) * 0.96;
      fp.rot = (fp.rot || 0) + (fp.spin || 0) * dt;
      fp.life -= dt;
    }
  }

  return rustledCount;
}

export function updateCentipedeFootprints(world, habitat, dt = 1) {
  if (!world || !Array.isArray(world.agents)) return 0;
  const pool = world.footprints || (world.footprints = []);
  const agents = world.agents;
  let activeCount = 0;

  // 1. Fade existing footprints cleanly
  for (let i = 0; i < pool.length; i++) {
    const fp = pool[i];
    if (!fp || fp.life <= 0) continue;
    fp.life -= fp.inWater ? dt * 2.4 : dt;
    if (fp.life > 0) activeCount++;
  }

  // 2. Stamp new paired tarsal footprints from moving centipedes
  const stamp = (x, y, angle, size, side, inWater, tint) => {
    let slot = null;
    if (pool.length < MAX_FOOTPRINTS) {
      slot = {};
      pool.push(slot);
    } else {
      const idx = (world._fpCursor || 0) % MAX_FOOTPRINTS;
      world._fpCursor = idx + 1;
      slot = pool[idx];
    }
    const maxLife = inWater ? 48 : Math.round(135 + Math.min(110, size * 6));
    slot.x = x;
    slot.y = y;
    slot.angle = angle;
    slot.size = size;
    slot.side = side;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.inWater = inWater;
    slot.tint = tint;
    activeCount++;
  };

  for (let ai = 0; ai < agents.length; ai++) {
    const a = agents[ai];
    if (!a || a.dead) continue;
    const spd = Math.max(
      Math.hypot(a.vx || 0, a.vy || 0),
      Math.hypot((a.vx || 0) + (a.waveVx || 0), (a.vy || 0) + (a.waveVy || 0))
    );
    if (spd < 0.08) continue;

    const r = Math.max(1.8, (a.phenotype?.radius || a.radius || 2.5) * (a.massScale || 1));
    const strideLen = Math.max(4.5, r * 1.18);
    a._fpDist = (a._fpDist || 0) + spd * dt;
    if (a._fpDist < strideLen) continue;
    a._fpDist -= strideLen;
    a._fpSide = (a._fpSide || 1) * -1;

    const env = habitat ? sampleEnvCell(habitat, a.x, a.y) : null;
    const inWater = Boolean(env?.water);
    const tint = (env?.humus || 0) > 0.35 ? "humus" : (env?.shoreline ? "sand" : "soil");

    const segs = a.bodySegments;
    const segLen = segs ? segs.length : 1;
    // Stamp near the front-third and (for longer centipedes) mid/rear legs so movement reads unmistakably
    const trackIndices = segLen >= 24 ? [1, Math.floor(segLen * 0.45), Math.floor(segLen * 0.8)]
      : segLen >= 8 ? [1, Math.floor(segLen * 0.65)] : [0];
    for (let ti = 0; ti < trackIndices.length; ti++) {
      const sIdx = Math.min(segLen - 1, trackIndices[ti]);
      const pt = segs?.[sIdx] || a;
      const ang = sIdx > 0 && pt.angle != null ? pt.angle + Math.PI : Math.atan2(a.vy || 0, a.vx || 1);
      const side = (ti % 2 === 0 ? 1 : -1) * a._fpSide;
      const lat = r * 0.62 * side;
      const fx = pt.x - Math.sin(ang) * lat;
      const fy = pt.y + Math.cos(ang) * lat;
      stamp(fx, fy, ang, clamp(r * 0.24, 0.9, 4.2), side, inWater, tint);
    }
  }

  return activeCount;
}

export function addHumusPatch(world, x, y, { radius = 26, richness = 0.7, maxLife = 4200, kind = "carcass", hue = 135, seed = 1 } = {}) {
  if (!world) return null;
  const list = world.humusPatches || (world.humusPatches = []);
  let patch = null;
  if (list.length < MAX_HUMUS_PATCHES) {
    patch = {};
    list.push(patch);
  } else {
    const idx = (world._humusCursor || 0) % MAX_HUMUS_PATCHES;
    world._humusCursor = idx + 1;
    patch = list[idx];
  }
  patch.x = x;
  patch.y = y;
  patch.radius = radius;
  patch.richness = clamp(richness, 0.1, 1.5);
  patch.life = maxLife;
  patch.maxLife = maxLife;
  patch.kind = kind;
  patch.hue = hue;
  patch.seed = seed;
  return patch;
}

export function updateHumusPatches(world, dt = 1, onNutrientSlowRelease = null) {
  const list = world?.humusPatches;
  if (!Array.isArray(list) || !list.length) return 0;
  let write = 0;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || p.life <= 0) continue;
    p.life -= dt;
    if (onNutrientSlowRelease && p.richness > 0.05 && Math.floor((p.life + dt) / 20) !== Math.floor(p.life / 20)) {
      onNutrientSlowRelease(p.x, p.y, 0.008 * p.richness);
    }
    if (p.life > 0) list[write++] = p;
  }
  list.length = write;
  return list.length;
}
