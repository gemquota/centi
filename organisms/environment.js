// Procedural archipelago landscape, elevation contours, river currents, dynamic weather,
// living soil nutrient cycling, canopy shade grid, and seasonal/diurnal climate.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const SEASON_NAMES = Object.freeze(["Spring", "Summer", "Autumn", "Winter"]);
const LANDFORM_MODES = Object.freeze(["archipelago", "atolls", "mainland"]);

const ENVIRONMENT_PRESETS = Object.freeze({
  temperate: { temperature: 0, moisture: 0, nutrients: 0, coast: .13, tributaries: 3, stormRate: .55 },
  tropical: { temperature: .14, moisture: .1, nutrients: .08, coast: .16, tributaries: 3, stormRate: .95 },
  arid: { temperature: .1, moisture: -.22, nutrients: -.08, coast: .09, tributaries: 1, stormRate: .18 },
  alpine: { temperature: -.2, moisture: .03, nutrients: .12, coast: .12, tributaries: 4, stormRate: .65 },
  wetland: { temperature: .04, moisture: .24, nutrients: .12, coast: .2, tributaries: 4, stormRate: 1.1 }
});

const mainY = x => .5 + .13 * Math.sin(x * 7.4) + .07 * Math.sin(x * 17.1);
const mainYSlope = x => .13 * 7.4 * Math.cos(x * 7.4) + .07 * 17.1 * Math.cos(x * 17.1);
const tributaryY = (index, x) =>
  index === 0 ? .16 + .42 * x + .035 * Math.sin(x * 13) :
  index === 1 ? .86 - .31 * x + .03 * Math.sin(x * 11 + 1.4) :
  index === 2 ? .28 + .16 * Math.sin(x * 8) :
  .72 - .2 * x + .025 * Math.sin(x * 15 + 2);

export function dawnClock(dayLength = 28800) {
  return Math.max(0, Number(dayLength) || 28800) * .25;
}

export function seasonName(seasonIndex) {
  return SEASON_NAMES[((Math.floor(Number(seasonIndex) || 0) % 4) + 4) % 4];
}

function makeIslandSpec(cx, cy, rx, ry, seed, phase) {
  const radiusAt = angle =>
    1 + .13 * Math.sin(angle * 3 + phase) + .07 * Math.sin(angle * 5 - phase * .8) + .035 * Math.sin(angle * 9 + seed * .017);
  return { cx, cy, rx, ry, phase, radiusAt };
}

function buildIslandOutline(spec, width, height, segments = 64) {
  const pts = new Array(segments);
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const r = spec.radiusAt(a);
    pts[i] = { x: (spec.cx + Math.cos(a) * spec.rx * r) * width, y: (spec.cy + Math.sin(a) * spec.ry * r) * height };
  }
  return pts;
}

function islandDepth(spec, nx, ny) {
  const dx = (nx - spec.cx) / spec.rx;
  const dy = (ny - spec.cy) / spec.ry;
  const angle = Math.atan2(dy, dx);
  const edge = spec.radiusAt(angle);
  const dist = Math.sqrt(dx * dx + dy * dy);
  return edge - dist; // > 0 means inside island
}

