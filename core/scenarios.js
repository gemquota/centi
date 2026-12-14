export const SCENARIO_SCHEMA_VERSION = 1;
const SCENARIO_KIND = "boids-scenario";
export const FUSION_ARCHITECTURES = Object.freeze({
  "1A-parallel": 0.15,
  "1B-shared-trunk": 0.5,
  "2C-hierarchical": 0.78,
  "4C-serial": 0.9,
  "7C-modular": 0.97
});

const clone = value => structuredClone(value);
const finite = value => typeof value === "number" && Number.isFinite(value);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function polygonWinding(polygon) {
  let area2 = 0;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    area2 += polygon[j][0] * polygon[i][1] - polygon[i][0] * polygon[j][1];
  }
  return area2 >= 0 ? 1 : -1;
}

export function pointInPolygon(x, y, polygon, margin = 0) {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  let inside = false;
  let minD2 = Infinity;
  const n = polygon.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [x0, y0] = polygon[j], [x1, y1] = polygon[i];
    if (((y0 > y) !== (y1 > y)) && (x < (x1 - x0) * (y - y0) / (y1 - y0 + Number.EPSILON) + x0)) inside = !inside;
    if (margin > 0) {
      const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy;
      if (len2 > 1e-8) {
        const t = clamp(((x - x0) * dx + (y - y0) * dy) / len2, 0, 1);
        const ex = x - (x0 + dx * t), ey = y - (y0 + dy * t);
        const d2 = ex * ex + ey * ey;
        if (d2 < minD2) minD2 = d2;
      }
    }
  }
  return inside && (margin <= 0 || minD2 >= margin * margin);
}

export function nearestPolygonProjection(x, y, polygon, winding = null) {
  const n = polygon.length;
  const wind = winding ?? polygonWinding(polygon);
  let inside = false;
  let bestD2 = Infinity;
  let qx = x, qy = y, nx = 0, ny = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [x0, y0] = polygon[j], [x1, y1] = polygon[i];
    if (((y0 > y) !== (y1 > y)) && (x < (x1 - x0) * (y - y0) / (y1 - y0 + Number.EPSILON) + x0)) inside = !inside;
    const dx = x1 - x0, dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    if (len2 <= 1e-8) continue;
    const t = clamp(((x - x0) * dx + (y - y0) * dy) / len2, 0, 1);
    const px = x0 + dx * t, py = y0 + dy * t;
    const ex = x - px, ey = y - py;
    const d2 = ex * ex + ey * ey;
    if (d2 < bestD2) {
      bestD2 = d2;
      qx = px; qy = py;
      const segL = Math.sqrt(len2);
      nx = (-dy / segL) * wind;
      ny = (dx / segL) * wind;
    }
  }
  if (bestD2 > 1e-6) {
    const d = Math.sqrt(bestD2);
    if (inside) {
      nx = (x - qx) / d;
      ny = (y - qy) / d;
    } else {
      const rx = (qx - x) / d, ry = (qy - y) / d;
      if (rx * nx + ry * ny > 0) { nx = rx; ny = ry; }
    }
  }
  return { inside, d2: bestD2, qx, qy, nx, ny };
}

function estimateSpawnRadius(id, segments, baseRadius, lifeStage) {
  const segs = Math.max(1, Number(segments) || 1);
  const jitter = Math.abs(Math.floor(Number(id) || 0)) % 7;
  const tJuv = 4, tMature = 12 + jitter, tVen = 22 + jitter, tElder = 30 + jitter, tAncient = 48 + jitter;
  let lenScale = 0.85;
  if (segs >= tAncient) lenScale = 5.0 + Math.min(1, (segs - tAncient) / Math.max(1, 80 - tAncient)) * 0.45;
  else if (segs >= tElder) lenScale = 3.1 + ((segs - tElder) / Math.max(1, tAncient - tElder)) * 1.9;
  else if (segs >= tVen) lenScale = 2.55 + ((segs - tVen) / Math.max(1, tElder - tVen)) * 0.55;
  else if (segs >= tMature) lenScale = 1.95 + ((segs - tMature) / Math.max(1, tVen - tMature)) * 0.6;
  else if (segs > 1) lenScale = 0.85 + ((segs - 1) / Math.max(1, tMature - 1)) * 1.1;
  else if (lifeStage === "infant") lenScale = 0.52;
  const stageFloor = lifeStage === "ancient" ? 5.0
    : lifeStage === "elder" ? 3.1
    : lifeStage === "venerable" ? 2.55
    : (lifeStage === "mature" || lifeStage === "adult") ? 1.95
    : lifeStage === "juvenile" ? 0.9
    : lifeStage === "infant" ? 0.48
    : 0.35;
  if (segs < tJuv && lifeStage === "infant") lenScale = Math.min(lenScale, 0.72);
  return Math.max(2, (baseRadius || 3) * Math.max(lenScale, stageFloor) * 1.65);
}

export function seededRandom(seed = 1) {
  let state = (Number(seed) >>> 0) || 1;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function makeCentipede(id, x, y, architecture, overrides = {}) {
  return {
    id, kind: "centipede", x, y, vx: 0, vy: 0,
    age: 1800, energy: 1.8, health: 1, dead: false,
    segments: 6, segmentAges: Array(6).fill(1200),
    juvenileScale: 1, massScale: 1, mass: 1, baseMass: 1, radius: 2,
    traits: {
      maturity: 1, fusionAffinity: 1, coordination: 1,
      fusionArchitecture: architecture, size: 1, speed: 0.5,
      metabolism: 0.5, fertility: 0.5
    },
    genome: "",
    neural: { nodes: [], connections: [] },
    reproductiveState: null, matePartner: null, fusionId: null,
    ...overrides
  };
}

function makeFusionScenario(topologies, { seed = 7301, name, description } = {}) {
  const random = seededRandom(seed);
  const single = topologies.length === 1;
  const width = single ? 1440 : 2400;
  const height = single ? 960 : 1800;
  const centipedes = [];
  const perTopology = 120; // 10x original 12-per-topology count
  const clusterSize = 4;
  const clusterCount = perTopology / clusterSize; // 30 clusters per topology
  let id = 1;
  for (let topologyIndex = 0; topologyIndex < topologies.length; topologyIndex++) {
    const topology = topologies[topologyIndex];
    const architecture = FUSION_ARCHITECTURES[topology];
    const formations = {
      "1A-parallel": [[-5,0],[5,0],[-5,18],[5,18]],
      "1B-shared-trunk": [[-5,0],[5,0],[-5,18],[5,18]],
      "2C-hierarchical": [[0,0],[6,0],[0,12],[-6,0]],
      "4C-serial": [[-9,0],[-3,0],[3,0],[9,0]],
      "7C-modular": [[0,0],[6,0],[12,0],[6,10.4]]
    }[topology];
    const gridCols = single ? 6 : 10;
    const gridRows = Math.ceil(clusterCount / gridCols);
    const bandHeight = single ? height : height / topologies.length;
    const bandTop = single ? 0 : topologyIndex * bandHeight;
    const marginX = 90;
    const marginY = single ? 85 : 58;
    const stepX = (width - marginX * 2) / Math.max(1, gridCols - 1);
    const stepY = (bandHeight - marginY * 2) / Math.max(1, gridRows - 1);
    for (let cluster = 0; cluster < clusterCount; cluster++) {
      const col = cluster % gridCols;
      const row = Math.floor(cluster / gridCols);
      const centerX = marginX + col * stepX;
      const centerY = bandTop + marginY + row * stepY;
      for (let member = 0; member < clusterSize; member++) {
        const [offsetX, offsetY] = formations[member];
        const jitter = (random() - 0.5) * 0.25;
        centipedes.push(makeCentipede(
          id++,
          clamp(centerX + offsetX + jitter, 16, width - 16),
          clamp(centerY + offsetY - jitter, 16, height - 16),
          architecture,
          { vx: 1, vy: 0 }
        ));
      }
    }
  }
  const slug = single ? topologies[0] : "all-architectures";
  return {
    kind: SCENARIO_KIND,
    schemaVersion: SCENARIO_SCHEMA_VERSION,
    id: `fusion-${slug}`,
    name: name || (single ? `${topologies[0]} fusion arena (10×)` : "All five fusion architectures (10×)"),
    description: description || "Expanded deterministic fusion stress-test arena with 10× population density.",
    tags: ["fusion", "stress-test", "deterministic", "expanded"],
    seed,
    createdAt: null,
    simulation: {
      tickRate: 20, timeScale: 1, startPaused: false, maxTicks: 24000,
      enabledSystems: {
        fusion: true, reproduction: false, combat: false, plants: false,
        spores: false, climate: false, weather: false, predation: false
      },
      enabledFusionTopologies: [...topologies],
      fusionOptions: { contactTicks: 12, minContactTicks: 6, contactDistance: 20 }
    },
    world: {
      width, height, wrap: false,
      terrain: { mode: "uniform", elevation: 0.5, moisture: 0.5, temperature: 0.5 },
      landmasses: [{ id: "mainland", type: "polygon", points: [[0,0],[width,0],[width,height],[0,height]] }],
      tides: { enabled: false, meanLevel: 0, amplitude: 0, period: 2400, phase: 0 }
    },
    population: { centipedes, plants: [], entities: [] },
    observation: {
      camera: { x: width / 2, y: height / 2, zoom: single ? 0.85 : 0.6 },
      selectedEntityIds: [],
      telemetry: ["fps", "population", "fusionEvents", "activeFusions", "fusionFailures"],
      stopAfterFusionEvents: single ? 80 : 240
    }
  };
}

function buildOrganicPolygon(cx, cy, rx, ry, seed, phase, points = 44) {
  const out = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const r = 1 + 0.14 * Math.sin(a * 3 + phase) + 0.08 * Math.sin(a * 5 - phase * 0.7) + 0.04 * Math.sin(a * 9 + seed * 0.017);
    out.push([
      Math.round((cx + Math.cos(a) * rx * r) * 10) / 10,
      Math.round((cy + Math.sin(a) * ry * r) * 10) / 10
    ]);
  }
  return out;
}

