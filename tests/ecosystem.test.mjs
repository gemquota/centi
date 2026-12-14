import test from"node:test";
import assert from"node:assert/strict";
import{createVisionField,castVision,neuralSenseVector}from"../organisms/senses.js";
import{updateCombat,activateCarnivoryGene}from"../organisms/predation.js";
import{calculateEnergyCost}from"../organisms/energy.js";
import{createTraits,inheritTraits,phenotype}from"../organisms/genetics.js";
import{createPlantGenome,germinatePlant,growPlant,inheritPlantGenome,classifyPlantStage,advancePlantPhenology,plantPhenology,PLANT_GUILD_IDS,classifyPlantGuild,isFungalGuild,isAquaticGuild}from"../organisms/plant_genetics.js";
import{resolvePlantContests}from"../organisms/plant_competition.js";
import{decodeChromosome,encodeChromosome}from"../organisms/genome.js";
import{createEnvironment,sampleEnvironment,advanceEnvironment}from"../organisms/environment.js";
import{createHistory,recordHistory,averageHistory}from"../labs/history.js";
import{updatePlantCollisionsAndRustle,updateCentipedeFootprints,addHumusPatch,updateHumusPatches}from"../organisms/flora_physics.js";
import{createWorld,stepWorld}from"../core/simulation.js";
import{applyCentipedeAscension,centipedeLengthScale,classifyCentipedeStage,centipedeMaxHealth,centipedeArmorFactor,ensureSegmentHealth,updateCentipedeBodies,triggerCentipedeWave}from"../organisms/centipedes.js";
import{createNestWithEggs,steerNestParents,updateNestsAndEggs,forageEggs,updateInfantRiders}from"../organisms/nests.js";
import{resolveAllBodyWallCollisions,updateFluidAndTerrainPhysics,dropFruitPod,updateFallenFruits,spawnTremor,updateTremors,updatePreCollisionFeelers,shearParasitesOnObstacles}from"../organisms/physics_interactions.js";
import{getCombatIntent}from"../organisms/combat.js";

test("raycast vision detects only targets in a ray and retains predicted unseen positions",()=>{
 const a={id:1,x:100,y:100,vx:1,vy:0,energy:.8,health:1},b={id:2,x:120,y:100,vx:1,vy:.2};
 const first=castVision(a,[a,b],{rays:3,range:60,fieldOfView:1,dt:1});
 assert.ok(first.some(s=>s.visible&&s.targetId===2));
 const before=first.find(s=>s.visible&&s.targetId===2).confidence;
 const second=castVision(a,[a],{rays:3,range:60,fieldOfView:1,dt:2});
 const memory=second.find(s=>s.targetId===2);
 assert.ok(memory&&!memory.visible);assert.ok(memory.confidence<before);assert.ok(memory.x>120);assert.ok(memory.distance>20);
 assert.equal(neuralSenseVector(a,3).length,28);
});

test("boid genomes express diverse combat traits and physical trade-offs",()=>{
 let seed=9;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const a=createTraits(random),b=createTraits(random),child=inheritTraits(a,b,random),form=phenotype(child);
 for(const key of["size","attack","damage","defense","attackSpeed","tracking","sexDrive","aggression","flee"])assert.ok(Number.isFinite(child[key]));
 assert.ok(form.radius>0&&form.mass>0&&form.metabolicCost>0);
 assert.ok(child.speed>=.35&&child.speed<=2.4);
});

test("physical combat injures prey, kills it and transfers carcass mass to its attacker",()=>{
 const attacker={id:1,x:50,y:50,vx:1,vy:0,energy:1,health:1,injury:0,mass:1,baseMass:1,massScale:1,radius:5,traits:{attack:2,damage:2,defense:1,aggression:.8,attackSpeed:1,attackCost:1,tracking:1,carnivory:1},senses:[{visible:true,targetId:2}]};
 const prey={id:2,x:55,y:50,vx:-1,vy:0,energy:1,health:.05,injury:0,mass:1,baseMass:1,radius:5,traits:{attack:.5,damage:.5,defense:.25,aggression:.1,flee:.5,tracking:1.8,perception:1.5,visionRange:1.7},kind:"centipede",segments:1,senses:[]};
 const world={width:200,height:200,agents:[attacker,prey],tick:1,deaths:0};
 const first=updateCombat(world,1,{random:()=>.99,consumeRate:.1});
 assert.equal(prey.dead,true);assert.equal(prey.consumedBy,1);assert.equal(attacker.attachedPrey,2);assert.equal(first.kills,1);
 const mass=attacker.mass;updateCombat(world,2,{random:()=>.99,consumeRate:.1});
 assert.ok(attacker.mass>mass);assert.ok(attacker.massScale>1);assert.equal(attacker.x,prey.x);
 for(let i=0;i<30;i++)updateCombat(world,10,{random:()=>.99,consumeRate:.1});
 assert.equal(attacker.headMeals,1);assert.ok(attacker.headSenseBoost>0);assert.ok(attacker.headTraitAssimilations>0);assert.equal(world.headMeals,1);assert.ok(attacker.health>0);
});