export function createEnvironment(width, height, seed = 31, {
  cols = 48,
  rows = 30,
  preset = "temperate",
  nightCooling = .42,
  landform = "archipelago",
  windSpeed = .45,
  windAngle = 25,
  stormRate = null
} = {}) {
  const profile = ENVIRONMENT_PRESETS[preset] || ENVIRONMENT_PRESETS.temperate;
  const mode = LANDFORM_MODES.includes(landform) ? landform : "archipelago";
  let state = seed >>> 0;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const coastWidth = width * profile.coast;
  const coastDepth = Math.min(width, height) * .075;
  const fields = [], river = [], tributaries = [], lakes = [], islands = [];

  const coastRadius = angle =>
    .91 + .055 * Math.sin(3 * angle + seed * .013)
    + .032 * Math.sin(7 * angle - seed * .021)
    + .018 * Math.sin(13 * angle + seed * .009)
    - .105 * Math.exp(-Math.pow((angle - (.72 + (seed % 17) * .012)) / .19, 2))
    - .075 * Math.exp(-Math.pow((angle - (3.8 + (seed % 11) * .014)) / .16, 2))
    + .055 * Math.exp(-Math.pow((angle - (2.25 + (seed % 13) * .01)) / .14, 2));

  // Build satellite/atoll island specs.
  // In "archipelago" mode, 4 satellite islets sit cleanly in the outer ocean quadrants
  // (clear of [0.02,*], [0.98,*], [*,0.02], [*,0.98] while giving real multi-island niches).
  const islandSpecs = [];
  if (mode === "archipelago") {
    const jitter = () => (random() - .5) * .016;
    const rawSpecs = [
      [.135 + jitter(), .155 + jitter(), .056 + random() * .012, .062 + random() * .014],
      [.865 + jitter(), .16 + jitter(), .058 + random() * .012, .058 + random() * .014],
      [.14 + jitter(), .845 + jitter(), .055 + random() * .012, .06 + random() * .014],
      [.86 + jitter(), .84 + jitter(), .06 + random() * .012, .062 + random() * .014]
    ];
    for (let i = 0; i < rawSpecs.length; i++) {
      const [cx, cy, rx, ry] = rawSpecs[i];
      const spec = makeIslandSpec(cx, cy, rx, ry, seed + i * 19, seed * .031 + i * 1.7);
      islandSpecs.push(spec);
      islands.push({
        id: i + 1,
        cx: cx * width,
        cy: cy * height,
        rx: rx * width,
        ry: ry * height,
        outline: buildIslandOutline(spec, width, height, 64)
      });
    }
  } else if (mode === "atolls") {
    const atollLayout = [
      [.26, .28, .15, .16],
      [.72, .27, .16, .15],
      [.50, .50, .17, .16],
      [.25, .73, .16, .15],
      [.75, .73, .15, .16],
      [.14, .50, .075, .09],
      [.86, .51, .075, .09]
    ];
    for (let i = 0; i < atollLayout.length; i++) {
      const [bx, by, rx, ry] = atollLayout[i];
      const cx = bx + (random() - .5) * .04;
      const cy = by + (random() - .5) * .04;
      const spec = makeIslandSpec(cx, cy, rx, ry, seed + i * 23, seed * .027 + i * 2.1);
      islandSpecs.push(spec);
      islands.push({
        id: i + 1,
        cx: cx * width,
        cy: cy * height,
        rx: rx * width,
        ry: ry * height,
        outline: buildIslandOutline(spec, width, height, 72)
      });
    }
  }

  const hasMainland = mode !== "atolls";
  const coastline = hasMainland
    ? Array.from({ length: 160 }, (_, i) => {
        const angle = (i / 160) * Math.PI * 2;
        const r = coastRadius(angle);
        return { x: (.5 + Math.cos(angle) * .48 * r) * width, y: (.5 + Math.sin(angle) * .48 * r) * height };
      })
    : islands[2]?.outline || [];

  const mainLandMargin = (nx, ny) => {
    if (!hasMainland) return -1;
    const angle = Math.atan2((ny - .5) / .48, (nx - .5) / .48);
    const distance = Math.hypot((nx - .5) / .48, (ny - .5) / .48);
    return coastRadius(angle) - distance;
  };

  const landMargin = (nx, ny) => {
    let best = mainLandMargin(nx, ny);
    for (let i = 0; i < islandSpecs.length; i++) {
      const d = islandDepth(islandSpecs[i], nx, ny);
      if (d > best) best = d;
    }
    return best;
  };

  const isLand = (nx, ny) => landMargin(nx, ny) > 0;

  const lakeSpecs = [[.34, .035, .025], [.73, .022, .018]];
  for (let li = 0; li < lakeSpecs.length; li++) {
    const [x, rx, ry] = lakeSpecs[li];
    const cx = x * width;
    const cy = mainY(x) * height + .025 * height;
    const phase = seed * .017 + li * 2.31;
    const outline = Array.from({ length: 48 }, (_, i) => {
      const angle = (i / 48) * Math.PI * 2;
      const warp = 1 + .105 * Math.sin(angle * 3 + phase) + .055 * Math.sin(angle * 5 - phase * .7) + .025 * Math.sin(angle * 9 + phase * 1.3);
      return { x: cx + Math.cos(angle) * rx * width * warp, y: cy + Math.sin(angle) * ry * height * warp };
    });
    lakes.push({ x: cx, y: cy, rx: rx * width, ry: ry * height, outline, phase });
  }

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const nx = x / (cols - 1), ny = y / (rows - 1), latitude = Math.abs(ny - .5) * 2;
      const mainDistance = Math.abs(ny - mainY(nx));
      let tributaryDistance = Infinity;
      let nearestTrib = 0;
      for (let ti = 0; ti < profile.tributaries; ti++) {
        const td = Math.abs(ny - tributaryY(ti, nx));
        if (td < tributaryDistance) { tributaryDistance = td; nearestTrib = ti; }
      }
      const inLake = lakes.some(l => {
        const dx = (nx * width - l.x) / l.rx, dy = (ny * height - l.y) / l.ry;
        const angle = Math.atan2(dy, dx);
        const edge = 1 + .105 * Math.sin(angle * 3 + l.phase) + .055 * Math.sin(angle * 5 - l.phase * .7) + .025 * Math.sin(angle * 9 + l.phase * 1.3);
        return Math.hypot(dx, dy) < edge;
      });
      const margin = landMargin(nx, ny);
      const land = margin > 0;
      const inMainRiver = hasMainland && land && mainDistance < .018;
      const inTributary = hasMainland && land && nx > .14 && tributaryDistance < .009;
      const water = !land || inMainRiver || inTributary || (hasMainland && inLake);

      // Smooth topographic elevation with coastal shelf, river valleys, and island ridges
      const ridgeWave = .07 * Math.sin(nx * 11.3 + seed * .07) * Math.cos(ny * 9.1 - seed * .05)
        + .045 * Math.sin((nx + ny) * 18.4 + seed * .11);
      const rawElev = land
        ? .28 + Math.min(.42, margin * .56) + latitude * .14 + (hasMainland ? Math.min(.22, mainDistance * .44) : .08) + ridgeWave + (random() - .5) * .06
        : Math.max(.02, .26 + margin * .36);
      const elevation = clamp(inMainRiver || inTributary || inLake ? Math.min(rawElev, .27) : rawElev, 0, 1);

      // River & coastal current vector field (normalized world units per tick)
      let flowX = 0, flowY = 0;
      if (inMainRiver || (hasMainland && mainDistance < .036 && land)) {
        const slope = mainYSlope(nx);
        const inv = 1 / Math.hypot(1, slope);
        const strength = inMainRiver ? .22 : .07;
        flowX = inv * strength;
        flowY = slope * inv * strength;
      } else if (inTributary) {
        const dirY = nearestTrib % 2 === 0 ? .55 : -.55;
        const inv = 1 / Math.hypot(1, dirY);
        flowX = inv * .16;
        flowY = dirY * inv * .16;
      } else if (!land) {
        // Gentle clockwise archipelago gyre current
        const gx = nx - .5, gy = ny - .5, r = Math.hypot(gx, gy) || 1;
        flowX = (-gy / r) * .11;
        flowY = (gx / r) * .11;
      }

      const baseTemperature = clamp(.98 - latitude * .88 - Math.max(0, elevation - .55) * .22 + profile.temperature + (random() - .5) * .06, 0, 1);
      const riverBonus = hasMainland ? Math.max(0, .34 - Math.min(mainDistance, tributaryDistance) * 3.2) : Math.max(0, .24 - Math.max(0, margin) * .5);
      const nearFresh = hasMainland && (inMainRiver || inTributary || inLake || Math.min(mainDistance, tributaryDistance) < .055 || lakes.some(l => Math.hypot((nx * width - l.x) / l.rx, (ny * height - l.y) / l.ry) < 1.55));
      const oceanProximity = clamp(1 - Math.max(0, margin) / .18, 0, 1);
      const salinity = nearFresh
        ? clamp(.02 + (!land ? .18 * oceanProximity : 0), 0, 1)
        : !land
          ? clamp(.72 + oceanProximity * .24 - (hasMainland ? Math.max(0, .24 - mainDistance * 2.2) : 0), .35, 1)
          : clamp((margin < .16 ? (.16 - margin) * 2.8 : 0) * (mode === "atolls" ? 1.15 : .85), .01, .75);
      const waterType = water ? (salinity >= .38 ? "saltwater" : "freshwater") : (salinity >= .38 ? "brackish-shore" : nearFresh ? "riparian" : "terrestrial");
      const baseMoisture = clamp((.24 + (1 - latitude) * .52) + (water ? .28 : riverBonus) + profile.moisture + (random() - .5) * .08, 0, 1);
      const baseNutrients = clamp(.24 + (water ? .18 : Math.max(0, .18 - Math.min(mainDistance, tributaryDistance) * 1.4)) + profile.nutrients + random() * .38, .04, 1);
      const biome = water ? "water"
        : preset === "alpine" ? (latitude > .48 || elevation > .58 ? "alpine" : "montane")
        : preset === "arid" ? (baseMoisture < .32 ? "desert" : "dry-scrub")
        : preset === "tropical" ? (baseMoisture > .62 ? "tropical" : "tropical-seasonal")
        : preset === "wetland" ? (baseMoisture > .58 ? "wetland" : "floodplain")
        : (latitude > .78 || elevation > .74 ? "alpine" : baseMoisture > .72 ? "wetland" : baseMoisture < .25 ? "dry-scrub" : "temperate");

      fields.push({
        elevation,
        latitude,
        water,
        shoreline: land && margin < .14,
        biome,
        waterType,
        salinity,
        baseTemperature,
        baseMoisture,
        baseNutrients,
        temperature: baseTemperature,
        moisture: baseMoisture,
        rainMoisture: 0,
        nutrients: baseNutrients,
        nutrientPulse: 0,
        humus: baseNutrients * .35,
        shade: 0,
        flowX,
        flowY,
        light: .5
      });
    }
  }

  if (hasMainland) {
    for (let i = 0; i < cols; i++) {
      const x = i / (cols - 1), y = mainY(x);
      if (mainLandMargin(x, y) > 0) river.push({ x: x * width, y: y * height });
    }
    const starts = [.16, .86, .32, .72], merges = [.48, .69, .84, .58], curves = [.08, -.09, .055, -.045];
    for (let index = 0; index < profile.tributaries; index++) {
      const path = [], start = starts[index], merge = merges[index], curve = curves[index];
      for (let i = 0; i <= 48; i++) {
        const t = i / 48, x = .12 + (merge - .12) * t;
        const y = start + (mainY(merge) - start) * t + Math.sin(t * Math.PI) * curve + .025 * Math.sin(t * 8 * Math.PI + start * 12) * (1 - t);
        if (mainLandMargin(x, y) > 0) path.push({ x: x * width, y: y * height });
      }
      if (path.length > 1) tributaries.push(path);
    }
  }

  const rad = (Number(windAngle) || 25) * Math.PI / 180;
  const wSpd = clamp(Number(windSpeed) || .45, 0, 2);
  const wind = {
    baseAngle: rad,
    baseSpeed: wSpd,
    angle: rad,
    speed: wSpd,
    vx: Math.cos(rad) * wSpd * .32,
    vy: Math.sin(rad) * wSpd * .32,
    gust: 0
  };

  const clouds = Array.from({ length: 36 }, (_, id) => ({
    id,
    x: random() * width,
    y: random() * height,
    vx: wind.vx + (random() - .5) * .08,
    vy: wind.vy + (random() - .5) * .05,
    scale: .7 + random() * 1.4,
    moisture: .35 + random() * .6
  }));

  const env = {
    version: 4,
    preset,
    landform: mode,
    width,
    height,
    cols,
    rows,
    fields,
    river,
    tributaries,
    lakes,
    islands,
    clouds,
    storms: [],
    nextStormId: 1,
    wind,
    stormRate: Number.isFinite(stormRate) ? stormRate : profile.stormRate,
    seasonLock: null,
    soilRecycled: 0,
    seed,
    state,
    clock: 0,
    dayLength: 14400,
    nightCooling,
    seasonLength: 72000,
    season: 0,
    day: 0,
    year: 0,
    coastWidth,
    coastDepth,
    coastline
  };
  return env;
}