export function createColossalDemoScenario(seed = 7309) {
  const random = seededRandom(seed);
  const width = 7200;
  const height = 4800;
  const islandSpecs = [
    { id: "sovereign-heartland", cx: 3600, cy: 2400, rx: 1920, ry: 1280, phase: 0.4 },
    { id: "northern-spire-isle", cx: 1480, cy: 920, rx: 720, ry: 490, phase: 1.7 },
    { id: "eastern-dawn-atoll", cx: 5980, cy: 1080, rx: 700, ry: 510, phase: 2.8 },
    { id: "western-abyssal-crescent", cx: 1060, cy: 3260, rx: 680, ry: 640, phase: 4.1 },
    { id: "southern-ember-archipelago", cx: 3560, cy: 4160, rx: 1060, ry: 450, phase: 5.0 },
    { id: "southeastern-mist-isle", cx: 6080, cy: 3720, rx: 760, ry: 540, phase: 3.4 }
  ];
  const landmasses = islandSpecs.map((spec, idx) => ({
    id: spec.id,
    type: "polygon",
    points: buildOrganicPolygon(spec.cx, spec.cy, spec.rx, spec.ry, seed + idx * 31, spec.phase, idx === 0 ? 64 : 40)
  }));

  const hmW = 48, hmH = 32, hmData = new Array(hmW * hmH);
  for (let y = 0; y < hmH; y++) {
    for (let x = 0; x < hmW; x++) {
      const wx = ((x + 0.5) / hmW) * width;
      const wy = ((y + 0.5) / hmH) * height;
      let best = -1;
      for (const spec of islandSpecs) {
        const d = 1 - Math.hypot((wx - spec.cx) / spec.rx, (wy - spec.cy) / spec.ry);
        if (d > best) best = d;
      }
      const ridge = 0.06 * Math.sin(x * 0.45 + seed * 0.01) * Math.cos(y * 0.52);
      hmData[y * hmW + x] = Math.round(clamp(best > 0 ? 0.34 + best * 0.52 + ridge : Math.max(0.04, 0.24 + best * 0.2), 0.02, 0.98) * 1000) / 1000;
    }
  }

  const river = Array.from({ length: 36 }, (_, i) => {
    const t = i / 35;
    const x = 1960 + t * 3280;
    const y = 2380 + Math.sin(t * Math.PI * 2.4 + 0.4) * 340 + Math.cos(t * Math.PI * 5.2) * 95;
    return [Math.round(x), Math.round(y)];
  });
  const lakes = [
    { x: 2940, y: 2120, rx: 210, ry: 135 },
    { x: 4380, y: 2660, rx: 180, ry: 120 }
  ];

  // Six distinct centipede species spanning juvenile, mature, venerable, elder, and ancient life stages
  const speciesProfiles = [
    {
      speciesName: "Azure Tide-Skimmer",
      islandIndex: 2,
      count: 72,
      branch: 1,
      hue: 186,
      architecture: FUSION_ARCHITECTURES["1A-parallel"],
      traits: { speed: 1.48, perception: 1.25, metabolism: 0.92, fertility: 1.28, size: 0.92, attack: 0.65, damage: 0.45, defense: 0.95, carnivory: 0.05, aggression: 0.25, tracking: 1.1, frugivory: 1.45, toxinResistance: 0.65, fusionAffinity: 1.15, coordination: 1.25, maneuverability: 1.4 }
    },
    {
      speciesName: "Emerald Canopy-Stalker",
      islandIndex: 0,
      count: 76,
      branch: 4,
      hue: 142,
      architecture: FUSION_ARCHITECTURES["2C-hierarchical"],
      traits: { speed: 1.32, perception: 1.62, visionRange: 1.55, metabolism: 1.05, fertility: 0.95, size: 1.18, attack: 1.55, damage: 1.22, defense: 1.05, carnivory: 0.58, aggression: 0.78, tracking: 1.55, frugivory: 0.35, toxinResistance: 0.75, fusionAffinity: 1.1, coordination: 1.15, maneuverability: 1.25 }
    },
    {
      speciesName: "Crimson Bastion-Crawler",
      islandIndex: 4,
      count: 70,
      branch: 0,
      hue: 10,
      architecture: FUSION_ARCHITECTURES["4C-serial"],
      traits: { speed: 0.92, perception: 1.05, metabolism: 0.85, fertility: 1.05, size: 1.42, attack: 1.25, damage: 1.08, defense: 1.78, carnivory: 0.26, aggression: 0.62, tracking: 1.05, frugivory: 0.75, toxinResistance: 0.95, fusionAffinity: 1.22, coordination: 1.18, maneuverability: 0.88 }
    },
    {
      speciesName: "Violet Spore-Strider",
      islandIndex: 3,
      count: 68,
      branch: 3,
      hue: 282,
      architecture: FUSION_ARCHITECTURES["7C-modular"],
      traits: { speed: 1.18, perception: 1.32, metabolism: 0.82, fertility: 1.18, size: 1.04, attack: 0.85, damage: 0.68, defense: 1.18, carnivory: 0.12, aggression: 0.35, tracking: 1.15, frugivory: 1.12, toxinResistance: 1.72, fusionAffinity: 1.28, coordination: 1.32, maneuverability: 1.35 }
    },
    {
      speciesName: "Solar Nectar-Weaver",
      islandIndex: 0,
      count: 72,
      branch: 2,
      hue: 44,
      architecture: FUSION_ARCHITECTURES["1B-shared-trunk"],
      traits: { speed: 1.26, perception: 1.28, metabolism: 0.94, fertility: 1.48, size: 0.98, attack: 0.75, damage: 0.55, defense: 1.12, carnivory: 0.08, aggression: 0.32, tracking: 1.12, frugivory: 1.65, toxinResistance: 0.88, fusionAffinity: 1.2, coordination: 1.35, maneuverability: 1.28 }
    },
    {
      speciesName: "Abyssal Crystal-Leviathan",
      islandIndex: 1,
      count: 62,
      branch: 5,
      hue: 214,
      architecture: FUSION_ARCHITECTURES["4C-serial"],
      traits: { speed: 1.06, perception: 1.45, visionRange: 1.4, metabolism: 0.78, fertility: 0.82, size: 1.56, attack: 1.68, damage: 1.38, defense: 1.65, carnivory: 0.64, aggression: 0.82, tracking: 1.48, frugivory: 0.42, toxinResistance: 1.25, fusionAffinity: 1.12, coordination: 1.1, maneuverability: 0.95 }
    }
  ];

  const centipedes = [];
  const spawnHash = new Map();
  const spawnCell = 160;
  const hasNearbySpawn = (cx, cy, rNeed) => {
    const gx0 = Math.floor((cx - rNeed) / spawnCell), gx1 = Math.floor((cx + rNeed) / spawnCell);
    const gy0 = Math.floor((cy - rNeed) / spawnCell), gy1 = Math.floor((cy + rNeed) / spawnCell);
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const bucket = spawnHash.get(gx * 65536 + gy);
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const other = bucket[k];
          const minD = rNeed + other.r;
          const dx = cx - other.x, dy = cy - other.y;
          if (dx * dx + dy * dy < minD * minD) return true;
        }
      }
    }
    return false;
  };
  let nextId = 1;
  for (let sIdx = 0; sIdx < speciesProfiles.length; sIdx++) {
    const sp = speciesProfiles[sIdx];
    const home = islandSpecs[sp.islandIndex];
    const alt = islandSpecs[(sIdx + 5) % islandSpecs.length];
    for (let i = 0; i < sp.count; i++) {
      const tierRoll = i / sp.count;
      let age, segments, juvenileScale, lifeStage, ascensionTier;
      const jitter = Math.abs(nextId) % 7;
      const tMature = 12 + jitter;    // 12..18
      const tVen = 22 + jitter;       // 22..28
      const tElder = 30 + jitter;     // 30..36
      const tAncient = 48 + jitter;   // 48..54
      if (tierRoll < 0.28) {
        // Juvenile cohort (4-18 segments, below personal mature threshold)
        age = Math.floor(280 + random() * 540);
        segments = Math.max(4, 4 + Math.floor(random() * Math.max(1, tMature - 4)));
        juvenileScale = 0.65 + (segments / tMature) * 0.35;
        lifeStage = "juvenile";
        ascensionTier = 0;
      } else if (tierRoll < 0.58) {
        // Mature cohort (12-27 segments)
        age = Math.floor(1100 + random() * 1400);
        segments = tMature + Math.floor(random() * Math.max(1, tVen - tMature));
        juvenileScale = 1;
        lifeStage = "mature";
        ascensionTier = 1;
      } else if (tierRoll < 0.78) {
        // Venerable cohort (22-35 segments)
        age = Math.floor(2700 + random() * 1350);
        segments = tVen + Math.floor(random() * Math.max(1, tElder - tVen));
        juvenileScale = 1;
        lifeStage = "venerable";
        ascensionTier = 1.5;
      } else if (tierRoll < 0.92) {
        // Ascended Elder Centipedes (30-54 segments)
        age = Math.floor(5200 + random() * 4600);
        segments = tElder + Math.floor(random() * Math.max(1, tAncient - tElder));
        juvenileScale = 1;
        lifeStage = "elder";
        ascensionTier = 2;
      } else {
        // Legendary Ancient Centipedes (48-80 segments)
        age = Math.floor(13500 + random() * 12000);
        segments = tAncient + Math.floor(random() * Math.max(1, 81 - tAncient));
        juvenileScale = 1;
        lifeStage = "ancient";
        ascensionTier = 3;
      }
      // Guarantee prominent Elders & Ancients from every species roam right across the central heartland view
      const hostIdx = (lifeStage === "ancient" && i % 2 === 0) || (lifeStage === "elder" && i % 3 === 0)
        ? 0
        : (i % 3 === 0 ? 0 : (i % 7 === 0 ? (sIdx + 5) % islandSpecs.length : sp.islandIndex));
      const host = islandSpecs[hostIdx];
      const hostPoly = landmasses[hostIdx].points;
      const approxR = estimateSpawnRadius(nextId, segments, 2.1 + sp.traits.size * 1.4, lifeStage) + 12;
      let x = host.cx, y = host.cy;
      for (let attempt = 0; attempt < 28; attempt++) {
        const ang = random() * Math.PI * 2;
        const rad = (lifeStage === "ancient" && hostIdx === 0 && attempt < 12) ? (0.14 + random() * 0.44) : Math.sqrt(random()) * 0.76;
        const cx = clamp(host.cx + Math.cos(ang) * host.rx * rad, 40, width - 40);
        const cy = clamp(host.cy + Math.sin(ang) * host.ry * rad, 40, height - 40);
        if (!pointInPolygon(cx, cy, hostPoly, Math.min(approxR, 42))) continue;
        const clearance = attempt < 18 ? approxR : approxR * 0.6;
        if (!hasNearbySpawn(cx, cy, clearance) || attempt === 27) {
          x = cx; y = cy; break;
        }
      }
      const gx = Math.floor(x / spawnCell), gy = Math.floor(y / spawnCell);
      const gk = gx * 65536 + gy;
      if (!spawnHash.has(gk)) spawnHash.set(gk, []);
      spawnHash.get(gk).push({ x, y, r: approxR });
      const heading = random() * Math.PI * 2;
      const segmentAges = Array.from({ length: segments }, (_, seg) => Math.max(0, age - seg * 85));
      const hue = ((sp.hue + (random() - 0.5) * 18) % 360 + 360) % 360;
      const jitterTrait = (v, spread = 0.14) => Math.max(0.05, Math.round((v + (random() - 0.5) * spread) * 1000) / 1000);
      const traits = {
        maturity: 1,
        fusionArchitecture: sp.architecture,
        hue: Math.round(hue * 10) / 10,
        speed: jitterTrait(sp.traits.speed),
        perception: jitterTrait(sp.traits.perception),
        visionRange: jitterTrait(sp.traits.visionRange ?? 1.15),
        metabolism: jitterTrait(sp.traits.metabolism, 0.1),
        fertility: jitterTrait(sp.traits.fertility),
        size: jitterTrait(sp.traits.size, 0.12),
        attack: jitterTrait(sp.traits.attack),
        damage: jitterTrait(sp.traits.damage),
        defense: jitterTrait(sp.traits.defense),
        carnivory: clamp(jitterTrait(sp.traits.carnivory, 0.08), 0, 1),
        aggression: clamp(jitterTrait(sp.traits.aggression, 0.12), 0, 1),
        tracking: jitterTrait(sp.traits.tracking),
        frugivory: jitterTrait(sp.traits.frugivory),
        toxinResistance: jitterTrait(sp.traits.toxinResistance),
        fusionAffinity: jitterTrait(sp.traits.fusionAffinity),
        coordination: jitterTrait(sp.traits.coordination),
        maneuverability: jitterTrait(sp.traits.maneuverability)
      };
      const radius = clamp(2.1 + traits.size * 1.4, 2, 5.2);
      const baseMass = Math.round((0.8 + traits.size * 0.9) * 1000) / 1000;
      centipedes.push(makeCentipede(nextId++, x, y, sp.architecture, {
        vx: Math.cos(heading) * 0.75,
        vy: Math.sin(heading) * 0.75,
        sex: i % 2 === 0 ? "female" : "male",
        speciesName: sp.speciesName,
        speciesGroup: sIdx + 1,
        age,
        energy: lifeStage === "juvenile" ? 1.15 : lifeStage === "mature" ? 1.5 : lifeStage === "venerable" ? 1.72 : lifeStage === "elder" ? 1.95 : 2.35,
        health: 1,
        segments,
        segmentAges,
        juvenileScale,
        lifeStage,
        ascensionTier,
        radius,
        baseMass,
        mass: baseMass,
        morphology: {
          branch: sp.branch,
          form: Math.floor(random() * 6),
          variant: Math.floor(random() * 6),
          apex: Math.floor(random() * 6)
        },
        traits
      }));
    }
  }

  // Lush multi-guild bioluminescent flora (trees, bushes, freshwater/saltwater semi-aquatics, ferns, mushrooms & fungi)
  const guilds = ["lantern-canopy", "star-cypress", "nectarbulb", "thornbriar", "venomfern", "tide-reed", "salt-mangrove", "sporecap-fungus", "shelf-mycelium"];
  const plants = [];
  let plantId = 1;
  for (let iIdx = 0; iIdx < islandSpecs.length; iIdx++) {
    const isl = islandSpecs[iIdx];
    const count = iIdx === 0 ? 130 : 38;
    for (let k = 0; k < count; k++) {
      const ang = random() * Math.PI * 2;
      const radial = Math.sqrt(random()) * 0.9;
      const px = clamp(isl.cx + Math.cos(ang) * isl.rx * radial, 30, width - 30);
      const py = clamp(isl.cy + Math.sin(ang) * isl.ry * radial, 30, height - 30);
      const nearLake = iIdx === 0 && lakes.some(lk => Math.hypot((px - lk.x) / lk.rx, (py - lk.y) / lk.ry) < 1.35);
      const nearRiver = iIdx === 0 && river.some((rp, ri) => ri % 2 === 0 && Math.hypot(px - rp[0], py - rp[1]) < 130);
      let guild;
      if (nearLake || nearRiver) guild = k % 3 === 0 ? "sporecap-fungus" : "tide-reed";
      else if (radial > 0.72) guild = "salt-mangrove";
      else if (radial < 0.25 && (k % 5 === 0)) guild = "star-cypress";
      else guild = guilds[(iIdx + k) % guilds.length];
      plants.push({
        id: plantId++,
        x: Math.round(px * 10) / 10,
        y: Math.round(py * 10) / 10,
        guild,
        age: Math.floor(220 + random() * 650),
        energy: 0.88 + random() * 0.25,
        health: 1,
        branches: (guild === "lantern-canopy" || guild === "star-cypress") ? 6 : 4
      });
    }
  }

  return {
    kind: SCENARIO_KIND,
    schemaVersion: SCENARIO_SCHEMA_VERSION,
    id: "colossal-demo-world",
    name: "Colossal Demo World (6 Species · Elders & Ancients)",
    description: "Colossal 7200×4800 archipelago ecosystem with six distinct centipede species across egg, infant, juvenile, mature, venerable, elder, and ancient stages, immortal lifespans unless killed, and multi-guild bioluminescent flora.",
    tags: ["demo", "colossal", "multi-species", "immortal", "elders", "ancients"],
    seed,
    createdAt: null,
    simulation: {
      tickRate: 20, timeScale: 1, startPaused: false, maxTicks: 1000000,
      enabledSystems: {
        fusion: true, reproduction: true, combat: true, plants: true,
        spores: true, climate: true, weather: true, predation: true,
        needs: true, vision: true, behaviour: true
      },
      enabledFusionTopologies: Object.keys(FUSION_ARCHITECTURES),
      fusionOptions: { contactTicks: 12, minContactTicks: 6, contactDistance: 20 }
    },
    world: {
      width, height, wrap: false,
      terrain: { mode: "archipelago", elevation: 0.5, moisture: 0.58, temperature: 0.54, heightmap: { width: hmW, height: hmH, data: hmData } },
      landmasses,
      river,
      lakes,
      tides: { enabled: false, meanLevel: 0, amplitude: 0, period: 2400, phase: 0 }
    },
    population: { centipedes, plants, entities: [] },
    observation: {
      camera: { x: width / 2, y: height / 2, zoom: 0.55 },
      selectedEntityIds: [],
      telemetry: ["fps", "population", "species", "elders", "ancients", "fusionEvents"],
      stopAfterFusionEvents: 999999
    }
  };
}

