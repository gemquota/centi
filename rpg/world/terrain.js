/**
 * Deterministic, chunk-addressed RPG terrain and environment features.
 * All feature IDs and positions are stable across visits and reloads.
 */
const CHUNK_SIZE = 520;
const FEATURE_CACHE = new Map();
const HASH = text => { let h=2166136261; for(let i=0;i<text.length;i++) h=Math.imul(h^text.charCodeAt(i),16777619); return h>>>0; };
function randomFor(seed){let value=seed>>>0;return()=>{value=(Math.imul(value,1664525)+1013904223)>>>0;return value/4294967296;};}
function chunkFeatures(zoneId,cx,cy){
  const key=zoneId+":"+cx+":"+cy;
  if(FEATURE_CACHE.has(key))return FEATURE_CACHE.get(key);
  const rand=randomFor(HASH(key));
  const biome={rootwild:{kind:"root",hazard:"spore"},glassfen:{kind:"fen",hazard:"acid"},ironhollow:{kind:"iron",hazard:"vent"},palegrave:{kind:"pale",hazard:"thorn"}}[zoneId]||{kind:"root",hazard:"spore"};
  const features=[];
  for(let i=0;i<7;i++){
    const x=cx*CHUNK_SIZE+40+rand()*(CHUNK_SIZE-80),y=cy*CHUNK_SIZE+40+rand()*(CHUNK_SIZE-80),radius=12+rand()*30;
    features.push({id:key+":d"+i,x,y,radius,kind:biome.kind,variant:Math.floor(rand()*4),poi:false});
  }
  // Two solid, low-profile obstacles per chunk. Collision is resolved against
  // the player head only, leaving the articulated body free to trail naturally.
  for(let i=0;i<2;i++){
    const x=cx*CHUNK_SIZE+110+rand()*(CHUNK_SIZE-220),y=cy*CHUNK_SIZE+110+rand()*(CHUNK_SIZE-220);
    features.push({id:key+":rock"+i,x,y,radius:26+rand()*22,kind:zoneId==="ironhollow"?"crystal":"boulder",solid:true,poi:false});
  }
  if(rand()<.58){
    const x=cx*CHUNK_SIZE+95+rand()*(CHUNK_SIZE-190),y=cy*CHUNK_SIZE+95+rand()*(CHUNK_SIZE-190);
    features.push({id:key+":hazard",x,y,radius:38+rand()*22,kind:biome.hazard,hazard:true,poi:false});
  }
  if(rand()<.72){
    const x=cx*CHUNK_SIZE+90+rand()*(CHUNK_SIZE-180),y=cy*CHUNK_SIZE+90+rand()*(CHUNK_SIZE-180);
    const types=zoneId==="glassfen"?["spore","pool"]:zoneId==="ironhollow"?["ore","ore","shard"]:zoneId==="palegrave"?["relic","relic","shard"]:["fruit","root","fruit"];
    features.push({id:key+":poi",x,y,radius:23,kind:types[Math.floor(rand()*types.length)],poi:true});
  }
  const frozen=Object.freeze(features.map(Object.freeze));
  FEATURE_CACHE.set(key,frozen);
  if(FEATURE_CACHE.size>180)FEATURE_CACHE.delete(FEATURE_CACHE.keys().next().value);
  return frozen;
}
export function getRpgTerrainFeatures(zoneId,bounds){
  const minX=Math.floor(bounds.minX/CHUNK_SIZE),maxX=Math.floor(bounds.maxX/CHUNK_SIZE);
  const minY=Math.floor(bounds.minY/CHUNK_SIZE),maxY=Math.floor(bounds.maxY/CHUNK_SIZE);
  const out=[];
  for(let cy=minY;cy<=maxY;cy++)for(let cx=minX;cx<=maxX;cx++)out.push(...chunkFeatures(zoneId,cx,cy));
  return out;
}
export function findRpgPoi(zoneId,x,y,radius=76){
  return getRpgTerrainFeatures(zoneId,{minX:x-radius,minY:y-radius,maxX:x+radius,maxY:y+radius})
    .find(f=>f.poi&&Math.hypot(f.x-x,f.y-y)<=radius)||null;
}
export function resolveRpgObstacle(x,y,vx,vy,bodyRadius,obstacle){
  const dx=x-obstacle.x,dy=y-obstacle.y,d=Math.hypot(dx,dy),minD=bodyRadius+obstacle.radius;
  if(d>=minD)return{x,y,vx,vy,collided:false};
  const nx=d>1e-6?dx/d:1,ny=d>1e-6?dy/d:0;
  const inward=vx*nx+vy*ny;
  return{x:obstacle.x+nx*(minD+1),y:obstacle.y+ny*(minD+1),vx:inward<0?vx-inward*nx:vx,vy:inward<0?vy-inward*ny:vy,collided:true};
}
export function findRpgHazard(zoneId,x,y){
  return getRpgTerrainFeatures(zoneId,{minX:x-110,minY:y-110,maxX:x+110,maxY:y+110})
    .find(f=>f.hazard&&Math.hypot(f.x-x,f.y-y)<f.radius)||null;
}
export function drawRpgTerrain(ctx,zoneId,bounds,collected=[]){
  const features=getRpgTerrainFeatures(zoneId,bounds);
  ctx.save();
  for(const f of features){
    if(f.poi){
      if(collected.includes(f.id))continue;
      const colors={fruit:"#f5b942",root:"#85d58a",spore:"#71f0d5",pool:"#49c9db",ore:"#d18a55",shard:"#a4e8f5",relic:"#c5a8ff"};
      ctx.globalAlpha=.88;ctx.fillStyle=colors[f.kind]||"#f5d78c";ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=12;
      ctx.beginPath();ctx.arc(f.x,f.y,f.radius*.62,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
      ctx.strokeStyle="rgba(235,250,255,.8)";ctx.lineWidth=2;ctx.beginPath();ctx.arc(f.x,f.y,f.radius,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle="#f1fbff";ctx.font="bold 10px ui-monospace,monospace";ctx.textAlign="center";
      ctx.fillText(({fruit:"FRUIT",root:"ROOT",spore:"SPORE",pool:"POOL",ore:"ORE",shard:"SHARD",relic:"RELIC"})[f.kind]||"CACHE",f.x,f.y-f.radius-7);
      continue;
    }
    if(f.solid){
      ctx.globalAlpha=.92;ctx.fillStyle=f.kind==="crystal"?"#a87950":"#263c36";ctx.strokeStyle=f.kind==="crystal"?"#ffd19b":"#7d9c83";ctx.lineWidth=3;
      ctx.beginPath();
      if(f.kind==="crystal"){ctx.moveTo(f.x-f.radius*.75,f.y+f.radius*.65);ctx.lineTo(f.x-f.radius*.25,f.y-f.radius);ctx.lineTo(f.x+f.radius*.35,f.y-f.radius*.72);ctx.lineTo(f.x+f.radius*.8,f.y+f.radius*.65);ctx.closePath();}
      else{ctx.ellipse(f.x,f.y,f.radius,f.radius*.78,.35,0,Math.PI*2);}
      ctx.fill();ctx.stroke();continue;
    }
    if(f.hazard){
      const colors={spore:"#9de66c",acid:"#48e3b3",vent:"#ff854b",thorn:"#c4a7ff"};
      ctx.globalAlpha=.28;ctx.fillStyle=colors[f.kind]||"#ff805f";ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=18;
      ctx.beginPath();ctx.arc(f.x,f.y,f.radius,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
      ctx.globalAlpha=.82;ctx.strokeStyle=colors[f.kind]||"#ff805f";ctx.lineWidth=3;ctx.setLineDash([7,6]);
      ctx.beginPath();ctx.arc(f.x,f.y,f.radius*.78,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle="#fff";ctx.font="bold 10px ui-monospace,monospace";ctx.textAlign="center";
      ctx.fillText(({spore:"SPORE CLOUD",acid:"CORROSIVE",vent:"STEAM VENT",thorn:"VOID THORNS"})[f.kind],f.x,f.y+4);continue;
    }
    ctx.globalAlpha=.18;ctx.fillStyle=f.kind==="fen"?"#39bcb0":f.kind==="iron"?"#bd8050":f.kind==="pale"?"#b2a7e8":"#65b77a";
    ctx.strokeStyle=f.kind==="pale"?"#ded8ff":"#b4e8c0";ctx.lineWidth=2;ctx.beginPath();
    if(f.kind==="iron"){ctx.moveTo(f.x-f.radius,f.y+f.radius*.5);ctx.lineTo(f.x-f.radius*.2,f.y-f.radius);ctx.lineTo(f.x+f.radius*.3,f.y-f.radius*.35);ctx.lineTo(f.x+f.radius,f.y+f.radius*.5);ctx.closePath();}
    else ctx.ellipse(f.x,f.y,f.radius*(f.variant%2?1.6:1),f.radius*.55,f.variant*.7,0,Math.PI*2);
    ctx.fill();ctx.stroke();
  }
  ctx.restore();
  return features.filter(f=>f.poi&&!collected.includes(f.id));
}
export const RPG_TERRAIN_CHUNK_SIZE=CHUNK_SIZE;
