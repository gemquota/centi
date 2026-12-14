// Heritable modular plant development: typed chromosome, regulatory expression,
// five ecological guilds, chemical/physical defenses, canopy shading, luminous fruiting,
// endozoochory dispersal, seasonal phenology, and spore dispersal.
import { encodeChromosome, decodeChromosome, mutateChromosome } from "./genome.js";

const PLANT_TRAITS = Object.freeze([
  "growth", "branching", "rooting", "shadeTolerance", "droughtTolerance",
  "sporeRate", "dispersal", "longevity", "waterAffinity", "lightAffinity",
  "pigment", "leafSize",
  "toxicity", "thorns", "fruitRichness", "canopyHeight", "bioluminescence",
  "salinityTolerance", "saprotrophy"
]);

export const PLANT_GUILDS = Object.freeze({
  "lantern-canopy": {
    id: "lantern-canopy",
    form: "tree",
    habit: "Broadleaf Canopy Tree",
    label: "Lantern Canopy",
    role: "Tall shade-casting broadleaf canopy tree with cyan-mint twilight glow",
    accent: "#38f2c7",
    pigment: 162,
    biases: { canopyHeight: 1.62, branching: 1.12, leafSize: 1.08, bioluminescence: 1.25, longevity: 1.45, toxicity: .18, thorns: .2, fruitRichness: .45, waterAffinity: .62, lightAffinity: .88, shadeTolerance: .32, salinityTolerance: .12, saprotrophy: .08 }
  },
  "star-cypress": {
    id: "star-cypress",
    form: "tree",
    habit: "Conifer Spire Tree",
    label: "Star Cypress",
    role: "Tall tiered evergreen spire tree thriving on elevated ridges with resinous cones",
    accent: "#5be09d",
    pigment: 146,
    biases: { canopyHeight: 1.75, longevity: 1.65, droughtTolerance: 1.18, rooting: 1.25, branching: .92, leafSize: .72, bioluminescence: .95, thorns: .35, toxicity: .24, fruitRichness: .38, waterAffinity: .45, lightAffinity: .92, shadeTolerance: .28, salinityTolerance: .15, saprotrophy: .06 }
  },
  "thornbriar": {
    id: "thornbriar",
    form: "bush",
    habit: "Thorny Bush",
    label: "Thornbriar",
    role: "Spiny defensive shrub/bush that recoils and injures unarmored grazers",
    accent: "#ff6e78",
    pigment: 128,
    biases: { thorns: 1.55, droughtTolerance: 1.2, rooting: 1.15, branching: .98, canopyHeight: .72, bioluminescence: .75, toxicity: .28, fruitRichness: .32, leafSize: .68, waterAffinity: .42, salinityTolerance: .24, saprotrophy: .08 }
  },
  "nectarbulb": {
    id: "nectarbulb",
    form: "bush",
    habit: "Flowering Berry Bush",
    label: "Nectarbulb",
    role: "Luminous fruiting bush co-evolving with frugivores for seed dispersal",
    accent: "#ffca64",
    pigment: 44,
    biases: { fruitRichness: 1.6, bioluminescence: 1.5, growth: 1.12, dispersal: 1.15, branching: 1.08, toxicity: .12, thorns: .14, canopyHeight: .65, leafSize: .82, waterAffinity: .6, salinityTolerance: .14, saprotrophy: .08 }
  },
  "venomfern": {
    id: "venomfern",
    form: "fern",
    habit: "Shade Understory Fern",
    label: "Venomfern",
    role: "Shade-tolerant understory fronds carrying bioluminescent alkaloids",
    accent: "#c97dff",
    pigment: 278,
    biases: { toxicity: 1.55, shadeTolerance: 1.45, bioluminescence: 1.35, canopyHeight: .38, thorns: .22, fruitRichness: .25, lightAffinity: .35, waterAffinity: .74, leafSize: .88, salinityTolerance: .12, saprotrophy: .22 }
  },
  "tide-reed": {
    id: "tide-reed",
    form: "freshwater-aquatic",
    habit: "Freshwater Semi-Aquatic",
    label: "Tide Reed",
    role: "Freshwater riverbank and lakeshore reeds & floating pads bending with currents",
    accent: "#4cd8ff",
    pigment: 192,
    biases: { waterAffinity: 1.62, dispersal: 1.45, rooting: 1.32, growth: 1.18, bioluminescence: 1.1, canopyHeight: .82, thorns: .2, toxicity: .22, fruitRichness: .55, leafSize: .68, salinityTolerance: .14, saprotrophy: .12 }
  },
  "salt-mangrove": {
    id: "salt-mangrove",
    form: "saltwater-aquatic",
    habit: "Saltwater Semi-Aquatic",
    label: "Brine Mangrove",
    role: "Halophyte coastal stilt-rooted shrub & kelp-fronds thriving in brackish and saltwater shallows",
    accent: "#2de2b8",
    pigment: 174,
    biases: { waterAffinity: 1.72, salinityTolerance: 1.68, rooting: 1.55, branching: 1.18, droughtTolerance: .85, bioluminescence: 1.05, canopyHeight: .92, thorns: .28, toxicity: .25, fruitRichness: .35, leafSize: .78, dispersal: 1.35, saprotrophy: .14 }
  },
  "sporecap-fungus": {
    id: "sporecap-fungus",
    form: "mushroom",
    habit: "Saprotrophic Mushroom",
    label: "Sporecap Mushroom",
    role: "Bioluminescent umbrella mushroom fruiting rapidly over rotting carcasses and damp humus",
    accent: "#f4b982",
    pigment: 34,
    biases: { saprotrophy: 1.65, shadeTolerance: 1.65, sporeRate: 1.55, dispersal: 1.42, growth: 1.25, lightAffinity: .22, canopyHeight: .26, branching: .52, leafSize: .76, waterAffinity: .88, toxicity: .62, thorns: .08, fruitRichness: .18, bioluminescence: 1.48, salinityTolerance: .1 }
  },
  "shelf-mycelium": {
    id: "shelf-mycelium",
    form: "fungus",
    habit: "Decomposer Shelf Fungus",
    label: "Mycelial Bracket",
    role: "Branching hyphal mat and tiered bracket fungus accelerating carcass & deadwood breakdown",
    accent: "#9bf2b8",
    pigment: 112,
    biases: { saprotrophy: 1.85, shadeTolerance: 1.78, branching: 1.28, rooting: 1.35, sporeRate: 1.4, growth: 1.18, lightAffinity: .18, canopyHeight: .22, leafSize: .68, waterAffinity: .82, toxicity: .48, thorns: .08, fruitRichness: .12, bioluminescence: 1.38, salinityTolerance: .12 }
  }
});