export function createFusionScenarioSuite(seed = 7301) {
  const topologies = Object.keys(FUSION_ARCHITECTURES);
  return [
    ...topologies.map((topology, index) => makeFusionScenario([topology], { seed: seed + index })),
    makeFusionScenario(topologies, { seed: seed + 5 })
  ];
}

function makeCagePolygon(kind, width, height, pad = 28) {
  const cx = width / 2, cy = height / 2;
  const rx = width / 2 - pad, ry = height / 2 - pad;
  if (kind === "circle") {
    const rad = Math.min(rx, ry);
    return Array.from({ length: 48 }, (_, i) => {
      const a = (i / 48) * Math.PI * 2;
      return [Math.round((cx + Math.cos(a) * rad) * 10) / 10, Math.round((cy + Math.sin(a) * rad) * 10) / 10];
    });
  }
  if (kind === "hexagon") {
    const rad = Math.min(rx, ry);
    return Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      return [Math.round((cx + Math.cos(a) * rad) * 10) / 10, Math.round((cy + Math.sin(a) * rad) * 10) / 10];
    });
  }
  if (kind === "figure8") {
    return Array.from({ length: 64 }, (_, i) => {
      const a = (i / 64) * Math.PI * 2;
      const waist = 0.34 + 0.66 * Math.pow(Math.sin(2 * a), 2);
      const x = cx + Math.cos(a) * rx;
      const y = cy + Math.sin(a) * ry * waist;
      return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    });
  }
  return [[pad, pad], [width - pad, pad], [width - pad, height - pad], [pad, height - pad]];
}

