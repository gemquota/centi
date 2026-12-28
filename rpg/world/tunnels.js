/**
 * Hand-authored-feeling, deterministic tunnel layouts for the RPG regions.
 * Corridors form a connected network between the central chamber and registered gates.
 */
const MAPS = new Map();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SIDE = { east:[1,0], west:[-1,0], north:[0,-1], south:[0,1] };

function buildLandmarks(zoneId, scale) {
  const sets = {
    crownfall:[["broken-throne",-300,-270,1.25],["banner-pillar",330,-300,1],["fallen-statue",510,360,1.1],["cracked-arch",-590,180,1.2],["weapon-rack",420,210,.9],["bone-pile",-180,720,.8]],
    palaceward:[["broken-aviary",-650,-560,1.3],["fallen-statue",650,-90,1.25],["siege-engine",-520,460,1.15],["dry-fountain",80,620,1.2],["collapsed-arch",470,-610,1.1],["barricade",-820,100,1]],
    rootwild:[["giant-root",-360,420,1.5],["fungal-tree",-720,-350,1.25],["spore-cluster",520,560,1.2],["resin-pillar",720,-420,1.1],["root-bridge",80,-650,1.2],["burrow-mouth",-600,780,1]],
    glassfen:[["crystal-cluster",340,-590,1.4],["reed-bed",-400,550,1.25],["sunken-pillar",720,-40,1.2],["coral-fan",-720,-450,1.1],["pool-vent",580,480,1.1],["glass-arch",-120,-760,1.2]],
    ironhollow:[["ore-vein",-260,-590,1.4],["slag-forge",620,390,1.3],["basalt-column",-700,100,1.25],["chain-hoist",480,-620,1.1],["molten-crack",40,700,1.2],["chitin-press",-560,560,1.1]],
    palegrave:[["fossil-rib",-420,340,1.5],["ossuary-pillar",620,-430,1.3],["bone-tree",-700,-520,1.2],["pale-obelisk",560,560,1.3],["shattered-sarcophagus",-80,-700,1.1],["nest-spire",780,100,1.2]]
  };
  return Object.freeze((sets[zoneId]||[]).map(([kind,x,y,size],i)=>Object.freeze({id:zoneId+":landmark:"+i,kind,x:x*scale,y:y*scale,size})));
}



/**
 * Pass 1: each region gains a second ring of named territory.
 * Coordinates are authored in the shared 1400-unit design space and scaled
 * with the region, so phone and desktop layouts preserve the same proportions.
 */
const EXPANSION_WINGS = Object.freeze({
  crownfall:[
    ["West Curtain Walk",-880,-430,168,-520,-110],["Royal Kitchens",-760,430,176,-390,560],
    ["East Scriptorium",850,-360,162,520,115],["Broken Menagerie",900,500,190,520,115],
    ["Lower Breachworks",80,1080,180,42,850],["Banner Cloister",-1030,120,150,-520,-110]
  ],
  palaceward:[
    ["Northwest Rampart", -900,-900,168,-550,-560],["East Bastion",980,-170,190,900,0],
    ["South Parade Ground",100,1010,205,0,900],["West Gatehouse",-1010,160,188,-900,0],
    ["Lower Cistern Vault",820,820,180,650,650],["Aviary Underworks",-760,-760,160,-550,-560]
  ],
  rootwild:[
    ["Crownroot Canopy",-980,-720,188,-560,-330],["The Sapfall Steps",980,-640,176,610,-330],
    ["Murmurroot Galleries",-990,520,190,-530,650],["The Lantern Fungus Fields",980,780,202,590,610],
    ["Buried Seed Vault",-120,1080,170,-530,650],["The Rootbound Crossing",120,-1060,176,0,-650]
  ],
  glassfen:[
    ["The Silt Cathedral",-1080,-760,192,-690,-500],["Prism Shoals",1020,-650,182,480,-330],
    ["Drowned Bell Court",1080,570,196,670,360],["The Reed Labyrinth",-980,760,190,-400,550],
    ["Undertow Grotto",80,1080,178,-60,430],["The Sunken Observatory",-180,-1080,176,-120,80]
  ],
  ironhollow:[
    ["The Cinder Galleries",-980,-760,190,-520,-360],["Foundry Exchange",1040,-760,188,620,-500],
    ["The Chainworks",1040,520,190,620,-500],["Basalt Reservoir",-980,780,206,-470,560],
    ["Deep Ore Chapel",100,1080,184,-470,560],["The Furnace Crown",-120,-1080,178,90,70]
  ],
  palegrave:[
    ["The Ribcage Nave",980,-900,196,520,-430],["Silent Processional",-1020,-940,188,-540,-520],
    ["The Reliquary Steps",1020,900,208,560,470],["The Pale Nursery",-1020,760,196,560,470],
    ["Lower Ossuary",0,1100,184,560,470],["The Choir of Bones",0,-1120,190,-540,-520]
  ]
});