function nextEnvRandom(env) {
  env.state = (Math.imul((env.state || env.seed || 1) >>> 0, 1664525) + 1013904223) >>> 0;
  return env.state / 4294967296;
}

export function setEnvironmentWind(env, { speed, angle } = {}) {
  if (!env) return;
  const w = env.wind || (env.wind = { baseAngle: .44, baseSpeed: .45, angle: .44, speed: .45, vx: .12, vy: .06, gust: 0 });
  if (Number.isFinite(speed)) w.baseSpeed = clamp(speed, 0, 2);
  if (Number.isFinite(angle)) w.baseAngle = angle * Math.PI / 180;
  w.speed = clamp(w.baseSpeed + w.gust, 0, 2.6);
  w.angle = w.baseAngle;
  w.vx = Math.cos(w.angle) * w.speed * .32;
  w.vy = Math.sin(w.angle) * w.speed * .32;
}

export function setEnvironmentSeason(env, seasonIndexOrNull) {
  if (!env) return;
  if (seasonIndexOrNull == null || seasonIndexOrNull === "auto") {
    env.seasonLock = null;
    return;
  }
  const idx = ((Math.floor(Number(seasonIndexOrNull)) % 4) + 4) % 4;
  env.seasonLock = idx;
  env.season = idx + .35;
}