function buildCagePlants(polygon, width, height, count, random) {
  const guilds = ["lantern-canopy", "star-cypress", "nectarbulb", "thornbriar", "venomfern", "tide-reed", "salt-mangrove", "sporecap-fungus", "shelf-mycelium"];
  const plants = [];
  for (let i = 0; i < count; i++) {
    let px = width * 0.5, py = height * 0.5;
    for (let attempt = 0; attempt < 40; attempt++) {
      const cx = width * (0.14 + random() * 0.72);
      const cy = height * (0.14 + random() * 0.72);
      if (pointInPolygon(cx, cy, polygon, 24)) {
        px = cx; py = cy; break;
      }
    }
    const guild = guilds[i % guilds.length];
    plants.push({
      id: i + 1,
      x: Math.round(px * 10) / 10,
      y: Math.round(py * 10) / 10,
      guild,
      age: Math.floor(240 + random() * 480),
      energy: 0.92 + random() * 0.22,
      health: 1,
      branches: (guild === "lantern-canopy" || guild === "star-cypress") ? 5 : 4
    });
  }
  return plants;
}

const CAGE_SPECIES = [
  { name: "Azure Tide-Skimmer", branch: 1, hue: 186, arch: "1A-parallel", traits: { speed: 1.38, perception: 1.25, metabolism: 0.9, fertility: 1.2, size: 0.94, attack: 0.78, damage: 0.55, defense: 1.0, carnivory: 0.08, aggression: 0.34, frugivory: 1.4, toxinResistance: 0.7 } },
  { name: "Emerald Canopy-Stalker", branch: 4, hue: 142, arch: "2C-hierarchical", traits: { speed: 1.26, perception: 1.55, metabolism: 1.0, fertility: 0.95, size: 1.12, attack: 1.48, damage: 1.15, defense: 1.05, carnivory: 0.54, aggression: 0.76, frugivory: 0.4, toxinResistance: 0.75 } },
  { name: "Crimson Bastion-Crawler", branch: 0, hue: 10, arch: "4C-serial", traits: { speed: 0.94, perception: 1.05, metabolism: 0.85, fertility: 1.05, size: 1.3, attack: 1.22, damage: 1.02, defense: 1.65, carnivory: 0.25, aggression: 0.62, frugivory: 0.78, toxinResistance: 0.95 } },
  { name: "Violet Spore-Strider", branch: 3, hue: 282, arch: "7C-modular", traits: { speed: 1.16, perception: 1.3, metabolism: 0.84, fertility: 1.15, size: 1.02, attack: 0.88, damage: 0.68, defense: 1.18, carnivory: 0.14, aggression: 0.38, frugivory: 1.12, toxinResistance: 1.65 } },
  { name: "Solar Nectar-Weaver", branch: 2, hue: 44, arch: "1B-shared-trunk", traits: { speed: 1.22, perception: 1.25, metabolism: 0.92, fertility: 1.4, size: 0.98, attack: 0.76, damage: 0.58, defense: 1.1, carnivory: 0.1, aggression: 0.34, frugivory: 1.55, toxinResistance: 0.88 } },
  { name: "Abyssal Crystal-Leviathan", branch: 5, hue: 214, arch: "4C-serial", traits: { speed: 1.04, perception: 1.42, metabolism: 0.8, fertility: 0.85, size: 1.38, attack: 1.58, damage: 1.28, defense: 1.58, carnivory: 0.6, aggression: 0.8, frugivory: 0.45, toxinResistance: 1.2 } }
];