/**
 * Pass 2: cross-links turn the new wings into districts instead of dead-end
 * spokes. Three broad loops per zone create alternate routes and backtracking.
 */
const EXPANSION_LINKS = Object.freeze({
  crownfall:[[0,1],[2,3],[4,5]],palaceward:[[0,1],[1,4],[3,5]],
  rootwild:[[0,1],[2,3],[4,5]],glassfen:[[0,1],[1,2],[3,4]],
  ironhollow:[[0,1],[1,2],[3,4]],palegrave:[[0,1],[2,3],[4,5]]
});
function expandMapPassTwo(zone, map) {
  const wings=EXPANSION_WINGS[zone.id]||[],links=EXPANSION_LINKS[zone.id]||[];
  if(!links.length)return map;
  const paths=[...map.paths],scale=map.scale,detailScale=Math.min(1.25,scale);
  for(const [i,[a,b]] of links.entries()){
    const A=wings[a],B=wings[b];if(!A||!B)continue;
    const start={x:A[1]*scale,y:A[2]*scale},end={x:B[1]*scale,y:B[2]*scale};
    const bend={x:(start.x+end.x)*.5+(i%2?130:-130)*scale,y:(start.y+end.y)*.5+(i%2?110:-110)*scale};
    paths.push(Object.freeze({id:zone.id+":district-loop:"+i,points:Object.freeze([Object.freeze(start),Object.freeze(bend),Object.freeze(end)]),width:(152+i*12)*detailScale,branch:true,loop:true,expansionPass:2}));
  }
  return Object.freeze({...map,paths:Object.freeze(paths),expansionPass:2,expansionLoops:links.length});
}