export function spawnRainstorm(env, x = null, y = null, { radius = null, intensity = .85, duration = 1200 } = {}) {
  if (!env) return null;
  env.storms ??= [];
  const sx = Number.isFinite(x) ? clamp(x, 0, env.width) : nextEnvRandom(env) * env.width;
  const sy = Number.isFinite(y) ? clamp(y, 0, env.height) : nextEnvRandom(env) * env.height;
  const baseRadius = Number.isFinite(radius) ? radius : Math.min(env.width, env.height) * (.11 + nextEnvRandom(env) * .07);
  const w = env.wind || { vx: .12, vy: .04 };
  const storm = {
    id: env.nextStormId = (env.nextStormId || 0) + 1,
    x: sx,
    y: sy,
    vx: w.vx * 1.15 + (nextEnvRandom(env) - .5) * .06,
    vy: w.vy * 1.15 + (nextEnvRandom(env) - .5) * .06,
    radius: Math.max(60, baseRadius),
    intensity: clamp(intensity, .25, 1),
    life: Math.max(120, duration),
    maxLife: Math.max(120, duration),
    flash: 0
  };
  env.storms.push(storm);
  if (env.storms.length > 6) env.storms.shift();
  return storm;
}

export function depositSoilNutrients(env, x, y, amount, radiusCells = 1) {
  if (!env || !Array.isArray(env.fields) || !env.fields.length || !(amount > 0)) return 0;
  const cols = env.cols, rows = env.rows;
  const gx = clamp(Math.floor((x / Math.max(1, env.width)) * cols), 0, cols - 1);
  const gy = clamp(Math.floor((y / Math.max(1, env.height)) * rows), 0, rows - 1);
  let totalAdded = 0;
  const r = Math.max(0, Math.min(2, Math.floor(radiusCells)));
  for (let dy = -r; dy <= r; dy++) {
    const ny = gy + dy;
    if (ny < 0 || ny >= rows) continue;
    const rowOff = ny * cols;
    for (let dx = -r; dx <= r; dx++) {
      const nx = gx + dx;
      if (nx < 0 || nx >= cols) continue;
      const dist = Math.abs(dx) + Math.abs(dy);
      const weight = dist === 0 ? .52 : dist === 1 ? .10 : .02;
      const f = env.fields[rowOff + nx];
      const before = f.nutrients ?? .3;
      const next = clamp(before + amount * weight, .02, 1);
      f.nutrients = next;
      f.nutrientPulse = clamp((f.nutrientPulse || 0) + (next - before) * 2.2, 0, 1);
      f.humus = clamp((f.humus || 0) + amount * weight * 1.4, 0, 1);
      totalAdded += (next - before);
    }
  }
  env.soilRecycled = (env.soilRecycled || 0) + totalAdded;
  return totalAdded;
}