function makeCageCentipede(id, x, y, sp, stage, random) {
  const resolvedStage = stage === "adult" ? "mature" : stage;
  const jitter = Math.abs(id) % 7;
  const tMature = 12 + jitter, tVen = 22 + jitter, tElder = 30 + jitter, tAncient = 48 + jitter;
  let age, segments, juvenileScale, ascensionTier;
  if (resolvedStage === "juvenile") {
    age = Math.floor(280 + random() * 540);
    segments = Math.max(4, Math.min(tMature - 1, 6 + Math.floor(random() * Math.max(2, tMature - 6))));
    juvenileScale = 0.65 + (segments / tMature) * 0.35;
    ascensionTier = 0;
  } else if (resolvedStage === "mature") {
    age = Math.floor(1100 + random() * 1300);
    segments = tMature + Math.floor(random() * Math.max(1, tVen - tMature));
    juvenileScale = 1;
    ascensionTier = 1;
  } else if (resolvedStage === "venerable") {
    age = Math.floor(2700 + random() * 1300);
    segments = tVen + Math.floor(random() * Math.max(1, tElder - tVen));
    juvenileScale = 1;
    ascensionTier = 1.5;
  } else {
    age = Math.floor(5200 + random() * 4200);
    segments = tElder + Math.floor(random() * Math.max(1, tAncient - tElder));
    juvenileScale = 1;
    ascensionTier = 2;
  }
  const heading = random() * Math.PI * 2;
  const arch = FUSION_ARCHITECTURES[sp.arch];
  const jitterTrait = (v, spread = 0.12) => Math.max(0.05, Math.round((v + (random() - 0.5) * spread) * 1000) / 1000);
  const hue = ((sp.hue + (random() - 0.5) * 16) % 360 + 360) % 360;
  const traits = {
    maturity: 1,
    fusionArchitecture: arch,
    hue: Math.round(hue * 10) / 10,
    speed: jitterTrait(sp.traits.speed),
    perception: jitterTrait(sp.traits.perception),
    visionRange: 1.25,
    metabolism: jitterTrait(sp.traits.metabolism, 0.08),
    fertility: jitterTrait(sp.traits.fertility),
    size: jitterTrait(sp.traits.size, 0.1),
    attack: jitterTrait(sp.traits.attack),
    damage: jitterTrait(sp.traits.damage),
    defense: jitterTrait(sp.traits.defense),
    carnivory: clamp(jitterTrait(sp.traits.carnivory, 0.06), 0, 1),
    aggression: clamp(jitterTrait(sp.traits.aggression, 0.1), 0, 1),
    tracking: 1.2,
    frugivory: jitterTrait(sp.traits.frugivory),
    toxinResistance: jitterTrait(sp.traits.toxinResistance),
    fusionAffinity: 1.35,
    coordination: 1.25,
    maneuverability: 1.28
  };
  const radius = clamp(2.0 + traits.size * 1.25, 2, 4.6);
  const baseMass = Math.round((0.8 + traits.size * 0.85) * 1000) / 1000;
  return makeCentipede(id, Math.round(x * 10) / 10, Math.round(y * 10) / 10, arch, {
    vx: Math.cos(heading) * 0.85,
    vy: Math.sin(heading) * 0.85,
    sex: id % 2 === 0 ? "female" : "male",
    speciesName: sp.name,
    speciesGroup: CAGE_SPECIES.indexOf(sp) + 1,
    age,
    energy: resolvedStage === "elder" ? 1.85 : resolvedStage === "venerable" ? 1.7 : resolvedStage === "mature" ? 1.5 : 1.2,
    health: 1,
    segments,
    segmentAges: Array.from({ length: segments }, (_, seg) => Math.max(0, age - seg * 85)),
    juvenileScale,
    lifeStage: resolvedStage,
    ascensionTier,
    radius,
    baseMass,
    mass: baseMass,
    morphology: {
      branch: sp.branch,
      form: Math.floor(random() * 6),
      variant: Math.floor(random() * 6),
      apex: Math.floor(random() * 6)
    },
    traits
  });
}