test("head trait assimilation succeeds cleanly when attacker traits are frozen",()=>{
 const attacker={id:1,x:50,y:50,vx:1,vy:0,energy:1,health:1,injury:0,mass:1,baseMass:1,massScale:1,radius:5,traits:Object.freeze({attack:2,damage:2,defense:.6,aggression:.8,attackSpeed:1,attackCost:1,tracking:1,carnivory:1}),senses:[{visible:true,targetId:2}]};
 const prey={id:2,x:55,y:50,vx:-1,vy:0,energy:1,health:.05,injury:0,mass:1,baseMass:1,radius:5,traits:Object.freeze({attack:.5,damage:.5,defense:2.1,aggression:.1,flee:.5,tracking:1,perception:1,visionRange:1}),kind:"centipede",segments:1,senses:[]};
 const world={width:200,height:200,agents:[attacker,prey],tick:1,deaths:0};
 updateCombat(world,1,{random:()=>.99,consumeRate:.1});
 for(let i=0;i<30;i++)updateCombat(world,10,{random:()=>.99,consumeRate:.1});
 assert.equal(attacker.headMeals,1);
 assert.equal(attacker.headTraitAssimilation,"defense");
 assert.ok(attacker.traits.defense>.6);
 assert.equal(Object.isFrozen(attacker.traits),true);
});

test("damaging a centipede wears segment health before severing tail into per-segment meat chunks",()=>{
 const attacker={id:1,x:50,y:50,vx:1,vy:0,energy:1,health:1,injury:0,mass:1,baseMass:1,massScale:1,radius:5,traits:{attack:.5,damage:.5,defense:1,aggression:.8,attackSpeed:1,attackCost:1,tracking:1,carnivory:1},senses:[{visible:true,targetId:2}]};
 const prey={id:2,x:55,y:50,vx:-1,vy:0,energy:1,health:1,injury:0,mass:2,baseMass:2,massScale:1,radius:5,segments:12,kind:"centipede",traits:{attack:.2,damage:.2,defense:1,aggression:.1,flee:.5},senses:[]};
 const world={width:200,height:200,agents:[attacker,prey],tick:1,deaths:0};
 updateCombat(world,1,{random:()=>.99});
 assert.equal(prey.segments,12,"single weak strike damages segment without instant tail snap");
 assert.ok(prey.segmentHealth.some(v=>v<1),"struck segment shows progressive wear");
 assert.ok(prey.hp<prey.maxHp);
 for(let t=0;t<40&&prey.segments===12&&!prey.dead;t++){
  world.tick=t+2;attacker.attackCooldown=0;attacker.x=50;attacker.y=50;prey.x=55;prey.y=50;
  updateCombat(world,1,{random:()=>.99});
 }
 assert.ok(prey.segments<12,"repeated strikes wear segment to 0 and sever tail");
 assert.ok(prey.lostSegments>0);
 assert.equal(world.meatChunks.length,prey.lostSegments,"each severed segment bursts into a meat chunk");
 assert.ok(prey.mass<2);
 assert.ok(world.combatEvents.some(event=>event.severed));
});

test("plant chromosomes inherit and clonal growth branches through six hexagonal attachment directions",()=>{
 const random=()=>0,g=createPlantGenome(random),decoded=decodeChromosome(g.chromosome);
 assert.ok(decoded.filter(x=>x.type==="trait").length>=10);assert.ok(decoded.filter(x=>x.type==="regulator").length>=4);
 const child=inheritPlantGenome(g,g,random);assert.ok(child.chromosome.length>0);
 const plant=germinatePlant(10,10,g,random);plant.energy=1;
 for(let i=0;i<900;i++)growPlant(plant,{light:.9,moisture:.9,temperature:.55,nutrients:.9},1,random);
 const rootChildren=plant.nodes.filter(node=>node.parent===0);
 assert.ok(plant.nodes.length>1);assert.equal(rootChildren.length,6);
 assert.deepEqual(rootChildren.map(node=>node.direction).sort(),[0,1,2,3,4,5]);
 assert.ok(plant.nodes.some(node=>node.fruit?.food>0));
});
test("plant phenology changes colour over six days, grows flowering spirals on day seven and releases spores at day-eight dawn",()=>{
 const plant={traits:{pigment:145},phenologyTicks:0,currentDaylight:0},day=28800;
 const first=advancePlantPhenology(plant,day,day);
 const firstHue=first.hue;
 const sixth=advancePlantPhenology(plant,day*5,day);
 assert.ok(sixth.hue<firstHue);
 const seventh=advancePlantPhenology(plant,day*.5,day);
 assert.equal(seventh.day,6);assert.ok(seventh.tubeProgress>.49&&seventh.tubeProgress<.51);
 assert.ok(seventh.glow>.49);
 const dawn=advancePlantPhenology(plant,day*1.5,day);
 assert.equal(dawn.day,0);assert.equal(dawn.releaseSpores,true);
});
test("feeding groups create bounded physical contests when organisms crowd the same plant node",()=>{
 const plant={id:8,nodes:[{id:0,parent:null},{id:1,parent:0}]};
 const agents=[
  {id:1,x:10,y:10,vx:0,vy:0,radius:4,energy:1,health:1,activity:"feeding",activityTarget:-8,activityNodeTarget:1,traits:{aggression:.9,attack:1,defense:1}},
  {id:2,x:15,y:10,vx:0,vy:0,radius:4,energy:1,health:1,activity:"feeding",activityTarget:-8,activityNodeTarget:1,traits:{aggression:.2,attack:.2,defense:.2}}
 ];
 const result=resolvePlantContests(agents,[plant],1,20);
 assert.equal(result.conflicts,1);assert.equal(result.events[0].winnerId,1);
 assert.ok(agents[1].vx>0);assert.ok(agents[1].health<1);
});

