/**
 * Hand-authored-feeling, deterministic tunnel layouts for the RPG regions.
 * Corridors form a connected network between the central chamber and registered gates.
 */
const MAPS = new Map();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SIDE = { east:[1,0], west:[-1,0], north:[0,-1], south:[0,1] };

function buildMap(zone, halfExtent) {
  const scale = halfExtent / 1400;
  const detailScale = Math.min(1.25, scale);
  const hub = { x:0, y:zone.id==="palaceward"?-halfExtent*.56:0, radius:(zone.id==="crownfall"?396*scale:zone.id==="palaceward"?220*detailScale:228*detailScale), name:zone.id==="crownfall"?"Inner Wall Refuge":zone.id==="palaceward"?"Outer Ward":"Heart Chamber" };
  const paths = [];
  const chambers = [hub];
  const resources = [];
  const palette = {
    crownfall:{floor:"#38312a",wall:"#171719",edge:"#a88b67",glow:"#f1c879",accent:"#d7b77b"},
    rootwild:{floor:"#172d27",wall:"#091711",edge:"#527b57",glow:"#8bdc91",accent:"#b6d88b"},
    glassfen:{floor:"#102b30",wall:"#07191f",edge:"#347c80",glow:"#65e8d2",accent:"#a4fff0"},
    ironhollow:{floor:"#30251f",wall:"#171311",edge:"#936445",glow:"#ffc07a",accent:"#e9a16a"},
    palegrave:{floor:"#252136",wall:"#100f1d",edge:"#7770a9",glow:"#c9baff",accent:"#e2d9ff"}
  }[zone.id] || {floor:"#172d27",wall:"#091711",edge:"#527b57",glow:"#8bdc91",accent:"#b6d88b"};

  if(zone.id==="palaceward"){
    // A genuinely traversable annular district between the palace walls.
    const innerRadius=halfExtent*.34, outerRadius=halfExtent*.78, ring=(innerRadius+outerRadius)*.5, ringPoints=[];
    for(let i=0;i<=32;i++){const a=-Math.PI/2+i*Math.PI*2/32;ringPoints.push({x:Math.cos(a)*ring,y:Math.sin(a)*ring});}
    paths.push({id:"palaceward:ward-circuit",points:ringPoints,width:(outerRadius-innerRadius)*.78,ring:true});
    const north={x:0,y:-innerRadius},south={x:0,y:outerRadius};
    paths.push({id:"palaceward:inner-gate",points:[hub,{x:-halfExtent*.08,y:-halfExtent*.50},north],width:360*detailScale,gate:"north"});
    paths.push({id:"palaceward:outer-breach",points:[{x:0,y:ring},{x:halfExtent*.22,y:ring*.78},{x:halfExtent*.18,y:outerRadius*.92},south],width:390*detailScale,gate:"south"});
    for(const [i,a] of [-2.35,-.85,.55,2.05].entries()){
      const x=Math.cos(a)*ring,y=Math.sin(a)*ring;
      chambers.push({x,y,radius:(178+(i%2)*24)*detailScale,name:["Collapsed Gallery","Mason's Court","Broken Aviary","The Old Muster"][i]});
      resources.push({id:"palaceward:cache:"+i,x:x+35*scale,y:y-22*scale,radius:24*detailScale,kind:["relic","ore","shard","root"][i],poi:true});
    }
    resources.push({id:"palaceward:wall-cache",x:ring*.22,y:-ring*.34,radius:26*detailScale,kind:"relic",poi:true});
    return Object.freeze({zoneId:zone.id,halfExtent,scale,hub,paths:Object.freeze(paths),chambers:Object.freeze(chambers),resources:Object.freeze(resources),palette:Object.freeze({floor:"#3c3832",wall:"#171a1b",edge:"#9a8668",glow:"#e2bd79",accent:"#c5a77a"}),walkableRegions:Object.freeze([{kind:"annulus",innerRadius,outerRadius,center:Object.freeze({x:0,y:0})}]),defensiveRings:Object.freeze([{radius:innerRadius,width:64*scale,kind:"inner"},{radius:outerRadius,width:78*scale,kind:"outer"}])});
  }
  for (const [index, exit] of (zone.exits || []).entries()) {
    const [dx,dy] = SIDE[exit.side] || [1,0];
    const end = {x:dx*halfExtent*.90, y:dy*halfExtent*.90};
    // Route profiles deliberately vary in both width and lateral drift. This keeps
    // the tunnels from reading as identical spokes while remaining deterministic.
    const side = index%2 ? -1 : 1;
    const profile = (index%3)-1;
    const p1 = {x:dx*halfExtent*.22 + -dy*halfExtent*(.13+.025*profile)*side, y:dy*halfExtent*.22 + dx*halfExtent*(.13+.025*profile)*side};
    const p2 = {x:dx*halfExtent*.47 + -dy*halfExtent*(.04+.075*side)*side, y:dy*halfExtent*.47 + dx*halfExtent*(.04+.075*side)*side};
    const p3 = {x:dx*halfExtent*.72 + -dy*halfExtent*(.15-.035*profile)*side, y:dy*halfExtent*.72 + dx*halfExtent*(.15-.035*profile)*side};
    const routeWidth = (228 + (index%3)*26)*detailScale;
    paths.push({id:zone.id+":route:"+exit.side, points:[hub,p1,p2,p3,end], width:routeWidth, gate:exit.side});
    const mid = {x:p1.x*.35+p2.x*.65, y:p1.y*.35+p2.y*.65};
    const spur = {x:mid.x + -dy*halfExtent*(.18+.025*(index%2))*side, y:mid.y + dx*halfExtent*(.18+.025*(index%2))*side};
    const branchWidth = (142 + (index%2)*22)*detailScale;
    paths.push({id:zone.id+":alcove:"+index, points:[mid,spur], width:branchWidth, branch:true});
    chambers.push({x:spur.x,y:spur.y,radius:(128+(index%3)*12)*detailScale,name:index===0?"Glow Nest":"Old Burrow"});
    const t = .46;
    resources.push({id:zone.id+":cache:"+index,x:p1.x*(1-t)+p2.x*t,y:p1.y*(1-t)+p2.y*t,radius:22*detailScale,kind:["fruit","root","ore","relic"][index%4],poi:true});
  }
  resources.push({id:zone.id+":heart-cache",x:hub.x+52*scale,y:hub.y+74*scale,radius:23*detailScale,kind:zone.id==="rootwild"?"fruit":zone.id==="glassfen"?"pool":zone.id==="ironhollow"?"ore":"shard",poi:true});
  return Object.freeze({zoneId:zone.id,halfExtent,scale,hub,paths:Object.freeze(paths),chambers:Object.freeze(chambers),resources:Object.freeze(resources),palette:Object.freeze(palette)});
}