export function createTinyElderCageScenario(seed = 7311) {
  const random = seededRandom(seed);
  const width = 1024, height = 768;
  const polygon = makeCagePolygon("box", width, height, 26);
  const centipedes = [];
  for (let i = 0; i < 16; i++) {
    const col = i % 4, row = Math.floor(i / 4);
    const stagger = (row % 2 === 1 ? 14 : -14);
    const x = clamp(152 + col * ((width - 304) / 3) + stagger + (random() - 0.5) * 20, 72, width - 72);
    const y = clamp(122 + row * ((height - 244) / 3) + (random() - 0.5) * 18, 72, height - 72);
    const sp = CAGE_SPECIES[i % CAGE_SPECIES.length];
    centipedes.push(makeCageCentipede(i + 1, x, y, sp, "elder", random));
  }
  const plants = buildCagePlants(polygon, width, height, 14, random);
  return {
    kind: SCENARIO_KIND,
    schemaVersion: SCENARIO_SCHEMA_VERSION,
    id: "tiny-elder-cage",
    name: "Tiny Elder Cage (16 Elders)",
    description: "Compact 1024×768 enclosed cage housing 16 Elder centipedes across all six morphologies with luminous flora.",
    tags: ["cage", "figure", "tiny", "elders"],
    seed,
    createdAt: null,
    simulation: {
      tickRate: 20, timeScale: 1, startPaused: false, maxTicks: 1000000,
      enabledSystems: {
        fusion: true, reproduction: true, combat: true, plants: true,
        spores: true, climate: true, weather: false, predation: true,
        needs: true, vision: true, behaviour: true
      },
      enabledFusionTopologies: Object.keys(FUSION_ARCHITECTURES),
      fusionOptions: { contactTicks: 12, minContactTicks: 6, contactDistance: 20 }
    },
    world: {
      width, height, wrap: false, cageWalls: true,
      terrain: { mode: "uniform", elevation: 0.52, moisture: 0.56, temperature: 0.54 },
      landmasses: [{ id: "tiny-cage", type: "polygon", points: polygon }],
      tides: { enabled: false, meanLevel: 0, amplitude: 0, period: 2400, phase: 0 }
    },
    population: { centipedes, plants, entities: [] },
    observation: {
      camera: { x: width / 2, y: height / 2, zoom: 1 },
      selectedEntityIds: [],
      telemetry: ["fps", "population", "elders", "fusionEvents"],
      stopAfterFusionEvents: 999999
    }
  };
}

function makeCompactFusionCage(topologies, { seed = 7321 } = {}) {
  const random = seededRandom(seed);
  const single = topologies.length === 1;
  const width = single ? 520 : 760;
  const height = single ? 380 : 540;
  const polygon = makeCagePolygon("box", width, height, 18);
  const centipedes = [];
  let id = 1;
  for (let tIdx = 0; tIdx < topologies.length; tIdx++) {
    const topology = topologies[tIdx];
    const architecture = FUSION_ARCHITECTURES[topology];
    const formations = {
      "1A-parallel": [[-5, 0], [5, 0], [-5, 18], [5, 18]],
      "1B-shared-trunk": [[-5, 0], [5, 0], [-5, 18], [5, 18]],
      "2C-hierarchical": [[0, 0], [6, 0], [0, 12], [-6, 0]],
      "4C-serial": [[-9, 0], [-3, 0], [3, 0], [9, 0]],
      "7C-modular": [[0, 0], [6, 0], [12, 0], [6, 10.4]]
    }[topology];
    const clusters = 3;
    const bandY = single ? height * 0.5 : (height / (topologies.length + 1)) * (tIdx + 1);
    for (let c = 0; c < clusters; c++) {
      const cx = width * (0.24 + 0.52 * (c / Math.max(1, clusters - 1)));
      for (let m = 0; m < 4; m++) {
        const [ox, oy] = formations[m];
        centipedes.push(makeCentipede(
          id++,
          clamp(cx + ox + (random() - 0.5) * 0.25, 28, width - 28),
          clamp(bandY + oy - (random() - 0.5) * 0.25, 28, height - 28),
          architecture,
          { vx: 1, vy: 0 }
        ));
      }
    }
  }
  const slug = single ? topologies[0] : "all-architectures";
  return {
    kind: SCENARIO_KIND,
    schemaVersion: SCENARIO_SCHEMA_VERSION,
    id: `compact-cage-${slug}`,
    name: single ? `${topologies[0]} compact cage` : "All five fusion compact cage",
    description: "Compact deterministic fusion observation cage.",
    tags: ["cage", "figure", "compact", "fusion"],
    seed,
    createdAt: null,
    simulation: {
      tickRate: 20, timeScale: 1, startPaused: false, maxTicks: 24000,
      enabledSystems: {
        fusion: true, reproduction: false, combat: false, plants: false,
        spores: false, climate: false, weather: false, predation: false
      },
      enabledFusionTopologies: [...topologies],
      fusionOptions: { contactTicks: 12, minContactTicks: 6, contactDistance: 20 }
    },
    world: {
      width, height, wrap: false, cageWalls: true,
      terrain: { mode: "uniform", elevation: 0.5, moisture: 0.5, temperature: 0.5 },
      landmasses: [{ id: "compact-cage", type: "polygon", points: polygon }],
      tides: { enabled: false, meanLevel: 0, amplitude: 0, period: 2400, phase: 0 }
    },
    population: { centipedes, plants: [], entities: [] },
    observation: {
      camera: { x: width / 2, y: height / 2, zoom: 1.2 },
      selectedEntityIds: [],
      telemetry: ["fps", "population", "fusionEvents", "activeFusions"],
      stopAfterFusionEvents: single ? 16 : 60
    }
  };
}

export function createFigureCageScenarios(seed = 7311) {
  const specs = [
    {
      id: "figure-8-cage",
      name: "Figure-8 Waist Cage",
      shape: "figure8",
      width: 1280,
      height: 760,
      count: 28,
      plants: 16,
      stages: ["elder", "venerable", "mature", "juvenile"],
      description: "Twin-lobed figure-8 enclosure with a pinched central corridor forcing dense encounters and segment waves."
    },
    {
      id: "circle-ring-cage",
      name: "Circle Ring Cage",
      shape: "circle",
      width: 960,
      height: 960,
      count: 20,
      plants: 14,
      stages: ["elder", "venerable", "mature"],
      description: "Smooth circular containment cage where centipedes bank continuously along a curved rim."
    },
    {
      id: "hexagon-arena-cage",
      name: "Hexagon Arena Cage",
      shape: "hexagon",
      width: 1040,
      height: 900,
      count: 24,
      plants: 14,
      stages: ["elder", "venerable", "mature", "juvenile"],
      description: "Six-sided polygon cage housing all six centipede species and luminous flora."
    }
  ];

  const figureCages = specs.map((spec, idx) => {
    const random = seededRandom(seed + idx * 17 + 1);
    const polygon = makeCagePolygon(spec.shape, spec.width, spec.height, 30);
    const centipedes = [];
    const placed = [];
    for (let i = 0; i < spec.count; i++) {
      const sp = CAGE_SPECIES[i % CAGE_SPECIES.length];
      const stage = spec.stages[i % spec.stages.length];
      const minRad = stage === "elder" ? 48 : stage === "venerable" ? 40 : stage === "mature" ? 32 : 18;
      let px = spec.width * 0.5, py = spec.height * 0.5;
      let bestScore = Infinity;
      for (let attempt = 0; attempt < 72; attempt++) {
        const ang = random() * Math.PI * 2;
        const r = 0.08 + Math.sqrt(random()) * 0.82;
        const cx = spec.width * 0.5 + Math.cos(ang) * (spec.width * 0.44) * r;
        const cy = spec.height * 0.5 + Math.sin(ang) * (spec.height * 0.44) * r;
        if (!pointInPolygon(cx, cy, polygon, 32)) continue;
        let overlapPenalty = 0;
        for (let k = 0; k < placed.length; k++) {
          const o = placed[k];
          const minDist = minRad + o.r;
          const d = Math.hypot(cx - o.x, cy - o.y);
          if (d < minDist) overlapPenalty += minDist - d;
        }
        if (overlapPenalty <= 0) { px = cx; py = cy; bestScore = 0; break; }
        if (overlapPenalty < bestScore) { bestScore = overlapPenalty; px = cx; py = cy; }
      }
      placed.push({ x: px, y: py, r: minRad });
      centipedes.push(makeCageCentipede(i + 1, px, py, sp, stage, random));
    }
    const plants = buildCagePlants(polygon, spec.width, spec.height, spec.plants, random);
    return {
      kind: SCENARIO_KIND,
      schemaVersion: SCENARIO_SCHEMA_VERSION,
      id: spec.id,
      name: spec.name,
      description: spec.description,
      tags: ["cage", "figure", spec.shape],
      seed: seed + idx * 17 + 1,
      createdAt: null,
      simulation: {
        tickRate: 20, timeScale: 1, startPaused: false, maxTicks: 1000000,
        enabledSystems: {
          fusion: true, reproduction: true, combat: true, plants: true,
          spores: true, climate: true, weather: false, predation: true,
          needs: true, vision: true, behaviour: true
        },
        enabledFusionTopologies: Object.keys(FUSION_ARCHITECTURES),
        fusionOptions: { contactTicks: 12, minContactTicks: 6, contactDistance: 20 }
      },
      world: {
        width: spec.width, height: spec.height, wrap: false, cageWalls: true,
        terrain: { mode: "uniform", elevation: 0.52, moisture: 0.56, temperature: 0.54 },
        landmasses: [{ id: spec.id, type: "polygon", points: polygon }],
        tides: { enabled: false, meanLevel: 0, amplitude: 0, period: 2400, phase: 0 }
      },
      population: { centipedes, plants, entities: [] },
      observation: {
        camera: { x: spec.width / 2, y: spec.height / 2, zoom: 0.85 },
        selectedEntityIds: [],
        telemetry: ["fps", "population", "elders", "fusionEvents"],
        stopAfterFusionEvents: 999999
      }
    };
  });

  const topologies = Object.keys(FUSION_ARCHITECTURES);
  const compactFusionCages = [
    ...topologies.map((topology, idx) => makeCompactFusionCage([topology], { seed: seed + 100 + idx })),
    makeCompactFusionCage(topologies, { seed: seed + 105 })
  ];

  return [createTinyElderCageScenario(seed), ...figureCages, ...compactFusionCages];
}

