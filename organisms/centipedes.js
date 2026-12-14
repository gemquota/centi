// Segment art follows a heritable three-stage morphology tree:
// common base -> one of six branch forms -> one of six deeper variants.
export const MORPHOLOGY_BRANCHES = Object.freeze([
  { id: 0, name: "Interlocking carapace", description: "Armour and overlapping plates" },
  { id: 1, name: "Swept paddle fins and legs", description: "Propulsion and locomotion structures" },
  { id: 2, name: "Pleural spine array", description: "Spines, barbs and defensive structures" },
  { id: 3, name: "Photosynthetic frond disc", description: "Fronds, sacs and plant-like structures" },
  { id: 4, name: "Focusing ocellus lens", description: "Optical and sensory structures" },
  { id: 5, name: "Faceted mineral lattice", description: "Mineralised plates and crystalline structures" }
]);

const FORM_COUNT = 6;
const STAGE_ONE_OFFSET = 1;
const STAGE_TWO_OFFSET = STAGE_ONE_OFFSET + MORPHOLOGY_BRANCHES.length * FORM_COUNT;
const STAGE_THREE_OFFSET = STAGE_TWO_OFFSET + MORPHOLOGY_BRANCHES.length * FORM_COUNT * FORM_COUNT;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const randomIndex = (random, length) => Math.min(length - 1, Math.floor(random() * length));

export const CENTIPEDE_SPRITES = [
  { index: 0, stage: 0, name: "Base segment", src: "./art/segments/base.webp" }
];

for (let branch = 0; branch < MORPHOLOGY_BRANCHES.length; branch++) {
  for (let form = 0; form < FORM_COUNT; form++) {
    const index = CENTIPEDE_SPRITES.length;
    CENTIPEDE_SPRITES.push({
      index, stage: 1, branch, form,
      name: MORPHOLOGY_BRANCHES[branch].name,
      src: `./art/segments/level1/b${branch + 1}/f${form}.webp`
    });
  }
}
for (let branch = 0; branch < MORPHOLOGY_BRANCHES.length; branch++) {
  for (let form = 0; form < FORM_COUNT; form++) {
    for (let variant = 0; variant < FORM_COUNT; variant++) {
      const index = CENTIPEDE_SPRITES.length;
      CENTIPEDE_SPRITES.push({
        index, stage: 2, branch, form, variant,
        name: MORPHOLOGY_BRANCHES[branch].name,
        src: `./art/segments/level2/b${branch + 1}/f${form}/v${variant}.webp`
      });
    }
  }
}

for (let branch = 0; branch < MORPHOLOGY_BRANCHES.length; branch++) {
  for (let form = 0; form < FORM_COUNT; form++) {
    for (let variant = 0; variant < FORM_COUNT; variant++) {
      for (let apex = 0; apex < FORM_COUNT; apex++) {
        const index = CENTIPEDE_SPRITES.length;
        CENTIPEDE_SPRITES.push({
          index, stage: 3, branch, form, variant, apex,
          name: MORPHOLOGY_BRANCHES[branch].name,
          src: `./art/segments/level3/b${branch + 1}/f${form}/v${variant}/a${apex}.webp`
        });
      }
    }
  }
}

function morphologyIndex(morphology = {}) {
  const branch = clamp(Math.floor(morphology.branch ?? 0), 0, 5);
  const form = clamp(Math.floor(morphology.form ?? 0), 0, 5);
  const variant = clamp(Math.floor(morphology.variant ?? 0), 0, 5);
  const apex = clamp(Math.floor(morphology.apex ?? 0), 0, 5);
  return { branch, form, variant, apex };
}

export function centipedeProgression(morphology) {
  const { branch, form, variant, apex } = morphologyIndex(morphology);
  const branchForm = branch * FORM_COUNT + form;
  const branchFormVariant = branchForm * FORM_COUNT + variant;
  return [
    0,
    STAGE_ONE_OFFSET + branchForm,
    STAGE_TWO_OFFSET + branchFormVariant,
    STAGE_THREE_OFFSET + branchFormVariant * FORM_COUNT + apex
  ];
}

export function centipedeSpriteIndex(morphology, segmentAge = 0) {
  if (segmentAge < 900) return 0;
  const branch = clamp(Math.floor(morphology?.branch ?? 0), 0, 5);
  const form = clamp(Math.floor(morphology?.form ?? 0), 0, 5);
  const branchForm = branch * FORM_COUNT + form;
  if (segmentAge < 4200) return STAGE_ONE_OFFSET + branchForm;
  const variant = clamp(Math.floor(morphology?.variant ?? 0), 0, 5);
  const branchFormVariant = branchForm * FORM_COUNT + variant;
  if (segmentAge < 11000) return STAGE_TWO_OFFSET + branchFormVariant;
  const apex = clamp(Math.floor(morphology?.apex ?? 0), 0, 5);
  return STAGE_THREE_OFFSET + branchFormVariant * FORM_COUNT + apex;
}

export const CENTIPEDE_STAGE_ORDER = Object.freeze([
  "egg",
  "infant",
  "juvenile",
  "mature",
  "venerable",
  "elder",
  "ancient"
]);

export const CENTIPEDE_LIFE_STAGES = Object.freeze({
  egg: { id: "egg", label: "Egg", tier: -1, minAge: 0, minSegments: 0, maxSegments: 0, scaleBonus: 0.35, combatAttack: 0, damageTaken: 1.4, energyEfficiency: 0 },
  infant: { id: "infant", label: "Infant", tier: 0, minAge: 0, minSegments: 1, maxSegments: 3, scaleBonus: 0.48, combatAttack: 0.65, damageTaken: 0.72, energyEfficiency: 0.92 },
  juvenile: { id: "juvenile", label: "Juvenile", tier: 0, minAge: 260, minSegments: 4, maxSegments: 18, scaleBonus: 0.9, combatAttack: 1, damageTaken: 1, energyEfficiency: 1 },
  mature: { id: "mature", label: "Mature", tier: 1, minAge: 900, minSegments: 12, maxSegments: 28, scaleBonus: 1.95, combatAttack: 1, damageTaken: 1, energyEfficiency: 1 },
  venerable: { id: "venerable", label: "Venerable", tier: 1.5, minAge: 2600, minSegments: 22, maxSegments: 36, scaleBonus: 2.55, combatAttack: 1.12, damageTaken: 0.88, energyEfficiency: 0.9 },
  elder: { id: "elder", label: "Elder Centipede", tier: 2, minAge: 4200, minSegments: 30, maxSegments: 54, scaleBonus: 3.1, combatAttack: 1.25, damageTaken: 0.78, energyEfficiency: 0.8 },
  ancient: { id: "ancient", label: "Ancient Centipede", tier: 3, minAge: 11000, minSegments: 48, maxSegments: 80, scaleBonus: 5.0, combatAttack: 1.5, damageTaken: 0.55, energyEfficiency: 0.62 }
});