export function getRpgTunnelMap(zone, halfExtent=1400) {
  const key=zone.id+":"+halfExtent;
  if(!MAPS.has(key)) MAPS.set(key,buildMap(zone,halfExtent));
  return MAPS.get(key);
}

function closestOnSegment(x,y,a,b) {
  const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
  const t=len?clamp(((x-a.x)*dx+(y-a.y)*dy)/len,0,1):0;
  const px=a.x+t*dx,py=a.y+t*dy;
  return {x:px,y:py,distance:Math.hypot(x-px,y-py)};
}

export function resolveRpgTunnelPosition(zone,x,y,bodyRadius=18,halfExtent=1400) {
  const map=getRpgTunnelMap(zone,halfExtent);
  for(const chamber of map.chambers) {
    const dx=x-chamber.x,dy=y-chamber.y,d=Math.hypot(dx,dy),limit=chamber.radius-bodyRadius;
    if(d<=limit)return {x,y,collided:false};
  }
  for(const region of map.walkableRegions||[])if(region.kind==="annulus"){
    const d=Math.hypot(x-region.center.x,y-region.center.y);
    if(d>=region.innerRadius+bodyRadius&&d<=region.outerRadius-bodyRadius)return {x,y,collided:false};
  }
  let best=null;
  for(const path of map.paths) for(let i=0;i<path.points.length-1;i++) {
    const candidate=closestOnSegment(x,y,path.points[i],path.points[i+1]);
    if(!best||candidate.distance<best.distance)best={...candidate,width:path.width};
  }
  if(!best) return {x,y,collided:false};
  const limit=Math.max(8,best.width*.5-bodyRadius);
  if(best.distance<=limit)return {x,y,collided:false};
  let nx=x-best.x,ny=y-best.y,d=Math.hypot(nx,ny);
  if(d<1e-6){nx=0;ny=1;d=1;}
  return {x:best.x+nx/d*limit,y:best.y+ny/d*limit,collided:true};
}