export function enforceCageBounds(world, polygon) {
  if (!world?.agents?.length || !Array.isArray(polygon) || polygon.length < 3) return;
  const winding = polygonWinding(polygon);
  for (let ai = 0; ai < world.agents.length; ai++) {
    const a = world.agents[ai];
    if (!a || a.dead) continue;
    const margin = Math.max(2, (a.radius || 2) * (a.massScale || 1) * 1.1);
    const { inside, d2, qx, qy, nx, ny } = nearestPolygonProjection(a.x, a.y, polygon, winding);
    if (!inside || d2 < margin * margin) {
      a.x = qx + nx * margin;
      a.y = qy + ny * margin;
      const vn = a.vx * nx + a.vy * ny;
      if (vn < 0) {
        a.vx -= 1.85 * vn * nx;
        a.vy -= 1.85 * vn * ny;
      }
    }
  }
}

export function validateScenario(input) {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) return { valid: false, errors: ["Scenario must be an object."] };
  if (input.kind !== SCENARIO_KIND) errors.push("Unsupported scenario kind.");
  if (input.schemaVersion !== SCENARIO_SCHEMA_VERSION) errors.push(`Unsupported schema version: ${input.schemaVersion}.`);
  if (typeof input.id !== "string" || !input.id.trim()) errors.push("Scenario id is required.");
  if (typeof input.name !== "string" || !input.name.trim()) errors.push("Scenario name is required.");
  if (!finite(input.seed) || !Number.isInteger(input.seed)) errors.push("Scenario seed must be an integer.");
  const world = input.world;
  if (!world || !finite(world.width) || !finite(world.height) || world.width < 32 || world.height < 32) errors.push("World dimensions must be finite and at least 32 × 32.");
  if (!Array.isArray(world?.landmasses)) errors.push("world.landmasses must be an array.");
  const heightmap = world?.terrain?.heightmap;
  if (heightmap != null) {
    if (!Number.isInteger(heightmap.width) || !Number.isInteger(heightmap.height) || heightmap.width < 2 || heightmap.height < 2
      || !Array.isArray(heightmap.data) || heightmap.data.length !== heightmap.width * heightmap.height
      || !heightmap.data.every(value => finite(value) && value >= 0 && value <= 1)) errors.push("terrain.heightmap must contain a complete normalized grid.");
  }
  const tides = world?.tides;
  if (tides && ["meanLevel", "amplitude", "period", "phase"].some(key => !finite(tides[key]))) errors.push("Tide parameters must be finite numbers.");
  else world.landmasses.forEach((landmass, index) => {
    if (!landmass || typeof landmass.id !== "string" || !Array.isArray(landmass.points) || landmass.points.length < 3) errors.push(`Landmass ${index} needs an id and at least three points.`);
    else landmass.points.forEach((point, pointIndex) => {
      if (!Array.isArray(point) || point.length !== 2 || !point.every(finite)) errors.push(`Landmass ${index} point ${pointIndex} must contain finite x/y coordinates.`);
    });
  });
  if (!input.simulation || !Array.isArray(input.simulation.enabledFusionTopologies) || !input.simulation.enabledFusionTopologies.length) errors.push("At least one fusion topology must be enabled.");
  else for (const topology of input.simulation.enabledFusionTopologies) if (!(topology in FUSION_ARCHITECTURES)) errors.push(`Unknown fusion topology: ${topology}.`);
  if (!input.population || !Array.isArray(input.population.centipedes)) errors.push("population.centipedes must be an array.");
  if (input.population && !Array.isArray(input.population.plants)) errors.push("population.plants must be an array.");
  if (input.population && !Array.isArray(input.population.entities)) errors.push("population.entities must be an array.");
  if (Array.isArray(input.population?.plants)) {
    const plantIds = new Set();
    input.population.plants.forEach((plant, index) => {
      if (!plant || !finite(plant.x) || !finite(plant.y)) errors.push(`Plant ${index} needs finite x/y coordinates.`);
      if (Number.isInteger(plant?.id)) {
        if (plantIds.has(plant.id)) errors.push(`Plant ${index} has a duplicate id.`);
        plantIds.add(plant.id);
      }
      if (finite(world?.width) && finite(world?.height) && finite(plant?.x) && finite(plant?.y)
        && (plant.x < 0 || plant.x > world.width || plant.y < 0 || plant.y > world.height)) errors.push(`Plant ${index} position is outside the world.`);
      if (plant?.nodes != null && (!Array.isArray(plant.nodes) || plant.nodes.some(node => !Number.isInteger(node?.id) || !finite(node.x) || !finite(node.y)))) errors.push(`Plant ${index} has invalid branch nodes.`);
    });
  }
  if (Array.isArray(input.population?.centipedes)) {
    const ids = new Set();
    input.population.centipedes.forEach((entity, index) => {
      if (!entity || !Number.isInteger(entity.id) || ids.has(entity.id)) errors.push(`Centipede ${index} has a missing or duplicate integer id.`);
      else ids.add(entity.id);
      for (const key of ["x", "y", "age", "energy", "health", "mass", "radius"]) if (!finite(entity?.[key])) errors.push(`Centipede ${index} has an invalid ${key}.`);
      if (finite(world?.width) && finite(world?.height) && finite(entity?.x) && finite(entity?.y)
        && (entity.x < 0 || entity.x > world.width || entity.y < 0 || entity.y > world.height)) errors.push(`Centipede ${index} position is outside the world.`);
      if (!Number.isInteger(entity?.segments) || entity.segments < 1) errors.push(`Centipede ${index} has an invalid segment count.`);
      if (!finite(entity?.traits?.fusionArchitecture) || entity.traits.fusionArchitecture < 0 || entity.traits.fusionArchitecture > 1) errors.push(`Centipede ${index} has an invalid fusion architecture gene.`);
      if (entity?.neural != null) {
        const nodes = entity.neural.nodes, connections = entity.neural.connections, nodeIds = new Set();
        if (!Array.isArray(nodes) || !Array.isArray(connections)) errors.push(`Centipede ${index} neural network needs node and connection arrays.`);
        else {
          for (const node of nodes) {
            if (!Number.isInteger(node?.id) || nodeIds.has(node.id)) errors.push(`Centipede ${index} has an invalid or duplicate neural node id.`);
            else nodeIds.add(node.id);
          }
          for (const connection of connections) {
            if (!Number.isInteger(connection?.source) || !Number.isInteger(connection?.destination)
              || !nodeIds.has(connection.source) || !nodeIds.has(connection.destination) || !finite(connection.weight)) {
              errors.push(`Centipede ${index} has an invalid neural connection.`);
            }
          }
        }
      }
    });
  }
  return { valid: errors.length === 0, errors };
}