test("environment cycles through day and seasons and supplies watershed geography",()=>{
 const env=createEnvironment(800,600,7);assert.equal(env.tributaries.length,3);
 assert.equal(env.dayLength,14400);assert.equal(env.seasonLength,72000);
 advanceEnvironment(env,3600);assert.ok(sampleEnvironment(env,400,300).daylight<.001,"06:00 is dawn");
 advanceEnvironment(env,3600);assert.ok(sampleEnvironment(env,400,300).daylight>.99,"12:00 is midday");
 advanceEnvironment(env,3600);assert.ok(sampleEnvironment(env,400,300).daylight<.001,"18:00 is dusk");
 advanceEnvironment(env,3600);assert.ok(sampleEnvironment(env,400,300).daylight<.001,"00:00 is midnight");
 advanceEnvironment(env,57600);assert.equal(env.day,5);assert.equal(Math.floor(env.season),1);
 assert.ok(env.fields.some(f=>f.water));assert.ok(env.fields.some(f=>!f.water));
});

test("observatory history retains trend samples and periodic averages",()=>{
 const history=createHistory({capacity:5,interval:1}),world={tick:1,agents:[{id:1,energy:.5,health:.8,traits:{attack:1,defense:1}}],births:1,deaths:0},env={day:1,year:0,season:0,daylight:.5};
 recordHistory(history,world,env,[]);world.tick=2;world.agents[0].energy=.9;recordHistory(history,world,env,[]);
 const mean=averageHistory(history,"meanEnergy",2);assert.equal(mean.count,2);assert.ok(Math.abs(mean.mean-.7)<1e-9);assert.ok(mean.delta>.3);
});

test("spatial vision field exposes plants only when a ray intersects them",()=>{
 const a={id:10,x:40,y:40,vx:1,vy:0,energy:.5,health:1},plant={id:-1,x:55,y:40,vx:0,vy:0,radius:3,kind:"plant"};
 const field=createVisionField([a,plant],200,100,50),s=castVision(a,[a,plant],{field,rays:3,range:50,fieldOfView:1});
 assert.ok(s.some(x=>x.visible&&x.kind==="plant"&&x.targetId===-1));
 assert.equal(neuralSenseVector(a,3)[15],1);
});

test("biome presets produce distinct moisture and watershed structures",()=>{
 const arid=createEnvironment(600,400,4,{preset:"arid"}),wetland=createEnvironment(600,400,4,{preset:"wetland"});
 const moisture=e=>e.fields.reduce((n,f)=>n+f.moisture,0)/e.fields.length;
 assert.ok(moisture(wetland)>moisture(arid));assert.ok(wetland.tributaries.length>arid.tributaries.length);
 assert.notEqual(arid.coastWidth,wetland.coastWidth);
});

test("energy economics account for tissue, brain, vision, attacks and upkeep",()=>{
 const agent={traits:{metabolism:1.2,visionRange:1.1,aggression:.8,attackCost:1.3,sexDrive:1},mass:1.4,vx:1,vy:1,lastAttackTick:5,senses:[{confidence:1}],neural:{nodes:Array(10).fill({}),connections:Array(20).fill({enabled:true})}};
 const costs=calculateEnergyCost(agent,2,5),sum=Object.entries(costs).filter(([k])=>k!=="total").reduce((n,[,v])=>n+v,0);
 assert.ok(costs.brain>0&&costs.vision>0&&costs.attack>0);assert.ok(Math.abs(sum-costs.total)<1e-12);
 const hungry=calculateEnergyCost({...agent,energy:.12},2,5),fed=calculateEnergyCost({...agent,energy:1.2},2,5);assert.ok(hungry.total>fed.total*1.5);

});

test("plant life stages progress from seedling through senescence",()=>{
 const plant={age:0,traits:{longevity:1}};assert.equal(classifyPlantStage(plant),"seedling");
 plant.age=200;assert.equal(classifyPlantStage(plant),"juvenile");
 plant.age=1000;assert.equal(classifyPlantStage(plant),"mature");
 plant.age=300000;assert.equal(classifyPlantStage(plant),"senescent");
});


test("ancestral boids are herbivores and carnivory is a rare inherited mutation",()=>{let seed=1;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};const a=createTraits(random);assert.equal(a.carnivory,0);const b=inheritTraits(a,a,()=>.99);assert.equal(b.carnivory,0)});


test("environment creates an irregular island with open ocean around the coast",()=>{
 const env=createEnvironment(1000,700,22),at=(x,y)=>env.fields[Math.min(env.rows-1,Math.floor(y*env.rows))*env.cols+Math.min(env.cols-1,Math.floor(x*env.cols))];
 assert.equal(env.version,4);
 assert.ok(env.lakes.length>=2&&env.lakes.every(l=>l.outline?.length>=32));
 assert.ok(env.fields.some(f=>f.biome&&f.biome!=="water"));
 for(const [x,y] of [[.02,.5],[.98,.5],[.5,.02],[.5,.98],[.02,.02],[.98,.98]])assert.equal(at(x,y).water,true);
 for(const [x,y] of [[.5,.35],[.2,.5],[.8,.4],[.5,.2],[.5,.8]])assert.equal(at(x,y).water,false);
 assert.ok(env.coastline.length>=128);
 assert.ok(env.coastline.some(p=>p.x<100)&&env.coastline.some(p=>p.x>900));
});