export function sampleEnvCell(env, x, y) {
  if (!env || !Array.isArray(env.fields) || !env.fields.length) return null;
  const width = Number.isFinite(env.width) && env.width > 0 ? env.width : 1;
  const height = Number.isFinite(env.height) && env.height > 0 ? env.height : 1;
  const cols = Math.max(1, Number.isFinite(env.cols) ? Math.floor(env.cols) : 1);
  const rows = Math.max(1, Number.isFinite(env.rows) ? Math.floor(env.rows) : 1);
  const px = Number.isFinite(x) ? clamp(x, 0, width) : width * .5;
  const py = Number.isFinite(y) ? clamp(y, 0, height) : height * .5;
  const gx = clamp(Math.floor((px / width) * cols), 0, cols - 1);
  const gy = clamp(Math.floor((py / height) * rows), 0, rows - 1);
  return env.fields[gy * cols + gx] || null;
}

export function consumeSoilNutrients(env, x, y, amount) {
  if (!(amount > 0)) return 0;
  const f = sampleEnvCell(env, x, y);
  if (!f) return 0;
  const available = Math.max(0, (f.nutrients ?? .3) - .02);
  const taken = Math.min(available, amount);
  f.nutrients = Math.max(.02, (f.nutrients ?? .3) - taken);
  return taken;
}