export const PLANT_GUILD_IDS = Object.freeze(Object.keys(PLANT_GUILDS));

const defaults = {
  growth: .8, branching: .5, rooting: .7, shadeTolerance: .4, droughtTolerance: .5,
  sporeRate: .35, dispersal: .6, longevity: 1, waterAffinity: .7, lightAffinity: .7,
  pigment: 145, leafSize: .7,
  toxicity: .25, thorns: .25, fruitRichness: .45, canopyHeight: .75, bioluminescence: .85,
  salinityTolerance: .18, saprotrophy: .12
};

const regulatoryTargets = Object.freeze([0, 1, 2, 5, 8, 9, 12, 14]);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function isFungalGuild(guildOrPlant) {
  const g = typeof guildOrPlant === "string" ? guildOrPlant : (guildOrPlant?.guild || classifyPlantGuild(guildOrPlant?.traits));
  return g === "sporecap-fungus" || g === "shelf-mycelium";
}

export function isAquaticGuild(guildOrPlant) {
  const g = typeof guildOrPlant === "string" ? guildOrPlant : (guildOrPlant?.guild || classifyPlantGuild(guildOrPlant?.traits));
  return g === "tide-reed" || g === "salt-mangrove";
}

export function classifyPlantGuild(traits = {}) {
  const t = traits || defaults;
  const sapro = t.saprotrophy ?? .12;
  const sal = t.salinityTolerance ?? .18;
  const scores = [
    ["salt-mangrove", sal * 1.45 + (t.waterAffinity ?? .7) * .85 + (t.rooting ?? .7) * .25],
    ["tide-reed", (t.waterAffinity ?? .7) * 1.15 + (t.dispersal ?? .6) * .45 - sal * .65 - (t.droughtTolerance ?? .5) * .35],
    ["shelf-mycelium", sapro * 1.35 + (t.branching ?? .5) * .55 + (t.shadeTolerance ?? .4) * .45 - (t.lightAffinity ?? .7) * .3],
    ["sporecap-fungus", sapro * 1.28 + (t.sporeRate ?? .35) * .5 + (t.bioluminescence ?? .85) * .35 - (t.lightAffinity ?? .7) * .25],
    ["venomfern", (t.toxicity ?? .25) * 1.35 + (t.shadeTolerance ?? .4) * .55 - sapro * .3],
    ["thornbriar", (t.thorns ?? .25) * 1.35 + (t.droughtTolerance ?? .5) * .35],
    ["nectarbulb", (t.fruitRichness ?? .45) * 1.3 + (t.bioluminescence ?? .85) * .35],
    ["star-cypress", (t.canopyHeight ?? .75) * 1.12 + (t.longevity ?? 1) * .42 + (t.droughtTolerance ?? .5) * .28 - (t.bioluminescence ?? .85) * .12],
    ["lantern-canopy", (t.canopyHeight ?? .75) * 1.15 + (t.branching ?? .5) * .4 + (t.bioluminescence ?? .85) * .25]
  ];
  let best = "lantern-canopy", bestScore = -Infinity;
  for (let i = 0; i < scores.length; i++) {
    if (scores[i][1] > bestScore) { bestScore = scores[i][1]; best = scores[i][0]; }
  }
  return best;
}