test("centipede body contact can attack and sever segments without head-to-head contact",()=>{
 const attacker={id:1,x:50,y:50,vx:1,vy:0,energy:1,health:1,mass:1,baseMass:1,radius:5,kind:"centipede",traits:{attack:1.1,damage:1.1,defense:1,attackSpeed:1,attackCost:1,tracking:1,carnivory:1},senses:[]};
 const prey={id:2,x:100,y:50,vx:-1,vy:0,energy:1,health:1,mass:2,baseMass:2,radius:5,kind:"centipede",segments:10,bodySegments:[{x:100,y:50},{x:55,y:50}],traits:{attack:.2,damage:.2,defense:1},senses:[]};
 const world={width:200,height:200,agents:[attacker,prey],tick:1,deaths:0};
 updateCombat(world,1,{random:()=>.99});
 assert.ok(prey.segmentHealth[1]<1,"body segment 1 visibly wears from off-head contact");
 for(let t=0;t<35&&prey.segments===10&&!prey.dead;t++){
  world.tick=t+2;attacker.attackCooldown=0;attacker.x=50;attacker.y=50;prey.x=100;prey.y=50;
  prey.bodySegments=[{x:100,y:50},{x:55,y:50}];
  updateCombat(world,1,{random:()=>.99});
 }
 assert.ok(prey.segments<10);assert.equal(world.meatChunks.length,10-prey.segments);assert.ok(world.combatEvents.some(event=>event.targetId===prey.id));
});


test("vision rays expose exact endpoints and precision affects target detection",()=>{
 const a={id:1,x:20,y:50,vx:1,vy:0,age:0},small={id:2,x:40,y:54,vx:0,vy:0,radius:2,kind:"plant"};
 const narrow=castVision(a,[a,small],{rays:3,range:50,fieldOfView:0,precision:.5});
 assert.ok(narrow.every(ray=>Number.isFinite(ray.endX)&&Number.isFinite(ray.endY)));
 const precise=castVision(a,[a,small],{rays:3,range:50,fieldOfView:0,precision:2});
 assert.ok(precise.some(ray=>ray.visible&&ray.targetId===2));
});

test("attacks transfer momentum with recoil and target mass affects acceleration",()=>{
 const attacker={id:1,x:20,y:20,vx:2,vy:0,energy:1,health:1,mass:2,baseMass:2,traits:{attack:1,damage:1,defense:1,tracking:1,attackCost:1,carnivory:1},senses:[{visible:true,targetId:2}]},prey={id:2,x:24,y:20,vx:-1,vy:0,energy:1,health:1,mass:1,baseMass:1,traits:{defense:.2,flee:.2},bodySegments:[{x:24,y:20},{x:20,y:23}],segments:2};
 const world={width:100,height:100,agents:[attacker,prey],combatEvents:[]};
 updateCombat(world,1,{random:()=>.99});
 assert.ok(prey.vx>-1);assert.ok(attacker.vx<2);assert.ok(Number.isFinite(prey.spin));
});


test("neural vision samples the full ray fan instead of only the leftmost rays",()=>{
 const agent={id:1,energy:1,health:1,injury:0,vx:0,vy:0,senses:Array.from({length:31},(_,i)=>({confidence:i===30?1:0,visible:i===30,distance:10,bearing:.8,vx:0,vy:0,size:5,kind:i===30?"plant":null}))};
 const vector=neuralSenseVector(agent,4,200,10);
 assert.equal(vector.length,36);assert.equal(vector[24],1);assert.equal(vector[25],1);assert.equal(vector[31],1);
});


test("starving centipedes shed and consume their own tail before death",()=>{
 const a={id:7,x:50,y:50,vx:1,vy:0,energy:.01,health:1,mass:2,baseMass:2,radius:3,kind:"centipede",segments:5,segmentTrail:Array.from({length:30},(_,i)=>({x:50-i*3,y:50})),bodySegments:Array.from({length:5},(_,i)=>({x:50-i*3,y:50})),traits:{attack:.2,defense:1}};
 const world={width:200,height:200,agents:[a],tick:1,deaths:0};
 updateCombat(world,40,{random:()=>.99});
 assert.equal(a.segments,4);assert.ok(a.selfCannibalisedMass>0);assert.ok(a.energy>0);assert.equal(a.dead,false);assert.equal(world.meatChunks.length,0);
});

test("detached meat is consumed on physical contact",()=>{
 const a={id:8,x:20,y:20,vx:0,vy:0,energy:.2,health:1,mass:1,baseMass:1,radius:3,traits:{attackSpeed:1}};
 const world={width:100,height:100,agents:[a],tick:1,meatChunks:[{x:20,y:20,vx:0,vy:0,mass:.1,radius:2,age:0}]};
 updateCombat(world,1,{random:()=>.99});assert.ok(a.energy>.2);assert.ok(a.acquiredMass>0);assert.ok(world.meatChunks[0].mass<.1);
});

test("plant growth recovers malformed node arrays and clamps an edge-case random index",()=>{
 const genome=createPlantGenome(()=>.5),plant=germinatePlant(0,0,genome,()=>.5);
 plant.energy=1.5;plant.nodes=[undefined,{id:NaN},{id:4,parent:null,x:0,y:0,length:2,angle:0,order:0}];plant.nextNodeId=NaN;
 let calls=0;const edgeRandom=()=>calls++===0?0:1;
 growPlant(plant,{light:.8,moisture:.8,temperature:.55,nutrients:1},1,edgeRandom);
 assert.ok(plant.nodes.length>=1);assert.ok(plant.nodes.every(node=>Number.isFinite(node.id)));
 assert.equal(new Set(plant.nodes.map(node=>node.id)).size,plant.nodes.length);
});