export function updateCanopyShade(env, plants) {
  if (!env || !Array.isArray(env.fields) || !env.fields.length) return;
  const fields = env.fields, cols = env.cols, rows = env.rows;
  const invW = cols / Math.max(1, env.width), invH = rows / Math.max(1, env.height);
  for (let i = 0; i < fields.length; i++) fields[i].shade = 0;
  if (!Array.isArray(plants) || !plants.length) return;
  for (let i = 0; i < plants.length; i++) {
    const p = plants[i];
    const t = p.traits || {};
    const canopy = (t.canopyHeight ?? .6) * (t.leafSize ?? .7) * Math.min(1.2, .25 + (p.nodes?.length || 1) * .06);
    if (canopy <= .15) continue;
    const gx = clamp(Math.floor(p.x * invW), 0, cols - 1);
    const gy = clamp(Math.floor(p.y * invH), 0, rows - 1);
    const contribution = Math.min(.48, canopy * .24);
    const center = fields[gy * cols + gx];
    center.shade = Math.min(1, center.shade + contribution);
    if (canopy > .85) {
      const spill = contribution * .35;
      if (gx > 0) fields[gy * cols + gx - 1].shade = Math.min(1, fields[gy * cols + gx - 1].shade + spill);
      if (gx + 1 < cols) fields[gy * cols + gx + 1].shade = Math.min(1, fields[gy * cols + gx + 1].shade + spill);
      if (gy > 0) fields[(gy - 1) * cols + gx].shade = Math.min(1, fields[(gy - 1) * cols + gx].shade + spill);
      if (gy + 1 < rows) fields[(gy + 1) * cols + gx].shade = Math.min(1, fields[(gy + 1) * cols + gx].shade + spill);
    }
  }
  // Assign effective understory shade per plant (tall canopies sit above their own shadow)
  for (let i = 0; i < plants.length; i++) {
    const p = plants[i];
    const gx = clamp(Math.floor(p.x * invW), 0, cols - 1);
    const gy = clamp(Math.floor(p.y * invH), 0, rows - 1);
    const cellShade = fields[gy * cols + gx].shade || 0;
    const heightAdvantage = clamp(((p.traits?.canopyHeight ?? .6) - .45) * .65, 0, .75);
    p.localShade = clamp(cellShade * (1 - heightAdvantage), 0, 1);
  }
}

export function sampleFlow(env, x, y) {
  const f = sampleEnvCell(env, x, y);
  return { vx: f?.flowX || 0, vy: f?.flowY || 0 };
}

export function sampleEnvironment(env, x, y) {
  if (!env || !Array.isArray(env.fields) || !env.fields.length) {
    return {
      elevation: .5, latitude: 0, water: false, shoreline: false, salinity: .02, waterType: "terrestrial", humus: .15,
      baseTemperature: .5, baseMoisture: .4,
      temperature: .5, moisture: .4, rain: 0, nutrients: .3, shade: 0, light: .5, effectiveLight: .5,
      daylight: .5, flowX: 0, flowY: 0, windX: 0, windY: 0, season: 0, seasonName: "Spring", day: 0, year: 0
    };
  }
  const f = sampleEnvCell(env, x, y) || env.fields.find(Boolean) || {
    elevation: .5, latitude: 0, water: false, salinity: .02, waterType: "terrestrial", humus: .15, baseTemperature: .5, baseMoisture: .4,
    temperature: .5, moisture: .4, nutrients: .3, light: .5, shade: 0, rainMoisture: 0, flowX: 0, flowY: 0
  };
  const latitude = Number.isFinite(f.latitude) ? f.latitude : 0;
  const baseTemperature = Number.isFinite(f.baseTemperature) ? f.baseTemperature : .5;
  const season = env.seasonLock != null ? env.seasonLock : (Number.isFinite(env.season) ? env.season : 0);
  const clock = Number.isFinite(env.clock) ? env.clock : 0;
  const dayLength = Number.isFinite(env.dayLength) && env.dayLength > 0 ? env.dayLength : 28800;
  const seasonIndex = ((Math.floor(season) % 4) + 4) % 4;
  const dayPhase = (clock % dayLength) / dayLength;
  const solar = Math.max(0, Math.sin((dayPhase - .25) * Math.PI * 2));
  const seasonal = Math.sin(seasonIndex * Math.PI / 2) * (.08 + .16 * latitude);
  const temperature = clamp(baseTemperature + seasonal - (1 - solar) * (Number.isFinite(env.nightCooling) ? env.nightCooling : .42) - (f.shade || 0) * .045, 0, 1);
  const light = solar * (1 - latitude * .25);
  const rain = f.rainMoisture || 0;
  const moisture = Number.isFinite(f.moisture) ? clamp(f.moisture, .02, 1) : clamp((f.baseMoisture ?? .4) + rain, .02, 1);
  const shade = f.shade || 0;
  const wind = env.wind || { vx: 0, vy: 0 };
  const salinity = Number.isFinite(f.salinity) ? f.salinity : (f.water ? .55 : .02);
  return {
    ...f,
    latitude,
    salinity,
    waterType: f.waterType || (f.water ? (salinity >= .38 ? "saltwater" : "freshwater") : "terrestrial"),
    humus: Number.isFinite(f.humus) ? f.humus : (f.nutrients ?? .3) * .35,
    temperature,
    moisture,
    rain,
    shade,
    nutrients: Number.isFinite(f.nutrients) ? f.nutrients : .3,
    light,
    effectiveLight: light * (1 - shade * .65),
    daylight: solar,
    flowX: f.flowX || 0,
    flowY: f.flowY || 0,
    windX: wind.vx || 0,
    windY: wind.vy || 0,
    season,
    seasonName: SEASON_NAMES[seasonIndex],
    day: Number.isFinite(env.day) ? env.day : 0,
    year: Number.isFinite(env.year) ? env.year : 0
  };
}

