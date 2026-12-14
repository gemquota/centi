import test from"node:test";import assert from"node:assert/strict";import{createWorld,stepWorld,snapshotWorld,restoreWorld,randomWorld}from"../core/simulation.js";import{createHabitat,sampleHabitat,updateEcology}from"../organisms/ecology.js";import{inheritTraits}from"../organisms/genetics.js";import{summarize}from"../labs/observatory.js";
test("core seeds a 500-agent world deterministically",()=>{const a=createWorld(800,600,500,42),b=createWorld(800,600,500,42);assert.equal(a.agents.length,500);assert.deepEqual(a.agents,b.agents)});
test("core advances and keeps agents inside toroidal bounds",()=>{const w=createWorld(400,300,80,5);stepWorld(w,1,{reproduction:false});assert.equal(w.tick,1);for(const a of w.agents){assert.ok(a.x>=0&&a.x<400);assert.ok(a.y>=0&&a.y<300)}});
test("reproduction uses the optional two-parent inheritance adapter",()=>{const w=createWorld(500,400,24,11);let pair=null;stepWorld(w,1,{birthInterval:1,birthsPerCycle:1,maxPopulation:100,inheritTraits:(a,b)=>{pair=[a,b];return{...a,hue:(a.hue+b.hue)/2}}});assert.ok(pair);assert.equal(w.births,1);assert.equal(w.agents.length,25)});
test("snapshots are serialisable and independent",()=>{const w=createWorld(400,300,20,3),s=snapshotWorld(w);s.agents[0].x=-1;assert.notEqual(w.agents[0].x,-1);assert.doesNotThrow(()=>JSON.stringify(w))});
test("organism traits inherit within bounded ranges",()=>{const t=inheritTraits({speed:1,perception:1,metabolism:1,fertility:1,hue:200},{speed:1.2,perception:.9,metabolism:1.1,fertility:.8,hue:220},()=>.5);for(const k of["speed","perception","metabolism","fertility"])assert.ok(t[k]>=.25&&t[k]<=2);assert.ok(t.hue>=0&&t.hue<=360)});
test("habitat provides sampled gradients and renewable plants",()=>{const h=createHabitat(800,600,7),s=sampleHabitat(h,200,200);assert.ok(s.temperature>=0&&s.temperature<=1);assert.ok(s.moisture>=0&&s.moisture<=1);const w=createWorld(800,600,30,7),before=h.plants.length;updateEcology(h,w.agents,1);assert.ok(h.plants.length<=before+1)});
test("observatory reports simulation state",()=>{const w=createWorld(300,200,12,1),h=createHabitat(300,200,1),s=summarize(w,h);assert.equal(s.population,12);assert.ok(s.plants>0)});


test("core extension callbacks receive immutable snapshots rather than live agents",()=>{const w=createWorld(500,400,24,11);for(const a of w.agents)a.energy=1;let view,expected;stepWorld(w,1,{birthInterval:1,birthsPerCycle:1,maxPopulation:100,selectParents:population=>{view=population[0];expected=population[0].energy;assert.ok(Object.isFrozen(view));assert.ok(Object.isFrozen(view.traits));assert.ok(Number.isFinite(view.x)&&Number.isFinite(view.y)&&Number.isFinite(view.vx)&&Number.isFinite(view.vy));return{first:population[0],second:population[1]}},inheritOrganism:(a,b)=>{assert.ok(Object.isFrozen(a));assert.ok(Object.isFrozen(a.traits));assert.notEqual(a,w.agents[0]);return{extensionMarker:true}}});assert.equal(view.energy,expected);assert.equal(w.agents[0].extensionMarker,undefined);assert.ok(w.agents.some(a=>a.extensionMarker))});


test("neural material exposed to behaviour adapters is deeply immutable",()=>{const w=createWorld(200,160,4,4);w.agents[0].neural={nodes:[{id:1,kind:"input"}],connections:[{source:1,destination:1,weight:.5}]};stepWorld(w,1,{reproduction:false,behaviour:view=>{if(view.id===0){assert.ok(Object.isFrozen(view.neural));assert.ok(Object.isFrozen(view.neural.nodes));assert.ok(Object.isFrozen(view.neural.nodes[0]));assert.ok(Object.isFrozen(view.neural.connections[0]))}return null}})});


test("optional extension exceptions degrade to baseline simulation behaviour",()=>{const w=createWorld(500,400,24,11);for(const a of w.agents)a.energy=1;stepWorld(w,1,{birthInterval:1,birthsPerCycle:1,maxPopulation:100,behaviour:()=>{throw new Error("extension failure")},selectParents:()=>{throw new Error("selection failure")},inheritTraits:()=>{throw new Error("inheritance failure")},inheritOrganism:()=>{throw new Error("adapter failure")}});assert.equal(w.tick,1);assert.equal(w.births,1);assert.ok(w.extensionErrors>=4);assert.ok(w.agents.length>24)});