test("botanical guilds span trees, bushes, freshwater/saltwater semi-aquatics, and fungi with matching growth chemistry",()=>{
 assert.equal(PLANT_GUILD_IDS.length,9);
 for(const gid of PLANT_GUILD_IDS){
  const genome=createPlantGenome(()=>.5,null,gid);
  const plant=germinatePlant(100,100,genome,()=>.5);
  assert.equal(plant.guild,gid);
  assert.equal(classifyPlantGuild(plant.traits),gid);
 }
 assert.equal(isAquaticGuild("tide-reed"),true);
 assert.equal(isAquaticGuild("salt-mangrove"),true);
 assert.equal(isFungalGuild("sporecap-fungus"),true);
 assert.equal(isFungalGuild("shelf-mycelium"),true);

 const fresh=germinatePlant(10,10,createPlantGenome(()=>.5,null,"tide-reed"),()=>.5);
 const brine=germinatePlant(10,10,createPlantGenome(()=>.5,null,"salt-mangrove"),()=>.5);
 fresh.energy=.3;brine.energy=.3;
 growPlant(fresh,{light:.7,moisture:.88,temperature:.55,nutrients:.8,salinity:.92,water:true,shoreline:true},4,()=>.5);
 growPlant(brine,{light:.7,moisture:.88,temperature:.55,nutrients:.8,salinity:.92,water:true,shoreline:true},4,()=>.5);
 assert.ok(brine.energy>fresh.energy,"salt-mangrove outperforms freshwater tide-reed in high salinity");

 const shroom=germinatePlant(10,10,createPlantGenome(()=>.5,null,"sporecap-fungus"),()=>.5);
 shroom.energy=.3;shroom.localDetritusBoost=1.2;
 growPlant(shroom,{light:.15,moisture:.82,temperature:.55,nutrients:.85,humus:.9,salinity:.02,water:false},4,()=>.5);
 assert.ok(shroom.energy>.3,"saprotrophic fungi thrive in shaded humus-rich microclimates");
});

test("plant collision bends leaves, sheds flora particles, deflects off tree trunks, and leaves fading footprints",()=>{
 const tree=germinatePlant(100,100,createPlantGenome(()=>.5,null,"star-cypress"),()=>.5);
 tree.nodes.push({id:2,parent:0,x:3,y:0,length:3,angle:0,direction:0,age:200,order:1,food:1});
 const world={width:400,height:400,tick:10,floraParticles:[],footprints:[],agents:[{id:1,x:100,y:102,vx:2.2,vy:0,radius:4,massScale:1.5,dead:false,bodySegments:[{x:100,y:102},{x:94,y:102}]}]};
 const rustled=updatePlantCollisionsAndRustle(world.agents,[tree],new Map(),world,1,{gridNearby:()=>[tree],worldW:400,worldH:400});
 assert.ok(rustled>=1);
 assert.ok(Math.hypot(tree.rustleX||0,tree.rustleY||0)>0||Math.hypot(tree.rustleVx||0,tree.rustleVy||0)>0);
 assert.ok(world.floraParticles.length>0);
 assert.ok(Math.hypot(world.agents[0].x-100,world.agents[0].y-100)>2,"trunk collision gently pushes head outside solid trunk core");

 const env=createEnvironment(400,400,14);
 let activePrints=0;
 for(let step=0;step<5;step++)activePrints=updateCentipedeFootprints(world,env,1);
 assert.ok(activePrints>0&&world.footprints.length>0);
 const initialLife=world.footprints[0].life;
 world.agents[0].vx=0;world.agents[0].vy=0;
 updateCentipedeFootprints(world,env,12);
 assert.ok(world.footprints[0].life<initialLife);
});

test("multi-stage carcass decomposition progresses through fungal-decay and humus nutrient release",()=>{
 const corpse={id:44,x:60,y:60,vx:0,vy:0,dead:true,deathTick:0,energy:0,health:0,mass:.9,initialMass:.9,radius:4,kind:"centipede",segments:1,traits:{defense:1}};
 const world={width:200,height:200,agents:[corpse],tick:1600,combatEvents:[],humusPatches:[]};
 const stages=[];
 let nutrientsReleased=0;
 updateCombat(world,400,{
  random:()=>.99,
  environmentAt:()=>({moisture:.9,temperature:.75}),
  getDecomposerBoost:()=>1.2,
  onNutrientRelease:(_x,_y,amt)=>{nutrientsReleased+=amt},
  onDecomposeStage:(_c,stage)=>stages.push(stage)
 });
 assert.ok(corpse.rot>0&&nutrientsReleased>0);
 assert.ok(stages.includes("autolysis")||stages.includes("fungal-decay"));
 addHumusPatch(world,60,60,{radius:24,richness:1,maxLife:100});
 let slowAmt=0;
 updateHumusPatches(world,25,(_x,_y,amt)=>{slowAmt+=amt});
 assert.ok(slowAmt>0);
});

