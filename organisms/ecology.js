// Optional first-pass habitat and plant-resource extension.
export function createHabitat(width,height,seed=13){
 let s=seed>>>0;const rand=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
 const cols=28,rows=18,fields=[];for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const lat=Math.abs(y/(rows-1)-.5)*2,river=.5+.16*Math.sin(x/cols*Math.PI*2)+.05*Math.sin(x/cols*Math.PI*5),wet=Math.max(0,1-Math.abs(y/(rows-1)-river)/.22);fields.push({temperature:Math.max(0,1-lat*.72+(rand()-.5)*.1),moisture:Math.min(1,.16+wet*.72+(rand()-.5)*.12),nutrients:.25+wet*.35+rand()*.35})}
 const plants=Array.from({length:Math.floor(width*height/18000)},()=>({x:rand()*width,y:rand()*height,energy:.5+rand()*.5,size:2+rand()*3}));
 return{width,height,cols,rows,fields,plants,seed,state:s};
}
export function sampleHabitat(h,x,y){const gx=Math.max(0,Math.min(h.cols-1,Math.floor(x/h.width*h.cols))),gy=Math.max(0,Math.min(h.rows-1,Math.floor(y/h.height*h.rows)));return h.fields[gy*h.cols+gx]}
let ecoCellHead = new Int32Array(0);
let ecoCellNext = new Int32Array(0);
const ecoHitScratch = [];
export function updateEcology(h, agents, dt = 1) {
  const random = () => { h.state = (Math.imul(h.state, 1664525) + 1013904223) >>> 0; return h.state / 4294967296; };
  const nAgents = agents.length;
  for (let i = 0; i < nAgents; i++) {
    const a = agents[i];
    const f = sampleHabitat(h, a.x, a.y);
    const stress = Math.max(0, .3 - f.moisture) * .00035 + Math.max(0, Math.abs(f.temperature - .55) - .3) * .0002;
    a.energy = Math.max(0, a.energy - stress * dt);
  }
  const plants = h.plants;
  const nPlants = plants.length;
  if (nPlants > 0 && nAgents > 0) {
    const cell = 16;
    const invCell = 1 / cell;
    const cols = Math.max(1, Math.ceil(h.width * invCell));
    const rows = Math.max(1, Math.ceil(h.height * invCell));
    const totalCells = cols * rows;
    if (ecoCellHead.length < totalCells) ecoCellHead = new Int32Array(totalCells);
    ecoCellHead.fill(-1, 0, totalCells);
    if (ecoCellNext.length < nAgents) ecoCellNext = new Int32Array(nAgents);
    for (let i = nAgents - 1; i >= 0; i--) {
      const a = agents[i];
      const gx = Math.max(0, Math.min(cols - 1, Math.floor(a.x * invCell)));
      const gy = Math.max(0, Math.min(rows - 1, Math.floor(a.y * invCell)));
      const ci = gy * cols + gx;
      ecoCellNext[i] = ecoCellHead[ci];
      ecoCellHead[ci] = i;
    }
    const maxEat = .045 * dt;
    for (let p = 0; p < nPlants; p++) {
      const plant = plants[p];
      const f = sampleHabitat(h, plant.x, plant.y);
      plant.energy = Math.min(1, plant.energy + (.00005 + f.moisture * .00016) * dt);
      if (plant.energy <= .08) continue;
      const gx = Math.max(0, Math.min(cols - 1, Math.floor(plant.x * invCell)));
      const gy = Math.max(0, Math.min(rows - 1, Math.floor(plant.y * invCell)));
      const y0 = gy > 0 ? gy - 1 : 0, y1 = gy + 1 < rows ? gy + 1 : rows - 1;
      const x0 = gx > 0 ? gx - 1 : 0, x1 = gx + 1 < cols ? gx + 1 : cols - 1;
      ecoHitScratch.length = 0;
      for (let y = y0; y <= y1; y++) {
        const rowOff = y * cols;
        for (let x = x0; x <= x1; x++) {
          let ai = ecoCellHead[rowOff + x];
          while (ai !== -1) {
            const a = agents[ai];
            const dx = a.x - plant.x, dy = a.y - plant.y;
            if (dx * dx + dy * dy < 100) ecoHitScratch.push(ai);
            ai = ecoCellNext[ai];
          }
        }
      }
      if (ecoHitScratch.length > 1) ecoHitScratch.sort((u, v) => u - v);
      for (let k = 0; k < ecoHitScratch.length && plant.energy > .08; k++) {
        const a = agents[ecoHitScratch[k]];
        const eaten = Math.min(maxEat, plant.energy);
        plant.energy -= eaten;
        a.energy = Math.min(3, a.energy + eaten * 1.35);
      }
    }
  } else {
    for (let p = 0; p < nPlants; p++) {
      const plant = plants[p];
      const f = sampleHabitat(h, plant.x, plant.y);
      plant.energy = Math.min(1, plant.energy + (.00005 + f.moisture * .00016) * dt);
    }
  }
  let write = 0;
  for (let p = 0; p < plants.length; p++) {
    if (plants[p].energy > .015) plants[write++] = plants[p];
  }
  plants.length = write;
  if (plants.length < Math.floor(h.width * h.height / 18000) && random() < .018) {
    plants.push({ x: random() * h.width, y: random() * h.height, energy: .5, size: 2 + random() * 3 });
  }
}