test("default neural evolution adapter keeps physical state finite through steering and reproduction",async()=>{const{createEvolutionAdapter}=await import("../organisms/evolution.js");const{createNetworkGenome,evaluateNetwork}=await import("../organisms/neural.js");const{encodeChromosome}=await import("../organisms/genome.js");const w=createWorld(500,400,24,19);let seed=17;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};for(const a of w.agents){a.energy=1;a.neural=createNetworkGenome({inputs:4,outputs:3,random});a.genome=encodeChromosome([...Object.entries(a.traits).map(([name,value],locus)=>({type:"trait",locus,name,value})),...a.neural.nodes.map(n=>({type:"node",locus:n.id,id:n.id,kind:n.kind,bias:n.bias})),...a.neural.connections.map(c=>({type:"connection",locus:c.innovation,source:c.source,destination:c.destination,weight:c.weight,enabled:c.enabled,innovation:c.innovation}))])}const evolution=createEvolutionAdapter({random,selection:{models:["natural"]}});for(let tick=0;tick<12;tick++){stepWorld(w,1,{birthInterval:10,birthsPerCycle:2,maxPopulation:40,selectParents:population=>evolution.selectParents(population),inheritOrganism:(a,b)=>evolution.inherit(a,b),behaviour:(a,obs)=>{const out=evaluateNetwork(a.neural,[a.energy,.5,Math.min(1,Math.hypot(a.vx,a.vy)/3),Math.min(1,obs.neighbours/12)]);return{turn:(out[0]-.5)*.08,thrust:.7+out[1]*.6}}});assert.ok(w.agents.every(a=>[a.x,a.y,a.vx,a.vy,a.energy].every(Number.isFinite)));assert.equal(w.extensionErrors,0)}assert.ok(w.births>0);assert.ok(w.agents.every(a=>a.neural&&a.genome))});

test("behaviour adapters can persist needs and request a complete stop",()=>{const w=createWorld(200,160,1,4);w.agents[0].activity=null;stepWorld(w,1,{reproduction:false,behaviour:()=>({turn:0,thrust:0,stop:true,activity:"feeding",activityTarget:-7,thirst:.2})});const a=w.agents[0];assert.equal(a.activity,"feeding");assert.equal(a.activityTarget,-7);assert.equal(a.thirst,.2);assert.equal(a.vx,0);assert.equal(a.vy,0)});

test("reproduction requires two eligible opposite-sex adults and sustained courtship",async()=>{const{updateReproduction}=await import("../organisms/reproduction.js");const w=createWorld(300,200,2,31);const[a,b]=w.agents;for(const p of[a,b]){p.age=1200;p.energy=2;p.sex=p.id===a.id?"female":"male"}a.x=100;a.y=100;b.x=104;b.y=100;for(let i=0;i<180;i++)updateReproduction(w,1,{random:()=>.25});assert.ok(a.pregnancy||b.pregnancy);assert.equal(w.births||0,0);const mother=a.pregnancy?a:b;for(let i=0;i<1400;i++)updateReproduction(w,1,{random:()=>.25});assert.equal(w.births,1);const child=w.agents.find(x=>x.parents?.length===2);assert.ok(child);assert.deepEqual(new Set(child.parents),new Set([a.id,b.id]));assert.equal(child.age,0);assert.ok(child.careUntil>0)});
test("reproduction never self-pairs or mates same-sex organisms",async()=>{const{updateReproduction}=await import("../organisms/reproduction.js");const w=createWorld(300,200,3,32);for(const a of w.agents){a.age=1500;a.energy=2;a.sex="female"}for(let i=0;i<400;i++)updateReproduction(w,1,{random:()=>.5});assert.equal(w.births||0,0);assert.ok(w.agents.every(a=>!a.pregnancy&&a.matePartner==null))});

test("flock steering preserves movement when a group reaches a symmetric dead stop",()=>{const w=createWorld(500,400,40,23);for(const a of w.agents){a.x=250;a.y=200;a.vx=0;a.vy=0;a.energy=1}stepWorld(w,1,{reproduction:false});assert.ok(w.agents.every(a=>Math.hypot(a.vx,a.vy)>.1));assert.ok(new Set(w.agents.map(a=>a.vx.toFixed(5)+","+a.vy.toFixed(5))).size>1)});

test("a clustered population continues dispersing instead of remaining stationary",()=>{const w=createWorld(1400,900,120,29),start=w.agents.map(a=>[a.x,a.y]);for(let i=0;i<360;i++){for(const a of w.agents)a.energy=1;stepWorld(w,1,{reproduction:false})}assert.ok(w.agents.filter((a,i)=>Math.hypot(a.x-start[i][0],a.y-start[i][1])>30).length>w.agents.length*.9)});