test("stepWorld preserves ascensionTier in energyCost so elders move actively without instant starvation",()=>{
 const world=createWorld(1024,768,1,7);
 const a=world.agents[0];
 a.kind="centipede";a.segments=42;a.age=6000;a.energy=1.85;a.vx=.85;a.vy=0;
 a.traits=Object.freeze({...a.traits,speed:1.3,metabolism:.9});
 applyCentipedeAscension(a,world);
 a.massScale=centipedeLengthScale(a)*1.65;
 a.mass=1.5*a.massScale**3;
 const startX=a.x;
 for(let t=0;t<25;t++){
  stepWorld(world,1,{maxSpeed:10,reproduction:false,energyCost:(view,dt)=>calculateEnergyCost(view,dt,world.tick)});
 }
 assert.ok(world.agents[0].energy>1.4,"elder retains energy across 25 ticks");
 assert.ok(Math.abs(world.agents[0].x-startX)>5,"elder actively moves from start position");
});

test("meat chunks empty three timed stages (fresh -> spoiled green -> brown -> disintegrate)",()=>{
 const chunk={id:91,x:80,y:80,vx:0,vy:0,mass:.08,initialMass:.08,radius:3,age:0};
 const world={width:200,height:200,agents:[],tick:1,meatChunks:[chunk]};
 let nutrients=0,disintegrated=0;
 const opts={
  random:()=>.99,
  environmentAt:()=>({moisture:.5,temperature:.5}),
  onNutrientRelease:(_x,_y,amt)=>{nutrients+=amt},
  onChunkDisintegrate:()=>{disintegrated++}
 };
 updateCombat(world,1,opts);
 assert.equal(chunk.stage,"fresh");
 assert.ok(chunk.phaseRemaining<chunk.phaseDuration);

 // Advance until fresh timer empties -> spoiled (green meat)
 for(let t=0;t<400&&chunk.stage==="fresh";t++)updateCombat(world,1,opts);
 assert.equal(chunk.stage,"spoiled");
 assert.ok(chunk.phaseRemaining>0&&chunk.phaseRemaining<=chunk.phaseDuration);

 // Advance until spoiled timer empties -> brown meat
 for(let t=0;t<400&&chunk.stage==="spoiled";t++)updateCombat(world,1,opts);
 assert.equal(chunk.stage,"brown");
 assert.ok(chunk.phaseRemaining>0&&chunk.phaseRemaining<=chunk.phaseDuration);

 // Advance until brown timer empties -> disintegrates and disappears
 for(let t=0;t<400&&world.meatChunks.length>0;t++)updateCombat(world,1,opts);
 assert.equal(world.meatChunks.length,0);
 assert.equal(disintegrated,1);
 assert.ok(nutrients>0);
});

test("7-stage centipede life cycle scales vitality/armor and wave propagation travels sequentially through links",()=>{
 assert.equal(classifyCentipedeStage({id:1,isEgg:true}),"egg");
 assert.equal(classifyCentipedeStage({id:1,age:10,segments:1,lifeStage:"infant"}),"infant");
 assert.equal(classifyCentipedeStage({id:1,age:300,segments:5}),"juvenile");
 assert.equal(classifyCentipedeStage({id:1,age:950,segments:14}),"mature");
 assert.equal(classifyCentipedeStage({id:1,age:2700,segments:24}),"venerable");
 assert.equal(classifyCentipedeStage({id:1,age:4500,segments:32}),"elder");
 assert.equal(classifyCentipedeStage({id:1,age:12000,segments:50}),"ancient");

 const tiny={id:2,kind:"centipede",segments:2,age:10,lifeStage:"infant",traits:{defense:1},morphology:{branch:1}};
 const elder={id:2,kind:"centipede",segments:34,age:4500,lifeStage:"elder",ascensionTier:2,traits:{defense:1.4},morphology:{branch:0}};
 applyCentipedeAscension(tiny);applyCentipedeAscension(elder);
 assert.ok(centipedeMaxHealth(elder)>centipedeMaxHealth(tiny)*3,"elders have substantially buffed health");
 assert.ok(centipedeArmorFactor(elder)>centipedeArmorFactor(tiny)*1.6,"carapace elder armor exceeds juvenile");
 ensureSegmentHealth(elder);
 assert.equal(elder.segmentHealth.length,34);

 // Trigger a wave on head of a 12-segment body: tail should not teleport ahead of the propagating wave crest
 const mover={id:9,kind:"centipede",x:100,y:100,vx:1,vy:0,radius:3,massScale:1,segments:12,
  segmentTrail:Array.from({length:24},(_,i)=>({x:100-i*2,y:100})),traits:{}};
 triggerCentipedeWave(mover,0,0,1,3,{radius:3,force:true,noDrift:true});
 updateCentipedeBodies([mover],{dt:1,width:400,height:400,tick:1});
 const midY=mover.bodySegments[2].y,tailY=mover.bodySegments[11].y;
 assert.ok(Math.abs(midY-100)>Math.abs(tailY-100),"wave front displaces near-origin segments before reaching distant tail");
});