function expandMapPassOne(zone, base) {
  const wings=EXPANSION_WINGS[zone.id]||[];
  if(!wings.length)return base;
  const scale=base.scale,detailScale=Math.min(1.25,scale);
  const chambers=[...base.chambers],paths=[...base.paths],resources=[...base.resources];
  for(const [i,[name,x,y,radius,fromX,fromY]] of wings.entries()){
    const chamber={x:x*scale,y:y*scale,radius:radius*detailScale,name};
    const from={x:fromX*scale,y:fromY*scale};
    const bend={x:(from.x+chamber.x)*.48+(i%2?90:-90)*scale,y:(from.y+chamber.y)*.48+(i%2?-70:70)*scale};
    chambers.push(Object.freeze(chamber));
    paths.push(Object.freeze({id:zone.id+":expansion-wing:"+i,points:Object.freeze([Object.freeze(from),Object.freeze(bend),Object.freeze({x:chamber.x,y:chamber.y})]),width:(174+(i%3)*18)*detailScale,branch:true,expansionPass:1}));
    resources.push(Object.freeze({id:zone.id+":wing-cache:"+i,x:chamber.x+(i%2?28:-28)*scale,y:chamber.y-24*scale,radius:24*detailScale,kind:["relic","ore","fruit","shard","pool","root"][i%6],poi:true}));
  }
  return Object.freeze({...base,chambers:Object.freeze(chambers),paths:Object.freeze(paths),resources:Object.freeze(resources),expansionPass:1,expansionWings:wings.length});
}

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

  if(zone.id==="crownfall"){
    // A single, oversized refuge chamber cut into the palace's inner curtain wall.
    const innerWallRadius=590*scale, route=[
      {x:0,y:0},{x:92*scale,y:310*scale},{x:38*scale,y:590*scale},
      {x:-74*scale,y:850*scale},{x:42*scale,y:1090*scale},{x:0,y:halfExtent*.90}
    ];
    paths.push({id:"crownfall:breach-tunnel",points:route,width:318*detailScale,gate:"south"});
    const galleries=[
      {x:-520*scale,y:-110*scale,radius:178*detailScale,name:"Collapsed Gallery"},
      {x:520*scale,y:115*scale,radius:188*detailScale,name:"Royal Armoury"},
      {x:-390*scale,y:560*scale,radius:148*detailScale,name:"Sentry Niche"}
    ];
    for(const [i,chamber] of galleries.entries()){
      chambers.push(chamber);
      const from=i===0?{x:-170*scale,y:40*scale}:i===1?{x:170*scale,y:120*scale}:{x:38*scale,y:590*scale};
      paths.push({id:"crownfall:side-gallery:"+i,points:[from,{x:chamber.x*.68,y:chamber.y*.68},chamber],width:(190+i*12)*detailScale,branch:true});
      resources.push({id:"crownfall:cache:"+i,x:chamber.x+22*scale,y:chamber.y-18*scale,radius:22*detailScale,kind:["relic","ore","fruit"][i],poi:true});
    }
    resources.push({id:"crownfall:refuge-cache",x:180*scale,y:210*scale,radius:24*detailScale,kind:"relic",poi:true});
    return Object.freeze({zoneId:zone.id,halfExtent,scale,hub,paths:Object.freeze(paths),chambers:Object.freeze(chambers),resources:Object.freeze(resources),palette:Object.freeze(palette),landmarks:buildLandmarks(zone.id,scale),defensiveRings:Object.freeze([{radius:innerWallRadius,width:54*scale,kind:"inner",gates:["south"]}]),obstacles:Object.freeze([{x:-650*scale,y:390*scale,radius:72*scale,kind:"rubble"},{x:640*scale,y:-260*scale,radius:68*scale,kind:"rubble"},{x:-310*scale,y:-560*scale,radius:54*scale,kind:"broken-column"},{x:350*scale,y:720*scale,radius:62*scale,kind:"fallen-statue"}])});
  }
  if(zone.id==="palaceward"){
    // A bespoke district map, not a procedural spoke pattern: two broken
    // concentric ramparts enclose a broad ward with six named quarters.
    const innerRadius=halfExtent*.34,outerRadius=halfExtent*.78,ring=(innerRadius+outerRadius)*.5;
    const ringPoints=[];
    for(let i=0;i<=64;i++){const a=-Math.PI/2+i*Math.PI*2/64;ringPoints.push({x:Math.cos(a)*ring,y:Math.sin(a)*ring});}
    paths.push({id:"palaceward:processional-circuit",points:ringPoints,width:176*detailScale,ring:true});
    const north={x:0,y:-innerRadius},south={x:0,y:outerRadius};
    const hub={x:0,y:-halfExtent*.42,radius:112*detailScale,name:"Inner Gate Vestibule"};
    chambers[0]=hub;
    paths.push({id:"palaceward:inner-gate",points:[hub,{x:0,y:-halfExtent*.42},north],width:310*detailScale,gate:"north"});
    paths.push({id:"palaceward:outer-breach",points:[{x:0,y:ring},{x:halfExtent*.16,y:ring*.78},{x:halfExtent*.12,y:outerRadius*.92},south],width:330*detailScale,gate:"south"});
    const quarters=[
      {id:"aviary",name:"Broken Aviary",x:-ring*.55,y:-ring*.72,radius:170},
      {id:"mason",name:"Mason's Court",x:ring*.94,y:0,radius:202},
      {id:"muster",name:"The Old Muster",x:0,y:ring*.94,radius:218},
      {id:"barracks",name:"West Barracks",x:-ring*.94,y:0,radius:204},
      {id:"gallery",name:"Collapsed Gallery",x:ring*.55,y:-ring*.72,radius:164},
      {id:"cistern",name:"Dry Cistern",x:ring*.64,y:ring*.64,radius:172}
    ];
    for(const [i,q] of quarters.entries()){
      const chamber={x:q.x,y:q.y,radius:q.radius*detailScale,name:q.name};
      chambers.push(chamber);
      const angle=Math.atan2(q.y,q.x),onRing={x:Math.cos(angle)*ring,y:Math.sin(angle)*ring};
      paths.push({id:"palaceward:quarter-route:"+q.id,points:[onRing,{x:(onRing.x+q.x)*.5,y:(onRing.y+q.y)*.5},q],width:(142+(i%2)*18)*detailScale,branch:true});
      resources.push({id:"palaceward:cache:"+q.id,x:q.x+34*scale,y:q.y-26*scale,radius:23*detailScale,kind:["relic","ore","shard","root","fruit","pool"][i],poi:true});
    }
    const obstacles=[
      {x:-innerRadius-90*scale,y:-210*scale,radius:58*scale,kind:"fallen-tower"},
      {x:innerRadius+90*scale,y:180*scale,radius:66*scale,kind:"fallen-tower"},
      {x:-outerRadius+120*scale,y:360*scale,radius:72*scale,kind:"barricade"},
      {x:outerRadius-120*scale,y:-350*scale,radius:64*scale,kind:"barricade"},
      {x:-330*scale,y:outerRadius-110*scale,radius:48*scale,kind:"rubble"},
      {x:380*scale,y:-outerRadius+120*scale,radius:52*scale,kind:"rubble"},
      {x:-ring*.48,y:ring*.55,radius:46*scale,kind:"broken-column"},
      {x:ring*.48,y:-ring*.55,radius:50*scale,kind:"fallen-statue"}
    ];
    const spawns=Object.freeze({
      scarab:Object.freeze({x:650*scale,y:-430*scale}),
      mantis:Object.freeze({x:760*scale,y:260*scale}),
      roach:Object.freeze({x:-760*scale,y:180*scale}),
      spider:Object.freeze({x:-500*scale,y:620*scale})
    });
    return Object.freeze({zoneId:zone.id,halfExtent,scale,hub,paths:Object.freeze(paths),chambers:Object.freeze(chambers),resources:Object.freeze(resources),palette:Object.freeze({floor:"#3c3832",wall:"#171a1b",edge:"#9a8668",glow:"#e2bd79",accent:"#c5a77a"}),landmarks:buildLandmarks(zone.id,scale),walkableRegions:Object.freeze([{kind:"annulus",innerRadius:innerRadius+32*scale,outerRadius:outerRadius-39*scale,center:Object.freeze({x:0,y:0})}]),defensiveRings:Object.freeze([{radius:innerRadius,width:64*scale,kind:"inner",gates:["north"]},{radius:outerRadius,width:78*scale,kind:"outer",gates:["south"]}]),obstacles:Object.freeze(obstacles.map(Object.freeze)),spawns});
  }
  // Hand-authored frontier layouts: each region has a distinct silhouette,
  // named chambers, side branches and its own landmark palette.
  const frontier = {
    rootwild: {
      hub:{x:0,y:0,radius:252,name:"Heartroot Hollow"},
      palette:{floor:"#203b2b",wall:"#08170f",edge:"#638b5d",glow:"#a2ed8b",accent:"#d2e6a4"},
      routes:{north:[[-110,-360],[170,-700]],east:[[390,-90],[760,170]],south:[[-150,360],[190,760]]},
      chambers:[
        {x:-560,y:-330,radius:178,name:"Moss Cathedral",anchor:{x:-150,y:-100},kind:"root"},
        {x:610,y:-330,radius:166,name:"Resin Orchard",anchor:{x:240,y:-120},kind:"fruit"},
        {x:-530,y:650,radius:192,name:"Refuge Burrow",anchor:{x:-120,y:380},kind:"relic"},
        {x:590,y:610,radius:174,name:"Spore Reservoir",anchor:{x:180,y:460},kind:"pool"}
      ],
      obstacles:[{x:310,y:330,radius:66,kind:"root-knuckle"},{x:-310,y:260,radius:54,kind:"fallen-root"},{x:360,y:-520,radius:48,kind:"fungal-spire"},{x:-850,y:120,radius:58,kind:"root-boulder"},{x:820,y:-80,radius:52,kind:"root-knuckle"}],
      spawnPoints:[{x:-760,y:-170},{x:790,y:340},{x:-380,y:880}]
    },
    glassfen: {
      hub:{x:-120,y:80,radius:224,name:"Drowned Causeway"},
      palette:{floor:"#15363a",wall:"#06191e",edge:"#4c9a91",glow:"#76f0dc",accent:"#b0fff0"},
      routes:{west:[[-430,30],[-760,-170]],south:[[-60,430],[350,780]]},
      chambers:[
        {x:-690,y:-500,radius:184,name:"Mirror Pool",anchor:{x:-360,y:-180},kind:"pool"},
        {x:480,y:-330,radius:158,name:"Glass Reed Maze",anchor:{x:80,y:-120},kind:"shard"},
        {x:670,y:360,radius:190,name:"Venom Grotto",anchor:{x:320,y:180},kind:"ore"}
      ],
      obstacles:[{x:-330,y:420,radius:72,kind:"mire-rock"},{x:320,y:-620,radius:58,kind:"glass-spire"},{x:700,y:-40,radius:62,kind:"mire-rock"},{x:-820,y:120,radius:54,kind:"sunken-pillar"},{x:160,y:760,radius:48,kind:"glass-spire"}],
      spawnPoints:[{x:620,y:-500},{x:-830,y:300},{x:720,y:610}]
    },
    ironhollow: {
      hub:{x:90,y:70,radius:236,name:"Anvil Chamber"},
      palette:{floor:"#382a22",wall:"#17100d",edge:"#a16f4b",glow:"#ffc07a",accent:"#f0c28e"},
      routes:{north:[[250,-360],[-120,-760]],east:[[440,160],[790,-120]]},
      chambers:[
        {x:-520,y:-360,radius:180,name:"Old Smeltery",anchor:{x:-190,y:-120},kind:"ore"},
        {x:620,y:-500,radius:166,name:"Shaft of Bells",anchor:{x:250,y:-180},kind:"relic"},
        {x:-470,y:560,radius:198,name:"Chitin Foundry",anchor:{x:-130,y:300},kind:"shard"}
      ],
      obstacles:[{x:400,y:400,radius:78,kind:"slag-pillar"},{x:-350,y:80,radius:64,kind:"slag-pillar"},{x:150,y:-620,radius:54,kind:"ore-spire"},{x:-820,y:240,radius:62,kind:"slag-pillar"},{x:760,y:-500,radius:58,kind:"ore-spire"}],
      spawnPoints:[{x:-760,y:-180},{x:760,y:320},{x:440,y:-760}]
    },
    palegrave: {
      hub:{x:0,y:0,radius:248,name:"Pale Reliquary"},
      palette:{floor:"#2b2940",wall:"#100f1d",edge:"#8d83bd",glow:"#d4c8ff",accent:"#eee7ff"},
      routes:{north:[[-220,-390],[180,-760]],west:[[-430,-130],[-800,190]]},
      chambers:[
        {x:520,y:-430,radius:184,name:"Bone Orchard",anchor:{x:210,y:-180},kind:"relic"},
        {x:-540,y:-520,radius:166,name:"Silent Ossuary",anchor:{x:-220,y:-180},kind:"shard"},
        {x:560,y:470,radius:205,name:"Cathedral Nest",anchor:{x:230,y:200},kind:"pool"}
      ],
      obstacles:[{x:360,y:170,radius:70,kind:"fossil-spire"},{x:-360,y:280,radius:58,kind:"bone-pillar"},{x:60,y:-620,radius:62,kind:"fossil-spire"},{x:-820,y:-120,radius:58,kind:"bone-pillar"},{x:850,y:950,radius:66,kind:"fossil-spire"}],
      spawnPoints:[{x:720,y:-600},{x:-780,y:360},{x:700,y:650}]
    }
  }[zone.id];
  if(frontier){
    const localHub={x:frontier.hub.x*scale,y:frontier.hub.y*scale,radius:frontier.hub.radius*detailScale,name:frontier.hub.name};
    chambers.splice(0,chambers.length,localHub);
    const frontierPaths=[];
    for(const [index,exit] of (zone.exits||[]).entries()){
      const [dx,dy]=SIDE[exit.side]||[1,0],bends=frontier.routes[exit.side]||[];
      const points=[localHub,...bends.map(([x,y])=>({x:x*scale,y:y*scale})),{x:dx*halfExtent*.90,y:dy*halfExtent*.90}];
      frontierPaths.push({id:zone.id+":gate:"+exit.side,points,width:(250+(index%2)*34)*detailScale,gate:exit.side});
    }
    for(const [index,ch] of frontier.chambers.entries()){
      const chamber={x:ch.x*scale,y:ch.y*scale,radius:ch.radius*detailScale,name:ch.name};
      chambers.push(chamber);
      const anchor={x:ch.anchor.x*scale,y:ch.anchor.y*scale};
      frontierPaths.push({id:zone.id+":chamber:"+index,points:[anchor,{x:(anchor.x+chamber.x)*.52,y:(anchor.y+chamber.y)*.52},chamber],width:(164+(index%2)*20)*detailScale,branch:true});
      resources.push({id:zone.id+":landmark:"+index,x:chamber.x+18*scale,y:chamber.y-14*scale,radius:24*detailScale,kind:ch.kind,poi:true});
    }
    resources.push({id:zone.id+":heart-cache",x:localHub.x+48*scale,y:localHub.y+62*scale,radius:24*detailScale,kind:"relic",poi:true});
    const obstacles=(frontier.obstacles||[]).map(o=>Object.freeze({x:o.x*scale,y:o.y*scale,radius:o.radius*scale,kind:o.kind}));
    const spawnPoints=(frontier.spawnPoints||[]).map(p=>Object.freeze({x:p.x*scale,y:p.y*scale}));
    const spawns=Object.freeze(Object.fromEntries(["scarab","mantis","roach","spider"].map((id,index)=>[id,spawnPoints[index]||Object.freeze({x:(index-1)*260*scale,y:360*scale})])));
    return Object.freeze({zoneId:zone.id,halfExtent,scale,hub:localHub,paths:Object.freeze(frontierPaths.map(Object.freeze)),chambers:Object.freeze(chambers.map(Object.freeze)),resources:Object.freeze(resources.map(Object.freeze)),palette:Object.freeze(frontier.palette),landmarks:buildLandmarks(zone.id,scale),obstacles:Object.freeze(obstacles),spawnPoints:Object.freeze(spawnPoints),spawns});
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
  return Object.freeze({zoneId:zone.id,halfExtent,scale,hub,paths:Object.freeze(paths),chambers:Object.freeze(chambers),resources:Object.freeze(resources),palette:Object.freeze(palette),landmarks:buildLandmarks(zone.id,scale)});
}