export function stageSegmentThresholds(agent) {
  const jitter = Math.abs(Math.floor(Number(agent?.id) || 0)) % 7; // 0..6
  return {
    juvenile: 4,              // infants reach juvenile at 4+ segs or age >= 260
    mature: 12 + jitter,      // 12..18
    adult: 12 + jitter,       // alias for legacy callers
    venerable: 22 + jitter,   // 22..28
    elder: 30 + jitter,       // 30..36
    ancient: 48 + jitter      // 48..54
  };
}

export function classifyCentipedeStage(agent) {
  if (agent?.isEgg || agent?.lifeStage === "egg") return "egg";
  const age = Number(agent?.age) || 0;
  const segs = Number(agent?.segments) || 1;
  const thresholds = stageSegmentThresholds(agent);
  if (segs >= thresholds.ancient || age >= 11000) return "ancient";
  if (segs >= thresholds.elder || age >= 4200) return "elder";
  if (segs >= thresholds.venerable || age >= 2600) return "venerable";
  if (segs >= thresholds.mature || age >= 900) return "mature";
  if (segs >= thresholds.juvenile || age >= 260 || agent?.forceJuvenile) return "juvenile";
  // Seeded starter juveniles with age > 0 and explicit non-infant stage should stay juvenile unless newborn
  if (agent?.lifeStage && agent.lifeStage !== "infant" && agent.lifeStage !== "egg") return "juvenile";
  return "infant";
}

export function centipedeLengthScale(agent) {
  const segs = Math.max(1, Number(agent?.segments) || 1);
  const thresholds = stageSegmentThresholds(agent);
  const tMature = thresholds.mature;
  const tVenerable = thresholds.venerable;
  const tElder = thresholds.elder;
  const tAncient = thresholds.ancient;
  let lenScale;
  if (segs <= 1) {
    lenScale = agent?.lifeStage === "infant" ? 0.52 : 0.85;
  } else if (segs < thresholds.juvenile && agent?.lifeStage === "infant") {
    const f = (segs - 1) / Math.max(1, thresholds.juvenile - 1);
    lenScale = 0.52 + f * (0.85 - 0.52);
  } else if (segs < tMature) {
    const f = (segs - 1) / Math.max(1, tMature - 1);
    lenScale = 0.85 + f * (1.95 - 0.85);
  } else if (segs < tVenerable) {
    const f = (segs - tMature) / Math.max(1, tVenerable - tMature);
    lenScale = 1.95 + f * (2.55 - 1.95);
  } else if (segs < tElder) {
    const f = (segs - tVenerable) / Math.max(1, tElder - tVenerable);
    lenScale = 2.55 + f * (3.1 - 2.55);
  } else if (segs < tAncient) {
    const f = (segs - tElder) / Math.max(1, tAncient - tElder);
    lenScale = 3.1 + f * (5.0 - 3.1);
  } else {
    const f = Math.min(1, (segs - tAncient) / Math.max(1, 80 - tAncient));
    lenScale = 5.0 + f * 0.45;
  }
  const stageFloor = Number(agent?.ascensionScale) || 0.48;
  return Math.max(lenScale, stageFloor);
}

export function applyCentipedeAscension(agent, world = null) {
  if (!agent || agent.dead) return null;
  if (agent.lifeStage === "adult") agent.lifeStage = "mature";
  const stageId = classifyCentipedeStage(agent);
  const spec = CENTIPEDE_LIFE_STAGES[stageId] || CENTIPEDE_LIFE_STAGES.juvenile;
  const prevTier = Number.isFinite(agent.ascensionTier)
    ? agent.ascensionTier
    : (agent.lifeStage === "ancient" ? 3 : agent.lifeStage === "elder" ? 2 : agent.lifeStage === "venerable" ? 1.5 : (agent.lifeStage === "mature" || agent.lifeStage === "adult") ? 1 : 0);
  const ascended = spec.tier > prevTier && spec.tier >= 1.5;
  const wasInfant = agent.lifeStage === "infant";
  agent.lifeStage = stageId;
  agent.ascensionTier = Math.max(prevTier, spec.tier);
  agent.ascensionScale = spec.scaleBonus;
  if (wasInfant && stageId !== "infant") {
    agent.ridingParentId = null;
    agent.rideSegRatio = null;
  }
  if (ascended) {
    agent.ascendedAtTick = world?.tick ?? 0;
    agent.health = Math.min(1, (agent.health ?? 1) + (spec.tier >= 3 ? 0.45 : spec.tier >= 2 ? 0.25 : 0.14));
    agent.injury = Math.max(0, (agent.injury || 0) - 0.35);
    agent.energy = Math.min(3.2, (agent.energy ?? 1) + (spec.tier >= 3 ? 0.55 : spec.tier >= 2 ? 0.3 : 0.18));
    if (agent.traits) {
      const boost = spec.tier >= 3 ? 0.18 : spec.tier >= 2 ? 0.1 : 0.05;
      const updated = {
        ...agent.traits,
        defense: Math.min(2.6, (agent.traits.defense ?? 1) + boost),
        attack: Math.min(2.6, (agent.traits.attack ?? 1) + boost * 0.85),
        perception: Math.min(2.4, (agent.traits.perception ?? 1) + boost * 0.6),
        toxinResistance: Math.min(2.2, (agent.traits.toxinResistance ?? 0.35) + boost * 0.7)
      };
      agent.traits = Object.isFrozen(agent.traits) ? Object.freeze(updated) : updated;
    }
    if (world) {
      if (spec.tier === 1.5) world.venerableAscensions = (world.venerableAscensions || 0) + 1;
      else if (spec.tier === 2) world.elderAscensions = (world.elderAscensions || 0) + 1;
      else if (spec.tier >= 3) world.ancientAscensions = (world.ancientAscensions || 0) + 1;
    }
  }
  const prevMaxHp = Number(agent.maxHp);
  const nextMaxHp = centipedeMaxHealth(agent);
  if (Number.isFinite(prevMaxHp) && prevMaxHp > 0 && Number.isFinite(agent.hp)) {
    const ratio = clamp((agent.health ?? (agent.hp / prevMaxHp)), 0, 1);
    agent.maxHp = nextMaxHp;
    agent.hp = clamp(ratio * nextMaxHp + (ascended ? nextMaxHp * 0.12 : 0), 0, nextMaxHp);
    agent.health = clamp(agent.hp / nextMaxHp, 0, 1);
  } else {
    agent.maxHp = nextMaxHp;
    agent.hp = clamp((agent.health ?? 1) * nextMaxHp, 0, nextMaxHp);
  }
  return spec;
}