export function createPlantGenome(random = Math.random, source = null, guildId = null) {
  const guildSpec = guildId && PLANT_GUILDS[guildId] ? PLANT_GUILDS[guildId] : null;
  const traits = {};
  for (const k of PLANT_TRAITS) {
    const base = source?.traits?.[k] ?? (guildSpec ? (k === "pigment" ? guildSpec.pigment : guildSpec.biases[k] ?? defaults[k]) : defaults[k]);
    traits[k] = k === "pigment"
      ? clamp(base + (random() - .5) * 28, 0, 360)
      : clamp(base + (random() - .5) * .24, .05, 2);
  }
  const genes = PLANT_TRAITS.map((name, locus) => ({ type: "trait", locus, name, value: traits[name] }));
  for (const target of regulatoryTargets) {
    genes.push({ type: "regulator", locus: PLANT_TRAITS.length + target, target, value: (random() - .5) * .5 });
  }
  return {
    version: 2,
    guild: guildSpec ? guildSpec.id : classifyPlantGuild(traits),
    traits,
    chromosome: encodeChromosome(genes),
    regulators: genes.filter(g => g.type === "regulator"),
    nodes: [],
    spores: 0
  };
}

export function inheritPlantGenome(a, b, random = Math.random) {
  const A = decodeChromosome(a.chromosome);
  const B = new Map(decodeChromosome(b.chromosome).map(g => [g.type + ":" + g.locus, g]));
  const genes = A.map(g => {
    const mate = B.get(g.type + ":" + g.locus);
    const value = mate && random() < .5 ? mate.value : g.value;
    const mutated = random() < .09
      ? value + (random() - .5) * (g.type === "trait" && g.name === "pigment" ? 24 : .22)
      : value;
    return g.type === "trait"
      ? { ...g, value: g.name === "pigment" ? clamp(mutated, 0, 360) : clamp(mutated, .05, 2) }
      : { ...g, value: clamp(mutated, -1, 1) };
  });
  const chromosome = mutateChromosome(encodeChromosome(genes), { rate: .015, random });
  const expressed = decodeChromosome(chromosome);
  const traits = { ...defaults };
  for (const g of expressed) {
    if (g.type === "trait" && PLANT_TRAITS.includes(g.name)) traits[g.name] = g.value;
  }
  return {
    version: 2,
    guild: classifyPlantGuild(traits),
    traits,
    chromosome,
    regulators: expressed.filter(g => g.type === "regulator"),
    nodes: [],
    spores: 0
  };
}

export function germinatePlant(x, y, genome, random = Math.random) {
  const traits = { ...defaults, ...(genome?.traits || {}) };
  const guild = genome?.guild || classifyPlantGuild(traits);
  return {
    id: Math.floor(random() * 0x7fffffff),
    x,
    y,
    age: 0,
    energy: .45,
    health: 1,
    genome,
    traits,
    guild,
    localShade: 0,
    localNutrients: .5,
    localMoisture: .5,
    nodes: [{ id: 0, parent: null, x: 0, y: 0, length: 2, angle: -Math.PI / 2, age: 0, order: 0 }],
    nextNodeId: 1,
    sporeCooldown: 120,
    kind: "plant"
  };
}

