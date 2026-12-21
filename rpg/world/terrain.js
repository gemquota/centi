/**
 * Deterministic, chunk-addressed RPG terrain.
 * Geometry is generated from (zone, chunkX, chunkY), so revisiting a region
 * reproduces the same ground dressing and points of interest without storing
 * thousands of objects in the save file.
 */
const CHUNK_SIZE = 520;
const FEATURE_CACHE = new Map();
const HASH = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};
function randomFor(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
function chunkFeatures(zoneId, cx, cy) {
  const key = zoneId + ":" + cx + ":" + cy;
  if (FEATURE_CACHE.has(key)) return FEATURE_CACHE.get(key);
  const rand = randomFor(HASH(key));
  const palette = {
    rootwild: {ground:"#193326",accent:"#73b981",glow:"#a6e9a9",kind:"root"},
    glassfen: {ground:"#123b3d",accent:"#38cdbb",glow:"#a3fff0",kind:"fen"},
    ironhollow: {ground:"#38291f",accent:"#bd8050",glow:"#f0b77d",kind:"iron"},
    palegrave: {ground:"#28253c",accent:"#b2a7e8",glow:"#e1dcff",kind:"pale"}
  }[zoneId] || {ground:"#1b2b36",accent:"#75a7b8",glow:"#c1e9f2",kind:"root"};
  const features = [];
  for (let i = 0; i < 7; i++) {
    const x = cx * CHUNK_SIZE + 40 + rand() * (CHUNK_SIZE - 80);
    const y = cy * CHUNK_SIZE + 40 + rand() * (CHUNK_SIZE - 80);
    const radius = 12 + rand() * 30;
    features.push({id:key+":d"+i,x,y,radius,kind:palette.kind,variant:Math.floor(rand()*4),poi:false});
  }
  // One resource/landmark opportunity per chunk on average. Stable IDs make
  // collection persistent while keeping generation cheap.
  if (rand() < 0.72) {
    const x = cx * CHUNK_SIZE + 90 + rand() * (CHUNK_SIZE - 180);
    const y = cy * CHUNK_SIZE + 90 + rand() * (CHUNK_SIZE - 180);
    const types = zoneId === "glassfen" ? ["spore","pool"] :
      zoneId === "ironhollow" ? ["ore","ore","shard"] :
      zoneId === "palegrave" ? ["relic","relic","shard"] : ["fruit","root","fruit"];
    const type = types[Math.floor(rand() * types.length)];
    features.push({id:key+":poi",x,y,radius:23,kind:type,poi:true});
  }
  const frozen = Object.freeze(features.map(Object.freeze));
  FEATURE_CACHE.set(key, frozen);
  if (FEATURE_CACHE.size > 180) FEATURE_CACHE.delete(FEATURE_CACHE.keys().next().value);
  return frozen;
}
export function getRpgTerrainFeatures(zoneId, bounds) {
  const minX = Math.floor(bounds.minX / CHUNK_SIZE), maxX = Math.floor(bounds.maxX / CHUNK_SIZE);
  const minY = Math.floor(bounds.minY / CHUNK_SIZE), maxY = Math.floor(bounds.maxY / CHUNK_SIZE);
  const out = [];
  for (let cy = minY; cy <= maxY; cy++) for (let cx = minX; cx <= maxX; cx++) {
    out.push(...chunkFeatures(zoneId, cx, cy));
  }
  return out;
}
export function findRpgPoi(zoneId, x, y, radius = 76) {
  const features = getRpgTerrainFeatures(zoneId, {minX:x-radius,minY:y-radius,maxX:x+radius,maxY:y+radius});
  return features.find(f => f.poi && Math.hypot(f.x-x,f.y-y) <= radius) || null;
}
export function drawRpgTerrain(ctx, zoneId, bounds, collected = []) {
  const features = getRpgTerrainFeatures(zoneId, bounds);
  ctx.save();
  for (const f of features) {
    if (!f.poi) {
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = f.kind === "fen" ? "#39bcb0" : f.kind === "iron" ? "#bd8050" : f.kind === "pale" ? "#b2a7e8" : "#65b77a";
      ctx.strokeStyle = f.kind === "pale" ? "#ded8ff" : "#b4e8c0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (f.kind === "iron") {
        ctx.moveTo(f.x-f.radius,f.y+f.radius*.5);ctx.lineTo(f.x-f.radius*.2,f.y-f.radius);ctx.lineTo(f.x+f.radius*.3,f.y-f.radius*.35);ctx.lineTo(f.x+f.radius,f.y+f.radius*.5);ctx.closePath();
      } else {
        ctx.ellipse(f.x,f.y,f.radius*(f.variant%2?1.6:1),f.radius*.55,f.variant*.7,0,Math.PI*2);
      }
      ctx.fill();ctx.stroke();
      continue;
    }
    if (collected.includes(f.id)) continue;
    ctx.globalAlpha = 0.88;
    const colors = {fruit:"#f5b942",root:"#85d58a",spore:"#71f0d5",pool:"#49c9db",ore:"#d18a55",shard:"#a4e8f5",relic:"#c5a8ff"};
    ctx.fillStyle = colors[f.kind] || "#f5d78c";
    ctx.shadowColor = ctx.fillStyle;ctx.shadowBlur = 12;
    ctx.beginPath();ctx.arc(f.x,f.y,f.radius*.62,0,Math.PI*2);ctx.fill();
    ctx.shadowBlur = 0;ctx.strokeStyle = "rgba(235,250,255,.8)";ctx.lineWidth = 2;
    ctx.beginPath();ctx.arc(f.x,f.y,f.radius,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle = "#f1fbff";ctx.font = "bold 10px ui-monospace,monospace";ctx.textAlign="center";
    ctx.fillText(({fruit:"FRUIT",root:"ROOT",spore:"SPORE",pool:"POOL",ore:"ORE",shard:"SHARD",relic:"RELIC"})[f.kind] || "CACHE",f.x,f.y-f.radius-7);
  }
  ctx.restore();
  return features.filter(f => f.poi && !collected.includes(f.id));
}
export const RPG_TERRAIN_CHUNK_SIZE = CHUNK_SIZE;
