// Boids Core: deterministic flock dynamics. No organism or laboratory imports.
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function extension(world,fn,args,fallback){if(typeof fn!=="function")return fallback;try{return fn(...args)??fallback}catch{world.extensionErrors=(world.extensionErrors||0)+1;return fallback}}
export function randomWorld(world){world.state=(Math.imul(world.state,1664525)+1013904223)>>>0;return world.state/4294967296}
export function createWorld(width,height,count=500,seed=7){const world={width,height,agents:[],seed:seed>>>0,state:seed>>>0,tick:0,nextId:count,births:0,deaths:0,extensionErrors:0};for(let i=0;i<count;i++){const a=randomWorld(world)*Math.PI*2,s=.65+randomWorld(world)*.7;world.agents.push({id:i,x:randomWorld(world)*width,y:randomWorld(world)*height,vx:Math.cos(a)*s,vy:Math.sin(a)*s,energy:.9+randomWorld(world)*.3,age:0,traits:{speed:.8+randomWorld(world)*.4,perception:.8+randomWorld(world)*.4,metabolism:.8+randomWorld(world)*.4,fertility:.8+randomWorld(world)*.4,hue:155+randomWorld(world)*85,segmentGrowth:.8+randomWorld(world)*.4}})}return world}
function freezeNeuralOnce(g) {
  if (!g || Object.isFrozen(g)) return g;
  const nodes = Array.isArray(g.nodes) ? Object.freeze(g.nodes.map(n => Object.isFrozen(n) ? n : Object.freeze({ ...n }))) : g.nodes;
  const connections = Array.isArray(g.connections) ? Object.freeze(g.connections.map(c => Object.isFrozen(c) ? c : Object.freeze({ ...c }))) : g.connections;
  return Object.freeze({ ...g, nodes, connections });
}
const agentView = a => Object.freeze({
  id: a.id, x: a.x, y: a.y, vx: a.vx, vy: a.vy, energy: a.energy, age: a.age,
  traits: Object.isFrozen(a.traits) ? a.traits : Object.freeze({ ...a.traits }),
  genome: a.genome, neural: freezeNeuralOnce(a.neural),
  fitness: a.fitness, survival: a.survival, mateAttractiveness: a.mateAttractiveness,
  strategy: a.strategy, groupId: a.groupId, directFitness: a.directFitness,
  relatedSuccess: a.relatedSuccess, health: a.health, injury: a.injury, dead: a.dead,
  mass: a.mass, massScale: a.massScale, radius: a.radius, senses: a.senses, parents: a.parents,
  activity: a.activity, activityTarget: a.activityTarget, waterTarget: a.waterTarget,
  thirst: a.thirst, nesting: a.nesting, feedProgress: a.feedProgress, feedPulse: a.feedPulse,
  feedCooldown: a.feedCooldown, feedTicks: a.feedTicks, spin: a.spin,
  waveVx: a.waveVx || 0, waveVy: a.waveVy || 0,
  activityNodeTarget: a.activityNodeTarget, bodyHeat: a.bodyHeat, coldStress: a.coldStress,
  ascensionTier: a.ascensionTier || 0, lifeStage: a.lifeStage, segments: a.segments,
  phenotype: a.phenotype, lastAttackTick: a.lastAttackTick, headSenseBoost: a.headSenseBoost, kind: a.kind,
  nestId: a.nestId ?? null, nestRole: a.nestRole ?? null,
  ridingParentId: a.ridingParentId ?? null, rideSegRatio: a.rideSegRatio ?? null,
  feelerTurn: a.feelerTurn || 0, jawLatchId: a.jawLatchId ?? null,
  hp: a.hp ?? null, maxHp: a.maxHp ?? null,
  constrictedBy: a.constrictedBy ?? null, constrictingId: a.constrictingId ?? null,
  gaitPhase: a.gaitPhase || 0,
  speciesGroup: a.speciesGroup ?? null
});
let simCellHead = new Int32Array(0);
let simCellNext = new Int32Array(0);
export function stepWorld(world, dt = 1, settings = {}) {
  const { width, height, agents } = world;
  const count = agents.length;
  const p = settings.perception ?? 68;
  const sep = settings.separation ?? 24;
  const align = settings.alignment ?? .035;
  const cohesion = settings.cohesion ?? .00055;
  const separate = settings.separationForce ?? .035;
  const useFlock = p > 0 || sep > 0;
  const p2 = p * p, sep2 = sep * sep;
  const cell = 80;
  let cols = 1, rows = 1;
  if (useFlock && count > 1) {
    cols = Math.max(1, Math.ceil(width / cell));
    rows = Math.max(1, Math.ceil(height / cell));
    const totalCells = cols * rows;
    if (simCellHead.length < totalCells) simCellHead = new Int32Array(totalCells);
    simCellHead.fill(-1, 0, totalCells);
    if (simCellNext.length < count) simCellNext = new Int32Array(count);
    for (let i = count - 1; i >= 0; i--) {
      const a = agents[i];
      const gx = Math.floor(a.x / cell), gy = Math.floor(a.y / cell);
      if (gx >= 0 && gx < cols && gy >= 0 && gy < rows) {
        const ci = gy * cols + gx;
        simCellNext[i] = simCellHead[ci];
        simCellHead[ci] = i;
      } else {
        simCellNext[i] = -1;
      }
    }
  }
  const next = [];
  const hasBehaviour = typeof settings.behaviour === "function";
  const hasEnergyCost = typeof settings.energyCost === "function";
  const maxTurnBase = settings.maxTurnRate ?? .12;
  const ceiling = settings.maxSpeed ?? 1.65;
  const maxAge = settings.maxAge ?? 22000;
  const tick = world.tick;
  const spinDecay = dt === 1 ? .86 : Math.pow(.86, dt);
  let livingCount = 0;

  for (let idx = 0; idx < count; idx++) {
    const a = agents[idx];
    if (a.dead) {
      if (a.consumedBy === -1) continue;
      next.push({ ...a, vx: 0, vy: 0 });
      continue;
    }
    let ax = 0, ay = 0, px = 0, py = 0, sx = 0, sy = 0, n = 0, sn = 0;
    if (useFlock && count > 1) {
      const cx = Math.floor(a.x / cell), cy = Math.floor(a.y / cell);
      const yMin = cy > 0 ? cy - 1 : 0;
      const yMax = cy + 1 < rows ? cy + 1 : rows - 1;
      const xMin = cx > 0 ? cx - 1 : 0;
      const xMax = cx + 1 < cols ? cx + 1 : cols - 1;
      const aX = a.x, aY = a.y;
      for (let gy = yMin; gy <= yMax; gy++) {
        const rowOff = gy * cols;
        for (let gx = xMin; gx <= xMax; gx++) {
          let bi = simCellHead[rowOff + gx];
          while (bi !== -1) {
            if (bi !== idx) {
              const b = agents[bi];
              const dx = b.x - aX, dy = b.y - aY;
              const d2 = dx * dx + dy * dy;
              if (d2 <= p2) {
                ax += b.vx; ay += b.vy; px += dx; py += dy; n++;
                if (d2 < sep2) {
                  const inv = 1 / (d2 + 8);
                  sx -= dx * inv; sy -= dy * inv; sn++;
                }
              }
            }
            bi = simCellNext[bi];
          }
        }
      }
    }
    let vx = a.vx, vy = a.vy;
    if (n) {
      const invN = 1 / n;
      vx += (ax * invN - vx) * align + (px * invN) * cohesion;
      vy += (ay * invN - vy) * align + (py * invN) * cohesion;
    }
    if (sn) { vx += sx * separate; vy += sy * separate; }
    let spinMag = 0;
    if (a.spin) {
      const spin = Math.max(-.48, Math.min(.48, a.spin)) * dt;
      spinMag = Math.abs(spin);
      const c = Math.cos(spin), s = Math.sin(spin), rotated = vx * c - vy * s;
      vy = vx * s + vy * c; vx = rotated;
      a.spin *= spinDecay;
      if (Math.abs(a.spin) < .0001) a.spin = 0;
    }
    // A tiny deterministic heading perturbation prevents symmetric groups from freezing.
    const wander = Math.sin(tick * .021 + a.id * 2.399963229728653) * .006;
    const wc = Math.cos(wander), ws = Math.sin(wander), wvx = vx * wc - vy * ws;
    vy = vx * ws + vy * wc; vx = wvx;

    let thrust = 1, activity = a.activity, view = null;
    if (hasBehaviour) {
      view = agentView(a);
      const control = extension(world, settings.behaviour, [view, Object.freeze({ neighbours: n, meanVx: n ? ax / n : 0, meanVy: n ? ay / n : 0 })], null);
      if (control) {
        const desiredHeading = Number(control.turn) || 0;
        const currentHeading = Math.atan2(vy, vx);
        const headingError = Math.atan2(Math.sin(desiredHeading - currentHeading), Math.cos(desiredHeading - currentHeading));
        const waveSpeed = Math.hypot(a.waveVx || 0, a.waveVy || 0);
        const spinAuthority = spinMag > .025 ? Math.max(.12, 1 - spinMag * 3.4) : 1;
        const waveAuthority = waveSpeed > .18 ? Math.max(.2, 1 - waveSpeed * .28) : 1;
        const turnLimit = maxTurnBase * Math.max(.25, a.traits.maneuverability || 1) * spinAuthority * waveAuthority * dt;
        const turnDelta = clamp(headingError, -turnLimit, turnLimit);
        const heading = currentHeading + turnDelta;
        const speedBeforeTurn = Math.sqrt(vx * vx + vy * vy);
        vx = Math.cos(heading) * speedBeforeTurn;
        vy = Math.sin(heading) * speedBeforeTurn;
        thrust = clamp(Number(control.thrust ?? 1), 0, 1.75);
        activity = Object.prototype.hasOwnProperty.call(control, "activity") ? control.activity : activity;
        if (Object.prototype.hasOwnProperty.call(control, "activityTarget")) a.activityTarget = control.activityTarget;
        if (Object.prototype.hasOwnProperty.call(control, "activityNodeTarget")) a.activityNodeTarget = control.activityNodeTarget;
        if (Object.prototype.hasOwnProperty.call(control, "waterTarget")) a.waterTarget = control.waterTarget;
        if (Object.prototype.hasOwnProperty.call(control, "thirst")) a.thirst = control.thirst;
        if (Object.prototype.hasOwnProperty.call(control, "nesting")) a.nesting = control.nesting;
        if (Object.prototype.hasOwnProperty.call(control, "feedCooldown")) a.feedCooldown = control.feedCooldown;
        if (Object.prototype.hasOwnProperty.call(control, "feedTicks")) a.feedTicks = control.feedTicks;
        if (control.stop) { vx = 0; vy = 0; thrust = 0; }
      }
    }
    const max = Math.min(ceiling, ceiling * (a.traits.speed || 1) * thrust * Math.max(.25, 1 - (a.injury || 0) * .55));
    let mag = Math.sqrt(vx * vx + vy * vy);
    if (mag < 1e-5) {
      const heading = ((a.id * 2.399963229728653 + tick * .017) % (Math.PI * 2));
      vx = Math.cos(heading); vy = Math.sin(heading); mag = 1;
    }
    if (thrust > 0) { const scale = max / mag; vx *= scale; vy *= scale; }
    else { vx = 0; vy = 0; }

    const metabolic = a.phenotype?.metabolicCost ?? (a.traits.metabolism || 1);
    const costs = hasEnergyCost ? extension(world, settings.energyCost, [view || agentView(a), dt], null) : null;
    const spent = typeof costs === "number" ? costs : costs?.total ?? .00055 * metabolic * dt;
    if (costs && typeof costs === "object") {
      const ledger = world.energySpent || (world.energySpent = {});
      for (const key in costs) {
        if (key !== "total") ledger[key] = (ledger[key] || 0) + costs[key];
      }
      ledger.total = (ledger.total || 0) + (costs.total || 0);
    }
    const energy = a.energy - Math.max(0, Number(spent) || 0), age = a.age + dt;
    if (energy <= 0 && a.kind === "centipede" && (a.segments || 1) > 1 && age <= maxAge) {
      const edge = Math.max(1, (a.radius || 2) * (a.massScale || 1) * 1.5);
      let lx = a.x + vx * 0.28 * dt, ly = a.y + vy * 0.28 * dt;
      if (lx < edge || lx > width - edge) { lx = clamp(lx, edge, width - edge); vx = -vx; }
      if (ly < edge || ly > height - edge) { ly = clamp(ly, edge, height - edge); vy = -vy; }
      next.push({ ...a, energy: 0, x: lx, y: ly, vx, vy, age, activity });
      livingCount++;
      continue;
    }
    if (energy <= 0 || age > maxAge) {
      world.deaths++;
      next.push({
        ...a,
        ...(a.kind === "centipede" ? { segments: 1, bodySegments: (a.bodySegments || []).slice(0, 1), segmentTrail: (a.segmentTrail || []).slice(0, 2) } : {}),
        energy: 0, health: 0, dead: true, vx: 0, vy: 0, deathTick: tick, initialMass: a.mass ?? 1, consumedBy: null
      });
      continue;
    }
    let nx = a.x + vx * dt, ny = a.y + vy * dt;
    const edge = Math.max(1, (a.radius || 2) * (a.massScale || 1) * 1.5);
    if (nx < edge || nx > width - edge) { nx = clamp(nx, edge, width - edge); vx = -vx; }
    if (ny < edge || ny > height - edge) { ny = clamp(ny, edge, height - edge); vy = -vy; }
    next.push({ ...a, x: nx, y: ny, vx, vy, energy, age, activity });
    livingCount++;
  }
  world.agents = next;
  world.tick += dt;
  if (settings.reproduction !== false && livingCount < (settings.maxPopulation ?? 1600) && Math.floor(world.tick / (settings.birthInterval ?? 90)) > Math.floor((world.tick - dt) / (settings.birthInterval ?? 90))) {
    const limit = Math.min(settings.birthsPerCycle ?? 4, world.agents.length);
    for (let i = 0; i < limit; i++) {
      const eligible = world.agents.filter(a => !a.dead && a.energy > .48 / ((a.traits.fertility || 1) * (a.traits.sexDrive ?? 1)));
      if (!eligible.length) break;
      const views = eligible.map(agentView), selected = extension(world, settings.selectParents, [views], null);
      const parent = eligible.find(a => a.id === selected?.first?.id) || eligible[i % eligible.length];
      let nearest = parent, bestD2 = Infinity;
      for (let j = 0; j < eligible.length; j++) {
        const b = eligible[j];
        if (b === parent) continue;
        const dx = b.x - parent.x, dy = b.y - parent.y, d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; nearest = b; }
      }
      const chosenMate = eligible.find(a => a.id === selected?.second?.id);
      const mate = chosenMate && chosenMate !== parent ? chosenMate : nearest;
      parent.energy -= .075;
      world.energySpent ??= {};
      world.energySpent.reproduction = (world.energySpent.reproduction || 0) + .075;
      const baseAngle = randomWorld(world) * Math.PI * 2;
      const parentR = Math.max(2, (parent.radius || 2) * (parent.massScale || 1));
      const clearDist = Math.max(8, parentR * 1.45 + 4);
      let birthX = clamp(parent.x + Math.cos(baseAngle) * clearDist, 0, width);
      let birthY = clamp(parent.y + Math.sin(baseAngle) * clearDist, 0, height);
      for (let attempt = 0; attempt < 12; attempt++) {
        const tryAngle = baseAngle + (attempt / 12) * Math.PI * 2;
        const dist = clearDist + (attempt % 3) * 4;
        const cx = clamp(parent.x + Math.cos(tryAngle) * dist, 0, width);
        const cy = clamp(parent.y + Math.sin(tryAngle) * dist, 0, height);
        let clear = true;
        for (let k = 0; k < world.agents.length; k++) {
          const other = world.agents[k];
          if (other.dead) continue;
          const or = Math.max(2, (other.radius || 2) * (other.massScale || 1)) + 2.5;
          if ((other.x - cx) ** 2 + (other.y - cy) ** 2 < or * or) { clear = false; break; }
          const segs = other.bodySegments;
          if (segs) {
            for (let s = 1; s < segs.length; s++) {
              const sr = or * 0.45;
              if ((segs[s].x - cx) ** 2 + (segs[s].y - cy) ** 2 < sr * sr) { clear = false; break; }
            }
            if (!clear) break;
          }
        }
        if (clear) { birthX = cx; birthY = cy; break; }
      }
      const angle = Math.atan2(birthY - parent.y, birthX - parent.x);
      const traits = extension(world, settings.inheritTraits, [{ ...parent.traits }, { ...mate.traits }], { ...parent.traits });
      const inherited = extension(world, settings.inheritOrganism, [agentView(parent), agentView(mate)], {});
      world.agents.push({
        ...parent, ...inherited, id: world.nextId++,
        x: birthX,
        y: birthY,
        vx: parent.vx + Math.cos(angle) * .2,
        vy: parent.vy + Math.sin(angle) * .2,
        energy: .62, age: 0, traits, parents: [parent.id, mate.id]
      });
      world.births++;
      livingCount++;
    }
  }
  return { births: world.births, deaths: world.deaths, population: livingCount };
}
export function snapshotWorld(world){return JSON.parse(JSON.stringify(world))}
export function restoreWorld(snapshot) {
  const source = typeof snapshot === "string" ? JSON.parse(snapshot) : snapshot;
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    throw new TypeError("A world snapshot object is required");
  }
  const world = JSON.parse(JSON.stringify(source));
  const finite = (value, name) => {
    if (!Number.isFinite(value)) throw new TypeError("Invalid world snapshot: " + name);
  };
  finite(world.width, "width");
  finite(world.height, "height");
  finite(world.tick, "tick");
  if (world.width <= 0 || world.height <= 0 || world.tick < 0) {
    throw new RangeError("Invalid world dimensions or tick");
  }
  for (const key of ["seed", "state", "nextId"]) {
    if (!Number.isSafeInteger(world[key]) || world[key] < 0) {
      throw new TypeError("Invalid world snapshot: " + key);
    }
  }
  if (world.seed > 0xffffffff || world.state > 0xffffffff) {
    throw new RangeError("World RNG values must be uint32");
  }
  if (!Array.isArray(world.agents)) throw new TypeError("Invalid world snapshot: agents");
  const ids = new Set();
  for (const agent of world.agents) {
    if (!agent || !Number.isSafeInteger(agent.id) || ids.has(agent.id)) {
      throw new TypeError("Invalid world snapshot: duplicate or invalid organism id");
    }
    ids.add(agent.id);
    for (const key of ["x", "y", "vx", "vy", "energy", "age"]) finite(agent[key], "agent." + key);
    if (!agent.traits || typeof agent.traits !== "object" || Array.isArray(agent.traits)) {
      throw new TypeError("Invalid world snapshot: agent.traits");
    }
  }
  world.births ??= 0;
  world.deaths ??= 0;
  world.extensionErrors ??= 0;
  return world;
}