export function advanceEnvironment(env, dt = 1) {
  env.clock += dt;
  const wind = env.wind || (env.wind = { baseAngle: .44, baseSpeed: .45, angle: .44, speed: .45, vx: .12, vy: .06, gust: 0 });
  wind.gust = Math.sin(env.clock * .00073) * .12 + Math.sin(env.clock * .0019) * .07;
  wind.angle = wind.baseAngle + Math.sin(env.clock * .00031) * .22;
  wind.speed = clamp(wind.baseSpeed + wind.gust, 0, 2.6);
  wind.vx = Math.cos(wind.angle) * wind.speed * .32;
  wind.vy = Math.sin(wind.angle) * wind.speed * .32;

  for (const cloud of env.clouds || []) {
    cloud.x += (wind.vx * (.75 + (cloud.id % 5) * .12) + Math.sin(env.clock * .0002 + cloud.id) * .03) * dt;
    cloud.y += (wind.vy * (.75 + (cloud.id % 5) * .12) + Math.cos(env.clock * .00017 + cloud.id) * .02) * dt;
    if (cloud.x < -env.width * .08) cloud.x = env.width * 1.08;
    if (cloud.x > env.width * 1.08) cloud.x = -env.width * .08;
    if (cloud.y < -env.height * .08) cloud.y = env.height * 1.08;
    if (cloud.y > env.height * 1.08) cloud.y = -env.height * .08;
    cloud.moisture = clamp(cloud.moisture + Math.sin(env.clock * .00013 + cloud.id) * .0008, .25, 1);
  }

  env.day = Math.floor(env.clock / env.dayLength);
  env.year = Math.floor(env.clock / (env.seasonLength * 4));
  if (env.seasonLock != null) env.season = env.seasonLock + .35;
  else env.season = (env.clock % (env.seasonLength * 4)) / env.seasonLength;

  const seasonIndex = ((Math.floor(env.season) % 4) + 4) % 4;
  const phase = (env.clock % env.seasonLength) / env.seasonLength;
  const dayPhase = (env.clock % env.dayLength) / env.dayLength;
  const solar = Math.max(0, Math.sin((dayPhase - .25) * Math.PI * 2));
  env.daylight = solar;

  // Dynamic localized rainstorms
  env.storms ??= [];
  const seasonalStormMult = seasonIndex === 0 ? 1.25 : seasonIndex === 2 ? 1.15 : seasonIndex === 3 ? .9 : .75;
  const spawnProb = (env.stormRate ?? .55) * seasonalStormMult * .00045 * dt;
  if (env.storms.length < 3 && nextEnvRandom(env) < spawnProb) {
    spawnRainstorm(env, null, null, { intensity: .55 + nextEnvRandom(env) * .45, duration: 900 + nextEnvRandom(env) * 1400 });
  }

  const cols = env.cols, rows = env.rows;
  const cellW = env.width / Math.max(1, cols), cellH = env.height / Math.max(1, rows);
  let sWrite = 0;
  for (let si = 0; si < env.storms.length; si++) {
    const st = env.storms[si];
    st.x += (wind.vx * 1.1 + (st.vx || 0) * .25) * dt;
    st.y += (wind.vy * 1.1 + (st.vy || 0) * .25) * dt;
    if (st.x < -st.radius) st.x = env.width + st.radius;
    if (st.x > env.width + st.radius) st.x = -st.radius;
    if (st.y < -st.radius) st.y = env.height + st.radius;
    if (st.y > env.height + st.radius) st.y = -st.radius;
    st.life -= dt;
    st.flash = Math.max(0, (st.flash || 0) - .06 * dt);
    if (st.intensity > .72 && nextEnvRandom(env) < .004 * dt) st.flash = 1;
    if (st.life > 0) {
      env.storms[sWrite++] = st;
      const envFade = Math.min(1, st.life / 160, (st.maxLife - st.life + 1) / 140);
      const rainAdd = .0038 * st.intensity * envFade * dt;
      const minX = clamp(Math.floor((st.x - st.radius) / cellW), 0, cols - 1);
      const maxX = clamp(Math.floor((st.x + st.radius) / cellW), 0, cols - 1);
      const minY = clamp(Math.floor((st.y - st.radius) / cellH), 0, rows - 1);
      const maxY = clamp(Math.floor((st.y + st.radius) / cellH), 0, rows - 1);
      const r2 = st.radius * st.radius;
      for (let gy = minY; gy <= maxY; gy++) {
        const cy = (gy + .5) * cellH, dy = cy - st.y;
        const rowOff = gy * cols;
        for (let gx = minX; gx <= maxX; gx++) {
          const cx = (gx + .5) * cellW, dx = cx - st.x;
          const d2 = dx * dx + dy * dy;
          if (d2 <= r2) {
            const falloff = 1 - Math.sqrt(d2) / st.radius;
            const f = env.fields[rowOff + gx];
            f.rainMoisture = clamp((f.rainMoisture || 0) + rainAdd * falloff, 0, .45);
          }
        }
      }
    }
  }
  env.storms.length = sWrite;

  const seasonalRain = Math.sin(seasonIndex * Math.PI / 2) * .035;
  const seasonalTempFactor = Math.sin(seasonIndex * Math.PI / 2);
  const nightCooling = Number.isFinite(env.nightCooling) ? env.nightCooling : .42;
  const rainDecay = Math.max(0, 1 - .0014 * dt);
  const pulseDecay = Math.max(0, 1 - .004 * dt);
  const mineralRate = .00004 * dt;

  for (let i = 0; i < env.fields.length; i++) {
    const f = env.fields[i];
    f.light = solar * (1 - f.latitude * .25);
    if (f.rainMoisture > 0) f.rainMoisture = f.rainMoisture * rainDecay;
    if (f.rainMoisture < .0005) f.rainMoisture = 0;
    if (f.nutrientPulse > 0) f.nutrientPulse = f.nutrientPulse * pulseDecay;
    if (f.nutrientPulse < .001) f.nutrientPulse = 0;
    // Ultra-slow baseline weathering/mineralization toward baseNutrients so dead zones eventually recover
    const baseN = f.baseNutrients ?? .35;
    if (f.nutrients < baseN) f.nutrients = Math.min(baseN, f.nutrients + mineralRate * (1 + (f.rainMoisture || 0) * 2));
    f.moisture = clamp(f.baseMoisture + seasonalRain + (f.water ? .08 : 0) + (f.rainMoisture || 0), .02, 1);
    f.temperature = clamp(f.baseTemperature + seasonalTempFactor * (.08 + .16 * f.latitude) - (1 - solar) * nightCooling - (f.shade || 0) * .045, 0, 1);
  }
  return {
    day: env.day,
    year: env.year,
    season: seasonIndex,
    seasonName: SEASON_NAMES[seasonIndex],
    daylight: solar,
    seasonProgress: phase,
    activeStorms: env.storms.length
  };
}