export function centipedeArmorFactor(agent) {
  const def = Math.max(0.2, Number(agent?.traits?.defense) || 1);
  const branchArmor = agent?.morphology?.branch === 0 ? 1.28 : agent?.morphology?.branch === 5 ? 1.16 : 1.0;
  const tier = Number(agent?.ascensionTier) || 0;
  const tierArmor = tier >= 3 ? 1.85 : tier === 2 ? 1.45 : tier >= 1.5 ? 1.22 : 1.0;
  return (1.65 + def * 0.95) * branchArmor * tierArmor;
}

export function centipedeMaxHealth(agent) {
  const segs = Math.max(1, Number(agent?.segments) || 1);
  const def = Math.max(0.2, Number(agent?.traits?.defense) || 1);
  const tier = Number(agent?.ascensionTier) || 0;
  const tierMult = tier >= 3 ? 2.6 : tier === 2 ? 1.85 : tier >= 1.5 ? 1.4 : 1.0;
  return Math.max(2.0, (2.2 + segs * 0.14) * (0.85 + def * 0.35) * tierMult);
}

export function ensureSegmentHealth(agent) {
  const count = Math.max(1, Math.min(128, Number(agent?.segments) || 1));
  if (!Array.isArray(agent.segmentHealth)) {
    agent.segmentHealth = new Array(count).fill(1);
  } else if (agent.segmentHealth.length < count) {
    while (agent.segmentHealth.length < count) agent.segmentHealth.push(1);
  } else if (agent.segmentHealth.length > count) {
    agent.segmentHealth.length = count;
  }
  return agent.segmentHealth;
}

export function createCentipedeMorphology(traits = {}, random = Math.random) {
  const speed = clamp(Number(traits.speed ?? 1), 0.25, 2);
  const perception = clamp(Number(traits.perception ?? 1), 0.25, 2);
  const metabolism = clamp(Number(traits.metabolism ?? 1), 0.25, 2);
  const fertility = clamp(Number(traits.fertility ?? 1), 0.25, 2);
  const hue = Number(traits.hue ?? 190);
  const greenAffinity = clamp(1 - Math.abs(hue - 155) / 85, 0, 1);
  const weights = [
    1.1 + (1.4 - speed) * 0.3,
    0.6 + speed * 0.9,
    0.85 + fertility * 0.15,
    0.65 + greenAffinity * 0.65 + (1.2 - metabolism) * 0.2,
    0.65 + perception * 0.9,
    0.65 + metabolism * 0.7
  ];
  let choice = random() * weights.reduce((sum, weight) => sum + weight, 0);
  let branch = weights.length - 1;
  for (let i = 0; i < weights.length; i++) {
    choice -= weights[i];
    if (choice <= 0) { branch = i; break; }
  }
  return {
    branch,
    form: randomIndex(random, FORM_COUNT),
    variant: randomIndex(random, FORM_COUNT),
    apex: randomIndex(random, FORM_COUNT)
  };
}

export function inheritCentipedeMorphology(first = {}, second = {}, random = Math.random) {
  const a = morphologyIndex(first);
  const b = morphologyIndex(second);
  let branch = random() < 0.5 ? a.branch : b.branch;
  const matching = [a, b].filter(parent => parent.branch === branch);
  let form = matching.length
    ? matching[randomIndex(random, matching.length)].form
    : randomIndex(random, FORM_COUNT);
  let variant = matching.length
    ? matching[randomIndex(random, matching.length)].variant
    : randomIndex(random, FORM_COUNT);
  let apex = matching.length
    ? matching[randomIndex(random, matching.length)].apex
    : randomIndex(random, FORM_COUNT);

  if (random() < 0.035) {
    branch = randomIndex(random, MORPHOLOGY_BRANCHES.length);
    form = randomIndex(random, FORM_COUNT);
    variant = randomIndex(random, FORM_COUNT);
    apex = randomIndex(random, FORM_COUNT);
  } else {
    if (random() < 0.12) form = randomIndex(random, FORM_COUNT);
    if (random() < 0.18) variant = randomIndex(random, FORM_COUNT);
    if (random() < 0.22) apex = randomIndex(random, FORM_COUNT);
  }
  return { branch, form, variant, apex };
}

