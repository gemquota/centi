// Ray-cast perception and private, decaying world models. Controllers receive no omniscient population list.
let candOx = new Float64Array(128);
let candOy = new Float64Array(128);
let candRad = new Float64Array(128);
let candRef = new Array(128);

export function createVisionField(population, width, height, cellSize = 110) {
  const cols = Math.max(1, Math.ceil(width / cellSize));
  const rows = Math.max(1, Math.ceil(height / cellSize));
  const totalCells = cols * rows;
  const cellHead = new Int32Array(totalCells);
  cellHead.fill(-1);
  const living = [];
  for (let i = 0; i < population.length; i++) {
    const a = population[i];
    if (!a.dead) living.push(a);
  }
  const count = living.length;
  const cellNext = new Int32Array(count);
  const invCell = 1 / cellSize;
  for (let i = count - 1; i >= 0; i--) {
    const a = living[i];
    let gx = Math.floor(a.x * invCell) % cols;
    if (gx < 0) gx += cols;
    let gy = Math.floor(a.y * invCell) % rows;
    if (gy < 0) gy += rows;
    const ci = gy * cols + gx;
    cellNext[i] = cellHead[ci];
    cellHead[ci] = i;
  }
  return {
    living, cellHead, cellNext,
    seenStamp: new Int32Array(count),
    stamp: 0,
    width, height, cellSize, cols, rows
  };
}