/**
 * Pass 3: every new district receives a recognisable skyline and physical
 * cover. These are authored as regional set-dressing, not random clutter.
 */
const EXPANSION_SCENERY = Object.freeze({
 crownfall:[["collapsed-arch",-880,-430],["weapon-rack",-760,430],["fallen-statue",850,-360],["bone-pile",900,500],["banner-pillar",80,1080],["cracked-arch",-1030,120]],
 palaceward:[["collapsed-arch",-900,-900],["siege-engine",980,-170],["fallen-statue",100,1010],["barricade",-1010,160],["sunken-pillar",820,820],["broken-aviary",-760,-760]],
 rootwild:[["giant-root",-980,-720],["fungal-tree",980,-640],["spore-cluster",-990,520],["resin-pillar",980,780],["root-bridge",120,-1060],["burrow-mouth",-120,1080]],
 glassfen:[["crystal-cluster",-1080,-760],["reed-bed",1020,-650],["sunken-pillar",1080,570],["coral-fan",-980,760],["pool-vent",80,1080],["glass-arch",-180,-1080]],
 ironhollow:[["ore-vein",-980,-760],["slag-forge",1040,-760],["chain-hoist",1040,520],["basalt-column",-980,780],["molten-crack",100,1080],["chitin-press",-120,-1080]],
 palegrave:[["fossil-rib",980,-900],["ossuary-pillar",-1020,-940],["bone-tree",1020,900],["pale-obelisk",-1020,760],["shattered-sarcophagus",0,1100],["nest-spire",0,-1120]]
});
function expandMapPassThree(zone, map) {
 const specs=EXPANSION_SCENERY[zone.id]||[];
 if(!specs.length)return map;
 const scale=map.scale,detailScale=Math.min(1.25,scale);
 const landmarks=[...(map.landmarks||[])],obstacles=[...(map.obstacles||[])];
 for(const [i,[kind,x,y]] of specs.entries()){
  landmarks.push(Object.freeze({id:zone.id+":district-landmark:"+i,kind,x:x*scale,y:y*scale,size:1.05+(i%3)*.12}));
  if(i%2===0){
   const angle=(i*2.399963229728653),offset=112*scale;
   obstacles.push(Object.freeze({x:x*scale+Math.cos(angle)*offset,y:y*scale+Math.sin(angle)*offset,radius:(42+(i%3)*8)*scale,kind:["ruin-block","root-boulder","glass-spire","slag-pillar","bone-pillar"][i%5]}));
  }
 }
 return Object.freeze({...map,landmarks:Object.freeze(landmarks),obstacles:Object.freeze(obstacles),expansionPass:3,expansionLandmarks:specs.length});
}