export function growPlant(plant, environment, dt = 1, random = Math.random) {
  plant.nodes = Array.isArray(plant.nodes) ? plant.nodes.filter(node => node && Number.isFinite(node.id)) : [];
  if (!plant.nodes.length) {
    plant.nodes = [{ id: 0, parent: null, x: 0, y: 0, length: 2, angle: -Math.PI / 2, age: 0, order: 0 }];
    plant.nextNodeId = Math.max(1, Number(plant.nextNodeId) || 1);
  } else if (!Number.isFinite(plant.nextNodeId)) {
    plant.nextNodeId = Math.max(...plant.nodes.map(node => node.id)) + 1;
  }
  const t = plant.traits || defaults;
  if (!plant.guild) plant.guild = classifyPlantGuild(t);
  const reg = plant.genome?.regulators || [];
  const regulate = i => {
    for (let r = 0; r < reg.length; r++) if (reg[r].target === i) return Math.max(.2, 1 + (reg[r].value || 0));
    return 1;
  };
  const rawLight = environment.light ?? .5;
  const shade = clamp(plant.localShade ?? environment.shade ?? 0, 0, 1);
  const light = rawLight * (1 - shade * .72);
  const water = environment.moisture ?? .5;
  const temp = environment.temperature ?? .5;
  const nutrients = environment.nutrients ?? .5;
  const salinity = Number.isFinite(environment.salinity) ? environment.salinity : .02;
  const humus = Number.isFinite(environment.humus) ? environment.humus : nutrients * .35;
  const saproBoost = clamp(plant.localDetritusBoost || environment.detritusBoost || 0, 0, 1.5);
  const isFungal = isFungalGuild(plant.guild) || (t.saprotrophy ?? .12) > .95;
  const seasonIdx = ((Math.floor(environment.season ?? 0) % 4) + 4) % 4;
  // Spring surge (1.18), Summer steady (1.05), Autumn moderate (.92), Winter slowdown (.68); fungi peak in damp Autumn
  const seasonalGrowth = isFungal
    ? (seasonIdx === 2 ? 1.32 : seasonIdx === 0 ? 1.12 : seasonIdx === 1 ? .96 : .78)
    : (seasonIdx === 0 ? 1.18 : seasonIdx === 1 ? 1.05 : seasonIdx === 2 ? .92 : .68);
  plant.localNutrients = nutrients;
  plant.localMoisture = water;
  plant.localSalinity = salinity;

  const waterFit = Math.max(.05, 1 - Math.abs(water - (t.waterAffinity ?? .7)) * .85 + (t.rooting ?? .7) * (1 - water) * .18);
  const salinityPref = clamp((t.salinityTolerance ?? .18) * .55, 0, 1);
  const saltMismatch = Math.max(0, Math.abs(salinity - salinityPref) - .22);
  const salinityFit = clamp(1 - saltMismatch * (isFungal ? .95 : 1.12), .12, 1.18);
  const lightFit = isFungal
    ? clamp(.65 + shade * .35 + (1 - light) * .25, .45, 1.25)
    : Math.max(.05, 1 - Math.abs(light - (t.lightAffinity ?? .7)) * .9 + (1 - light) * (t.shadeTolerance ?? .4) * .45 - shade * Math.max(0, .55 - (t.shadeTolerance ?? .4)) * .55);
  const substrateBoost = isFungal
    ? (.48 + nutrients * .75 + humus * .85 + saproBoost * .95)
    : (.35 + nutrients + humus * .18);
  const defenseUpkeep = ((t.toxicity ?? .25) * .000045 + (t.thorns ?? .25) * .00004 + (t.bioluminescence ?? .85) * .000025) * dt;
  const stress = Math.max(0, .22 - water * (t.droughtTolerance ?? .5) * .5) + (environment.water && (t.waterAffinity ?? .7) < 1.05 ? .14 : 0) + saltMismatch * .06;
  const gain = Math.max(0, (t.growth ?? .8) * regulate(0) * .00138 * seasonalGrowth * waterFit * salinityFit * lightFit * substrateBoost * Math.max(.15, 1 - Math.abs(temp - .55))) * dt;
  const nutrientUptake = gain * (isFungal ? .18 : (.42 + (t.fruitRichness ?? .45) * .12));

  plant.energy = clamp((plant.energy || 0) + gain - stress * .0006 * dt - defenseUpkeep, 0, 1.55);
  plant.age += dt;
  plant.sporeCooldown -= dt;
  for (let i = 0; i < plant.nodes.length; i++) plant.nodes[i].age = (plant.nodes[i].age || 0) + dt;

  const cap = Math.min(72, 5 + Math.floor(plant.energy * 24 * (t.branching ?? .5) * regulate(1)));
  if (plant.energy > .52 && plant.nodes.length < cap && random() < Math.min(.9, gain * 55 + (.0004 * (t.branching ?? .5) * regulate(1))) * dt) {
    const childCounts = new Map();
    for (let i = 0; i < plant.nodes.length; i++) {
      const par = plant.nodes[i].parent;
      if (par != null) childCounts.set(par, (childCounts.get(par) || 0) + 1);
    }
    const parents = plant.nodes.filter(parent => (childCounts.get(parent.id) || 0) < 6);
    const parentPool = parents.length ? parents : plant.nodes;
    const parentIndex = Math.min(parentPool.length - 1, Math.max(0, Math.floor((Number(random()) || 0) * parentPool.length)));
    const parent = parentPool[parentIndex] || plant.nodes[0];
    if (!parent || !Number.isFinite(parent.id)) return { spores: 0, stress, biomass: 0, nutrientUptake };
    const occupied = new Set();
    for (let i = 0; i < plant.nodes.length; i++) {
      if (plant.nodes[i].parent === parent.id) occupied.add(plant.nodes[i].direction);
    }
    const available = [0, 1, 2, 3, 4, 5].filter(direction => !occupied.has(direction));
    if (available.length) {
      const direction = available[Math.floor(random() * available.length)];
      const angle = direction * Math.PI / 3;
      const length = 2.8 + (t.growth ?? .8) * 5 * (.75 + (t.canopyHeight ?? .75) * .25);
      // Fruit probability scales with fruitRichness, soil nutrients, and Summer/Autumn fruiting peak
      const seasonFruitBoost = seasonIdx === 2 ? 1.65 : seasonIdx === 1 ? 1.25 : 1;
      const fruitChance = Math.min(.42, .035 * Math.max(1, (t.fruitRichness ?? .45) * 2.1 * seasonFruitBoost * (.6 + nutrients)));
      const hasFruit = random() < fruitChance;
      const fruitEnergy = 3.8 * (.8 + (t.fruitRichness ?? .45) * .45);
      plant.nodes.push({
        id: plant.nextNodeId++,
        parent: parent.id,
        x: (Number(parent.x) || 0) + Math.cos(angle) * length,
        y: (Number(parent.y) || 0) + Math.sin(angle) * length,
        length,
        angle,
        direction,
        age: 0,
        order: (Number(parent.order) || 0) + 1,
        fruit: hasFruit ? { food: .22 + (t.fruitRichness ?? .45) * .12, energy: fruitEnergy, glow: t.bioluminescence ?? .85 } : null
      });
      plant.energy -= .012;
    }
  }
  let biomass = 0;
  for (let i = 0; i < plant.nodes.length; i++) biomass += (plant.nodes[i].length || 2) * .015;
  return { spores: 0, stress, biomass, nutrientUptake };
}