export function castVision(agent, population, { rays = 9, range = 150, fieldOfView = Math.PI * .9, dt = 1, memoryDecay = .985, noise = 0, precision = 1, field = null } = {}) {
  const count = Math.max(3, Math.floor(rays) || 9);
  const heading = Math.atan2(agent.vy, agent.vx);
  const prior = agent.senses || [];
  const prec = Math.max(.35, precision);
  const ax = agent.x, ay = agent.y, aid = agent.id;
  let candCount = 0;

  if (field) {
    const { living, cellHead, cellNext, seenStamp, width, height, cellSize, cols, rows } = field;
    const halfW = width * 0.5, halfH = height * 0.5;
    const reach = Math.ceil(range / cellSize);
    const cx = Math.floor(ax / cellSize), cy = Math.floor(ay / cellSize);
    const stamp = ++field.stamp;
    const yStart = cy - reach, yEnd = cy + reach;
    const xStart = cx - reach, xEnd = cx + reach;
    for (let y = yStart; y <= yEnd; y++) {
      let wy = y % rows;
      if (wy < 0) wy += rows;
      const rowOff = wy * cols;
      for (let x = xStart; x <= xEnd; x++) {
        let wx = x % cols;
        if (wx < 0) wx += cols;
        let idx = cellHead[rowOff + wx];
        while (idx !== -1) {
          if (seenStamp[idx] !== stamp) {
            seenStamp[idx] = stamp;
            const other = living[idx];
            if (other.id !== aid && !other.dead) {
              let ox = other.x - ax, oy = other.y - ay;
              if (ox > halfW) ox -= width;
              else if (ox < -halfW) ox += width;
              if (oy > halfH) oy -= height;
              else if (oy < -halfH) oy += height;
              const rad = Math.max(2, (other.radius || other.traits?.size || 3)) * prec;
              const maxD = range + rad;
              if (ox * ox + oy * oy <= maxD * maxD) {
                if (candCount >= candOx.length) {
                  const nextLen = candOx.length * 2;
                  const nOx = new Float64Array(nextLen); nOx.set(candOx); candOx = nOx;
                  const nOy = new Float64Array(nextLen); nOy.set(candOy); candOy = nOy;
                  const nRad = new Float64Array(nextLen); nRad.set(candRad); candRad = nRad;
                  candRef.length = nextLen;
                }
                candOx[candCount] = ox;
                candOy[candCount] = oy;
                candRad[candCount] = rad;
                candRef[candCount] = other;
                candCount++;
              }
            }
          }
          idx = cellNext[idx];
        }
      }
    }
  } else {
    for (let i = 0; i < population.length; i++) {
      const other = population[i];
      if (other.id === aid || other.dead) continue;
      const ox = other.x - ax, oy = other.y - ay;
      const rad = Math.max(2, (other.radius || other.traits?.size || 3)) * prec;
      const maxD = range + rad;
      if (ox * ox + oy * oy <= maxD * maxD) {
        if (candCount >= candOx.length) {
          const nextLen = candOx.length * 2;
          const nOx = new Float64Array(nextLen); nOx.set(candOx); candOx = nOx;
          const nOy = new Float64Array(nextLen); nOy.set(candOy); candOy = nOy;
          const nRad = new Float64Array(nextLen); nRad.set(candRad); candRad = nRad;
          candRef.length = nextLen;
        }
        candOx[candCount] = ox;
        candOy[candCount] = oy;
        candRad[candCount] = rad;
        candRef[candCount] = other;
        candCount++;
      }
    }
  }

  const next = new Array(count);
  const decayFactor = dt === 1 ? memoryDecay : Math.pow(memoryDecay, dt);
  const startAngle = heading - fieldOfView * 0.5;
  const stepAngle = fieldOfView / (count - 1);
  let dx = Math.cos(startAngle), dy = Math.sin(startAngle);
  const cosStep = Math.cos(stepAngle), sinStep = Math.sin(stepAngle);
  let angle = startAngle;
  for (let i = 0; i < count; i++) {
    let hit = null, best = range, hitRadius = 3;
    for (let c = 0; c < candCount; c++) {
      const ox = candOx[c], oy = candOy[c];
      const along = ox * dx + oy * dy;
      if (along <= 0 || along > best) continue;
      const lateral = ox * dy - oy * dx;
      const radius = candRad[c];
      if (lateral <= radius && lateral >= -radius) {
        best = along;
        hit = candRef[c];
        hitRadius = radius;
      }
    }
    const old = prior[i];
    if (hit) {
      const n = noise ? ((Math.sin(aid * 17 + i * 31 + agent.age) * .5 + .5) - .5) * noise : 0;
      const dist = Math.max(0, best + n);
      next[i] = { visible: true, targetId: hit.id, distance: dist, bearing: angle - heading, x: hit.x, y: hit.y, vx: hit.vx, vy: hit.vy, size: hitRadius, confidence: 1, age: 0, kind: hit.kind || "boid", rayAngle: angle, maxRange: range, startX: ax, startY: ay, endX: ax + dx * dist, endY: ay + dy * dist };
    } else if (old && old.confidence > .025) {
      const confidence = old.confidence * decayFactor;
      const px = old.x + old.vx * dt, py = old.y + old.vy * dt;
      const rx = px - ax, ry = py - ay;
      next[i] = { visible: false, targetId: old.targetId, distance: Math.sqrt(rx * rx + ry * ry), bearing: Math.atan2(ry, rx) - heading, x: px, y: py, vx: old.vx, vy: old.vy, size: old.size, confidence, age: old.age + dt, kind: old.kind, rayAngle: old.rayAngle, maxRange: old.maxRange, startX: ax, startY: ay, endX: ax + dx * range, endY: ay + dy * range };
    } else {
      next[i] = { visible: false, targetId: null, distance: range, bearing: angle - heading, x: 0, y: 0, vx: 0, vy: 0, size: 0, confidence: 0, age: 0, kind: null, rayAngle: angle, maxRange: range, startX: ax, startY: ay, endX: ax + dx * range, endY: ay + dy * range };
    }
    angle += stepAngle;
    const ndx = dx * cosStep - dy * sinStep;
    dy = dx * sinStep + dy * cosStep;
    dx = ndx;
  }
  agent.senses = next;
  return next;
}
export function neuralSenseVector(agent, rays = 4, range = 300, maxSpeed = 10) {
  const senses = agent.senses || [];
  const sLen = senses.length;
  const maxRays = rays < 4 ? rays : 4;
  const senseSlots = maxRays * 8;
  const totalLen = senseSlots + 4 <= 36 ? senseSlots + 4 : 36;
  const out = new Array(totalLen);
  const invRange = 1 / range, invPi = 1 / Math.PI, invSpeed = 1 / maxSpeed, inv12 = 1 / 12;
  let k = 0;
  for (let i = 0; i < maxRays; i++) {
    const sourceIndex = rays <= 1 ? Math.floor((sLen - 1) / 2) : Math.round(i * (sLen - 1) / (rays - 1));
    const s = senses[sourceIndex];
    if (s && s.confidence) {
      const conf = s.confidence;
      out[k++] = conf;
      out[k++] = s.visible ? 1 : 0;
      const d = (s.distance || 0) * invRange;
      out[k++] = d < -1 ? -1 : d > 1 ? 1 : d;
      const b = (s.bearing || 0) * invPi;
      out[k++] = b < -1 ? -1 : b > 1 ? 1 : b;
      const vx = (s.vx || 0) * invSpeed;
      out[k++] = vx < -1 ? -1 : vx > 1 ? 1 : vx;
      const vy = (s.vy || 0) * invSpeed;
      out[k++] = vy < -1 ? -1 : vy > 1 ? 1 : vy;
      const sz = (s.size || 3) * inv12;
      out[k++] = sz < 0 ? 0 : sz > 1 ? 1 : sz;
      out[k++] = s.kind === "plant" ? 1 : 0;
    } else {
      out[k++] = 0;
      out[k++] = s && s.visible ? 1 : 0;
      out[k++] = 0;
      out[k++] = 0;
      out[k++] = 0;
      out[k++] = 0;
      out[k++] = 0;
      out[k++] = s && s.kind === "plant" ? 1 : 0;
    }
  }
  if (k < totalLen) out[k++] = agent.energy ?? 0;
  if (k < totalLen) out[k++] = agent.health ?? 1;
  if (k < totalLen) out[k++] = agent.injury ?? 0;
  if (k < totalLen) {
    const sp = Math.sqrt(agent.vx * agent.vx + agent.vy * agent.vy) * invSpeed;
    out[k++] = sp > 1 ? 1 : sp;
  }
  return out;
}