test("eating meat chunks activates carnivory gene and persists into chromosome",()=>{
 const herb={id:12,x:30,y:30,vx:0,vy:0,energy:.5,health:1,mass:1,baseMass:1,radius:4,kind:"centipede",
  traits:Object.freeze({...createTraits(()=>.5),carnivory:0,aggression:.2}),
  genome:encodeChromosome([{type:"trait",locus:0,name:"carnivory",value:0},{type:"trait",locus:1,name:"aggression",value:.2}])};
 const world={width:200,height:200,tick:5,agents:[herb],meatChunks:[{id:1,x:30,y:30,vx:0,vy:0,mass:.08,radius:3,stage:"fresh",phaseDuration:360,phaseRemaining:360}]};
 updateCombat(world,1,{random:()=>.05});
 assert.ok(herb.traits.carnivory>=.28,"carnivory activated on eating meat");
 assert.equal(Object.isFrozen(herb.traits),true);
 const decoded=decodeChromosome(herb.genome);
 assert.ok(decoded.find(g=>g.name==="carnivory").value>=.28);
 assert.ok(world.carnivoryActivations>=1);
});

test("mandible-lock neck wrestling inflicts neck bites and wrench waves",()=>{
 const a={id:1,x:50,y:50,vx:1,vy:0,energy:1,health:1,mass:2,baseMass:2,radius:4,kind:"centipede",segments:8,
  bodySegments:Array.from({length:8},(_,i)=>({x:50-i*2,y:50})),
  traits:{attack:1.4,damage:1.2,defense:1,aggression:.9,attackSpeed:1,carnivory:.8},senses:[{visible:true,targetId:2}]};
 const b={id:2,x:54,y:50,vx:-1,vy:0,energy:1,health:1,mass:2,baseMass:2,radius:4,kind:"centipede",segments:8,
  bodySegments:Array.from({length:8},(_,i)=>({x:54+i*2,y:50})),
  traits:{attack:1.1,damage:1.0,defense:1,aggression:.9,attackSpeed:1,carnivory:.8},senses:[{visible:true,targetId:1}]};
 const world={width:200,height:200,agents:[a,b],tick:1,deaths:0};
 updateCombat(world,1,{random:()=>.15});
 assert.equal(a.jawLatch?.mode,"wrestle");
 assert.equal(b.jawLatch?.mode,"wrestle");
 for(let t=2;t<=12;t++){
  world.tick=t;
  updateCombat(world,1,{random:()=>.15});
 }
 assert.ok(world.combatEvents.some(e=>e.wrestleNeckBite),"mandible wrestle executes neck bite bursts");
 assert.ok(a.segmentHealth[1]<1||b.segmentHealth[1]<1,"neck segment sustains structural damage during wrestle");
});

test("larger centipede surrounding a smaller centipede constricts, immobilizes, and crushes it",()=>{
 const small={id:10,x:100,y:100,vx:1.8,vy:0,energy:1,health:1,mass:.8,baseMass:.8,radius:2.5,kind:"centipede",segments:4,
  bodySegments:[{x:100,y:100},{x:97,y:100},{x:94,y:100},{x:91,y:100}],
  traits:{attack:.2,defense:.6}};
 // 12-segment larger predator coiled in a tight circle around (100, 100) covering all 8 angular sectors
 const coilSegs=Array.from({length:12},(_,i)=>({x:100+Math.cos((i/12)*Math.PI*2)*14,y:100+Math.sin((i/12)*Math.PI*2)*14}));
 const big={id:11,x:coilSegs[0].x,y:coilSegs[0].y,vx:0,vy:0,energy:1.5,health:1,mass:4.5,baseMass:4.5,radius:4,kind:"centipede",segments:12,
  bodySegments:coilSegs,traits:{attack:1.4,damage:1.2,defense:1.2,carnivory:.9,aggression:.9}};
 const world={width:300,height:300,agents:[small,big],tick:1,deaths:0};
 updateCombat(world,1,{random:()=>.99});
 assert.equal(small.constrictedBy,big.id);
 assert.ok(small.constrictSectors>=4);
 assert.ok(Math.hypot(small.vx,small.vy)<1.5,"constriction pins prey velocity");
 const hpAfterFirst=small.hp;
 for(let t=2;t<=45&&!small.dead;t++){
  world.tick=t;
  updateCombat(world,1,{random:()=>.99});
 }
 assert.ok(small.hp<hpAfterFirst||small.dead,"sustained constriction crushes and kills smaller centipede");
});