export function getRpgTunnelMap(zone, halfExtent=1400) {
  const key=zone.id+":"+halfExtent;
  if(!MAPS.has(key)) MAPS.set(key,expandMapPassThree(zone,expandMapPassTwo(zone,expandMapPassOne(zone,buildMap(zone,halfExtent)))));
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
  for(const obstacle of map.obstacles||[]){
    const dx=x-obstacle.x,dy=y-obstacle.y,d=Math.hypot(dx,dy),limit=obstacle.radius+bodyRadius;
    if(d<limit){const nx=d>1e-6?dx/d:1,ny=d>1e-6?dy/d:0;return{x:obstacle.x+nx*(limit+1),y:obstacle.y+ny*(limit+1),collided:true};}
  }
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
    if(path.ring){
      ctx.beginPath();path.points.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));
      ctx.strokeStyle=p.edge;ctx.lineWidth=path.width+14;ctx.globalAlpha=.42;ctx.stroke();
      ctx.beginPath();path.points.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));
      ctx.strokeStyle=p.floor;ctx.lineWidth=path.width;ctx.globalAlpha=.72;ctx.stroke();
      ctx.beginPath();path.points.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));
      ctx.strokeStyle=p.accent;ctx.lineWidth=4;ctx.globalAlpha=.5;ctx.setLineDash([24,32]);ctx.stroke();ctx.setLineDash([]);
      continue;
    }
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
  if(map.defensiveRings){for(const wall of map.defensiveRings){
    const gap=.20,gates=wall.gates||[],segments=[];
    if(gates.includes("north")&&gates.includes("south"))segments.push([-Math.PI/2+gap,Math.PI/2-gap],[Math.PI/2+gap,Math.PI*1.5-gap]);
    else if(gates.includes("north"))segments.push([-Math.PI/2+gap,Math.PI*1.5-gap]);
    else if(gates.includes("south"))segments.push([Math.PI/2+gap,Math.PI*2.5-gap]);
    else segments.push([0,Math.PI*2]);
    for(const [start,end] of segments){
      ctx.globalAlpha=.94;ctx.strokeStyle=wall.kind==="inner"?"#b19a76":"#786c58";ctx.lineWidth=wall.width;ctx.setLineDash(wall.kind==="inner"?[42,18]:[70,22]);ctx.beginPath();ctx.arc(0,0,wall.radius,start,end);ctx.stroke();ctx.setLineDash([]);
      ctx.globalAlpha=.3;ctx.strokeStyle="#d8c5a0";ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,wall.radius,start,end);ctx.stroke();
    }
  }}
  for(const obstacle of map.obstacles||[]){
    ctx.save();ctx.translate(obstacle.x,obstacle.y);ctx.rotate((obstacle.x-obstacle.y)*.001);
    ctx.globalAlpha=.96;ctx.fillStyle=obstacle.kind==="fallen-tower"?"#51483e":"#65584a";ctx.strokeStyle="#b09a7a";ctx.lineWidth=7;
    ctx.beginPath();ctx.moveTo(-obstacle.radius*.9,-obstacle.radius*.55);ctx.lineTo(-obstacle.radius*.35,-obstacle.radius);ctx.lineTo(obstacle.radius*.82,-obstacle.radius*.62);ctx.lineTo(obstacle.radius,obstacle.radius*.38);ctx.lineTo(obstacle.radius*.18,obstacle.radius*.9);ctx.lineTo(-obstacle.radius,obstacle.radius*.48);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.strokeStyle="rgba(24,22,20,.8)";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-obstacle.radius*.35,-obstacle.radius*.5);ctx.lineTo(obstacle.radius*.3,obstacle.radius*.48);ctx.stroke();ctx.restore();
  }
  for(const landmark of map.landmarks||[]){
    if(landmark.x<bounds.minX-100||landmark.x>bounds.maxX+100||landmark.y<bounds.minY-100||landmark.y>bounds.maxY+100)continue;
    ctx.save();ctx.translate(landmark.x,landmark.y);ctx.globalAlpha=.88;
    ctx.fillStyle=p.glow;ctx.strokeStyle=p.accent;ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(0,0,18*(landmark.size||1),0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle=p.wall;ctx.font="bold 17px ui-monospace,monospace";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText("✦",0,1);
    ctx.restore();
  }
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