export function applyPlantDefenseOnBite(plant, agent, bite, { isFruit = false, random = Math.random } = {}) {
  if (!plant || !agent || !(bite > 0)) return { nutritionMult: 1, thornDamage: 0, toxinAdded: 0, seedIngested: false };
  const pt = plant.traits || defaults;
  const at = agent.traits || {};
  const thorns = pt.thorns ?? .25;
  const toxicity = pt.toxicity ?? .25;
  const defense = at.defense ?? 1;
  const toxinRes = at.toxinResistance ?? .35;
  const frugivory = at.frugivory ?? .45;

  let thornDamage = 0;
  // Ripe fruits evolved to invite dispersal and bypass most stem thorns
  const effectiveThorns = isFruit ? thorns * .25 : thorns;
  if (effectiveThorns > .45) {
    const netSpines = Math.max(0, effectiveThorns - defense * .42);
    thornDamage = netSpines * bite * .085;
    if (thornDamage > 0) {
      agent.health = Math.max(.08, (agent.health ?? 1) - thornDamage);
      agent.injury = Math.min(1, (agent.injury || 0) + thornDamage * .75);
      const dx = agent.x - plant.x, dy = agent.y - plant.y, d = Math.hypot(dx, dy) || 1;
      const recoil = Math.min(.75, netSpines * .22);
      agent.vx = (agent.vx || 0) + (dx / d) * recoil;
      agent.vy = (agent.vy || 0) + (dy / d) * recoil;
    }
  }

  let toxinAdded = 0;
  const effectiveToxicity = isFruit ? toxicity * .2 : toxicity;
  if (effectiveToxicity > .42) {
    const netToxin = Math.max(0, effectiveToxicity - toxinRes * .85);
    toxinAdded = netToxin * bite * .32;
    if (toxinAdded > 0) {
      agent.toxinLoad = Math.min(1, (agent.toxinLoad || 0) + toxinAdded);
    }
  }

  let seedIngested = false;
  let nutritionMult = 1;
  if (isFruit) {
    nutritionMult = 1 + frugivory * .42;
    agent.carriedSeeds ??= [];
    if (agent.carriedSeeds.length < 3 && plant.genome && random() < Math.min(.75, .28 + (pt.fruitRichness ?? .45) * .28)) {
      agent.carriedSeeds.push({
        genome: inheritPlantGenome(plant.genome, plant.genome, random),
        sourcePlantId: plant.id,
        timer: 160 + Math.floor(random() * 240)
      });
      seedIngested = true;
    }
  }

  return { nutritionMult, thornDamage, toxinAdded, seedIngested };
}