export function environmentSummary(env) {
  const n = Math.max(1, env.fields.length);
  let water = 0, moisture = 0, temp = 0, elev = 0, light = 0, nutrients = 0, shade = 0;
  for (let i = 0; i < env.fields.length; i++) {
    const f = env.fields[i];
    if (f.water) water++;
    moisture += f.moisture || 0;
    temp += f.temperature || 0;
    elev += f.elevation || 0;
    light += f.light || 0;
    nutrients += f.nutrients || 0;
    shade += f.shade || 0;
  }
  const sIdx = ((Math.floor(env.season || 0) % 4) + 4) % 4;
  return {
    preset: env.preset,
    landform: env.landform || "archipelago",
    day: env.day,
    year: env.year,
    season: sIdx,
    seasonName: SEASON_NAMES[sIdx],
    waterCoverage: water / n,
    meanMoisture: moisture / n,
    meanTemperature: temp / n,
    meanElevation: elev / n,
    meanLight: light / n,
    meanNutrients: nutrients / n,
    meanShade: shade / n,
    activeStorms: env.storms?.length || 0,
    windSpeed: env.wind?.speed || 0,
    windAngle: env.wind ? Math.round(((env.wind.angle * 180 / Math.PI) % 360 + 360) % 360) : 0,
    soilRecycled: env.soilRecycled || 0
  };
}