test("organism centres stay far enough inside the boundary to keep their head sprites visible",()=>{const w=createWorld(200,160,1,4),a=w.agents[0];a.x=8;a.y=8;a.radius=5;a.massScale=1;a.vx=-2;a.vy=-2;stepWorld(w,1,{reproduction:false});assert.ok(a.x>=7.5&&a.y>=7.5);assert.ok(a.x<=192.5&&a.y<=152.5)});


test("energy starvation leaves a consumable carcass instead of silently removing the organism",()=>{const w=createWorld(200,160,1,4),a=w.agents[0];a.energy=.00001;a.mass=1.4;stepWorld(w,1,{reproduction:false,energyCost:()=>({total:.1})});assert.equal(w.agents.length,1);assert.equal(w.agents[0].dead,true);assert.equal(w.agents[0].energy,0);assert.equal(w.deaths,1);assert.equal(w.agents[0].initialMass,1.4)});

test("configured movement ceiling is a hard speed cap even with maximum thrust",()=>{const w=createWorld(1000,1000,1,4),a=w.agents[0];a.x=500;a.y=500;a.vx=1;a.vy=0;a.traits.speed=2;stepWorld(w,1,{maxSpeed:10,reproduction:false,behaviour:()=>({turn:0,thrust:1.75})});assert.ok(Math.hypot(w.agents[0].vx,w.agents[0].vy)<=10+1e-9)});


test("world snapshots restore as independent validated runtime state",()=>{
 const original=createWorld(640,480,32,71),snapshot=snapshotWorld(original),restored=restoreWorld(JSON.stringify(snapshot));
 assert.deepEqual(restored,snapshot);
 restored.agents[0].x=-10;
 assert.notEqual(original.agents[0].x,-10);
 assert.throws(()=>restoreWorld({width:0,height:10,tick:0,seed:1,state:1,nextId:0,agents:[]}),/dimensions/);
 assert.throws(()=>restoreWorld({...snapshot,agents:[snapshot.agents[0],snapshot.agents[0]]}),/duplicate/);
});

test("restored worlds continue deterministically through reproduction",()=>{
 const first=createWorld(640,480,24,91);
 for(const a of first.agents)a.energy=1.6;
 const second=restoreWorld(snapshotWorld(first));
 const settingsFor=world=>({
  birthInterval:4,birthsPerCycle:1,maxPopulation:80,
  inheritTraits:(a,b)=>inheritTraits(a,b,()=>randomWorld(world))
 });
 for(let tick=0;tick<48;tick++){
  stepWorld(first,1,settingsFor(first));
  stepWorld(second,1,settingsFor(second));
 }
 assert.deepEqual(snapshotWorld(first),snapshotWorld(second));
 assert.ok(first.births>0);
});


test("reproductive mate choice applies species-shared fitness scores",async()=>{
 const{updateReproduction}=await import("../organisms/reproduction.js");
 const w=createWorld(500,400,3,33),[female,largeSpeciesMate,smallSpeciesMate]=w.agents;
 for(const a of w.agents){a.age=1500;a.energy=2;a.sex="male"}female.sex="female";
 female.x=100;female.y=100;largeSpeciesMate.x=102;largeSpeciesMate.y=100;smallSpeciesMate.x=104;smallSpeciesMate.y=100;
 w.speciesState={species:[{id:1,members:[female.id,largeSpeciesMate.id,3,4],size:4},{id:2,members:[smallSpeciesMate.id],size:1}]};
 updateReproduction(w,1,{random:()=>.5,selectionScore:a=>a.id===largeSpeciesMate.id ? .25 : 1});
 assert.equal(female.matePartner,smallSpeciesMate.id);
});


test("birth expression receives normalized site environment and newborn stage",async()=>{
 const{updateReproduction}=await import("../organisms/reproduction.js");
 const world={width:300,height:200,nextId:3,births:0,agents:[
  {id:1,age:100,energy:1,sex:"female",x:100,y:100,traits:{},pregnancy:{fatherId:2,remaining:0,clutchSize:1},parents:[]},
  {id:2,age:100,energy:1,sex:"male",x:110,y:100,traits:{},parents:[]}
 ]};let seen;
 updateReproduction(world,1,{random:()=>0,environmentAt:()=>({temperature:.75,daylight:.5,moisture:.25,nutrients:.8}),expressTraits:(genome,traits,context)=>{seen=context;return{...traits,contextual:true}}});
 const child=world.agents.find(a=>a.id===3);assert.ok(child);assert.equal(child.traits.contextual,true);assert.equal(seen.temperature,.5);assert.equal(seen.light,0);assert.equal(seen.moisture,-.5);assert.equal(seen.nutrients,.6000000000000001);assert.equal(seen.development,-1);
});