export function findRpgTunnelPoi(zone,x,y,radius=76,halfExtent=1400) {
  return getRpgTunnelMap(zone,halfExtent).resources.find(p=>Math.hypot(p.x-x,p.y-y)<=radius)||null;
}

export function drawRpgTunnelMap(ctx,zone,halfExtent,bounds,collected=[]) {
  const map=getRpgTunnelMap(zone,halfExtent),p=map.palette;
  ctx.save();
  ctx.fillStyle=p.wall;
  ctx.fillRect(-halfExtent,-halfExtent,halfExtent*2,halfExtent*2);
  for(const region of map.walkableRegions||[])if(region.kind==="annulus"){
    ctx.beginPath();ctx.arc(region.center.x,region.center.y,region.outerRadius,0,Math.PI*2);ctx.arc(region.center.x,region.center.y,region.innerRadius,0,Math.PI*2,true);
    ctx.fillStyle="#49443b";ctx.globalAlpha=.92;ctx.fill("evenodd");ctx.globalAlpha=1;
    ctx.strokeStyle=p.edge;ctx.lineWidth=8;ctx.beginPath();ctx.arc(region.center.x,region.center.y,region.innerRadius,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();ctx.arc(region.center.x,region.center.y,region.outerRadius,0,Math.PI*2);ctx.stroke();
  }
  // Carved tunnel walls and floors, drawn as connected rounded strokes.
  for(const path of map.paths) {
    const xs=path.points.map(v=>v.x),ys=path.points.map(v=>v.y);
    if(Math.max(...xs)<bounds.minX-300||Math.min(...xs)>bounds.maxX+300||Math.max(...ys)<bounds.minY-300||Math.min(...ys)>bounds.maxY+300)continue;
    ctx.lineCap="round";ctx.lineJoin="round";
    ctx.beginPath();path.points.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));
    ctx.strokeStyle=p.edge;ctx.lineWidth=path.width+38;ctx.globalAlpha=.72;ctx.stroke();
    ctx.beginPath();path.points.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));
    ctx.strokeStyle=p.floor;ctx.lineWidth=path.width;ctx.globalAlpha=1;ctx.stroke();
    ctx.beginPath();path.points.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));
    ctx.strokeStyle=p.edge;ctx.lineWidth=2;ctx.globalAlpha=.38;ctx.setLineDash([18,26]);ctx.stroke();ctx.setLineDash([]);
    // Ribbed wall marks are deterministic and bounded by path length.
    for(let i=1;i<path.points.length;i++){
      const a=path.points[i-1],b=path.points[i],len=Math.hypot(b.x-a.x,b.y-a.y),steps=Math.floor(len/190);
      const nx=-(b.y-a.y)/len,ny=(b.x-a.x)/len;
      for(let j=1;j<steps;j++){
        const t=j/steps,xx=a.x+(b.x-a.x)*t,yy=a.y+(b.y-a.y)*t;
        for(const sign of [-1,1]){
          ctx.globalAlpha=.2;ctx.strokeStyle=p.accent;ctx.lineWidth=4;
          ctx.beginPath();ctx.moveTo(xx+nx*path.width*.37*sign,yy+ny*path.width*.37*sign);
          ctx.quadraticCurveTo(xx+nx*path.width*.18*sign+ny*12,yy+ny*path.width*.18*sign-nx*12,xx,yy);ctx.stroke();
        }
        // Small bioluminescent growths make landmarks legible without particle spam.
        if(j%2===0){ctx.globalAlpha=.58;ctx.fillStyle=p.glow;ctx.shadowColor=p.glow;ctx.shadowBlur=10;ctx.beginPath();ctx.arc(xx+nx*path.width*.34,yy+ny*path.width*.34,4+(j%3),0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
      }
    }
  }
  if(map.defensiveRings){for(const wall of map.defensiveRings){ctx.globalAlpha=.94;ctx.strokeStyle=wall.kind==="inner"?"#9a8668":"#786c58";ctx.lineWidth=wall.width;ctx.setLineDash(wall.kind==="inner"?[42,18]:[70,22]);ctx.beginPath();ctx.arc(0,0,wall.radius,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=.3;ctx.strokeStyle="#d8c5a0";ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,wall.radius,0,Math.PI*2);ctx.stroke();}}
  for(const chamber of map.chambers){
    ctx.globalAlpha=.9;ctx.fillStyle=p.floor;ctx.strokeStyle=p.edge;ctx.lineWidth=12;
    ctx.beginPath();ctx.arc(chamber.x,chamber.y,chamber.radius,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.globalAlpha=.24;ctx.strokeStyle=p.accent;ctx.lineWidth=3;ctx.beginPath();ctx.arc(chamber.x,chamber.y,chamber.radius*.72,0,Math.PI*2);ctx.stroke();
    if(chamber!==map.hub){ctx.globalAlpha=.5;ctx.fillStyle=p.glow;ctx.font="bold 12px ui-monospace,monospace";ctx.textAlign="center";ctx.fillText(chamber.name.toUpperCase(),chamber.x,chamber.y-chamber.radius*.55);}
  }
  for(const resource of map.resources){
    if(collected.includes(resource.id))continue;
    if(resource.x<bounds.minX-80||resource.x>bounds.maxX+80||resource.y<bounds.minY-80||resource.y>bounds.maxY+80)continue;
    ctx.globalAlpha=.92;ctx.fillStyle=p.glow;ctx.shadowColor=p.glow;ctx.shadowBlur=15;
    ctx.beginPath();ctx.arc(resource.x,resource.y,resource.radius*.58,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
    ctx.strokeStyle=p.accent;ctx.lineWidth=2;ctx.beginPath();ctx.arc(resource.x,resource.y,resource.radius,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle="#f4fff5";ctx.font="bold 10px ui-monospace,monospace";ctx.textAlign="center";
    ctx.fillText(resource.kind.toUpperCase(),resource.x,resource.y-resource.radius-8);
  }
  ctx.restore();
  return map.resources.filter(poi=>!collected.includes(poi.id));
}


const CAVERN_PROFILES = Object.freeze({
  crownfall: Object.freeze({name:"Crownfall Citadel",biome:"crownfall",floor:0x38312a,rock:0x211d1b,edge:0xa88b67,glow:0xf1c879,accent:0xd7b77b,water:0x3b3430,ambient:0xd5b58b,fog:0x211d1b,flora:"royal-basalt",ceiling:2500}),
  palaceward: Object.freeze({name:"The Outer Ward",biome:"palaceward",floor:0x3c3832,rock:0x211f1c,edge:0x9a8668,glow:0xe2bd79,accent:0xc5a77a,water:0x38332d,ambient:0xc7b18b,fog:0x1b1a19,flora:"ruined-palace-stone",ceiling:3400}),
  rootwild: Object.freeze({name:"The Verdant Deep",biome:"rootwild",floor:0x243a2a,rock:0x14231b,edge:0x527b57,glow:0x8bdc91,accent:0xb6d88b,water:0x245b55,ambient:0x83cda0,fog:0x10251c,flora:"fungal-roots",ceiling:2100}),
  glassfen: Object.freeze({name:"The Drowned Prism",biome:"glassfen",floor:0x18363a,rock:0x0c222b,edge:0x347c80,glow:0x65e8d2,accent:0xa4fff0,water:0x167f88,ambient:0x75d8cf,fog:0x102e35,flora:"crystal-wetland",ceiling:2250}),
  ironhollow: Object.freeze({name:"The Cinder Vault",biome:"ironhollow",floor:0x38291f,rock:0x1d1714,edge:0x936445,glow:0xffa65e,accent:0xe9a16a,water:0x9b4828,ambient:0xd69a68,fog:0x2a1b16,flora:"basalt-ore",ceiling:1950}),
  palegrave: Object.freeze({name:"The Ossuary Cathedral",biome:"palegrave",floor:0x302d42,rock:0x171625,edge:0x7770a9,glow:0xc9baff,accent:0xe2d9ff,water:0x56527f,ambient:0xb8b4db,fog:0x211e34,flora:"pale-crystal",ceiling:2400})
});
export function getRpgCavernProfile(zone) {
  const id=typeof zone==="string"?zone:zone?.id;
  return CAVERN_PROFILES[id] || CAVERN_PROFILES.rootwild;
}