test("nests support incubation, hostile guardian patrol, egg predation, and infant dorsal riding until juvenile",()=>{
 const mother={id:1,x:150,y:150,vx:0,vy:0,energy:1.8,health:1,mass:2.5,baseMass:2.5,radius:4,kind:"centipede",segments:14,
  bodySegments:Array.from({length:14},(_,i)=>({x:150-i*2,y:150})),traits:{hue:160,gestation:1,attack:1,defense:1,speed:1}};
 const father={id:2,x:172,y:150,vx:0,vy:1,energy:1.8,health:1,mass:2.4,baseMass:2.4,radius:4,kind:"centipede",segments:14,
  bodySegments:Array.from({length:14},(_,i)=>({x:172,y:150-i*2})),traits:{hue:170,attack:1.2,defense:1,speed:1}};
 const intruder={id:3,x:195,y:155,vx:-1,vy:0,energy:1,health:1,mass:1.5,baseMass:1.5,radius:3.5,kind:"centipede",segments:8,traits:{attack:.8}};
 const world={width:400,height:400,tick:10,nextId:10,agents:[mother,father,intruder],nests:[],eggs:[],births:0};

 const nest=createNestWithEggs(world,mother,father,{x:150,y:150},[
  {traits:{size:1,hue:162},inherited:{}},{traits:{size:1,hue:164},inherited:{}}
 ],()=>.5);
 assert.equal(world.nests.length,1);assert.equal(world.eggs.length,2);
 assert.equal(mother.nestRole,"incubator");assert.equal(father.nestRole,"guardian");

 const incSteer=steerNestParents(mother,world,.12,10);
 assert.equal(incSteer.activity,"incubating");
 const grdSteer=steerNestParents(father,world,.12,10);
 assert.equal(grdSteer.activity,"patrolling");
 assert.ok(getCombatIntent(father,intruder,10),"guardian emits hostile defense intent against intruder near nest");

 // Parents never forage their own eggs; intruder can eat eggs if reaching them
 world.eggs[0].x=mother.x;world.eggs[0].y=mother.y;
 const mEnergy=mother.energy;
 forageEggs(world,2);
 assert.equal(mother.energy,mEnergy,"parent does not eat own eggs");
 const prevTotalEggMass=world.eggs.reduce((s,e)=>s+e.mass,0);
 intruder.x=world.eggs[0].x;intruder.y=world.eggs[0].y;
 assert.ok(forageEggs(world,2)>=1&&world.eggs.reduce((s,e)=>s+e.mass,0)<prevTotalEggMass,"unrelated centipede can eat eggs");

 // Force remaining egg near hatch -> spawns infant riding parent, dismounts upon reaching juvenile
 const hatchEgg=world.eggs[world.eggs.length-1];
 hatchEgg.incubationProgress=.999;
 const res=updateNestsAndEggs(world,null,4,{random:()=>.5});
 assert.equal(res.hatched,1);
 const infant=world.agents.find(a=>a.id>=10);
 assert.equal(infant.lifeStage,"infant");
 assert.equal(infant.ridingParentId,mother.id);

 const rideIdx=Math.max(1,Math.min(mother.bodySegments.length-1,Math.round((infant.rideSegRatio||.35)*(mother.bodySegments.length-1))));
 mother.bodySegments[rideIdx]={x:188,y:172,angle:.4};
 updateInfantRiders(world,1);
 assert.ok(Math.hypot(infant.x-mother.bodySegments[rideIdx].x,infant.y-mother.bodySegments[rideIdx].y)<6,"infant rides along carrier segment");

 // Grow infant to juvenile -> dismounts automatically
 infant.segments=4;
 applyCentipedeAscension(infant,world);
 assert.equal(infant.lifeStage,"juvenile");
 updateInfantRiders(world,1);
 assert.equal(infant.ridingParentId,null);
});

test("physics interactions keep bodies inside cages, apply aquatic currents/boosts, roll fruit pods, and shear parasites",()=>{
 const cage=[[50,50],[250,50],[250,250],[50,250]];
 const walker={id:1,x:249,y:150,vx:2,vy:0,radius:4,massScale:1,mass:5,segments:4,
  bodySegments:[{x:249,y:150},{x:254,y:150},{x:256,y:150},{x:258,y:150}],traits:{perception:1}};
 const world={width:400,height:400,tick:5,agents:[walker],fallenFruits:[],meatChunks:[{x:120,y:120,vx:0,vy:0,mass:.05,radius:2}],
  attachments:[{hostId:1,energy:.3}],splashDroplets:[],tremors:[]};
 const wallHits=resolveAllBodyWallCollisions([walker],cage,400,400,1,5,world);
 assert.ok(wallHits>=1);
 assert.ok(walker.bodySegments.every(p=>p.x>=50&&p.x<=250&&p.y>=50&&p.y<=250),"all body segments stay within cage bounds");

 assert.equal(shearParasitesOnObstacles(world,[],1),1,"scraping cage wall sheds attached parasite");
 updatePreCollisionFeelers([walker],[],null,null,cage,400,400);
 assert.ok(Number.isFinite(walker.feelerTurn));

 const env=createEnvironment(400,400,11);
 const waterCell=env.fields.find(f=>f.water);
 const wx=(env.fields.indexOf(waterCell)%env.cols+.5)*(env.width/env.cols);
 const wy=(Math.floor(env.fields.indexOf(waterCell)/env.cols)+.5)*(env.height/env.rows);
 const swimmer={id:2,x:wx,y:wy,vx:1,vy:0,radius:3,massScale:1,mass:1,morphology:{branch:1},bodySegments:[{x:wx,y:wy}]};
 const landwalker={id:3,x:wx,y:wy,vx:1,vy:0,radius:3,massScale:1,mass:1,morphology:{branch:0},bodySegments:[{x:wx,y:wy}]};
 updateFluidAndTerrainPhysics([swimmer,landwalker],env,world,1,{sampleFlow:()=>({vx:.2,vy:0})});
 assert.ok(swimmer.vx>landwalker.vx,"paddle-fin morphology outperforms non-aquatic in water");
 assert.ok(world.splashDroplets.length>0,"water entry spawns splash droplets");

 const plant={id:10,x:100,y:100,traits:{pigment:45},nodes:[{id:0,x:0,y:0,fruit:{food:.4,energy:4}}]};
 const pod=dropFruitPod(world,plant,plant.nodes[0],1,0,1);
 assert.ok(pod&&world.fallenFruits.length===1);
 walker.x=pod.x;walker.y=pod.y;walker.energy=.5;
 assert.ok(updateFallenFruits(world,env,[],cage,1)>=1);

 spawnTremor(world,100,120,1.5,80,10);
 updateTremors(world,world.agents,[],1);
 assert.ok(world.meatChunks[0].vx>0,"seismic tremor nudges nearby meat chunks");
});