export function classifyPlantStage(plant) {
  const age = plant.age || 0, life = (plant.traits?.longevity || 1) * 12 * 14400;
  if (age < 100) return "seedling";
  if (age < 650) return "juvenile";
  if (age > life * .76) return "senescent";
  return "mature";
}

const clampPhenology = (value, min, max) => Math.max(min, Math.min(max, value));

export function advancePlantPhenology(plant, dt = 1, dayLength = 28800) {
  const length = Math.max(1, Number(dayLength) || 28800), before = plant.phenologyTicks || 0;
  plant.phenologyTicks = before + Math.max(0, dt);
  const cycle = length * 8, previousCycle = Math.floor(before / cycle), currentCycle = Math.floor(plant.phenologyTicks / cycle);
  const cycleTick = plant.phenologyTicks % cycle, day = Math.floor(cycleTick / length), dayProgress = (cycleTick % length) / length;
  const releaseSpores = currentCycle > previousCycle;
  plant.phenologyCycle = currentCycle; plant.phenologyDay = day; plant.phenologyProgress = dayProgress;
  if (releaseSpores) plant.lastSporeCycle = currentCycle;
  return plantPhenology(plant, length, releaseSpores);
}

export function plantPhenology(plant, dayLength = 28800, releaseSpores = false, seasonIndex = null) {
  const length = Math.max(1, Number(dayLength) || 28800), cycle = (plant.phenologyTicks || 0) % (length * 8);
  const day = Math.floor(cycle / length), progress = (cycle % length) / length;
  const base = clampPhenology(Number(plant.traits?.pigment ?? 145), 0, 360);
  const bloom = clampPhenology(cycle / (length * 6), 0, 1);
  // Preserve exact day 0..6 hue contract while providing an optional seasonal hue shift for visual foliage
  const hue = (base + (28 - base) * bloom + 360) % 360;
  const seasonShift = seasonIndex === 0 ? 8 : seasonIndex === 1 ? 0 : seasonIndex === 2 ? -34 : 26;
  const visualHue = ((hue + (seasonIndex == null ? 0 : seasonShift)) % 360 + 360) % 360;
  const tubeProgress = day < 6 ? 0 : day === 6 ? progress : 1;
  const daylight = clampPhenology(Number(plant.currentDaylight ?? .5), 0, 1);
  const glow = day === 6 ? clampPhenology((.28 - daylight) / .28, 0, 1) * tubeProgress : 0;
  const bio = clampPhenology(Number(plant.traits?.bioluminescence ?? .85), .1, 2);
  // Ambient twilight bioluminescence rises smoothly as daylight fades
  const twilightGlow = Math.max(glow, clampPhenology((.55 - daylight) / .55, 0, 1) * .48 * Math.min(1.4, bio));
  return { day, progress, hue, visualHue, bloom, tubeProgress, glow, twilightGlow, releaseSpores };
}