// Return the point and local heading at a distance behind the head.
export function sampleCentipedeTrail(trail, distance, spacing = 10) {
  if (!trail?.length) return { x: 0, y: 0, angle: 0 };
  let remaining = distance;
  for (let i = 0; i < trail.length - 1; i++) {
    const a = trail[i], b = trail[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    if (length >= remaining && length > 0) {
      const t = remaining / length;
      return { x: a.x + dx * t, y: a.y + dy * t, angle: Math.atan2(dy, dx) };
    }
    remaining -= length;
  }
  const a = trail[trail.length - 1], b = trail[Math.max(0, trail.length - 2)];
  return { x: a.x, y: a.y, angle: Math.atan2(a.y - b.y, a.x - b.x) };
}

let bodyCellHead = new Int32Array(0);
let bodyCellNext = new Int32Array(0);
let partBodyIdx = new Int32Array(0);
let partSegIdx = new Int32Array(0);
let partRadius = new Float64Array(0);
let partGx = new Int32Array(0);
let partGy = new Int32Array(0);

export function effectiveBodyPower(agent) {
  const mass = Math.max(0.12, Number(agent?.mass) || 1);
  const atk = Math.max(0.15, Number(agent?.traits?.attack) || 1);
  const def = Math.max(0.15, Number(agent?.traits?.defense) || 1);
  const dmg = Math.max(0.15, Number(agent?.traits?.damage) || 0.4);
  const tier = Number(agent?.ascensionTier) || 0;
  const tierMult = tier >= 3 ? 1.85 : tier === 2 ? 1.35 : 1;
  return {
    offense: mass * (0.4 + atk * 0.65 + dmg * 0.35) * tierMult,
    resistance: mass * (0.4 + def * 0.75 + atk * 0.25) * tierMult
  };
}

export function impactDisplacementShare(actorPower, targetResistance) {
  const a = Math.max(0.01, Number(actorPower) || 1);
  const b = Math.max(0.01, Number(targetResistance) || 1);
  const ap = a * a * Math.sqrt(a);
  const bp = b * b * Math.sqrt(b);
  return ap / (ap + bp);
}

export function ensureSegmentDisplacements(agent, count) {
  if (!Array.isArray(agent.segDispX) || agent.segDispX.length !== count) {
    const prevX = Array.isArray(agent.segDispX) ? agent.segDispX : [];
    const prevY = Array.isArray(agent.segDispY) ? agent.segDispY : [];
    const nextX = new Array(count);
    const nextY = new Array(count);
    for (let i = 0; i < count; i++) {
      nextX[i] = i < prevX.length ? (Number(prevX[i]) || 0) : 0;
      nextY[i] = i < prevY.length ? (Number(prevY[i]) || 0) : 0;
    }
    agent.segDispX = nextX;
    agent.segDispY = nextY;
  }
}

function shiftSegmentTrail(trail, dx, dy, tailShare = 0.65) {
  if (!Array.isArray(trail) || !trail.length || (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6)) return;
  const tLen = trail.length;
  const denom = Math.max(1, tLen - 1);
  for (let i = 0; i < tLen; i++) {
    const share = 1 - (1 - tailShare) * (i / denom);
    trail[i].x += dx * share;
    trail[i].y += dy * share;
  }
}

function coupleSegmentDisplacement(body, hitIdx, dx, dy, transferBodyMotion = true) {
  const pts = body.points;
  const len = pts.length;
  if (!len || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
  const agent = body.agent;
  ensureSegmentDisplacements(agent, len);
  const span = Math.max(1.8, Math.min(6, len * 0.16));
  const maxReach = Math.ceil(span * 2.5);
  const start = Math.max(1, hitIdx - maxReach);
  const end = Math.min(len - 1, hitIdx + maxReach);
  const maxDisp = Math.max(2.5, body.radius * 2.2);
  for (let k = start; k <= end; k++) {
    const falloff = k === hitIdx ? 1 : Math.exp(-Math.abs(k - hitIdx) / span);
    const ox = dx * falloff;
    const oy = dy * falloff;
    pts[k].x += ox;
    pts[k].y += oy;
    agent.segDispX[k] = clamp((agent.segDispX[k] || 0) + ox * 0.72, -maxDisp, maxDisp);
    agent.segDispY[k] = clamp((agent.segDispY[k] || 0) + oy * 0.72, -maxDisp, maxDisp);
  }
  if (transferBodyMotion && (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002)) {
    const prox = Math.max(0.18, 1 - (hitIdx / Math.max(1, len)) * 0.55);
    const maxWaveVel = Math.max(2.0, body.radius * 0.95);
    agent.waveVx = clamp((agent.waveVx || 0) + dx * 0.18 * prox, -maxWaveVel, maxWaveVel);
    agent.waveVy = clamp((agent.waveVy || 0) + dy * 0.18 * prox, -maxWaveVel, maxWaveVel);
    const slideX = dx * 0.14 * prox;
    const slideY = dy * 0.14 * prox;
    pts[0].x += slideX;
    pts[0].y += slideY;
  }
}

export function triggerCentipedeWave(agent, hitIdx, nx, ny, amplitude = 1, options = {}) {
  if (!agent || agent.dead) return null;
  const count = Math.max(1, Math.min(80, Number(agent.segments) || agent.bodySegments?.length || 1));
  const idx = clamp(Math.round(Number(hitIdx) || 0), 0, count - 1);
  const mag = Math.hypot(nx || 0, ny || 0) || 1;
  const ux = (Number(nx) || 0) / mag;
  const uy = (Number(ny) || 0) / mag;
  const radius = Math.max(1.5, Number(options.radius) || ((agent.phenotype?.radius || agent.radius || 2) * (agent.massScale || 1)));
  const amp = clamp(Number(amplitude) || 0, 0, radius * 2.2);
  if (amp < 0.04) return null;

  ensureSegmentDisplacements(agent, count);
  const span = Math.max(1.8, Math.min(6, count * 0.16));
  const maxReach = Math.ceil(span * 2.5);
  const start = Math.max(1, idx - maxReach);
  const end = Math.min(count - 1, idx + maxReach);
  const maxDisp = Math.max(2.5, radius * 2.4);
  for (let k = start; k <= end; k++) {
    const falloff = Math.exp(-Math.abs(k - idx) / span);
    agent.segDispX[k] = clamp((agent.segDispX[k] || 0) + ux * amp * 0.6 * falloff, -maxDisp, maxDisp);
    agent.segDispY[k] = clamp((agent.segDispY[k] || 0) + uy * amp * 0.6 * falloff, -maxDisp, maxDisp);
  }
  // Only push the head immediately if the impact actually struck right at the head;
  // mid/tail impacts propagate sequentially along the body before driving head movement.
  if (!options.noDrift && idx <= 1) {
    const maxWaveVel = Math.max(2.2, radius * 0.95);
    const impulseVel = clamp(amp * 0.36, 0, Math.max(1.4, radius * 0.45));
    agent.waveVx = clamp((agent.waveVx || 0) + ux * impulseVel, -maxWaveVel, maxWaveVel);
    agent.waveVy = clamp((agent.waveVy || 0) + uy * impulseVel, -maxWaveVel, maxWaveVel);
    if (!options.noTranslate) {
      const nudge = clamp(amp * 0.15, 0, radius * 0.32);
      agent.x += ux * nudge;
      agent.y += uy * nudge;
    }
  }

  const waves = Array.isArray(agent.bodyWaves) ? agent.bodyWaves : (agent.bodyWaves = []);
  if (!options.force) {
    for (let i = 0; i < waves.length; i++) {
      const existing = waves[i];
      if (existing.age < 2 && Math.abs(existing.origin - idx) <= 2) {
        if (amp > existing.amp) {
          existing.amp = Math.min(radius * 2.2, (existing.amp + amp) * 0.68);
          existing.nx = ux;
          existing.ny = uy;
        }
        return existing;
      }
    }
  }
  const packet = {
    origin: idx,
    amp,
    nx: ux,
    ny: uy,
    age: 0,
    speed: options.speed ?? Math.max(1.15, Math.min(2.6, 1.2 + count * 0.025)),
    freq: options.freq ?? 1.05,
    spatialDecay: options.spatialDecay ?? (1 / Math.max(9, count * 0.65)),
    timeDecay: options.timeDecay ?? 0.055
  };
  waves.push(packet);
  if (waves.length > 8) waves.shift();
  return packet;
}

function resolveSegmentCollision(
  bodies, partPoints, partBodyIdx, partSegIdx, partRadius,
  aIdx, bIdx, tick
) {
  const aBodyI = partBodyIdx[aIdx], bBodyI = partBodyIdx[bIdx];
  const aSegI = partSegIdx[aIdx], bSegI = partSegIdx[bIdx];
  if (aBodyI === bBodyI && Math.abs(aSegI - bSegI) <= 1) return;
  const aPt = partPoints[aIdx], bPt = partPoints[bIdx];
  let dx = bPt.x - aPt.x, dy = bPt.y - aPt.y;
  const minimum = partRadius[aIdx] + partRadius[bIdx];
  const d2 = dx * dx + dy * dy;
  if (d2 >= minimum * minimum) return;

  let distance = Math.sqrt(d2);
  if (distance < 1e-5) { dx = .001; dy = 0; distance = .001; }
  const nx = dx / distance, ny = dy / distance, overlap = minimum - distance;
  const aBody = bodies[aBodyI], bBody = bodies[bBodyI];
  const aAgent = aBody.agent, bAgent = bBody.agent;
  const isSameBody = aBodyI === bBodyI;
  if (isSameBody && Math.abs(aSegI - bSegI) <= 2) return;
  if (!isSameBody && (aAgent.ridingParentId === bAgent.id || bAgent.ridingParentId === aAgent.id)) return;

  let aShare = 0.5, bShare = 0.5;
  if (!isSameBody) {
    const pA = effectiveBodyPower(aAgent);
    const pB = effectiveBodyPower(bAgent);
    const spdA = Math.hypot(aAgent.vx || 0, aAgent.vy || 0);
    const spdB = Math.hypot(bAgent.vx || 0, bAgent.vy || 0);
    const aDrive = pA.offense * (0.78 + Math.min(1.3, spdA * 0.35));
    const bDrive = pB.offense * (0.78 + Math.min(1.3, spdB * 0.35));
    aShare = impactDisplacementShare(bDrive, pA.resistance);
    bShare = impactDisplacementShare(aDrive, pB.resistance);
  }

  const aHeadMod = aSegI ? 1 : 0.25;
  const bHeadMod = bSegI ? 1 : 0.25;
  const rawA = aShare * aHeadMod, rawB = bShare * bHeadMod;
  const total = rawA + rawB || 1;
  const coilScale = isSameBody ? 0.58 : 1;
  const aPush = overlap * (rawA / total) * coilScale;
  const bPush = overlap * (rawB / total) * coilScale;

  if (aPush > 0) {
    if (aSegI) coupleSegmentDisplacement(aBody, aSegI, -nx * aPush, -ny * aPush, !isSameBody && aShare > 0.02);
    else { aPt.x -= nx * aPush; aPt.y -= ny * aPush; }
  }
  if (bPush > 0) {
    if (bSegI) coupleSegmentDisplacement(bBody, bSegI, nx * bPush, ny * bPush, !isSameBody && bShare > 0.02);
    else { bPt.x += nx * bPush; bPt.y += ny * bPush; }
  }
  if (isSameBody) {
    // Self-collision coiling pressure: push tightly coiled loops outward so the body retains volume
    if (overlap > 0.2) {
      const spring = Math.min(0.8, overlap * 0.22);
      aAgent.spin = (aAgent.spin || 0) + (((aPt.x - aAgent.x) * (-ny * spring) - (aPt.y - aAgent.y) * (-nx * spring)) * 0.008);
    }
    return;
  }

  // Soft cooperative twining when courting partners brush segments
  const isCourtingPair = (aAgent.matePartner === bAgent.id && aAgent.reproductiveState === "courting")
    || (bAgent.matePartner === aAgent.id && bAgent.reproductiveState === "courting");

  const armAx = aPt.x - aAgent.x, armAy = aPt.y - aAgent.y;
  const armBx = bPt.x - bAgent.x, armBy = bPt.y - bAgent.y;
  const spinA = aAgent.spin || 0, spinB = bAgent.spin || 0;
  const avx = aAgent.vx - spinA * armAy, avy = aAgent.vy + spinA * armAx;
  const bvx = bAgent.vx - spinB * armBy, bvy = bAgent.vy + spinB * armBx;
  const rvx = bvx - avx, rvy = bvy - avy, normalVelocity = rvx * nx + rvy * ny;
  let impactImpulse = 0;

  if (normalVelocity < 0 || overlap > 0.25) {
    const aLen = aBody.points.length, bLen = bBody.points.length;
    const massA = Math.max(.05, (aAgent.mass || 1) / (aLen || 1));
    const massB = Math.max(.05, (bAgent.mass || 1) / (bLen || 1));
    const invA = 1 / massA, invB = 1 / massB;
    const leverA = armAx * ny - armAy * nx, leverB = armBx * ny - armBy * nx;
    const aRad = partRadius[aIdx], bRad = partRadius[bIdx];
    const inertiaA = Math.max(.02, (aAgent.mass || 1) * Math.max(4, aLen * aRad * aRad) / 12);
    const inertiaB = Math.max(.02, (bAgent.mass || 1) * Math.max(4, bLen * bRad * bRad) / 12);
    const effective = invA + invB + leverA * leverA / inertiaA + leverB * leverB / inertiaB;
    const restitution = isCourtingPair ? 1.04 : 1.28;
    const j = normalVelocity < 0
      ? -restitution * normalVelocity / Math.max(.0001, effective)
      : 0;
    const scaleA = aShare * 2 * (isCourtingPair ? 0.35 : 1);
    const scaleB = bShare * 2 * (isCourtingPair ? 0.35 : 1);
    if (j > 0) {
      const ix = j * nx, iy = j * ny;
      impactImpulse = j;
      aAgent.vx -= ix * invA * scaleA; aAgent.vy -= iy * invA * scaleA;
      bAgent.vx += ix * invB * scaleB; bAgent.vy += iy * invB * scaleB;
      aAgent.spin = (aAgent.spin || 0) - ((armAx * iy - armAy * ix) / inertiaA) * scaleA;
      bAgent.spin = (bAgent.spin || 0) + ((armBx * iy - armBy * ix) / inertiaB) * scaleB;
    }

    const tx = -ny, ty = nx, tangentVelocity = rvx * tx + rvy * ty;
    const frictionCap = Math.max(j, Math.min(1.5, overlap * .22) / Math.max(.0001, invA + invB)) * .32;
    const friction = Math.max(-frictionCap, Math.min(frictionCap, -tangentVelocity / Math.max(.0001, invA + invB)));
    if (Math.abs(friction) > 1e-6) {
      const fx = friction * tx, fy = friction * ty;
      aAgent.vx -= fx * invA * scaleA; aAgent.vy -= fy * invA * scaleA;
      bAgent.vx += fx * invB * scaleB; bAgent.vy += fy * invB * scaleB;
      aAgent.spin = (aAgent.spin || 0) - ((armAx * fy - armAy * fx) / inertiaA) * scaleA;
      bAgent.spin = (bAgent.spin || 0) + ((armBx * fy - armBy * fx) / inertiaB) * scaleB;
    }

    const totalImpulse = j + Math.abs(friction);
    impactImpulse = Math.max(impactImpulse, totalImpulse);
    if (totalImpulse > 1e-4 && !isCourtingPair) {
      aAgent.lastImpact = { x: aPt.x, y: aPt.y, impulse: totalImpulse * scaleA };
      bAgent.lastImpact = { x: bPt.x, y: bPt.y, impulse: totalImpulse * scaleB };
      if (totalImpulse > .08) {
        aAgent.impactFlash = { x: aPt.x, y: aPt.y, impulse: totalImpulse * scaleA, tick };
        bAgent.impactFlash = { x: bPt.x, y: bPt.y, impulse: totalImpulse * scaleB, tick };
      }
    }
  }

  if (!isCourtingPair && (impactImpulse > 0.02 || overlap > 0.25)) {
    const rawWave = Math.min(Math.max(aBody.radius, bBody.radius) * 1.4, Math.max(overlap * 0.9, impactImpulse * 0.55));
    if (aShare > 0.03) {
      triggerCentipedeWave(aAgent, aSegI, -nx, -ny, rawWave * Math.min(1.65, aShare * 2), { radius: aBody.radius });
    }
    if (bShare > 0.03) {
      triggerCentipedeWave(bAgent, bSegI, nx, ny, rawWave * Math.min(1.65, bShare * 2), { radius: bBody.radius });
    }
  }
}

// Build a distance-spaced articulated body and resolve segment/body contacts.
// Sprite overlap is intentional: smaller body plates sit close together behind the larger head.
export function updateCentipedeBodies(agents, { cellSize = 24, iterations = 3, width = Infinity, height = Infinity, tick = 0, dt = 1 } = {}) {
  const bodies = [];
  let totalParts = 0, maxBodyRadius = 0;
  const dispDecay = dt === 1 ? .84 : Math.pow(.84, dt);

  for (let ai = 0; ai < agents.length; ai++) {
    const agent = agents[ai];
    if (agent.dead) continue;
    const count = Math.max(1, Math.min(80, Number(agent.segments) || 1));
    const radius = Math.max(1.5, (agent.phenotype?.radius || agent.radius || 2) * (agent.massScale || 1));
    if (radius > maxBodyRadius) maxBodyRadius = radius;
    const spacing = radius * .56;
    const trail = agent.segmentTrail?.length ? agent.segmentTrail : null;
    const points = new Array(count);
    points[0] = { x: agent.x, y: agent.y, angle: Math.atan2(agent.vy || 0, agent.vx || 1) };
    if (count > 1) {
      if (!trail || trail.length < 2) {
        const tx = trail ? trail[0].x : agent.x, ty = trail ? trail[0].y : agent.y;
        for (let index = 1; index < count; index++) points[index] = { x: tx, y: ty, angle: 0 };
      } else {
        // Single-pass cumulative arc-length walk matching sampleCentipedeTrail(trail, index * spacing).
        let ti = 0;
        let cumDist = 0;
        let segA = trail[0], segB = trail[1];
        let segDx = segB.x - segA.x, segDy = segB.y - segA.y;
        let segLen = Math.hypot(segDx, segDy);
        let segAngle = Math.atan2(segDy, segDx);
        let segAngleReady = true;
        const lastIdx = trail.length - 1;
        const tailA = trail[lastIdx], tailB = trail[lastIdx - 1];
        const tailAngle = Math.atan2(tailA.y - tailB.y, tailA.x - tailB.x);
        for (let index = 1; index < count; index++) {
          const target = index * spacing;
          while (ti < lastIdx && (segLen <= 0 || cumDist + segLen < target)) {
            cumDist += segLen;
            ti++;
            if (ti < lastIdx) {
              segA = trail[ti]; segB = trail[ti + 1];
              segDx = segB.x - segA.x; segDy = segB.y - segA.y;
              segLen = Math.hypot(segDx, segDy);
              segAngleReady = false;
            }
          }
          if (ti < lastIdx && segLen > 0) {
            if (!segAngleReady) { segAngle = Math.atan2(segDy, segDx); segAngleReady = true; }
            const t = (target - cumDist) / segLen;
            points[index] = { x: segA.x + segDx * t, y: segA.y + segDy * t, angle: segAngle };
          } else {
            points[index] = { x: tailA.x, y: tailA.y, angle: tailAngle };
          }
        }
      }
    }

    // Apply persistent elastic segment displacement & bi-directional traveling waves
    const dispX = Array.isArray(agent.segDispX) ? agent.segDispX : null;
    const dispY = Array.isArray(agent.segDispY) ? agent.segDispY : null;
    if (dispX && dispY) {
      const lim = Math.min(count, dispX.length, dispY.length);
      let anyDisp = false;
      for (let k = 1; k < lim; k++) {
        const ox = dispX[k] || 0, oy = dispY[k] || 0;
        if (Math.abs(ox) > .005 || Math.abs(oy) > .005) {
          points[k].x += ox;
          points[k].y += oy;
          dispX[k] = ox * dispDecay;
          dispY[k] = oy * dispDecay;
          anyDisp = true;
        } else {
          dispX[k] = 0;
          dispY[k] = 0;
        }
      }
      if (!anyDisp) { agent.segDispX = null; agent.segDispY = null; }
    }

    const clampW = Number.isFinite(width), clampH = Number.isFinite(height);
    const margin = radius * 1.2;
    const maxX = Math.max(margin, width - margin), maxY = Math.max(margin, height - margin);
    const waves = agent.bodyWaves;
    let headWaveFx = 0, headWaveFy = 0;
    if (Array.isArray(waves) && waves.length) {
      const headHeading = Math.atan2(agent.vy || 0, agent.vx || 1);
      const hx = Math.cos(headHeading), hy = Math.sin(headHeading);
      ensureSegmentDisplacements(agent, count);

      // Precompute cumulative trail arc-length so passing wave fronts advance the connected spine sequentially
      let trailArc = null;
      if (trail && trail.length > 1) {
        trailArc = new Float64Array(trail.length);
        let acc = 0;
        for (let ti = 1; ti < trail.length; ti++) {
          acc += Math.hypot(trail[ti].x - trail[ti - 1].x, trail[ti].y - trail[ti - 1].y);
          trailArc[ti] = acc;
        }
      }

      let write = 0;
      for (let wi = 0; wi < waves.length; wi++) {
        const w = waves[wi];
        const speed = w.speed || 1.45;
        const prevFront = (w.age || 0) * speed;
        const age = (w.age || 0) + dt;
        w.age = age;
        const timeEnv = Math.exp(-age * (w.timeDecay || .055));
        const front = age * speed;
        if (w.amp * timeEnv < .03 || front > count + 12) continue;
        waves[write++] = w;
        const freq = w.freq || 1.05;
        const spatialDecay = w.spatialDecay || .06;
        const envelopeWidth = 3.4;

        // Sequentially carry connected trail nodes forward ONLY as the wave crest passes each segment index
        if (trailArc) {
          for (let ti = 1; ti < trail.length; ti++) {
            const segPos = trailArc[ti] / Math.max(0.5, spacing);
            if (segPos > count + 2) break;
            const dist = Math.abs(segPos - w.origin);
            const diff = dist - front;
            if (Math.abs(diff) > 6.5) continue;
            const crest = Math.exp(-(diff * diff) / (envelopeWidth * envelopeWidth));
            const drift = w.amp * timeEnv * Math.exp(-dist * spatialDecay) * crest * 0.24 * dt;
            trail[ti].x += w.nx * drift;
            trail[ti].y += w.ny * drift;
          }
        }

        for (let k = 1; k < count; k++) {
          const dist = Math.abs(k - w.origin);
          const diff = dist - front;
          if (Math.abs(diff) > 10) continue;
          const packet = Math.exp(-(diff * diff) / (envelopeWidth * envelopeWidth));
          const envAmp = w.amp * timeEnv * Math.exp(-dist * spatialDecay) * packet;
          const mag = envAmp * Math.cos(diff * freq);
          points[k].x += w.nx * mag;
          points[k].y += w.ny * mag;
          // Sequentially carry forward momentum into each segment only as the wave front passes it
          if (dist <= front + 1.2) {
            const crest = Math.exp(-(diff * diff) / 3.8);
            const push = w.amp * timeEnv * Math.exp(-dist * spatialDecay * 0.7) * (0.28 * crest + 0.05) * dt;
            const dX = w.nx * push;
            const dY = w.ny * push;
            points[k].x += dX;
            points[k].y += dY;
            agent.segDispX[k] = clamp((agent.segDispX[k] || 0) + dX * 0.78, -radius * 3.5, radius * 3.5);
            agent.segDispY[k] = clamp((agent.segDispY[k] || 0) + dY * 0.78, -radius * 3.5, radius * 3.5);
          }
        }
        // When the traveling wave reaches the head (k=0), drive head propulsion & lash so connected segments follow naturally!
        if (w.origin === 0 || (prevFront < w.origin && front >= w.origin)) {
          const arrivalKick = w.origin === 0 ? 0.32 : 0.65;
          const kick = w.amp * timeEnv * arrivalKick;
          headWaveFx += w.nx * kick;
          headWaveFy += w.ny * kick;
          if (w.origin > 0) {
            const cross = hx * w.ny - hy * w.nx;
            agent.spin = (agent.spin || 0) + cross * Math.min(.14, w.amp * timeEnv * .028);
          }
        } else if (front > w.origin) {
          const tailDecay = Math.exp(-(front - w.origin) * 0.22);
          const surge = w.amp * timeEnv * 0.14 * tailDecay * dt;
          headWaveFx += w.nx * surge + hx * surge * 0.3;
          headWaveFy += w.ny * surge + hy * surge * 0.3;
        }
        // When the wave reaches the tail tip, whip only the rear segments & emit follow-through
        const tailDist = count - 1 - w.origin;
        if (tailDist > 0 && prevFront < tailDist && front >= tailDist && count > 2) {
          const whip = w.amp * timeEnv * 0.52;
          for (let tk = Math.max(1, count - 3); tk < count; tk++) {
            points[tk].x += w.nx * whip;
            points[tk].y += w.ny * whip;
            agent.segDispX[tk] = clamp((agent.segDispX[tk] || 0) + w.nx * whip * 0.7, -radius * 3.5, radius * 3.5);
            agent.segDispY[tk] = clamp((agent.segDispY[tk] || 0) + w.ny * whip * 0.7, -radius * 3.5, radius * 3.5);
          }
        }
      }
      waves.length = write;
    }

    // Apply head wave propulsion ONLY to the head (+ segmentTrail[0]) so connected segments follow through links
    const maxWaveVel = Math.max(2.2, radius * 1.15);
    if (Math.abs(headWaveFx) > 1e-5 || Math.abs(headWaveFy) > 1e-5) {
      agent.waveVx = clamp((agent.waveVx || 0) + headWaveFx, -maxWaveVel, maxWaveVel);
      agent.waveVy = clamp((agent.waveVy || 0) + headWaveFy, -maxWaveVel, maxWaveVel);
    }
    const wvx = agent.waveVx || 0, wvy = agent.waveVy || 0;
    if (Math.abs(wvx) > 0.004 || Math.abs(wvy) > 0.004) {
      const preX = agent.x, preY = agent.y;
      let nextX = preX + wvx * dt, nextY = preY + wvy * dt;
      if (clampW) nextX = clamp(nextX, margin, maxX);
      if (clampH) nextY = clamp(nextY, margin, maxY);
      const actualDx = nextX - preX, actualDy = nextY - preY;
      agent.x = nextX;
      agent.y = nextY;
      points[0].x = nextX;
      points[0].y = nextY;
      // Record head advance into the trail so trailing segments physically follow along the chain
      if (trail && (actualDx * actualDx + actualDy * actualDy) > 1e-4) {
        trail.unshift({ x: nextX, y: nextY });
      }
      agent.vx = (agent.vx || 0) + wvx * 0.14 * dt;
      agent.vy = (agent.vy || 0) + wvy * 0.14 * dt;
      const wDecay = dt === 1 ? 0.86 : Math.pow(0.86, dt);
      agent.waveVx = wvx * wDecay;
      agent.waveVy = wvy * wDecay;
    } else {
      agent.waveVx = 0;
      agent.waveVy = 0;
    }

    agent.bodySegments = points;
    const stride = count > 64 ? 3 : count > 24 ? 2 : 1;
    const proxyCount = stride === 1 ? count : Math.floor((count - 1) / stride) + 1 + ((count - 1) % stride ? 1 : 0);
    bodies.push({ agent, points, radius, spacing, stride, preCollX: points[0].x, preCollY: points[0].y, trail });
    totalParts += proxyCount;
  }

  if (totalParts > 1) {
    if (partBodyIdx.length < totalParts) {
      const cap = Math.max(totalParts, partBodyIdx.length * 2 || 512);
      partBodyIdx = new Int32Array(cap);
      partSegIdx = new Int32Array(cap);
      partRadius = new Float64Array(cap);
      partGx = new Int32Array(cap);
      partGy = new Int32Array(cap);
      bodyCellNext = new Int32Array(cap);
    }
    const cell = Math.max(12, cellSize, Math.ceil(maxBodyRadius * 1.45));
    const invCell = 1 / cell;
    const partPoints = new Array(totalParts);
    let minGx = 2147483647, maxGx = -2147483648, minGy = 2147483647, maxGy = -2147483648;
    let pi = 0;
    for (let bi = 0; bi < bodies.length; bi++) {
      const body = bodies[bi];
      const pts = body.points;
      const len = pts.length;
      const denom = len > 1 ? len - 1 : 1;
      const bRad = body.radius;
      const stride = body.stride;
      for (let idx = 0; idx < len; idx += stride) {
        const pt = pts[idx];
        const taper = .94 - .20 * (idx / denom);
        const gx = Math.floor(pt.x * invCell);
        const gy = Math.floor(pt.y * invCell);
        if (gx < minGx) minGx = gx;
        if (gx > maxGx) maxGx = gx;
        if (gy < minGy) minGy = gy;
        if (gy > maxGy) maxGy = gy;
        partPoints[pi] = pt;
        partBodyIdx[pi] = bi;
        partSegIdx[pi] = idx;
        partRadius[pi] = bRad * taper * (idx ? .24 : .9);
        partGx[pi] = gx;
        partGy[pi] = gy;
        pi++;
      }
      if (stride > 1 && (len - 1) % stride !== 0) {
        const idx = len - 1, pt = pts[idx];
        const gx = Math.floor(pt.x * invCell), gy = Math.floor(pt.y * invCell);
        if (gx < minGx) minGx = gx; if (gx > maxGx) maxGx = gx;
        if (gy < minGy) minGy = gy; if (gy > maxGy) maxGy = gy;
        partPoints[pi] = pt; partBodyIdx[pi] = bi; partSegIdx[pi] = idx;
        partRadius[pi] = bRad * .74 * .24; partGx[pi] = gx; partGy[pi] = gy;
        pi++;
      }
    }
    totalParts = pi;

    const cols = maxGx - minGx + 1;
    const rows = maxGy - minGy + 1;
    const useFlatGrid = cols > 0 && rows > 0 && cols * rows <= 262144;
    if (useFlatGrid) {
      const totalCells = cols * rows;
      if (bodyCellHead.length < totalCells) bodyCellHead = new Int32Array(totalCells);
      bodyCellHead.fill(-1, 0, totalCells);
      for (let i = totalParts - 1; i >= 0; i--) {
        const ci = (partGy[i] - minGy) * cols + (partGx[i] - minGx);
        bodyCellNext[i] = bodyCellHead[ci];
        bodyCellHead[ci] = i;
      }
      for (let aIdx = 0; aIdx < totalParts; aIdx++) {
        const gx = partGx[aIdx] - minGx;
        const gy = partGy[aIdx] - minGy;
        const y0 = gy > 0 ? gy - 1 : 0;
        const y1 = gy + 1 < rows ? gy + 1 : rows - 1;
        const x0 = gx > 0 ? gx - 1 : 0;
        const x1 = gx + 1 < cols ? gx + 1 : cols - 1;
        for (let y = y0; y <= y1; y++) {
          const rowOff = y * cols;
          for (let x = x0; x <= x1; x++) {
            let bIdx = bodyCellHead[rowOff + x];
            while (bIdx !== -1) {
              if (bIdx > aIdx) {
                resolveSegmentCollision(bodies, partPoints, partBodyIdx, partSegIdx, partRadius, aIdx, bIdx, tick);
              }
              bIdx = bodyCellNext[bIdx];
            }
          }
        }
      }
    } else {
      // Sparse fallback for unbounded extreme coordinate spreads (numeric cell key, no string allocation).
      const grid = new Map();
      const cellKey = (x, y) => x * 1048576 + y;
      for (let i = 0; i < totalParts; i++) {
        const k = cellKey(partGx[i], partGy[i]);
        let bucket = grid.get(k);
        if (!bucket) { bucket = []; grid.set(k, bucket); }
        bucket.push(i);
      }
      for (let aIdx = 0; aIdx < totalParts; aIdx++) {
        const gx = partGx[aIdx], gy = partGy[aIdx];
        for (let y = gy - 1; y <= gy + 1; y++) {
          for (let x = gx - 1; x <= gx + 1; x++) {
            const bucket = grid.get(cellKey(x, y));
            if (!bucket) continue;
            for (let k = 0; k < bucket.length; k++) {
              const bIdx = bucket[k];
              if (bIdx > aIdx) {
                resolveSegmentCollision(bodies, partPoints, partBodyIdx, partSegIdx, partRadius, aIdx, bIdx, tick);
              }
            }
          }
        }
      }
    }
  }

  // Keep the articulated chain within its overlap band after contact resolution and update tangents.
  const clampW = Number.isFinite(width), clampH = Number.isFinite(height);
  for (let pass = 0; pass < iterations; pass++) {
    for (let bi = 0; bi < bodies.length; bi++) {
      const body = bodies[bi], pts = body.points, len = pts.length;
      if (len < 2) continue;
      const minimum = body.spacing * (1.25 / 1.65), maximum = body.spacing * (1.85 / 1.65);
      const min2 = minimum * minimum, max2 = maximum * maximum;
      for (let i = 1; i < len; i++) {
        const previous = pts[i - 1], point = pts[i];
        const dx = point.x - previous.x, dy = point.y - previous.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min2 && d2 <= max2) continue;
        const distance = Math.sqrt(d2) || .001;
        const target = distance < minimum ? minimum : maximum;
        const correction = (distance - target) / distance;
        point.x -= dx * correction;
        point.y -= dy * correction;
      }
      if (clampW || clampH) {
        const margin = body.radius * 1.2;
        const maxX = Math.max(margin, width - margin), maxY = Math.max(margin, height - margin);
        for (let i = 1; i < len; i++) {
          const point = pts[i];
          if (clampW) point.x = clamp(point.x, margin, maxX);
          if (clampH) point.y = clamp(point.y, margin, maxY);
        }
      }
    }
  }
  for (let bi = 0; bi < bodies.length; bi++) {
    const body = bodies[bi], agent = body.agent, pts = body.points, len = pts.length;
    if (clampW || clampH) {
      const margin = body.radius * 1.2;
      const maxX = Math.max(margin, width - margin), maxY = Math.max(margin, height - margin);
      if (clampW) pts[0].x = clamp(pts[0].x, margin, maxX);
      if (clampH) pts[0].y = clamp(pts[0].y, margin, maxY);
    }
    const collDx = pts[0].x - body.preCollX, collDy = pts[0].y - body.preCollY;
    if (Math.abs(collDx) > 1e-4 || Math.abs(collDy) > 1e-4) {
      agent.x = pts[0].x;
      agent.y = pts[0].y;
      shiftSegmentTrail(body.trail, collDx, collDy, 0.35);
    }
    for (let i = 1; i < len; i++) {
      const prev = pts[i - 1], pt = pts[i];
      const dx = pt.x - prev.x, dy = pt.y - prev.y;
      if (dx * dx + dy * dy > 1e-6) pt.angle = Math.atan2(dy, dx);
    }
  }
  return bodies.length;
}