export function exportScenario(scenario, { pretty = true } = {}) {
  const validation = validateScenario(scenario);
  if (!validation.valid) throw new TypeError(`Cannot export invalid scenario: ${validation.errors.join(" ")}`);
  return JSON.stringify(scenario, null, pretty ? 2 : 0);
}

export function importScenario(serialized) {
  const parsed = typeof serialized === "string" ? JSON.parse(serialized) : clone(serialized);
  const validation = validateScenario(parsed);
  if (!validation.valid) throw new TypeError(`Invalid scenario: ${validation.errors.join(" ")}`);
  return parsed;
}

export function migrateScenario(input) {
  const scenario = clone(input);
  if (scenario.schemaVersion === SCENARIO_SCHEMA_VERSION) return importScenario(scenario);
  throw new RangeError(`No migration path from scenario schema version ${scenario.schemaVersion}.`);
}

function createIndexedDbStore({ indexedDB = globalThis.indexedDB, databaseName, storeName, label, prepareSave }) {
  if (!indexedDB) throw new Error("IndexedDB is unavailable in this environment.");
  const open = () => new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error(`Unable to open ${label} database.`));
  });
  const transact = async (mode, operation) => {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const request = operation(tx.objectStore(storeName));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error(`${label} operation failed.`));
        tx.onabort = () => reject(tx.error || new Error(`${label} transaction aborted.`));
      });
    } finally { db.close(); }
  };
  return {
    list: () => transact("readonly", store => store.getAll()),
    get: id => transact("readonly", store => store.get(id)),
    save: item => {
      const record = prepareSave(item);
      return transact("readwrite", store => store.put(record));
    },
    remove: id => transact("readwrite", store => store.delete(id))
  };
}

export function createScenarioStore({ indexedDB = globalThis.indexedDB, databaseName = "boids-scenarios", storeName = "records" } = {}) {
  return createIndexedDbStore({
    indexedDB, databaseName, storeName, label: "Scenario storage",
    prepareSave: scenario => ({ ...importScenario(scenario), updatedAt: new Date().toISOString() })
  });
}

const RUNTIME_SAVE_KIND = "boids-runtime-save";
const RUNTIME_SAVE_VERSION = 1;

export function createRuntimeSave(snapshot, { id = `save-${Date.now()}`, name = "Untitled runtime save" } = {}) {
  if (!snapshot?.world || !Array.isArray(snapshot.world.agents)
    || !finite(snapshot.world.width) || !finite(snapshot.world.height)) {
    throw new TypeError("Runtime save requires a world with finite dimensions and an agent array.");
  }
  if (!snapshot.habitat || !Array.isArray(snapshot.habitat.fields)) {
    throw new TypeError("Runtime save requires a habitat field array.");
  }
  return {
    kind: RUNTIME_SAVE_KIND, version: RUNTIME_SAVE_VERSION, id, name,
    createdAt: new Date().toISOString(), tick: Number(snapshot.world.tick) || 0,
    snapshot: clone(snapshot)
  };
}

export function exportRuntimeSave(save, { pretty = true } = {}) {
  const valid = importRuntimeSave(save);
  return JSON.stringify(valid, null, pretty ? 2 : 0);
}

export function importRuntimeSave(input) {
  const save = typeof input === "string" ? JSON.parse(input) : clone(input);
  if (!save || save.kind !== RUNTIME_SAVE_KIND) throw new TypeError("Unsupported runtime save format.");
  if (save.version !== RUNTIME_SAVE_VERSION) throw new RangeError(`Unsupported runtime save version: ${save.version}.`);
  if (typeof save.id !== "string" || !save.id.trim()) throw new TypeError("Runtime save id is required.");
  const snapshot = save.snapshot;
  if (!snapshot?.world || !Array.isArray(snapshot.world.agents)
    || !finite(snapshot.world.width) || !finite(snapshot.world.height)
    || snapshot.world.width < 32 || snapshot.world.height < 32) {
    throw new TypeError("Runtime save contains an invalid world.");
  }
  if (!snapshot.habitat || !Array.isArray(snapshot.habitat.fields)) throw new TypeError("Runtime save contains an invalid habitat.");
  if (!snapshot.history || !Array.isArray(snapshot.history.samples)) throw new TypeError("Runtime save contains invalid history.");
  return save;
}

export function createRuntimeSaveStore({ indexedDB = globalThis.indexedDB, databaseName = "boids-runtime-saves" } = {}) {
  return createIndexedDbStore({
    indexedDB, databaseName, storeName: "saves", label: "Runtime save",
    prepareSave: save => importRuntimeSave(save)
  });
}

/**
 * Restore the minimum runtime invariants shared by fresh worlds and persisted saves.
 * Older saves may predate fusion telemetry fields; normalize those omissions once,
 * at the boundary, rather than scattering optional chaining through simulation code.
 */
export function ensureRuntimeWorldShape(world) {
  if (!world || typeof world !== "object" || !Array.isArray(world.agents)) {
    throw new TypeError("Runtime world requires an agents array.");
  }
  for (const key of ["fusions", "fusionEvents", "nests", "eggs", "fallenFruits", "tremors", "splashDroplets", "attachments", "attachmentEvents"]) {
    if (world[key] == null) world[key] = [];
    else if (!Array.isArray(world[key])) throw new TypeError(`Runtime world ${key} must be an array.`);
  }
  if (!Number.isInteger(world.nextFusionId) || world.nextFusionId < 1) {
    const existing = world.fusions.reduce((max, fusion) => Math.max(max, Number(fusion?.id) || 0), 0);
    world.nextFusionId = existing + 1;
  }
  for (const key of ["fusionContacts1A", "fusionContacts1B", "fusionContacts2C", "fusionContacts4C", "fusionContacts7C"]) {
    if (world[key] == null) world[key] = {};
    else if (typeof world[key] !== "object" || Array.isArray(world[key])) {
      throw new TypeError(`Runtime world ${key} must be an object.`);
    }
  }
  return world;
}
