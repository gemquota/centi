import{createWorld,stepWorld,randomWorld}from"./core/simulation.js";
import{createFusionScenarioSuite,createFigureCageScenarios,createColossalDemoScenario,pointInPolygon,createScenarioStore,exportScenario,importScenario,createRuntimeSave,createRuntimeSaveStore,exportRuntimeSave,importRuntimeSave,ensureRuntimeWorldShape}from"./core/scenarios.js";
import{inheritTraits,expressChromosome,createTraits,phenotype,describeGenome}from"./organisms/genetics.js";
import{summarize}from"./labs/observatory.js";
import{analyzePopulation,analyzeLineage,compareSnapshots}from"./labs/analysis.js";
import{createKinshipIndex,summarizeKinship}from"./organisms/kinship.js";
import{createEvolutionAdapter}from"./organisms/evolution.js";
import{speciesSharedFitness,evaluateSelection}from"./organisms/selection.js";
import{createNetworkGenome,evaluateNetwork,createInnovationLedger}from"./organisms/neural.js";
import{assignSpecies,organismCompatibilityDistance,summarizeSpecies}from"./organisms/speciation.js";
import{encodeChromosome}from"./organisms/genome.js";
import{createVisionField,castVision,neuralSenseVector}from"./organisms/senses.js";
import{updateCombat,combatSummary}from"./organisms/predation.js";
import{calculateEnergyCost,energySummary}from"./organisms/energy.js";
import{createPlantGenome,germinatePlant,growPlant,inheritPlantGenome,classifyPlantStage,advancePlantPhenology,plantPhenology,PLANT_GUILDS,PLANT_GUILD_IDS,classifyPlantGuild,applyPlantDefenseOnBite,isFungalGuild,isAquaticGuild}from"./organisms/plant_genetics.js";
import{createEnvironment,sampleEnvironment,advanceEnvironment,environmentSummary,dawnClock,setEnvironmentWind,setEnvironmentSeason,spawnRainstorm,depositSoilNutrients,consumeSoilNutrients,updateCanopyShade,sampleFlow}from"./organisms/environment.js";
import{applyThermalStress,localHuddleTarget}from"./organisms/thermal.js";
import{PARAMETER_GROUPS,resolveSettings}from"./organisms/parameters.js";
import{createHistory,recordHistory,averageHistory,historySeries}from"./labs/history.js";
import{updateReproduction}from"./organisms/reproduction.js";import{updateParallelFusion,updateSharedTrunkFusion,updateHierarchicalFusion,updateSerialFusion,updateModularFusion,updateSharedTrunkGeometry,drawParallelFusionLinks}from"./organisms/fusion.js";
import{resolvePlantContests}from"./organisms/plant_competition.js";
import{CENTIPEDE_SPRITES,CENTIPEDE_LIFE_STAGES,CENTIPEDE_STAGE_ORDER,MORPHOLOGY_BRANCHES,centipedeSpriteIndex,classifyCentipedeStage,stageSegmentThresholds,centipedeLengthScale,applyCentipedeAscension,centipedeMaxHealth,ensureSegmentHealth,createCentipedeMorphology,inheritCentipedeMorphology,sampleCentipedeTrail,updateCentipedeBodies}from"./organisms/centipedes.js";
import{getPlantCollisionRadii,updatePlantCollisionsAndRustle,updateCentipedeFootprints,addHumusPatch,updateHumusPatches,spawnFloraParticle}from"./organisms/flora_physics.js";
import{createNestWithEggs,steerNestParents,updateNestsAndEggs,forageEggs,findNearestEdibleEgg,updateInfantRiders}from"./organisms/nests.js";
import{attachOrganisms,detachOrganism,updateAttachmentRelationships,attachmentSummary}from"./organisms/attachments.js";
import{resolveAllBodyWallCollisions,updateFluidAndTerrainPhysics,dropFruitPod,updateFallenFruits,updateMeatChunkAndCarcassCollisions,updateTremors,updateStormBodyAndFloraForces,updatePreCollisionFeelers,shearParasitesOnObstacles}from"./organisms/physics_interactions.js";
const canvas=document.querySelector("#world"),ctx=canvas.getContext("2d"),stats=document.querySelector("#stats"),panel=document.querySelector("#panel");
const PLANT_SCALE=7.2;
let w=innerWidth,h=innerHeight,worldW=innerWidth*16,worldH=innerHeight*16,dpr=1,world,habitat,history,running=true,last=0,tab="FIELD",showPlants=true,showHabitat=false,showVectors=false,showTrails=false,showVision=false;
let scenarioSuite=createFusionScenarioSuite(7301),figureCages=createFigureCageScenarios(7311),colossalDemoScenario=createColossalDemoScenario(7309),scenarioStore=null,scenarioLibrary=[],runtimeSaveStore=null,runtimeSaveLibrary=[],activeScenario=structuredClone(figureCages[0]);
const SETTINGS_KEY="boids-v2-settings-v4",LEGACY_SETTINGS_KEY="boids-v2-settings-v3";function loadSettings(){try{const current=localStorage.getItem(SETTINGS_KEY);if(current)return resolveSettings(JSON.parse(current));const legacy=JSON.parse(localStorage.getItem(LEGACY_SETTINGS_KEY)||"{}");if(legacy.worldScale!=null)legacy.worldScale=Math.max(4,legacy.worldScale/2);const migrated=resolveSettings(legacy);localStorage.setItem(SETTINGS_KEY,JSON.stringify(migrated));return migrated}catch{return resolveSettings()}}let camera={x:0,y:0,zoom:1},settings=loadSettings();function persistSettings(){try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings))}catch{}}
let fps=0,fpsFrames=0,fpsStamp=0;let pointers=new Map(),gesture=null,selected=null,selectedPlantId=null,overlayMode=settings.overlayMode||"none",habitatOverlayMode="none",seasonLock=null,evolution=null,speciesState={species:[],nextSpeciesId:1,extinctions:[]},epochBaseline=null,waterTargets=[],waterGrid=null,habitatOverlayCanvas=null,habitatOverlayTick=-Infinity,terrainCanvas=null,worldBackdropCanvas=null,clockDialCanvas=null,clockDialDpr=0;
const PERF_WINDOW=120,PERF_PHASES=[["vision","Vision","#7de7ff"],["repro","Repro","#c99bff"],["step","Step / Neural","#00f5c4"],["fusion","Fusion","#72f1b8"],["combat","Combat / Needs","#ff8e72"],["bodies","Bodies","#ffd166"],["plants","Plants / Eco","#98e38a"],["draw","Render","#58b7ff"]];
const perf={index:0,count:0,lastUiStamp:0,backdropHits:0,backdropRebuilds:0,spriteCacheCount:0,sweepResults:null,
 frame:new Float32Array(PERF_WINDOW),sim:new Float32Array(PERF_WINDOW),vision:new Float32Array(PERF_WINDOW),repro:new Float32Array(PERF_WINDOW),step:new Float32Array(PERF_WINDOW),fusion:new Float32Array(PERF_WINDOW),combat:new Float32Array(PERF_WINDOW),bodies:new Float32Array(PERF_WINDOW),plants:new Float32Array(PERF_WINDOW),draw:new Float32Array(PERF_WINDOW),
 scratchSort:new Float32Array(PERF_WINDOW)};
function perfMean(buf){const n=perf.count;if(!n)return 0;let sum=0;for(let i=0;i<n;i++)sum+=buf[i];return sum/n}
function perfP95(buf){const n=perf.count;if(!n)return 0;const s=perf.scratchSort;for(let i=0;i<n;i++)s[i]=buf[i];s.subarray(0,n).sort();return s[Math.min(n-1,Math.floor(n*0.95))]}
const $=s=>document.querySelector(s);const innerSpriteIndices=[11,12,13,18,24,25,26],segmentAtlas=new Image();let segmentAtlasReady=false;const atlasTileCanvases=new Array(49).fill(null);segmentAtlas.onload=()=>{segmentAtlasReady=true;for(let idx=0;idx<37;idx++){const c=document.createElement("canvas");c.width=128;c.height=128;const g=c.getContext("2d");g.translate(64,64);g.rotate(Math.PI/2);g.drawImage(segmentAtlas,(idx%7)*128,Math.floor(idx/7)*128,128,128,-64,-64,128,128);atlasTileCanvases[idx]=c}};segmentAtlas.src="./art/centipede-segments.webp";const segmentImages=new Map(),segmentSpriteCanvases=new Map();
function normalizeCentipedeSprite(image){
 const S=128,out=document.createElement("canvas");out.width=S;out.height=S;const og=out.getContext("2d");
 og.translate(S/2,S/2);og.rotate(Math.PI/2);
 og.drawImage(image,-S/2,-S/2,S,S);
 return out;
}
function getCentipedeSprite(index){
 const sprite=CENTIPEDE_SPRITES[index];if(!sprite)return null;
 const cached=segmentSpriteCanvases.get(index);if(cached)return cached;
 let image=segmentImages.get(index);
 if(!image){image=new Image();image.src=sprite.src;segmentImages.set(index,image)}
 if(image.complete&&image.naturalWidth){const c=normalizeCentipedeSprite(image);segmentSpriteCanvases.set(index,c);perf.spriteCacheCount=segmentSpriteCanvases.size;return c}
 return null;
}
function seedCentipedeSprite(a){const t=a.traits||{},i=(Math.floor((t.hue||0)/360*7)+Math.floor((t.size||1)*3)+Math.floor((t.defense||1)*2))%7;a.spriteSeed=innerSpriteIndices[i];a.morphology=createCentipedeMorphology(t,()=>randomWorld(world))}
function fit(updateWorldSize=false){
 const nw=Math.max(320,innerWidth||document.documentElement?.clientWidth||1280),nh=Math.max(240,innerHeight||document.documentElement?.clientHeight||800);
 dpr=Math.min(devicePixelRatio||1,2);canvas.width=nw*dpr;canvas.height=nh*dpr;canvas.style.width=nw+"px";canvas.style.height=nh+"px";ctx.setTransform(dpr,0,0,dpr,0,0);w=nw;h=nh;
 if(activeScenario){worldW=activeScenario.world.width;worldH=activeScenario.world.height;worldBackdropCanvas=null}
 else if(!world||updateWorldSize){worldW=nw*settings.worldScale;worldH=nh*settings.worldScale;worldBackdropCanvas=null}
 if(!camera.zoom||!Number.isFinite(camera.zoom)||!world){camera.zoom=Math.min(w/worldW,h/worldH);camera.x=worldW/2;camera.y=worldH/2}
 clampCamera();
}
function computeMassScale(a){
 const base=centipedeLengthScale(a)*1.65;
 const acquired=Math.cbrt(Math.max(0,a.acquiredMass||0)/Math.max(.01,a.baseMass||1))*.15;
 return Math.max(.75,base*(1+acquired));
}
function syncCentipedeStats(agent,targetWorld,{resetHp=false}={}){
 if(!agent)return;
 if(agent.traits&&!Object.isFrozen(agent.traits))Object.freeze(agent.traits);
 if(agent.phenotypeTraitsRef!==agent.traits||!agent.phenotype){
  const ph=phenotype(agent.traits);
  agent.phenotype=ph;agent.phenotypeTraitsRef=agent.traits;
  agent.radius=ph.radius;agent.baseMass=ph.mass;
 }
 if(!agent.dead)applyCentipedeAscension(agent,targetWorld);
 ensureSegmentHealth(agent);
 agent.maxHp=centipedeMaxHealth(agent);
 if(resetHp||!Number.isFinite(agent.hp))agent.hp=Math.max(0,Math.min(agent.maxHp,(agent.health??1)*agent.maxHp));
 agent.massScale=computeMassScale(agent);
 agent.mass=agent.baseMass*agent.massScale**3;
}
function initWorldRuntimeState(targetWorld){
 targetWorld.seedsDispersed=0;targetWorld.thornHits=0;targetWorld.toxinExposures=0;
 targetWorld.venerableAscensions=0;targetWorld.elderAscensions=0;targetWorld.ancientAscensions=0;
 targetWorld.footprints=[];targetWorld.floraParticles=[];targetWorld.humusPatches=[];
 targetWorld.nests=[];targetWorld.eggs=[];targetWorld.fallenFruits=[];targetWorld.tremors=[];targetWorld.splashDroplets=[];
 targetWorld.attachments=[];targetWorld.attachmentEvents=[];
 targetWorld.eggsHatched=0;targetWorld.eggsEaten=0;targetWorld.carnivoryActivations=0;
}
function initHabitatFloraState(targetHabitat){
 targetHabitat.plants=[];targetHabitat.spores=[];targetHabitat.sporesReleased=0;targetHabitat.sporesGerminated=0;targetHabitat.asexualBuds=0;targetHabitat.plantDeaths=0;
}
function rebuildWaterIndex(){
 waterTargets=habitat.fields.map((field,index)=>field.water?{id:-100000-index,x:((index%habitat.cols)+.5)*worldW/habitat.cols,y:(Math.floor(index/habitat.cols)+.5)*worldH/habitat.rows,vx:0,vy:0,radius:7,kind:"water"}:null).filter(Boolean);
 waterGrid=buildSpatialGrid(waterTargets,96);
}
function captureAnalysisBaseline(){
 epochBaseline={tick:world.tick,births:world.births,deaths:world.deaths,agents:world.agents.filter(a=>!a.dead).map(a=>({id:a.id,traits:{...a.traits}}))};
}
function buildRuntimeSaveObject(){
 return createRuntimeSave({world,habitat,history,settings,camera,speciesState,evolution:evolution?.snapshot?.()??null,selected,running,activeScenario},{name:(activeScenario?.name||"World")+" · tick "+Math.floor(world.tick)});
}
function downloadJson(filename,payload){
 const text=typeof payload==="string"?payload:JSON.stringify(payload);
 const blob=new Blob([text],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);
}
const FLORA_TRAIT_KEYS=["toxicity","thorns","fruitRichness","canopyHeight","bioluminescence","salinityTolerance","saprotrophy","growth","branching","rooting","shadeTolerance","droughtTolerance","sporeRate","dispersal","waterAffinity","lightAffinity","pigment","leafSize","longevity"];
function summarizeFloraStats(plants){
 const guildCounts={};for(const gid of PLANT_GUILD_IDS)guildCounts[gid]=0;
 const stages={seedling:0,juvenile:0,mature:0,senescent:0},traitSums={};
 for(const k of FLORA_TRAIT_KEYS)traitSums[k]=0;
 const genes=new Set();let fungalCount=0,regulatorCount=0;
 for(let i=0;i<plants.length;i++){
  const p=plants[i],g=p.guild||classifyPlantGuild(p.traits);
  guildCounts[g]=(guildCounts[g]||0)+1;
  if(isFungalGuild(g))fungalCount++;
  const st=p.stage||classifyPlantStage(p);if(st in stages)stages[st]++;
  if(p.genome?.chromosome!=null)genes.add(p.genome.chromosome);
  regulatorCount+=p.genome?.regulators?.length||0;
  for(const k of FLORA_TRAIT_KEYS)traitSums[k]+=p.traits?.[k]||0;
 }
 const n=Math.max(1,plants.length),traitMeans={};
 for(const k of FLORA_TRAIT_KEYS)traitMeans[k]=plants.length?traitSums[k]/n:0;
 return{guildCounts,fungalCount,chromosomeCount:genes.size,regulatorCount,stages,traitMeans};
}
function initUnfurledTrail(a){
 const heading=Math.atan2(a.vy||0,a.vx||1),p=a.phenotype||phenotype(a.traits),r=Math.max(1.5,(p?.radius||a.radius||2)*(a.massScale||1)),spacing=Math.max(1.6,r*.56),pts=Math.max(12,(a.segments||1)+6),cosH=Math.cos(heading),sinH=Math.sin(heading),px=-sinH,py=cosH,waveAmp=r*.32;
 a.segmentTrail=Array.from({length:pts},(_,i)=>{const back=i*spacing,sway=i?Math.sin(i*.28)*waveAmp:0;return{x:Math.max(0,Math.min(worldW,a.x-cosH*back+px*sway)),y:Math.max(0,Math.min(worldH,a.y-sinH*back+py*sway))}});
}
function placeCentipedesWithoutOverlap(agents,{polygon=null,checkWater=true,preserveClusters=false}={}){
 if(!Array.isArray(agents)||!agents.length)return;
 if(preserveClusters){for(const a of agents)initUnfurledTrail(a);return}
 const cell=56,invCell=1/cell,grid=new Map();
 const keyOf=(gx,gy)=>(gx+16384)*32768+(gy+16384);
 const addCircle=(x,y,r)=>{const gx=Math.floor(x*invCell),gy=Math.floor(y*invCell),k=keyOf(gx,gy);let b=grid.get(k);if(!b){b=[];grid.set(k,b)}b.push({x,y,r})};
 const overlapScore=(x,y,r)=>{
  let score=0;const reach=Math.ceil((r+36)*invCell),gx0=Math.floor(x*invCell),gy0=Math.floor(y*invCell);
  for(let gy=gy0-reach;gy<=gy0+reach;gy++){
   for(let gx=gx0-reach;gx<=gx0+reach;gx++){
    const b=grid.get(keyOf(gx,gy));if(!b)continue;
    for(let i=0;i<b.length;i++){const o=b[i],minD=r+o.r,dx=x-o.x,dy=y-o.y,d2=dx*dx+dy*dy;if(d2<minD*minD){score+=(minD-Math.sqrt(d2))*100}}
   }
  }
  return score;
 };
 const isInside=(x,y,margin)=>{
  if(x<margin||x>worldW-margin||y<margin||y>worldH-margin)return false;
  if(polygon&&polygon.length>=3)return pointInPolygon(x,y,polygon,margin);
  if(checkWater&&habitat)return !sampleEnvironment(habitat,x,y).water;
  return true;
 };
 const shapes=[
  {mode:"s",rate:.04},{mode:"s",rate:-.04},{mode:"c",rate:.09},{mode:"c",rate:-.09},
  {mode:"c",rate:.16},{mode:"c",rate:-.16},{mode:"s",rate:.14},{mode:"s",rate:-.14},
  {mode:"c",rate:.24},{mode:"c",rate:-.24},{mode:"spiral",rate:.26},{mode:"spiral",rate:-.26}
 ];
 const order=[...agents].sort((u,v)=>{
  if(!!u.fusionPreviewCohort!==!!v.fusionPreviewCohort)return u.fusionPreviewCohort?-1:1;
  const su=((u.radius||2)*(u.massScale||1))*(u.segments||1),sv=((v.radius||2)*(v.massScale||1))*(v.segments||1);
  return sv-su;
 });
 for(const a of order){
  const p=a.phenotype||phenotype(a.traits),r=Math.max(1.5,(p?.radius||a.radius||2)*(a.massScale||1)),spacing=Math.max(1.6,r*.56),count=Math.max(1,Math.min(80,a.segments||1)),ptsLen=Math.max(12,count+6),segR=Math.max(2,r*.45);
  if(a.fusionPreviewCohort){
   initUnfurledTrail(a);
   addCircle(a.x,a.y,r);
   for(let i=1;i<count;i+=2){const pt=a.segmentTrail[Math.min(a.segmentTrail.length-1,i)];if(pt)addCircle(pt.x,pt.y,segR)}
   continue;
  }
  const headMargin=r*1.2+4;
  if(!isInside(a.x,a.y,headMargin)||overlapScore(a.x,a.y,r+3)>0){
   let bestX=a.x,bestY=a.y,bestPen=Infinity;
   const maxRing=Math.min(worldW,worldH)*.42;
   for(let ring=1;ring<=14&&bestPen>0;ring++){
    const rad=r*2.2+ring*(maxRing/14);
    for(let k=0;k<12;k++){
     const ang=(k/12)*Math.PI*2+ring*.52,cx=a.x+Math.cos(ang)*rad,cy=a.y+Math.sin(ang)*rad;
     if(!isInside(cx,cy,headMargin))continue;
     const pen=overlapScore(cx,cy,r+4);
     if(pen<bestPen){bestPen=pen;bestX=cx;bestY=cy;if(pen===0)break}
    }
   }
   a.x=Math.max(headMargin,Math.min(worldW-headMargin,bestX));
   a.y=Math.max(headMargin,Math.min(worldH-headMargin,bestY));
  }
  const baseHeading=Math.atan2(a.vy||0,a.vx||1);
  let bestTrail=null,bestHead=baseHeading,bestScore=Infinity;
  for(let hIdx=0;hIdx<8&&bestScore>0;hIdx++){
   const head=baseHeading+hIdx*(Math.PI/4);
   for(let sIdx=0;sIdx<shapes.length&&bestScore>0;sIdx++){
    const sh=shapes[sIdx],trail=[{x:a.x,y:a.y}];
    let ang=head+Math.PI,px=a.x,py=a.y,pen=0;
    for(let i=1;i<ptsLen;i++){
     let delta=0;
     if(sh.mode==="s")delta=sh.rate*Math.cos(i*.22);
     else if(sh.mode==="spiral")delta=sh.rate*(0.75+0.45*(i/ptsLen));
     else delta=sh.rate*(1-0.25*(i/ptsLen));
     ang+=delta;
     px+=Math.cos(ang)*spacing;py+=Math.sin(ang)*spacing;
     trail.push({x:px,y:py});
     if(i<count+1){
      if(!isInside(px,py,segR*1.25+2))pen+=10000;
      if(i%2===0||i===count){pen+=overlapScore(px,py,segR+2)}
      for(let j=0;j<=i-4;j+=2){const dx=px-trail[j].x,dy=py-trail[j].y;if(dx*dx+dy*dy<(segR*1.9)*(segR*1.9))pen+=40}
     }
     if(pen>=bestScore)break;
    }
    if(pen<bestScore){bestScore=pen;bestTrail=trail;bestHead=head}
   }
  }
  if(!bestTrail){initUnfurledTrail(a)}else{
   a.segmentTrail=bestTrail.map(pt=>({x:Math.max(0,Math.min(worldW,pt.x)),y:Math.max(0,Math.min(worldH,pt.y))}));
   const spd=Math.hypot(a.vx||0,a.vy||0)||.85;
   a.vx=Math.cos(bestHead)*spd;a.vy=Math.sin(bestHead)*spd;
  }
  addCircle(a.x,a.y,r);
  for(let i=1;i<count;i++){const pt=sampleCentipedeTrail(a.segmentTrail,i*spacing);addCircle(pt.x,pt.y,segR)}
 }
 updateCentipedeBodies(agents,{iterations:5,width:worldW,height:worldH,tick:0,dt:0});
 if(polygon&&polygon.length>=3&&activeScenario?.world?.cageWalls){resolveAllBodyWallCollisions(agents,polygon,worldW,worldH,0,0,null,{headOnly:true});updateCentipedeBodies(agents,{iterations:3,width:worldW,height:worldH,tick:0,dt:0})}
 for(const a of agents){a.waveVx=0;a.waveVy=0;a.spin=0;a.bodyWaves=[];a.segDispX=null;a.segDispY=null;a.impactFlash=null;a.lastImpact=null}
}
function focusLifeStage(stageId){
 const matches=world.agents.filter(a=>!a.dead&&(a.lifeStage||classifyCentipedeStage(a))===stageId);
 if(!matches.length)return;
 const curIdx=matches.findIndex(a=>a.id===selected);
 const target=matches[(curIdx+1)%matches.length];
 selected=target.id;selectedPlantId=null;
 camera.x=target.x;camera.y=target.y;
 camera.zoom=Math.max(camera.zoom,stageId==="ancient"?.42:stageId==="elder"?.62:.85);
 clampCamera();
}
function focusNest(){
 const nests=world.nests||[];
 if(!nests.length)return;
 const idx=(world._focusNestCursor=(world._focusNestCursor||0))%nests.length;
 world._focusNestCursor=idx+1;
 const n=nests[idx];
 selected=n.incubatorId??n.guardianId??null;selectedPlantId=null;
 camera.x=n.x;camera.y=n.y;camera.zoom=Math.max(camera.zoom,.95);
 clampCamera();
}
function freezeNetwork(g){if(!g)return g;for(const n of g.nodes)Object.freeze(n);for(const c of g.connections)Object.freeze(c);Object.freeze(g.nodes);Object.freeze(g.connections);return Object.freeze(g)}
function reset(){
 if(activeScenario){resetScenario();return}
 if(!(worldW>=320)||!(worldH>=240)){fit(true)}
 world=ensureRuntimeWorldShape(createWorld(worldW,worldH,settings.population,Math.floor(Math.random()*999999)));
 initWorldRuntimeState(world);
 habitat=createEnvironment(worldW,worldH,world.seed,{cols:48,rows:Math.max(12,Math.round(48*worldH/Math.max(1,worldW))),preset:settings.environment,landform:settings.landform||"archipelago",nightCooling:settings.nightCooling,windSpeed:settings.windSpeed,windAngle:settings.windAngle,stormRate:settings.stormRate});
 if(seasonLock!=null)setEnvironmentSeason(habitat,seasonLock);
 terrainCanvas=null;worldBackdropCanvas=null;habitatOverlayTick=-Infinity;habitat.clock=dawnClock(habitat.dayLength)+habitat.dayLength*.07;rebuildWaterIndex();initHabitatFloraState(habitat);history=createHistory({capacity:360,interval:45});
 const randomLandPoint=()=>{let x=worldW*.5,y=worldH*.5;for(let attempt=0;attempt<48;attempt++){x=worldW*(.06+randomWorld(world)*.88);y=worldH*(.06+randomWorld(world)*.88);if(!sampleEnvironment(habitat,x,y).water)break}return{x,y}};
 const centralLandPoint=()=>{for(let attempt=0;attempt<48;attempt++){const ang=randomWorld(world)*Math.PI*2,rad=80+randomWorld(world)*Math.min(1300,worldW*.18),x=Math.max(40,Math.min(worldW-40,worldW*.5+Math.cos(ang)*rad)),y=Math.max(40,Math.min(worldH-40,worldH*.5+Math.sin(ang)*rad));if(!sampleEnvironment(habitat,x,y).water)return{x,y}}return randomLandPoint()};
 const seedPlant=(x,y,guildId)=>{
  const genome=createPlantGenome(()=>randomWorld(world),null,guildId),plant=germinatePlant(x,y,genome,()=>randomWorld(world));
  plant.phenologyTicks=Math.floor(randomWorld(world)*habitat.dayLength*4);plant.age=180+Math.floor(randomWorld(world)*420);plant.energy=.82+randomWorld(world)*.25;plant.nodes[0].age=plant.age;
  const starterBranches=guildId==="lantern-canopy"||guildId==="star-cypress"?4+Math.floor(randomWorld(world)*3):guildId==="salt-mangrove"||guildId==="shelf-mycelium"?4+Math.floor(randomWorld(world)*2):guildId==="tide-reed"?3+Math.floor(randomWorld(world)*2):2+Math.floor(randomWorld(world)*3);
  for(let branch=0;branch<starterBranches;branch++){
   const angle=(branch/starterBranches)*Math.PI*2+(randomWorld(world)-.5)*.45;
   const baseLen=guildId==="lantern-canopy"?5.2:guildId==="star-cypress"?4.6:guildId==="tide-reed"?4.8:guildId==="salt-mangrove"?4.4:guildId==="sporecap-fungus"||guildId==="shelf-mycelium"?2.6:3.8;
   const length=baseLen+randomWorld(world)*2.8;
   const hasFruit=guildId==="nectarbulb"?branch<2||randomWorld(world)<.45:(!isFungalGuild(guildId)&&randomWorld(world)<.08);
   plant.nodes.push({id:plant.nextNodeId++,parent:0,x:Math.cos(angle)*length,y:Math.sin(angle)*length,length,angle,direction:branch%6,age:plant.age,order:1,food:.9,fruit:hasFruit?{food:.32,energy:4.6,glow:plant.traits.bioluminescence}:null});
  }
  habitat.plants.push(plant);return plant;
 };
 const pickGuildForEnv=(env,clusterIdx)=>{
  if(env.water)return(env.salinity??.02)>=.32?"salt-mangrove":"tide-reed";
  if(env.shoreline&&(env.salinity??.02)>=.32)return"salt-mangrove";
  if(env.shoreline||env.moisture>.74)return"tide-reed";
  if(env.elevation>.65)return clusterIdx%2===0?"star-cypress":"thornbriar";
  if(env.moisture<.34)return"thornbriar";
  const cycle=["lantern-canopy","nectarbulb","star-cypress","venomfern","thornbriar","sporecap-fungus","shelf-mycelium"];
  return cycle[clusterIdx%cycle.length];
 };
 const clusterCount=12+Math.floor(randomWorld(world)*12);
 for(let cluster=0;cluster<clusterCount;cluster++){
  const center=cluster<(habitat.islands?.length||0)?{x:habitat.islands[cluster].cx,y:habitat.islands[cluster].cy}:randomLandPoint();
  const centerEnv=sampleEnvironment(habitat,center.x,center.y);
  const clusterGuild=pickGuildForEnv(centerEnv,cluster);
  const shape=Math.floor(randomWorld(world)*5),founders=5+Math.floor(randomWorld(world)*8),radius=48+randomWorld(world)*68,stretch=.65+randomWorld(world)*1.25,rotation=randomWorld(world)*Math.PI*2;
  for(let i=0;i<founders;i++){
   const angle=randomWorld(world)*Math.PI*2,radial=shape===0?Math.pow(randomWorld(world),.72):shape===1?.42+randomWorld(world)*.58:shape===2?Math.sqrt(randomWorld(world)):shape===3?Math.pow(randomWorld(world),.38):Math.pow(randomWorld(world),.9),distance=radial*radius,lobe=shape===4?1+.24*Math.sin(angle*5+rotation):shape===2?1+.2*Math.cos(angle*3+rotation):1,dx=Math.cos(angle)*distance*stretch*lobe,dy=Math.sin(angle)*distance/stretch*lobe,rx=dx*Math.cos(rotation)-dy*Math.sin(rotation),ry=dx*Math.sin(rotation)+dy*Math.cos(rotation);
   let x=Math.max(0,Math.min(worldW,center.x+rx)),y=Math.max(0,Math.min(worldH,center.y+ry));
   if(sampleEnvironment(habitat,x,y).water){const point=randomLandPoint();x=point.x;y=point.y}
   // Pair shade-tolerant Venomferns and saprotrophic Mushrooms/Shelf Fungi beneath forest canopies
   const isCanopy=clusterGuild==="lantern-canopy"||clusterGuild==="star-cypress";
   const guild=isCanopy&&i%4===2?"venomfern":isCanopy&&i%4===3?(i%8===3?"sporecap-fungus":"shelf-mycelium"):clusterGuild;
   seedPlant(x,y,guild);
   if(isFungalGuild(guild)&&randomWorld(world)<.6)addHumusPatch(world,x,y,{radius:22+randomWorld(world)*16,richness:.65,maxLife:5200,kind:"litter",hue:guild==="shelf-mycelium"?112:34,seed:i+cluster*17});
  }
 }
 // Seed freshwater Tide Reeds along river & lake edges and Saltwater Brine Mangroves along outer ocean shores
 for(let ri=0;ri<(habitat.river?.length||0);ri+=Math.max(4,Math.floor((habitat.river?.length||24)/10))){
  const rp=habitat.river[ri];if(!rp)continue;
  for(let k=0;k<2;k++){const ox=rp.x+(randomWorld(world)-.5)*36,oy=rp.y+(randomWorld(world)-.5)*36;if(ox>=10&&ox<=worldW-10&&oy>=10&&oy<=worldH-10)seedPlant(ox,oy,"tide-reed")}
 }
 for(const lake of habitat.lakes||[]){
  for(let k=0;k<4;k++){const a=randomWorld(world)*Math.PI*2,lx=lake.x+Math.cos(a)*lake.rx*(.85+randomWorld(world)*.28),ly=lake.y+Math.sin(a)*lake.ry*(.85+randomWorld(world)*.28);if(lx>=10&&lx<=worldW-10&&ly>=10&&ly<=worldH-10)seedPlant(lx,ly,"tide-reed")}
 }
 const coastPts=habitat.coastline||[];
 for(let ci=0;ci<coastPts.length;ci+=Math.max(6,Math.floor(coastPts.length/14))){
  const cp=coastPts[ci];if(!cp)continue;
  const ox=Math.max(12,Math.min(worldW-12,cp.x+(randomWorld(world)-.5)*28)),oy=Math.max(12,Math.min(worldH-12,cp.y+(randomWorld(world)-.5)*28));
  seedPlant(ox,oy,"salt-mangrove");
 }
 updateCanopyShade(habitat,habitat.plants);
 if((settings.stormRate??.55)>.15)spawnRainstorm(habitat,worldW*(.3+randomWorld(world)*.4),worldH*(.3+randomWorld(world)*.4),{intensity:.72,duration:1100});
 let seededCentralElders=0,seededCentralAncients=0;
 for(let ai=0;ai<world.agents.length;ai++){const a=world.agents[ai];if(sampleEnvironment(habitat,a.x,a.y).water){const point=randomLandPoint();a.x=point.x;a.y=point.y}a.sex=randomWorld(world)<.5?"female":"male";a.traits=createTraits(()=>randomWorld(world));if(randomWorld(world)<.08){a.traits.carnivory=.24+randomWorld(world)*.24;a.traits.aggression=Math.max(a.traits.aggression,.55+randomWorld(world)*.25);a.traits.attack=Math.max(a.traits.attack, .8+randomWorld(world)*.35)}a.phenotype=phenotype(a.traits);a.radius=a.phenotype.radius;a.mass=a.phenotype.mass;a.baseMass=a.mass;a.massScale=1;a.health=1;a.injury=0;a.toxinLoad=0;a.carriedSeeds=[];a.energy=1.35+randomWorld(world)*.4;a.thirst=randomWorld(world)*.2;a.kind="centipede";
  // Seed a natural multi-generational population across 7 life stages: Juvenile (4-17), Mature (12-27), Venerable (22-35), Elder (30-53), Ancient (48-80)
  const thr=stageSegmentThresholds(a),tierRoll=ai<10?.5:randomWorld(world);
  if(tierRoll<.20){a.age=Math.floor(260+randomWorld(world)*550);a.forceJuvenile=true;a.segments=Math.max(4,4+Math.floor(randomWorld(world)*Math.max(1,thr.mature-4)));a.juvenileScale=.65+(a.segments/thr.mature)*.35}
  else if(tierRoll<.68){a.age=Math.floor(1100+randomWorld(world)*1400);a.segments=thr.mature+Math.floor(randomWorld(world)*Math.max(1,thr.venerable-thr.mature));a.juvenileScale=1}
  else if(tierRoll<.84){a.age=Math.floor(2800+randomWorld(world)*1400);a.segments=thr.venerable+Math.floor(randomWorld(world)*Math.max(1,thr.elder-thr.venerable));a.juvenileScale=1;a.energy=1.8}
  else if(tierRoll<.94){a.age=Math.floor(5000+randomWorld(world)*4600);a.segments=thr.elder+Math.floor(randomWorld(world)*Math.max(1,thr.ancient-thr.elder));a.juvenileScale=1;a.energy=2.05;if(seededCentralElders<6){const pt=centralLandPoint();a.x=pt.x;a.y=pt.y;seededCentralElders++}}
  else{a.age=Math.floor(13500+randomWorld(world)*12000);a.segments=thr.ancient+Math.floor(randomWorld(world)*Math.max(1,81-thr.ancient));a.juvenileScale=1;a.energy=2.45;if(seededCentralAncients<5){const pt=centralLandPoint();a.x=pt.x;a.y=pt.y;seededCentralAncients++}}
  a.segmentAges=Array.from({length:a.segments},(_,seg)=>Math.max(0,a.age-seg*85));seedCentipedeSprite(a);a.growthAccumulator=0;a.gaitPhase=randomWorld(world)*Math.PI*2;a.neural=freezeNetwork(createNetworkGenome({inputs:36,outputs:5,random:()=>randomWorld(world)}));a.genome=encodeChromosome([...Object.entries(a.traits).map(([name,value],locus)=>({type:"trait",locus,name,value})),...a.neural.nodes.map(n=>({type:"node",locus:n.id,id:n.id,kind:n.kind,bias:n.bias})),...a.neural.connections.map(c=>({type:"connection",locus:c.innovation,source:c.source,destination:c.destination,weight:c.weight,enabled:c.enabled,innovation:c.innovation})),...Array.from({length:4},(_,i)=>({type:"regulator",locus:100+i,target:i,value:(randomWorld(world)-.5)*.3}))])}
  // Seed five compatible mature pairs for the five fusion architectures.
  const previewArchitectures=[.12,.5,.76,.9,.98];
  for(let pairIndex=0;pairIndex<previewArchitectures.length;pairIndex++){
   const pair=world.agents.slice(pairIndex*2,pairIndex*2+2);if(pair.length<2)continue;const point=randomLandPoint(),architecture=previewArchitectures[pairIndex],gap=7;
   pair.forEach((organism,index)=>{organism.x=point.x+(index?gap:-gap);organism.y=point.y;organism.vx=.55;organism.vy=0;organism.age=2400;organism.energy=2.1;organism.health=1;organism.injury=0;organism.dead=false;organism.matePartner=null;organism.pregnancy=null;organism.reproductiveState="idle";organism.traits.fusionAffinity=1.5;organism.traits.coordination=1.5;organism.traits.fusionArchitecture=architecture;organism.mass=organism.baseMass||1;organism.massScale=1;organism.juvenileScale=1;organism.segments=22;organism.segmentAges=Array.from({length:22},(_,segment)=>Math.max(0,2400-segment*100));organism.fusionPreviewCohort=true;organism.morphology=createCentipedeMorphology(organism.traits,()=>randomWorld(world))});
   const first=pair[0],second=pair[1],key=first.id<second.id?first.id+":"+second.id:second.id+":"+first.id,contact={firstId:first.id,secondId:second.id,ticks:360};
   world.fusionContacts1A??={};world.fusionContacts1B??={};world.fusionContacts2C??={};world.fusionContacts4C??={};world.fusionContacts7C??={};
   world.fusionContacts1A[key]={...contact};world.fusionContacts1B[key]={...contact};world.fusionContacts2C[key]={...contact};world.fusionContacts4C[key]={...contact};world.fusionContacts7C[key]={...contact};
  }
  for(const a of world.agents)syncCentipedeStats(a,world,{resetHp:true});
  // Seed a starter nest with eggs & a riding infant on non-fusion land parents when population permits
  if(world.agents.length>=16){
   const nestMom=world.agents[10],nestDad=world.agents[11],infantStarter=world.agents[12];
   if(nestMom&&nestDad){
    const site=centralLandPoint();
    nestMom.sex="female";nestDad.sex="male";nestMom.x=site.x;nestMom.y=site.y;nestDad.x=site.x+24;nestDad.y=site.y;
    const clutchSpecs=Array.from({length:4},(_,ci)=>({traits:Object.freeze({...nestMom.traits}),inherited:{morphology:nestMom.morphology},inbreedingCoefficient:0,sex:ci%2?"male":"female"}));
    createNestWithEggs(world,nestMom,nestDad,site,clutchSpecs,()=>randomWorld(world));
   }
   if(infantStarter&&world.agents[13]&&!world.agents[13].nestId){
    const carrier=world.agents[13];
    infantStarter.lifeStage="infant";infantStarter.forceJuvenile=false;infantStarter.age=45;infantStarter.segments=1;infantStarter.segmentAges=[45];
    infantStarter.ridingParentId=carrier.id;infantStarter.rideSegRatio=0.36;infantStarter.rideSide=1;infantStarter.activity="riding";
    infantStarter.x=carrier.x;infantStarter.y=carrier.y;infantStarter.juvenileScale=0.45;
    syncCentipedeStats(infantStarter,world,{resetHp:true});
   }
  }
  placeCentipedesWithoutOverlap(world.agents,{checkWater:true});
  world.venerableAscensions=0;world.elderAscensions=0;world.ancientAscensions=0;
 evolution=createEvolutionAdapter({selection:{models:[settings.selectionModel||"natural"],context:{optima:{speed:1,perception:1,metabolism:1,fertility:1}}},random:()=>randomWorld(world),innovationLedger:createInnovationLedger({nextNodeId:41,nextInnovation:180})});
 speciesState={species:[],nextSpeciesId:1,extinctions:[]};captureAnalysisBaseline();camera={x:worldW/2,y:worldH/2,zoom:.36};clampCamera();selected=null;selectedPlantId=null;drawPanel()
}
function scenarioHeightAt(scenario,x,y){
 const map=scenario.world.terrain?.heightmap;if(!map?.data?.length)return Number(scenario.world.terrain?.elevation??.5);
 const gx=Math.max(0,Math.min(map.width-1,Math.floor(x/worldW*map.width))),gy=Math.max(0,Math.min(map.height-1,Math.floor(y/worldH*map.height)));
 return Number(map.data[gy*map.width+gx]??.5);
}
function applyScenarioWorld(scenario){
 const polygons=scenario.world.landmasses.filter(shape=>shape.type==="polygon"&&shape.points?.length>=3);
 const terrain=scenario.world.terrain||{},isArchipelago=terrain.mode==="archipelago";
 habitat.landform="scenario";
 habitat.coastline=[];
 habitat.islands=polygons.map(shape=>({id:shape.id,outline:shape.points.map(([x,y])=>({x,y}))}));
 habitat.river=(scenario.world.river||[]).map(pt=>Array.isArray(pt)?{x:pt[0],y:pt[1]}:pt);
 habitat.tributaries=[];
 habitat.lakes=(scenario.world.lakes||[]).map(lake=>({...lake}));
 for(let index=0;index<habitat.fields.length;index++){
  const field=habitat.fields[index],x=((index%habitat.cols)+.5)/habitat.cols*worldW,y=(Math.floor(index/habitat.cols)+.5)/habitat.rows*worldH;
  const land=polygons.length?polygons.some(shape=>pointInPolygon(x,y,shape.points)):true,elevation=scenarioHeightAt(scenario,x,y);
  let nearFresh=false;
  for(const lake of habitat.lakes){const dx=(x-lake.x)/Math.max(1,lake.rx),dy=(y-lake.y)/Math.max(1,lake.ry);if(dx*dx+dy*dy<1.9){nearFresh=true;break}}
  if(!nearFresh&&habitat.river.length){for(let ri=0;ri<habitat.river.length;ri+=3){const rp=habitat.river[ri];if((x-rp.x)*(x-rp.x)+(y-rp.y)*(y-rp.y)<280*280){nearFresh=true;break}}}
  field.scenarioLand=land;field.scenarioElevation=elevation;field.elevation=elevation;
  field.baseTemperature=Number(terrain.temperature??field.baseTemperature??.5);field.temperature=field.baseTemperature;
  field.baseMoisture=Math.min(.98,Number(terrain.moisture??field.baseMoisture??.5)+(nearFresh?.22:0));field.moisture=field.baseMoisture;
  field.water=!land;
  field.salinity=land?(nearFresh?.02:.08):(nearFresh?.03:.86);
  field.waterType=field.water?(nearFresh?"freshwater":"saltwater"):(nearFresh?"riparian":"terrestrial");
  field.humus=field.humus??(field.nutrients||.5)*.35;
  const landBiome=isArchipelago?(nearFresh?"wetland":elevation>.68?"alpine":elevation>.52?"tropical":"temperate"):"scenario-land";
  field.landBiome=landBiome;
  field.biome=field.water?"water":landBiome;
 }
}
function updateScenarioTides(force=false){
 if(!activeScenario)return;
 const tide=activeScenario.world.tides||{},enabled=!!tide.enabled,period=Math.max(1,Number(tide.period)||2400),level=enabled?(Number(tide.meanLevel)||0)+(Number(tide.amplitude)||0)*Math.sin((world.tick/period)*Math.PI*2+(Number(tide.phase)||0)):0;
 let changed=false;
 for(const field of habitat.fields){const water=!field.scenarioLand||(enabled&&field.scenarioElevation<=level);if(field.water!==water){field.water=water;field.biome=water?"water":(field.landBiome||"scenario-land");changed=true}}
 if(force||changed){if(changed){terrainCanvas=null;worldBackdropCanvas=null}rebuildWaterIndex()}
}
function resetScenario(){
 const scenario=activeScenario,definitions=scenario.population.centipedes;
 worldW=scenario.world.width;worldH=scenario.world.height;
 world=ensureRuntimeWorldShape(createWorld(worldW,worldH,definitions.length,scenario.seed));
 initWorldRuntimeState(world);
 world.agents=definitions.map((definition,index)=>{
  const a={...world.agents[index],...structuredClone(definition)};
  a.traits=Object.freeze({...createTraits(()=>randomWorld(world)),...(definition.traits||{})});
  a.phenotype=phenotype(a.traits);a.phenotypeTraitsRef=a.traits;a.radius=definition.radius??a.phenotype.radius;
  a.baseMass=definition.baseMass??a.phenotype.mass;a.mass=definition.mass??a.baseMass;
  a.massScale=definition.massScale??1;a.juvenileScale=definition.juvenileScale??1;
  a.speciesName=definition.speciesName??null;a.speciesGroup=definition.speciesGroup??null;
  a.lifeStage=definition.lifeStage??null;a.ascensionTier=Number.isInteger(definition.ascensionTier)?definition.ascensionTier:undefined;
  a.kind="centipede";a.dead=!!definition.dead;a.health=definition.health??1;a.injury=definition.injury??0;a.toxinLoad=0;a.carriedSeeds=[];
  a.segmentAges=Array.isArray(definition.segmentAges)?[...definition.segmentAges]:Array.from({length:Math.max(1,a.segments||1)},()=>a.age||0);
  a.segments=Math.max(1,Math.floor(definition.segments||1));
  a.neural=freezeNetwork(definition.neural?.nodes&&definition.neural?.connections?structuredClone(definition.neural):createNetworkGenome({inputs:36,outputs:5,random:()=>randomWorld(world)}));
  a.genome=definition.genome??encodeChromosome(Object.entries(a.traits).map(([name,value],locus)=>({type:"trait",locus,name,value})));
  a.sex=definition.sex??"female";a.reproductiveState=null;a.matePartner=null;a.pregnancy=null;
  a.fusionId=null;a.fusionRole=null;a.fusionTopology=null;
  a.bodySegments=[];a.morphology=definition.morphology??createCentipedeMorphology(a.traits,()=>randomWorld(world));
  a.bornInitialized=true;a.visionClock=0;a.senses=[];a.thirst=0;a.activity=null;a.gaitPhase=randomWorld(world)*Math.PI*2;
  seedCentipedeSprite(a);if(definition.morphology)a.morphology=structuredClone(definition.morphology);if(Number.isInteger(definition.spriteSeed))a.spriteSeed=definition.spriteSeed;
  syncCentipedeStats(a,world,{resetHp:true});
  return a;
 });
 world.venerableAscensions=0;world.elderAscensions=0;world.ancientAscensions=0;
 const gridCols=Math.min(64,Math.max(16,Math.ceil(worldW/96))),gridRows=Math.min(48,Math.max(12,Math.ceil(worldH/96)));
 habitat=createEnvironment(worldW,worldH,world.seed,{cols:gridCols,rows:gridRows,preset:settings.environment,landform:"scenario",nightCooling:settings.nightCooling,windSpeed:settings.windSpeed,windAngle:settings.windAngle,stormRate:settings.stormRate});
 terrainCanvas=null;worldBackdropCanvas=null;habitatOverlayTick=-Infinity;habitat.clock=dawnClock(habitat.dayLength)+habitat.dayLength*.07;applyScenarioWorld(scenario);
 const spawnPoly=scenario.world?.cageWalls?scenario.world.landmasses?.[0]?.points:null;
 placeCentipedesWithoutOverlap(world.agents,{polygon:spawnPoly,checkWater:true,preserveClusters:scenario.simulation.enabledSystems?.behaviour===false});
 initHabitatFloraState(habitat);
 for(const [index,definition] of (scenario.population.plants||[]).entries()){
  const x=Math.max(0,Math.min(worldW,Number(definition.x)||0)),y=Math.max(0,Math.min(worldH,Number(definition.y)||0));
  const genome=definition.genome&&typeof definition.genome==="object"?structuredClone(definition.genome):createPlantGenome(()=>randomWorld(world),null,definition.guild||null);
  const plant=germinatePlant(x,y,genome,()=>randomWorld(world));
  plant.id=Number.isInteger(definition.id)?definition.id:plant.id;
  plant.age=Math.max(0,Number(definition.age)||0);plant.energy=Math.max(0,Number(definition.energy??.65));
  plant.health=Math.max(0,Number(definition.health??1));plant.phenologyTicks=Math.max(0,Number(definition.phenologyTicks)||Math.floor(randomWorld(world)*habitat.dayLength*4));
  if(Array.isArray(definition.nodes)&&definition.nodes.length){
   plant.nodes=structuredClone(definition.nodes);
   plant.nextNodeId=Math.max(Number(definition.nextNodeId)||0,...plant.nodes.map(node=>(Number(node.id)||0)+1));
  }else if(Number.isInteger(definition.branches)&&definition.branches>0){
   const bCount=Math.min(12,definition.branches);
   for(let branch=0;branch<bCount;branch++){const angle=(branch/bCount)*Math.PI*2+(randomWorld(world)-.5)*.35,length=4+(branch%3)*1.3,hasFruit=plant.guild==="nectarbulb"?branch<2||randomWorld(world)<.45:randomWorld(world)<.1;plant.nodes.push({id:plant.nextNodeId++,parent:0,x:Math.cos(angle)*length,y:Math.sin(angle)*length,length,angle,direction:branch%6,age:plant.age,order:1,food:.9,fruit:hasFruit?{food:.32,energy:4.6,glow:plant.traits.bioluminescence}:null})}
  }
  plant.nodes.forEach(node=>{node.age=Math.max(Number(node.age)||0,plant.age)});
  habitat.plants.push(plant);
 }
 updateCanopyShade(habitat,habitat.plants);
 if(scenario.simulation.enabledSystems?.climate===true&&(settings.stormRate??.55)>.15)spawnRainstorm(habitat,worldW*(.3+randomWorld(world)*.4),worldH*(.3+randomWorld(world)*.4),{intensity:.76,duration:1200});
 waterTargets=[];waterGrid=new Map();updateScenarioTides(true);history=createHistory({capacity:360,interval:15});
 world.fusions=[];world.fusionEvents=[];world.nextFusionId=1;
 for(const key of ["fusionContacts1A","fusionContacts1B","fusionContacts2C","fusionContacts4C","fusionContacts7C"])world[key]={};
 if(scenario.simulation.enabledSystems?.behaviour!==true){
  const contacts={},cd=scenario.simulation.fusionOptions.contactDistance||20;
  for(let i=0;i<world.agents.length;i++)for(let j=i+1;j<world.agents.length;j++){
   const first=world.agents[i],second=world.agents[j],dx=first.x-second.x,dy=first.y-second.y;
   if(dx*dx+dy*dy>cd*cd)continue;
   const key=first.id<second.id?first.id+":"+second.id:second.id+":"+first.id;
   contacts[key]={firstId:first.id,secondId:second.id,ticks:360};
  }
  for(const topology of scenario.simulation.enabledFusionTopologies){
   const key=topology==="1A-parallel"?"fusionContacts1A":topology==="1B-shared-trunk"?"fusionContacts1B":topology==="2C-hierarchical"?"fusionContacts2C":topology==="4C-serial"?"fusionContacts4C":"fusionContacts7C";
   world[key]={...contacts};
  }
 }
 evolution=createEvolutionAdapter({selection:{models:[scenario.simulation.enabledSystems?.behaviour?"natural":"neutral"],context:{optima:{speed:1,perception:1,metabolism:1,fertility:1}}},random:()=>randomWorld(world),innovationLedger:createInnovationLedger({nextNodeId:41,nextInnovation:180})});
 speciesState={species:[],nextSpeciesId:1,extinctions:[]};captureAnalysisBaseline();
 const fitZoom=Math.min(w/Math.max(1,worldW),h/Math.max(1,worldH));
 const camSpec=scenario.observation?.camera;
 const defaultZoom=scenario.world?.cageWalls?Math.min(1.35,fitZoom*.92):Math.max(fitZoom,Math.min(1.2,fitZoom*1.15));
 camera={x:Number.isFinite(camSpec?.x)?camSpec.x:worldW/2,y:Number.isFinite(camSpec?.y)?camSpec.y:worldH/2,zoom:scenario.world?.cageWalls?defaultZoom:(Number.isFinite(camSpec?.zoom)?camSpec.zoom:defaultZoom)};
 clampCamera();selected=null;selectedPlantId=null;
 showPlants=!!(scenario.simulation.enabledSystems?.plants||habitat.plants.length>0);showHabitat=false;showVectors=false;showTrails=false;showVision=false;
 running=!scenario.simulation.startPaused;const pauseBtn=$("#pause");if(pauseBtn)pauseBtn.textContent=running?"Pause":"Resume";
 drawPanel();
}
function ediblePlantNodes(p){if(!p||!p.nodes.length)return[];const nodes=p.nodes,len=nodes.length;if(len===1)return(nodes[0].food??1)>.015?[nodes[0]]:[];const parents=new Set();for(let i=0;i<len;i++){const par=nodes[i].parent;if(par!=null)parents.add(par)}const out=[];for(let i=0;i<len;i++){const n=nodes[i];if(n.parent!=null&&!parents.has(n.id)&&(n.food??1)>.015)out.push(n)}return out}
function getPlantNodeMap(p){if(!p._nodeMap||p._nodeMapLen!==p.nodes.length){const m=new Map();for(let i=0;i<p.nodes.length;i++)m.set(p.nodes[i].id,p.nodes[i]);p._nodeMap=m;p._nodeMapLen=p.nodes.length}return p._nodeMap}
function nearestSensed(senses){if(!senses||!senses.length)return null;let best=null,bestDist=Infinity;for(let i=0;i<senses.length;i++){const v=senses[i];if(v.confidence>.08&&v.distance<bestDist){bestDist=v.distance;best=v}}return best}
function buildSpatialGrid(items,cell=96){const grid=new Map(),inv=1/cell;for(let i=0;i<items.length;i++){const item=items[i];if(item.dead)continue;const gx=Math.floor(item.x*inv),gy=Math.floor(item.y*inv),key=(gx+32768)*65536+(gy+32768);let bucket=grid.get(key);if(!bucket){bucket=[];grid.set(key,bucket)}bucket.push(item)}return grid}
function gridNearby(grid,x,y,r,cell=96){const out=[],inv=1/cell,minX=Math.floor((x-r)*inv),maxX=Math.floor((x+r)*inv),minY=Math.floor((y-r)*inv),maxY=Math.floor((y+r)*inv);for(let gy=minY;gy<=maxY;gy++){const yPart=gy+32768;for(let gx=minX;gx<=maxX;gx++){const bucket=grid.get((gx+32768)*65536+yPart);if(bucket)for(let i=0;i<bucket.length;i++)out.push(bucket[i])}}return out}
function countNearby(grid,x,y,r,exclude,cell=96){const r2=r*r,inv=1/cell,minX=Math.floor((x-r)*inv),maxX=Math.floor((x+r)*inv),minY=Math.floor((y-r)*inv),maxY=Math.floor((y+r)*inv);let count=0;for(let gy=minY;gy<=maxY;gy++){const yPart=gy+32768;for(let gx=minX;gx<=maxX;gx++){const bucket=grid.get((gx+32768)*65536+yPart);if(bucket)for(let i=0;i<bucket.length;i++){const b=bucket[i];if(b===exclude)continue;const dx=b.x-x,dy=b.y-y;if(dx*dx+dy*dy<r2)count++}}}return count}
function nearestLandPoint(x,y,maxDistance=320){for(let radius=6;radius<=maxDistance;radius+=6){for(let i=0;i<24;i++){const angle=i*Math.PI/12,px=Math.max(0,Math.min(worldW,x+Math.cos(angle)*radius)),py=Math.max(0,Math.min(worldH,y+Math.sin(angle)*radius));if(!sampleEnvironment(habitat,px,py).water)return{x:px,y:py}}}return null}
function clampCamera(){const fitZoom=Math.min(w/Math.max(1,worldW),h/Math.max(1,worldH)),minZoom=Math.max(.04,fitZoom*.65),z=Math.max(minZoom,Math.min(32,camera.zoom||fitZoom)),padX=w/(3*z),padY=h/(3*z);camera.zoom=z;camera.x=Math.max(-padX,Math.min(worldW+padX,camera.x??worldW/2));camera.y=Math.max(-padY,Math.min(worldH+padY,camera.y??worldH/2))}
function screenToWorld(x,y){return{x:(x-w/2)/camera.zoom+camera.x,y:(y-h/2)/camera.zoom+camera.y}}
function ensureClockDial(){
 if(clockDialCanvas&&clockDialDpr===dpr)return clockDialCanvas;
 clockDialDpr=dpr;const r=34,cw=124,ch=156;
 clockDialCanvas=document.createElement("canvas");clockDialCanvas.width=Math.ceil(cw*dpr);clockDialCanvas.height=Math.ceil(ch*dpr);
 const g=clockDialCanvas.getContext("2d");g.scale(dpr,dpr);g.translate(cw/2,62);
 g.fillStyle="rgba(3,12,20,.92)";g.strokeStyle="rgba(117,157,169,.62)";g.lineWidth=1.2;g.beginPath();g.arc(0,0,53,0,Math.PI*2);g.fill();g.stroke();
 g.beginPath();g.arc(0,0,r+9,0,Math.PI*2);g.strokeStyle="rgba(45,69,83,.95)";g.lineWidth=5;g.stroke();
 for(let i=0;i<60;i++){const t=i/59,red=Math.round(255+(52-255)*t),green=Math.round(64+(125-64)*t),blue=Math.round(56+(255-56)*t),a=-Math.PI/2+t*Math.PI*1.5;g.beginPath();g.arc(0,0,r+9,a,a+Math.PI*1.5/60+.012);g.strokeStyle=`rgb(${red},${green},${blue})`;g.lineWidth=5;g.stroke()}
 g.save();g.beginPath();g.arc(0,0,r-1,0,Math.PI*2);g.clip();
 const sector=(start,end,color)=>{g.beginPath();g.moveTo(0,0);g.arc(0,0,r-1,-Math.PI/2+start*Math.PI*2,-Math.PI/2+end*Math.PI*2);g.closePath();g.fillStyle=color;g.fill()};
 sector(0,.208,"#30265d");sector(.208,.292,"#b9a0a0");sector(.292,.708,"#83c9e9");sector(.708,.792,"#956b83");sector(.792,1,"#30265d");g.restore();
 g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.strokeStyle="rgba(204,231,239,.78)";g.lineWidth=1.5;g.stroke();
 for(let i=0;i<24;i++){const a=-Math.PI/2+i*Math.PI/12,major=i%6===0,inner=major?r-7:r-3;g.beginPath();g.moveTo(Math.cos(a)*inner,Math.sin(a)*inner);g.lineTo(Math.cos(a)*(r-1),Math.sin(a)*(r-1));g.strokeStyle=major?"#f0f7f5":"rgba(153,185,190,.58)";g.lineWidth=major?2:1;g.stroke()}
 g.font="bold 8px ui-monospace,monospace";g.textAlign="center";g.textBaseline="middle";for(const [label,a] of [["00",-Math.PI/2],["06",0],["12",Math.PI/2],["18",Math.PI]]){g.fillStyle="#f1f8f7";g.fillText(label,Math.cos(a)*(r+1),Math.sin(a)*(r+1))}
 const gx=-31,gy=65,gw=62,gh=4,grad=g.createLinearGradient(gx,0,gx+gw,0);grad.addColorStop(0,"#ff4038");grad.addColorStop(.35,"#ffb34d");grad.addColorStop(.68,"#a8c4c8");grad.addColorStop(1,"#347dff");g.fillStyle=grad;g.fillRect(gx,gy,gw,gh);
 return clockDialCanvas;
}
function drawClock(phase,climate,coldPopulation){
 const barBottom=$(".bar")?.getBoundingClientRect().bottom||42,x=w-66,y=Math.max(122,barBottom+66),r=34,temp=climate.temperature??.5;
 const mix=(a,b,t)=>Math.round(a+(b-a)*Math.max(0,Math.min(1,t)));
 const tempColor=temp<.42?`rgb(${mix(85,45,temp/.42)},${mix(155,125,temp/.42)},255)`:temp<.7?`rgb(255,${mix(145,75,(temp-.42)/.28)},${mix(205,65,(temp-.42)/.28)})`:`rgb(255,${mix(75,35,(temp-.7)/.3)},${mix(65,35,(temp-.7)/.3)})`;
 const hour=((phase%1)+1)%1*24,hh=String(Math.floor(hour)).padStart(2,"0"),mm=String(Math.floor((hour%1)*60)).padStart(2,"0"),angle=-Math.PI/2+phase*Math.PI*2;
 const transition=hour<6?6-hour:hour<18?18-hour:30-hour,transitionName=hour<6?"DAWN":hour<18?"DUSK":"DAWN",th=Math.floor(transition),tm=Math.floor((transition-th)*60),transitionText=`${transitionName} IN ${String(th).padStart(2,"0")}:${String(tm).padStart(2,"0")}`;
 const affected=coldPopulation?.affected||0,total=coldPopulation?.total||0,pct=total?Math.round(affected/total*100):0;
 ctx.save();ctx.translate(x,y);
 ctx.drawImage(ensureClockDial(),-62,-62,124,156);
 const markerAngle=-Math.PI/2+(1-temp)*Math.PI*1.5,mx=Math.cos(markerAngle)*(r+9),my=Math.sin(markerAngle)*(r+9);
 ctx.fillStyle="#f4fbff";ctx.strokeStyle="#07131c";ctx.lineWidth=2;ctx.shadowColor=tempColor;ctx.shadowBlur=6;ctx.beginPath();ctx.arc(mx,my,4.1,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
 const px=Math.cos(angle)*(r+7),py=Math.sin(angle)*(r+7);ctx.shadowColor="#fff2b2";ctx.shadowBlur=10;ctx.strokeStyle="#fff1b0";ctx.lineWidth=3.4;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(px,py);ctx.stroke();ctx.fillStyle="#fff8d9";ctx.beginPath();ctx.arc(px,py,4.5,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle="#fff4c6";ctx.beginPath();ctx.arc(0,0,3,0,Math.PI*2);ctx.fill();
 const gx=-31,gy=65,gw=62,gh=4,tx=gx+(1-temp)*gw;ctx.fillStyle="#f4fbff";ctx.strokeStyle="#07131c";ctx.lineWidth=2;ctx.beginPath();ctx.arc(tx,gy+gh/2,3.6,0,Math.PI*2);ctx.fill();ctx.stroke();
 ctx.textAlign="center";ctx.font="bold 9px ui-monospace,monospace";ctx.fillStyle="#f0f7f5";ctx.fillText(`${hh}:${mm}`,0,80);ctx.font="7px ui-monospace,monospace";ctx.fillStyle="#a9c1ca";ctx.fillText(`AMBIENT ${temp.toFixed(2)} · ${(climate.seasonName||"SPRING").toUpperCase()}`,0,91);ctx.fillStyle="#d8c6a0";ctx.fillText(transitionText,0,102);ctx.fillStyle=pct?"#83baff":"#a9c1ca";ctx.font="bold 8px ui-monospace,monospace";ctx.fillText(`COLD STRESS ${pct}%`,0,114);ctx.fillStyle="#829da8";ctx.font="7px ui-monospace,monospace";ctx.fillText(`${affected}/${total} · DAY ${climate.day} · ${(habitat.storms?.length||0)} STORM`,0,124);ctx.restore();
}
function traceContours(g,env,levels,invScale){
 const cols=env.cols,rows=env.rows,fields=env.fields;if(!fields?.length||cols<2||rows<2)return;
 const cw=worldW/(cols-1),ch=worldH/(rows-1);
 const interp=(a,b,va,vb,t)=>a+(b-a)*((t-va)/((vb-va)||1e-6));
 g.save();g.lineCap="round";
 for(let li=0;li<levels.length;li++){
  const level=levels[li];
  g.strokeStyle=li%2===0?"rgba(88,225,214,.16)":"rgba(130,192,232,.11)";
  g.lineWidth=(li%2===0?1.15:.75)*invScale;
  g.beginPath();
  for(let y=0;y<rows-1;y++){
   const r0=y*cols,r1=(y+1)*cols,y0=y*ch,y1=(y+1)*ch;
   for(let x=0;x<cols-1;x++){
    const v00=fields[r0+x].elevation||0,v10=fields[r0+x+1].elevation||0,v11=fields[r1+x+1].elevation||0,v01=fields[r1+x].elevation||0;
    const mask=(v00>=level?8:0)|(v10>=level?4:0)|(v11>=level?2:0)|(v01>=level?1:0);
    if(mask===0||mask===15)continue;
    const x0=x*cw,x1=(x+1)*cw,pts=[];
    if(((mask>>3)&1)!==((mask>>2)&1))pts.push([interp(x0,x1,v00,v10,level),y0]);
    if(((mask>>2)&1)!==((mask>>1)&1))pts.push([x1,interp(y0,y1,v10,v11,level)]);
    if(((mask>>1)&1)!==(mask&1))pts.push([interp(x0,x1,v01,v11,level),y1]);
    if((mask&1)!==((mask>>3)&1))pts.push([x0,interp(y0,y1,v00,v01,level)]);
    if(pts.length>=2){g.moveTo(pts[0][0],pts[0][1]);g.lineTo(pts[1][0],pts[1][1]);if(pts.length===4){g.moveTo(pts[2][0],pts[2][1]);g.lineTo(pts[3][0],pts[3][1])}}
   }
  }
  g.stroke();
 }
 g.restore();
}
function ensureWorldBackdrop(){
 if(worldBackdropCanvas){perf.backdropHits++;return worldBackdropCanvas}
 perf.backdropRebuilds++;
 const maxDim=2048,scale=Math.min(1,maxDim/Math.max(1,worldW,worldH));
 const bw=Math.max(64,Math.round(worldW*scale)),bh=Math.max(64,Math.round(worldH*scale));
 worldBackdropCanvas=document.createElement("canvas");worldBackdropCanvas.width=bw;worldBackdropCanvas.height=bh;
 const g=worldBackdropCanvas.getContext("2d");g.scale(bw/worldW,bh/worldH);
 const invScale=Math.max(1,worldW/bw);
 // Bioluminescent twilight abyssal ocean
 const ocean=g.createLinearGradient(0,0,worldW,worldH);ocean.addColorStop(0,"#030914");ocean.addColorStop(.5,"#06182a");ocean.addColorStop(1,"#082135");g.fillStyle=ocean;g.fillRect(0,0,worldW,worldH);
 // Collect mainland + satellite island polygons
 const landmasses=[];
 if(habitat.landform!=="atolls"&&habitat.coastline?.length)landmasses.push(habitat.coastline);
 for(const isl of habitat.islands||[])if(isl.outline?.length)landmasses.push(isl.outline);
 if(!landmasses.length&&habitat.coastline?.length)landmasses.push(habitat.coastline);
 const traceLandPaths=()=>{
  g.beginPath();
  for(let li=0;li<landmasses.length;li++){
   const poly=landmasses[li];
   for(let i=0;i<poly.length;i++){const pt=poly[i];if(i)g.lineTo(pt.x,pt.y);else g.moveTo(pt.x,pt.y)}
   g.closePath();
  }
 };
 if(landmasses.length){
  // Luminous bathymetric reef halos beneath all coastlines
  traceLandPaths();
  g.save();g.lineJoin="round";
  g.shadowColor="#199db8";g.shadowBlur=22;g.strokeStyle="rgba(22,108,142,.34)";g.lineWidth=34*invScale;g.stroke();
  g.shadowBlur=0;g.strokeStyle="rgba(42,162,188,.34)";g.lineWidth=18*invScale;g.stroke();
  g.strokeStyle="rgba(74,214,205,.38)";g.lineWidth=7.5*invScale;g.stroke();
  g.restore();
  // Clip and paint twilight terrain strata + elevation contours inside all islands
  traceLandPaths();
  g.fillStyle="#0d1d24";g.fill();
  g.save();g.clip();
  if(!terrainCanvas){
   terrainCanvas=document.createElement("canvas");terrainCanvas.width=habitat.cols;terrainCanvas.height=habitat.rows;
   const terrain=terrainCanvas.getContext("2d"),image=terrain.createImageData(habitat.cols,habitat.rows);
   // Nocturnal bioluminescent twilight terrain palette with crisp coastal & ridge contrast
   const pal={temperate:[166,34],tropical:[172,44],"tropical-seasonal":[154,36],desert:[36,40],"dry-scrub":[48,32],alpine:[210,30],montane:[196,28],wetland:[178,46],floodplain:[162,40]};
   for(let i=0;i<habitat.fields.length;i++){
    const f=habitat.fields[i],gx=i%habitat.cols,gy=Math.floor(i/habitat.cols),lat=f.latitude,ice=Math.max(0,(lat-.76)/.24);
    const noise=Math.sin((gx+habitat.seed)*12.9898+(gy+1)*78.233)*43758.5453,rough=((noise-Math.floor(noise))-.5)*4;
    const light=Math.max(18,Math.min(50,18+f.elevation*20+f.baseMoisture*8+rough)),biome=f.biome||habitat.preset,tone=pal[biome]||pal.temperate;
    const hue=ice>.08?202:tone[0]+f.baseMoisture*10+rough*.6,saturation=ice>.08?34:Math.max(18,tone[1]+rough*.7),brightness=ice>.08?light+ice*18:light+(biome==="desert"?6:0),p=i*4;
    const hVal=((hue%360)+360)%360/360,sVal=saturation/100,lVal=brightness/100,q=lVal<.5?lVal*(1+sVal):lVal+sVal-lVal*sVal,k=2*lVal-q;
    const chan=t=>{if(t<0)t+=1;if(t>1)t-=1;if(t<1/6)return k+(q-k)*6*t;if(t<1/2)return q;if(t<2/3)return k+(q-k)*(2/3-t)*6;return k};
    image.data[p]=Math.round(chan(hVal+1/3)*255);image.data[p+1]=Math.round(chan(hVal)*255);image.data[p+2]=Math.round(chan(hVal-1/3)*255);image.data[p+3]=255;
   }
   terrain.putImageData(image,0,0);
  }
  g.imageSmoothingEnabled=true;g.drawImage(terrainCanvas,0,0,worldW,worldH);
  traceContours(g,habitat,[.34,.44,.54,.64,.74],invScale);
  g.restore();
  traceLandPaths();
  g.strokeStyle="rgba(128,236,216,.54)";g.lineWidth=2.1*invScale;g.stroke();
 }
 g.save();g.strokeStyle="rgba(76,204,230,.055)";g.lineWidth=1.1*invScale;for(let row=0;row<14;row++){const y=(row+.5)*worldH/14;g.beginPath();for(let x=0;x<=worldW;x+=48){const yy=y+Math.sin(x*.012+row*1.7)*2.6;if(x===0)g.moveTo(x,yy);else g.lineTo(x,yy)}g.stroke()}g.restore();
 const waterPath=(points,width,colour)=>{if(!points||!points.length)return;g.beginPath();for(let i=0;i<points.length;i++){const pt=points[i];if(i)g.lineTo(pt.x,pt.y);else g.moveTo(pt.x,pt.y)}g.strokeStyle=colour;g.lineWidth=width*invScale;g.lineCap="round";g.lineJoin="round";g.stroke()};
 waterPath(habitat.river,12,"rgba(16,82,118,.58)");waterPath(habitat.river,5.5,"rgba(44,174,210,.64)");waterPath(habitat.river,1.8,"rgba(146,240,242,.62)");
 for(const path of habitat.tributaries||[]){waterPath(path,5.5,"rgba(16,80,116,.44)");waterPath(path,2.2,"rgba(62,190,218,.48)")}
 for(const lake of habitat.lakes||[]){const lakeFill=g.createRadialGradient(lake.x-lake.rx*.25,lake.y-lake.ry*.3,1,lake.x,lake.y,Math.max(lake.rx,lake.ry));lakeFill.addColorStop(0,"rgba(76,204,224,.56)");lakeFill.addColorStop(1,"rgba(12,62,92,.82)");g.fillStyle=lakeFill;g.beginPath();if(lake.outline?.length){for(let i=0;i<lake.outline.length;i++){const pt=lake.outline[i];if(i)g.lineTo(pt.x,pt.y);else g.moveTo(pt.x,pt.y)}g.closePath()}else g.ellipse(lake.x,lake.y,lake.rx,lake.ry,0,0,Math.PI*2);g.fill();g.strokeStyle="rgba(128,238,236,.52)";g.lineWidth=1.2*invScale;g.stroke()}
 return worldBackdropCanvas;
}
function draw(sharedMaps=null){
 const agents=world.agents,agentCount=agents.length;
 if(selected!==null){for(let i=0;i<agentCount;i++){const focus=agents[i];if(focus.id===selected&&!focus.dead){const open=panel.classList.contains("open"),covered=open?Math.min(324,innerWidth-24):0,zoom=Math.max(.0625,camera.zoom);camera.x+=(focus.x+covered/(2*zoom)-camera.x)*.12;camera.y+=(focus.y-camera.y)*.12;clampCamera();break}}}
 ctx.fillStyle="#030914";ctx.fillRect(0,0,w,h);ctx.save();ctx.translate(w/2-camera.x*camera.zoom,h/2-camera.y*camera.zoom);ctx.scale(camera.zoom,camera.zoom);const viewLeft=camera.x-w/(2*camera.zoom)-80,viewRight=camera.x+w/(2*camera.zoom)+80,viewTop=camera.y-h/(2*camera.zoom)-80,viewBottom=camera.y+h/(2*camera.zoom)+80;
 ctx.drawImage(ensureWorldBackdrop(),0,0,worldW,worldH);
 // Animated luminous river & tributary current filaments
 if(habitat.river?.length>2){
  ctx.save();ctx.strokeStyle="rgba(156,246,255,.42)";ctx.lineWidth=Math.max(1.1,1.6/camera.zoom);ctx.setLineDash([10,22]);ctx.lineDashOffset=-(habitat.clock*.55)%32;
  ctx.beginPath();for(let i=0;i<habitat.river.length;i++){const pt=habitat.river[i];if(i)ctx.lineTo(pt.x,pt.y);else ctx.moveTo(pt.x,pt.y)}ctx.stroke();
  ctx.strokeStyle="rgba(116,228,248,.28)";ctx.lineWidth=Math.max(.8,1.1/camera.zoom);ctx.setLineDash([7,19]);ctx.lineDashOffset=-(habitat.clock*.4)%26;
  for(const path of habitat.tributaries||[]){if(path.length<2)continue;ctx.beginPath();for(let i=0;i<path.length;i++){const pt=path[i];if(i)ctx.lineTo(pt.x,pt.y);else ctx.moveTo(pt.x,pt.y)}ctx.stroke()}
  ctx.setLineDash([]);ctx.restore();
 }
 // Multi-layer calibrated ecological overlay (Moisture / Soil Nutrients / Canopy Shade)
 const activeOverlay=overlayMode!=="none"?overlayMode:(showHabitat?"moisture":"none");
 if(activeOverlay!=="none"){
  if(!habitatOverlayCanvas||habitatOverlayCanvas.width!==habitat.cols||habitatOverlayCanvas.height!==habitat.rows){habitatOverlayCanvas=document.createElement("canvas");habitatOverlayCanvas.width=habitat.cols;habitatOverlayCanvas.height=habitat.rows;habitatOverlayTick=-Infinity}
  if(habitatOverlayMode!==activeOverlay||world.tick-habitatOverlayTick>=8){
   const overlay=habitatOverlayCanvas.getContext("2d"),image=overlay.createImageData(habitat.cols,habitat.rows);
   for(let i=0;i<habitat.fields.length;i++){
    const f=habitat.fields[i],p=i*4;
    if(activeOverlay==="moisture"){
     const m=Math.max(0,Math.min(1,f.moisture||0)),rain=Math.min(1,(f.rainMoisture||0)*2.5);
     image.data[p]=Math.round(32+rain*90);image.data[p+1]=Math.round(175+rain*70);image.data[p+2]=Math.round(215+rain*40);image.data[p+3]=Math.round(m*105+rain*80);
    }else if(activeOverlay==="nutrients"){
     const n=Math.max(0,Math.min(1,f.nutrients||0)),pulse=Math.min(1,f.nutrientPulse||0);
     image.data[p]=Math.round(90+n*110+pulse*55);image.data[p+1]=Math.round(150+n*95);image.data[p+2]=Math.round(52+pulse*75);image.data[p+3]=Math.round(n*115+pulse*95);
    }else{
     const sh=Math.max(0,Math.min(1,f.shade||0));
     image.data[p]=135;image.data[p+1]=95;image.data[p+2]=245;image.data[p+3]=Math.round(sh*145);
    }
   }
   overlay.putImageData(image,0,0);habitatOverlayTick=world.tick;habitatOverlayMode=activeOverlay;
  }
  ctx.save();ctx.globalAlpha=.86;ctx.imageSmoothingEnabled=true;ctx.drawImage(habitatOverlayCanvas,0,0,worldW,worldH);ctx.restore();
 }
 ctx.strokeStyle="rgba(56,242,199,.38)";ctx.lineWidth=1/camera.zoom;ctx.strokeRect(0,0,worldW,worldH);
 if(activeScenario?.world?.cageWalls&&activeScenario.world.landmasses?.[0]?.points?.length>=3){
  const pts=activeScenario.world.landmasses[0].points;
  ctx.save();ctx.lineJoin="round";ctx.lineCap="round";
  ctx.beginPath();for(let i=0;i<pts.length;i++){if(i)ctx.lineTo(pts[i][0],pts[i][1]);else ctx.moveTo(pts[i][0],pts[i][1])}ctx.closePath();
  ctx.strokeStyle="rgba(56,242,199,.2)";ctx.lineWidth=Math.max(6,8/camera.zoom);ctx.stroke();
  ctx.strokeStyle="rgba(126,248,255,.88)";ctx.lineWidth=Math.max(1.8,2.4/camera.zoom);ctx.stroke();
  if(pts.length<=12){ctx.fillStyle="#7ef8ff";const nr=Math.max(3,3.5/camera.zoom);for(let i=0;i<pts.length;i++){ctx.beginPath();ctx.arc(pts[i][0],pts[i][1],nr,0,Math.PI*2);ctx.fill()}}
  ctx.restore();
 }
 const skyClimate=sampleEnvironment(habitat,worldW*.5,worldH*.5);
 const seasonIdx=((Math.floor(habitat.season||0)%4)+4)%4;
 const wind=habitat.wind||{vx:.1,vy:.04,speed:.45};
 const swayTime=habitat.clock*.045;
 // Persistent decomposition humus halos, woody stump rings & mycelial hyphal webs
 const humusList=world.humusPatches;
 if(humusList?.length){
  ctx.save();
  for(let hi=0;hi<humusList.length;hi++){
   const hp=humusList[hi];if(hp.x<viewLeft-60||hp.x>viewRight+60||hp.y<viewTop-60||hp.y>viewBottom+60)continue;
   const fade=Math.max(0,Math.min(1,hp.life/Math.max(1,hp.maxLife||4200)));
   const rad=hp.radius*(.75+.25*fade);
   const hg=ctx.createRadialGradient(hp.x,hp.y,2,hp.x,hp.y,rad);
   const ringCol=hp.kind==="stump"?"96,74,50":hp.kind==="carcass"?"72,56,42":"66,84,54";
   hg.addColorStop(0,`rgba(${ringCol},${(.38*fade).toFixed(3)})`);
   hg.addColorStop(.55,`rgba(48,64,46,${(.22*fade).toFixed(3)})`);
   hg.addColorStop(1,`rgba(30,44,36,0)`);
   ctx.fillStyle=hg;ctx.beginPath();ctx.arc(hp.x,hp.y,rad,0,Math.PI*2);ctx.fill();
   // Luminous radiating mycelial hyphal filaments & decaying stump rings
   if(hp.kind==="stump"){
    ctx.strokeStyle=`rgba(148,118,86,${(.45*fade).toFixed(3)})`;ctx.lineWidth=1.4;
    ctx.beginPath();ctx.arc(hp.x,hp.y,rad*.28,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();ctx.arc(hp.x,hp.y,rad*.14,0,Math.PI*2);ctx.stroke();
   }
   ctx.strokeStyle=`hsla(${hp.hue||135} 72% 68% / ${(.24*fade).toFixed(3)})`;ctx.lineWidth=.85;
   for(let f=0;f<5;f++){
    const ang=f*(Math.PI*2/5)+(hp.seed||1)*.73,len=rad*(.62+(f%2)*.28);
    ctx.beginPath();ctx.moveTo(hp.x,hp.y);
    ctx.quadraticCurveTo(hp.x+Math.cos(ang+.35)*len*.55,hp.y+Math.sin(ang+.35)*len*.55,hp.x+Math.cos(ang)*len,hp.y+Math.sin(ang)*len);
    ctx.stroke();
   }
  }
  ctx.restore();
 }
 // Ephemeral fading centipede footprints
 const footprints=world.footprints;
 if(footprints?.length){
  ctx.save();
  for(let fi=0;fi<footprints.length;fi++){
   const fp=footprints[fi];if(!fp||!(fp.life>0))continue;
   if(fp.x<viewLeft-12||fp.x>viewRight+12||fp.y<viewTop-12||fp.y>viewBottom+12)continue;
   const alpha=Math.max(0,Math.min(1,fp.life/Math.max(1,fp.maxLife||150)));
   if(fp.inWater){
    const expand=1+(1-alpha)*2.2;
    ctx.strokeStyle=`rgba(140,235,255,${(alpha*.32).toFixed(3)})`;ctx.lineWidth=.75;
    ctx.beginPath();ctx.arc(fp.x,fp.y,fp.size*expand,0,Math.PI*2);ctx.stroke();
   }else{
    ctx.fillStyle=fp.tint==="humus"?`rgba(24,22,16,${(alpha*.52).toFixed(3)})`:fp.tint==="sand"?`rgba(218,210,175,${(alpha*.34).toFixed(3)})`:`rgba(8,18,24,${(alpha*.48).toFixed(3)})`;
    ctx.beginPath();ctx.ellipse(fp.x,fp.y,fp.size*1.15,fp.size*.62,fp.angle,0,Math.PI*2);ctx.fill();
    if(fp.tint==="humus"&&alpha>.4){
     ctx.fillStyle=`rgba(128,242,174,${((alpha-.4)*.18).toFixed(3)})`;
     ctx.beginPath();ctx.arc(fp.x,fp.y,fp.size*.55,0,Math.PI*2);ctx.fill();
    }
   }
  }
  ctx.restore();
 }
 // Bioluminescent multi-guild flora with distinct morphologies (trees, bushes, ferns, freshwater/saltwater semi-aquatics, mushrooms & fungi) and interactive rustle bend
 if(showPlants){
  const plants=habitat.plants,plantCullPad=280;
  for(let pi=0;pi<plants.length;pi++){
   const p=plants[pi];if(p.x<viewLeft-plantCullPad||p.x>viewRight+plantCullPad||p.y<viewTop-plantCullPad||p.y>viewBottom+plantCullPad)continue;
   const state=plantPhenology(p,habitat.dayLength,false,seasonIdx),hue=state.visualHue,flowering=state.tubeProgress>0,nodeById=getPlantNodeMap(p);
   const guild=p.guild||classifyPlantGuild(p.traits),t=p.traits||{};
   const isTree=guild==="lantern-canopy"||guild==="star-cypress";
   const isFungal=guild==="sporecap-fungus"||guild==="shelf-mycelium";
   const swayAmp=(.45+wind.speed*1.35)*(guild==="tide-reed"?1.65:guild==="salt-mangrove"?1.2:isTree?.72:isFungal?.2:1);
   const swayWave=Math.sin(swayTime+(p.id%97)*.31)*swayAmp;
   const rustleX=p.rustleX||0,rustleY=p.rustleY||0,rustleInt=p.rustleIntensity||0;
   const swayX=wind.vx*14+swayWave*2.2+rustleX*1.35,swayY=wind.vy*14+swayWave*1.2+rustleY*1.35;
   // Canopy shadow disc under tall trees
   if(isTree&&(t.canopyHeight??.75)>.85){
    const canopyR=(guild==="star-cypress"?36:44)+(t.canopyHeight??1)*30+Math.min(36,p.nodes.length*1.6);
    ctx.fillStyle="rgba(3,7,18,.34)";ctx.beginPath();ctx.arc(p.x+10,p.y+12,canopyR,0,Math.PI*2);ctx.fill();
   }
   // Aquatic ripple & floating base elements (freshwater lily pads vs saltwater mangrove prop roots/foam)
   if(guild==="tide-reed"){
    const rippleR=26+Math.sin(swayTime*.7+(p.id%19))*3;
    ctx.strokeStyle="rgba(128,236,255,.26)";ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(p.x,p.y,rippleR,0,Math.PI*2);ctx.stroke();
    for(let lp=0;lp<3;lp++){
     const a=lp*2.1+(p.id%11)*.4,lx=p.x+Math.cos(a)*15,ly=p.y+Math.sin(a)*15,lr=8.5+(lp%2)*2.5;
     ctx.fillStyle="rgba(42,148,136,.72)";ctx.beginPath();ctx.moveTo(lx,ly);ctx.arc(lx,ly,lr,a+.28,a+Math.PI*2-.28);ctx.closePath();ctx.fill();
     ctx.strokeStyle="rgba(122,238,214,.52)";ctx.lineWidth=1;ctx.stroke();
    }
   }else if(guild==="salt-mangrove"){
    const tideR=34+Math.sin(swayTime*.6+(p.id%23))*3.5;
    ctx.strokeStyle="rgba(164,248,238,.28)";ctx.lineWidth=1.5;ctx.setLineDash([5,6]);ctx.beginPath();ctx.arc(p.x,p.y,tideR,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
    // Arched stilt/prop roots & breathing pneumatophore pegs
    ctx.strokeStyle="#5c4a38";ctx.lineWidth=2.6;
    for(let pr=0;pr<6;pr++){
     const a=pr*(Math.PI/3)+(p.id%7)*.2,rx=p.x+Math.cos(a)*21,ry=p.y+Math.sin(a)*21;
     ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.quadraticCurveTo(p.x+Math.cos(a+.22)*13,p.y+Math.sin(a+.22)*13,rx,ry);ctx.stroke();
     ctx.fillStyle="rgba(116,178,158,.82)";ctx.beginPath();ctx.arc(rx,ry,1.9,0,Math.PI*2);ctx.fill();
    }
   }else if(guild==="shelf-mycelium"){
    // Bioluminescent subterranean/soil hyphal thread web radiating outward
    ctx.strokeStyle="hsla("+hue+" 78% 72% / .32)";ctx.lineWidth=1.1;
    for(let hy=0;hy<7;hy++){
     const a=hy*(Math.PI*2/7)+(p.id%13)*.3,len=28+(hy%3)*11;
     ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.quadraticCurveTo(p.x+Math.cos(a+.35)*len*.5,p.y+Math.sin(a+.35)*len*.5,p.x+Math.cos(a)*len,p.y+Math.sin(a)*len);ctx.stroke();
    }
   }else if(guild==="sporecap-fungus"){
    // Soft pale fairy-ring halo around clustered mushrooms
    ctx.strokeStyle="hsla("+(hue+12)+" 85% 74% / .22)";ctx.lineWidth=1.4;ctx.setLineDash([3,5]);ctx.beginPath();ctx.arc(p.x,p.y,22,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
   }
   // Bioluminescent twilight halo
   const glowAmt=Math.max(state.glow,state.twilightGlow,rustleInt*.35);
   if(glowAmt>.03){
    let radius=isTree?108:isFungal?64:74;
    for(let ni=0;ni<p.nodes.length;ni++){const nd=p.nodes[ni],rVal=Math.sqrt(nd.x*nd.x+nd.y*nd.y)*PLANT_SCALE+42;if(rVal>radius)radius=rVal}
    const glowHue=guild==="venomfern"?282:guild==="nectarbulb"?42:guild==="tide-reed"?190:guild==="salt-mangrove"?172:guild==="thornbriar"?350:guild==="sporecap-fungus"?34:guild==="shelf-mycelium"?116:guild==="star-cypress"?146:hue;
    const glow=ctx.createRadialGradient(p.x,p.y,4,p.x,p.y,radius);
    glow.addColorStop(0,"hsla("+glowHue+" 92% 68% / "+(glowAmt*.38)+")");
    glow.addColorStop(.42,"hsla("+glowHue+" 86% 54% / "+(glowAmt*.15)+")");
    glow.addColorStop(1,"hsla("+glowHue+" 80% 45% / 0)");
    ctx.save();ctx.globalCompositeOperation="screen";ctx.fillStyle=glow;ctx.beginPath();ctx.arc(p.x,p.y,radius,0,Math.PI*2);ctx.fill();ctx.restore();
   }
   let tubeCount=0;
   for(let ni=0;ni<p.nodes.length;ni++){
    const n=p.nodes[ni];
    if(n.parent==null){
     if(isTree){
      const trunkR=guild==="star-cypress"?7.5:9.2;
      ctx.fillStyle=guild==="star-cypress"?"#5c4332":"#4c3c2f";ctx.strokeStyle="rgba(210,185,150,.55)";ctx.lineWidth=1.8;
      ctx.beginPath();ctx.arc(p.x,p.y,trunkR,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.strokeStyle="rgba(120,92,68,.65)";ctx.lineWidth=1;ctx.beginPath();ctx.arc(p.x,p.y,trunkR*.52,0,Math.PI*2);ctx.stroke();
     }else if(isFungal){
      const baseR=7.2;
      ctx.fillStyle="hsla("+hue+" 55% 74% / .85)";ctx.beginPath();ctx.arc(p.x,p.y,baseR,0,Math.PI*2);ctx.fill();
     }else{
      const seedSize=Math.max(5.2,(t.leafSize||.7)*16.8*Math.min(1,.25+(p.age||0)/100));
      ctx.fillStyle="hsla("+hue+" 68% 58% / .8)";ctx.strokeStyle="hsla("+hue+" 84% 78% / .85)";ctx.lineWidth=2.4;
      ctx.beginPath();ctx.ellipse(p.x-seedSize*.45,p.y,seedSize,seedSize*.48,-.55,0,Math.PI*2);ctx.ellipse(p.x+seedSize*.45,p.y,seedSize,seedSize*.48,.55,0,Math.PI*2);ctx.fill();ctx.stroke();
     }
     continue;
    }
    const parent=nodeById.get(n.parent);if(!parent)continue;
    const growth=Math.max(.025,Math.min(1,(n.age||0)/90)),orderFlex=Math.min(1.6,(n.order||1)*.55);
    const x0=p.x+parent.x*PLANT_SCALE+(parent.parent!=null?swayX*orderFlex*.4:0),y0=p.y+parent.y*PLANT_SCALE+(parent.parent!=null?swayY*orderFlex*.4:0);
    const x=p.x+(parent.x+(n.x-parent.x)*growth)*PLANT_SCALE+swayX*orderFlex,y=p.y+(parent.y+(n.y-parent.y)*growth)*PLANT_SCALE+swayY*orderFlex;
    const leaf=Math.max(3.6,(t.leafSize||.7)*24.8*growth);
    ctx.strokeStyle=isTree?"rgba(126,98,74,.92)":guild==="thornbriar"?"hsla("+(hue-18)+" 52% 48% / .92)":isFungal?"rgba(224,218,196,.85)":"hsla("+hue+" 66% 58% / .9)";
    ctx.lineWidth=isTree?7.6:guild==="tide-reed"?4.2:isFungal?3.4:5.8;
    ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x,y);ctx.stroke();
    // Guild-distinct morphological silhouettes
    if(guild==="lantern-canopy"){
     // Scalloped broadleaf canopy clusters + glowing hanging lanterns
     ctx.fillStyle="hsla("+hue+" 72% "+(flowering?66:56)+"% / "+(.5+.3*growth)+")";
     ctx.beginPath();ctx.arc(x,y,leaf*1.12,0,Math.PI*2);ctx.arc(x+leaf*.48,y-leaf*.25,leaf*.72,0,Math.PI*2);ctx.fill();
     ctx.fillStyle="hsla("+(hue+18)+" 94% 78% / "+(.35+glowAmt*.5)+")";
     ctx.beginPath();ctx.arc(x,y+leaf*.32,Math.max(2.6,leaf*.22),0,Math.PI*2);ctx.fill();
    }else if(guild==="star-cypress"){
     // Tiered evergreen conifer needle triangles pointing radially outward
     const ang=Math.atan2(y-y0,x-x0)||n.angle,c=Math.cos(ang),s=Math.sin(ang),px=-s,py=c;
     ctx.fillStyle="hsla("+hue+" 68% 48% / "+(.65+.28*growth)+")";
     ctx.beginPath();
     ctx.moveTo(x+c*leaf*1.35,y+s*leaf*1.35);
     ctx.lineTo(x-c*leaf*.55+px*leaf*.85,y-s*leaf*.55+py*leaf*.85);
     ctx.lineTo(x-c*leaf*.55-px*leaf*.85,y-s*leaf*.55-py*leaf*.85);
     ctx.closePath();ctx.fill();
     ctx.strokeStyle="hsla("+(hue+12)+" 85% 72% / .45)";ctx.lineWidth=1.4;ctx.stroke();
    }else if(guild==="tide-reed"){
     // Slender jointed freshwater reed blades + dark brown/cyan cattail spike
     ctx.fillStyle="hsla("+hue+" 82% 66% / "+(.5+.34*growth)+")";
     ctx.beginPath();ctx.ellipse(x,y,leaf*1.72,leaf*.3,n.angle+swayWave*.06,0,Math.PI*2);ctx.fill();
     if(n.order<=2){
      ctx.fillStyle="#6c4b36";ctx.beginPath();ctx.ellipse(x,y,leaf*.52,leaf*.2,n.angle,0,Math.PI*2);ctx.fill();
     }
    }else if(guild==="salt-mangrove"){
     // Succulent scalloped halophyte leaves & buoyant sea-bladders
     ctx.fillStyle="hsla("+hue+" 74% 52% / "+(.55+.3*growth)+")";
     ctx.beginPath();ctx.ellipse(x,y,leaf*1.18,leaf*.68,n.angle,0,Math.PI*2);ctx.fill();
     ctx.fillStyle="rgba(116,246,216,.78)";ctx.beginPath();ctx.arc(x+Math.cos(n.angle)*leaf*.65,y+Math.sin(n.angle)*leaf*.65,Math.max(2.8,leaf*.26),0,Math.PI*2);ctx.fill();
    }else if(guild==="venomfern"){
     // Pinnate feather frond midrib + paired leaflets + glowing violet spore sori
     const ang=n.angle,c=Math.cos(ang),s=Math.sin(ang),px=-s,py=c;
     ctx.strokeStyle="hsla("+hue+" 78% 66% / .85)";ctx.lineWidth=2.2;
     ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x+c*leaf*.7,y+s*leaf*.7);ctx.stroke();
     ctx.fillStyle="hsla("+hue+" 78% 62% / "+(.5+.32*growth)+")";
     for(let side=-1;side<=1;side+=2){
      ctx.beginPath();ctx.ellipse(x+px*leaf*.35*side,y+py*leaf*.35*side,leaf*.65,leaf*.28,ang+side*.65,0,Math.PI*2);ctx.fill();
     }
     ctx.fillStyle="hsla("+(hue+16)+" 95% 78% / "+(.45+glowAmt*.5)+")";
     ctx.beginPath();ctx.arc(x,y,Math.max(2.6,leaf*.22),0,Math.PI*2);ctx.fill();
    }else if(guild==="thornbriar"){
     // Jagged thicket bush + prominent crimson thorns along woody stems
     ctx.fillStyle="hsla("+hue+" 62% 52% / "+(.48+.32*growth)+")";
     ctx.beginPath();ctx.ellipse(x,y,leaf*.95,leaf*.62,n.angle,0,Math.PI*2);ctx.fill();
     const mx=(x0+x)*.5,my=(y0+y)*.5,px=-(y-y0)*.28,py=(x-x0)*.28;
     ctx.strokeStyle="rgba(255,104,118,.92)";ctx.lineWidth=2.8;
     ctx.beginPath();ctx.moveTo(mx-px,my-py);ctx.lineTo(mx+px,my+py);ctx.stroke();
    }else if(guild==="nectarbulb"){
     // Flowering cushion shrub with bright star blossoms
     ctx.fillStyle="hsla("+(hue+78)+" 68% 48% / "+(.48+.3*growth)+")";
     ctx.beginPath();ctx.ellipse(x,y,leaf*1.08,leaf*.78,n.angle,0,Math.PI*2);ctx.fill();
     ctx.fillStyle="hsla("+hue+" 95% 74% / "+(.65+.28*growth)+")";
     for(let pt=0;pt<4;pt++){const pa=pt*Math.PI/2+n.angle;ctx.beginPath();ctx.arc(x+Math.cos(pa)*leaf*.38,y+Math.sin(pa)*leaf*.38,leaf*.24,0,Math.PI*2);ctx.fill()}
    }else if(guild==="sporecap-fungus"){
     // Umbrella mushroom cap with glowing rim & pale spots
     const capR=Math.max(6.5,leaf*.92);
     ctx.fillStyle="hsla("+hue+" 84% 64% / "+(.68+.26*growth)+")";
     ctx.beginPath();ctx.arc(x,y,capR,0,Math.PI*2);ctx.fill();
     ctx.strokeStyle="hsla("+(hue+16)+" 96% 84% / .78)";ctx.lineWidth=1.8;ctx.stroke();
     ctx.fillStyle="rgba(255,244,224,.88)";
     ctx.beginPath();ctx.arc(x-capR*.32,y-capR*.22,capR*.18,0,Math.PI*2);ctx.arc(x+capR*.28,y+capR*.18,capR*.14,0,Math.PI*2);ctx.arc(x+capR*.1,y-capR*.35,capR*.12,0,Math.PI*2);ctx.fill();
    }else if(guild==="shelf-mycelium"){
     // Concentric tiered shelf-bracket conks with bioluminescent growth rims
     const fanR=Math.max(6,leaf*.95);
     ctx.fillStyle="hsla("+hue+" 70% 56% / "+(.64+.26*growth)+")";
     ctx.beginPath();ctx.arc(x,y,fanR,n.angle-1.15,n.angle+1.15);ctx.closePath();ctx.fill();
     ctx.strokeStyle="hsla("+(hue+22)+" 95% 80% / .85)";ctx.lineWidth=2;
     ctx.beginPath();ctx.arc(x,y,fanR*.92,n.angle-1.1,n.angle+1.1);ctx.stroke();
    }else{
     ctx.fillStyle="hsla("+hue+" 72% "+(flowering?68:58)+"% / "+(.46+.32*growth)+")";
     ctx.beginPath();ctx.ellipse(x,y,leaf*1.15,leaf*.72,n.angle,0,Math.PI*2);ctx.fill();
    }
    if(rustleInt>.18){
     ctx.strokeStyle="rgba(220,255,235,"+Math.min(.42,rustleInt*.28).toFixed(3)+")";ctx.lineWidth=1.2;
     ctx.beginPath();ctx.arc(x,y,leaf*.65,0,Math.PI*2);ctx.stroke();
    }
    // Luminous fruit nodules (especially vivid on Nectarbulb)
    if(n.fruit&&n.fruit.food>.015){
     const fr=Math.max(5.5,leaf*.42);
     ctx.fillStyle="rgba(255,204,96,.92)";ctx.beginPath();ctx.arc(x,y,fr,0,Math.PI*2);ctx.fill();
     ctx.fillStyle="rgba(255,246,204,.95)";ctx.beginPath();ctx.arc(x-fr*.25,y-fr*.25,fr*.4,0,Math.PI*2);ctx.fill();
    }
    if(flowering&&n.order>=1&&tubeCount<12&&n.id%2===0){
     tubeCount++;const tube=state.tubeProgress,tipY=y-leaf*(.8+1.8*tube),spiralRadius=1.8+7.2*tube,turns=1+2*tube;
     ctx.save();ctx.translate(x,tipY);ctx.rotate(n.angle-.4);ctx.strokeStyle="hsla("+(hue+18)+" 92% 76% / "+(.45+.55*tube)+")";ctx.lineWidth=2.2+3.8*tube;ctx.beginPath();ctx.moveTo(0,leaf*.8);ctx.quadraticCurveTo(-leaf*.3,leaf*.15,0,-leaf*.25*tube);for(let k=0;k<=16;k++){const tk=k/16,a=tk*turns*Math.PI*2,r=spiralRadius*tk;ctx.lineTo(Math.cos(a)*r,-leaf*.25*tube+Math.sin(a)*r)}ctx.stroke();if(state.glow>.015){ctx.fillStyle="#fff0c2";ctx.beginPath();ctx.arc(0,-leaf*.25*tube,4.2+7.2*tube,0,Math.PI*2);ctx.fill()}ctx.restore();
    }
   }
   if(selectedPlantId===p.id){
    const {canopyR}=getPlantCollisionRadii(p,PLANT_SCALE),ringR=Math.max(54,canopyR+8);
    ctx.save();ctx.strokeStyle="#38f2c7";ctx.lineWidth=1.8/camera.zoom;ctx.setLineDash([7/camera.zoom,4/camera.zoom]);
    ctx.beginPath();ctx.arc(p.x,p.y,ringR,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.restore();
   }
  }
 }
 // Rustling leaf shards, petals & spores displaced by passing centipedes
 const floraParts=world.floraParticles;
 if(floraParts?.length){
  ctx.save();
  for(let i=0;i<floraParts.length;i++){
   const fp=floraParts[i];if(!fp||!(fp.life>0))continue;
   if(fp.x<viewLeft||fp.x>viewRight||fp.y<viewTop||fp.y>viewBottom)continue;
   const fade=Math.max(0,Math.min(1,fp.life/Math.max(1,fp.maxLife||30)));
   if(fp.kind==="spore"){
    ctx.fillStyle=`hsla(${fp.hue||150} 92% 76% / ${(fade*.82).toFixed(3)})`;
    ctx.beginPath();ctx.arc(fp.x,fp.y,fp.size,0,Math.PI*2);ctx.fill();
   }else if(fp.kind==="bone"){
    ctx.fillStyle=`rgba(232,236,220,${(fade*.9).toFixed(3)})`;
    ctx.beginPath();ctx.ellipse(fp.x,fp.y,fp.size*1.6,fp.size*.45,fp.rot||0,0,Math.PI*2);ctx.fill();
   }else{
    ctx.fillStyle=`hsla(${fp.hue||145} 78% ${fp.kind==="petal"?72:58}% / ${(fade*.88).toFixed(3)})`;
    ctx.beginPath();ctx.ellipse(fp.x,fp.y,fp.size*1.45,fp.size*.62,fp.rot||0,0,Math.PI*2);ctx.fill();
   }
  }
  ctx.restore();
 }
 // Glowing drifting spores
 if(habitat.spores.length){
  ctx.save();
  for(let i=0;i<habitat.spores.length;i++){
   const s=habitat.spores[i];if(s.x<viewLeft||s.x>viewRight||s.y<viewTop||s.y>viewBottom)continue;
   const gHue=s.hue??162;ctx.fillStyle="hsla("+gHue+" 90% 76% / .72)";
   ctx.beginPath();ctx.arc(s.x,s.y,1.45,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
 }
 // Clouds & localized rainstorms (drawn over terrain & flora with atmospheric rain curtains)
 for(const cloud of habitat.clouds||[]){
  if(cloud.x<viewLeft-180||cloud.x>viewRight+180||cloud.y<viewTop-90||cloud.y>viewBottom+90)continue;
  const radius=38*cloud.scale;ctx.save();ctx.globalAlpha=.10+cloud.moisture*.15;ctx.fillStyle=cloud.moisture>.76?"#8fc8e2":"#4b6e86";
  ctx.beginPath();ctx.ellipse(cloud.x,cloud.y,radius*1.9,radius*.62,0,0,Math.PI*2);ctx.ellipse(cloud.x-radius*.55,cloud.y-radius*.16,radius*.82,radius*.7,0,0,Math.PI*2);ctx.ellipse(cloud.x+radius*.42,cloud.y-radius*.22,radius*.94,radius*.78,0,0,Math.PI*2);ctx.fill();
  ctx.restore();
 }
 for(const st of habitat.storms||[]){
  if(st.x<viewLeft-st.radius||st.x>viewRight+st.radius||st.y<viewTop-st.radius||st.y>viewBottom+st.radius)continue;
  const fade=Math.min(1,st.life/160,(st.maxLife-st.life+1)/140);
  ctx.save();
  const mist=ctx.createRadialGradient(st.x,st.y,st.radius*.12,st.x,st.y,st.radius);
  mist.addColorStop(0,"rgba(18,52,82,"+(.38*st.intensity*fade)+")");
  mist.addColorStop(.6,"rgba(14,42,72,"+(.22*st.intensity*fade)+")");
  mist.addColorStop(1,"rgba(10,28,50,0)");
  ctx.fillStyle=mist;ctx.beginPath();ctx.arc(st.x,st.y,st.radius,0,Math.PI*2);ctx.fill();
  // Wind-slanted luminous rain streaks
  const slantX=wind.vx*24,slantY=14+wind.vy*18;
  ctx.strokeStyle="rgba(122,226,255,"+(.46*st.intensity*fade)+")";ctx.lineWidth=Math.max(.85,1.1/camera.zoom);
  ctx.beginPath();
  for(let k=0;k<22;k++){
   const ang=(k*2.39996+st.id)%(Math.PI*2),rad=st.radius*.82*Math.sqrt((k+.5)/22);
   const dropPhase=((habitat.clock*.85+k*19+st.id*7)%24)/24;
   const rx=st.x+Math.cos(ang)*rad+slantX*dropPhase,ry=st.y+Math.sin(ang)*rad+slantY*dropPhase;
   ctx.moveTo(rx,ry);ctx.lineTo(rx+slantX*.45,ry+slantY*.45);
  }
  ctx.stroke();
  if(st.flash>.1){ctx.fillStyle="rgba(195,244,255,"+(st.flash*.18*fade)+")";ctx.beginPath();ctx.arc(st.x,st.y,st.radius*.65,0,Math.PI*2);ctx.fill()}
  ctx.restore();
 }
 // Twilight day/night atmospheric veil
 ctx.fillStyle="rgba(4,9,24,"+(1-skyClimate.daylight)*.28+")";ctx.fillRect(0,0,worldW,worldH);ctx.fillStyle="rgba(170,224,255,"+(skyClimate.daylight*.045)+")";ctx.fillRect(0,0,worldW,worldH);
 for(const chunk of world.meatChunks||[]){
  if(chunk.x<viewLeft-24||chunk.x>viewRight+24||chunk.y<viewTop-24||chunk.y>viewBottom+24)continue;
  const rot=chunk.rot||0,stage=chunk.stage||(rot>.66?"brown":rot>.33?"spoiled":"fresh");
  const dur=Math.max(1,chunk.phaseDuration||360),rem=chunk.phaseRemaining!=null?chunk.phaseRemaining:dur*(1-Math.min(1,rot*3%1));
  const frac=Math.max(0,Math.min(1,rem/dur));
  const shrink=stage==="brown"?(.78+.22*frac):stage==="spoiled"?(.90+.10*frac):1;
  const fade=stage==="brown"?Math.max(.28,Math.min(1,frac*2.2+.25)):1;
  const cr=Math.max(1.8,chunk.radius*shrink);
  ctx.save();ctx.globalAlpha=fade;
  if(stage==="fresh"){
   ctx.fillStyle="#ba4d45";ctx.strokeStyle="rgba(255,186,166,.72)";
  }else if(stage==="spoiled"){
   ctx.fillStyle="#4b9846";ctx.strokeStyle="rgba(162,244,126,.78)";
  }else{
   ctx.fillStyle="#734a2e";ctx.strokeStyle="rgba(208,148,96,.72)";
  }
  ctx.lineWidth=.85;
  ctx.beginPath();ctx.ellipse(chunk.x,chunk.y,cr*1.25,cr*.78,(chunk.age||0)*.015,0,Math.PI*2);ctx.fill();ctx.stroke();
  if(stage==="fresh"){
   ctx.fillStyle="rgba(238,142,130,.58)";
   ctx.beginPath();ctx.arc(chunk.x-cr*.22,chunk.y-cr*.1,Math.max(.7,cr*.28),0,Math.PI*2);ctx.fill();
  }else if(stage==="spoiled"){
   ctx.fillStyle="rgba(164,248,116,.84)";
   ctx.beginPath();ctx.arc(chunk.x+cr*.32,chunk.y-cr*.18,Math.max(.8,cr*.26),0,Math.PI*2);ctx.arc(chunk.x-cr*.35,chunk.y+cr*.16,Math.max(.65,cr*.2),0,Math.PI*2);ctx.fill();
  }else{
   ctx.fillStyle="rgba(196,142,92,.72)";
   ctx.beginPath();ctx.arc(chunk.x+cr*.28,chunk.y+cr*.14,Math.max(.75,cr*.24),0,Math.PI*2);ctx.arc(chunk.x-cr*.28,chunk.y-cr*.16,Math.max(.65,cr*.18),0,Math.PI*2);ctx.fill();
  }
  const ringR=Math.max(5.2,chunk.radius*1.75+2.6);
  const ringW=Math.max(1.25,Math.min(2.6,1.85/Math.max(.55,camera.zoom)));
  ctx.lineCap="round";
  ctx.lineWidth=ringW;
  ctx.strokeStyle="rgba(6,11,18,.78)";
  ctx.beginPath();ctx.arc(chunk.x,chunk.y,ringR,0,Math.PI*2);ctx.stroke();
  if(frac>.005){
   ctx.strokeStyle=stage==="fresh"?"#ff7366":stage==="spoiled"?"#72f25c":"#d9954c";
   ctx.beginPath();ctx.arc(chunk.x,chunk.y,ringR,-Math.PI/2,-Math.PI/2+Math.PI*2*frac);ctx.stroke();
  }
  ctx.restore();
 }
 // Seismic tremor shockwave rings
 for(const tr of world.tremors||[]){
  if(!tr||!(tr.life>0))continue;
  if(tr.x<viewLeft-tr.radius||tr.x>viewRight+tr.radius||tr.y<viewTop-tr.radius||tr.y>viewBottom+tr.radius)continue;
  const prog=1-Math.max(0,Math.min(1,tr.life/Math.max(1,tr.maxLife||20)));
  const rad=tr.radius*(.2+.8*prog);
  ctx.save();ctx.strokeStyle="rgba(220,248,236,"+((1-prog)*.28*(tr.strength||1)).toFixed(3)+")";ctx.lineWidth=Math.max(1,1.6/Math.max(.5,camera.zoom));
  ctx.beginPath();ctx.arc(tr.x,tr.y,rad,0,Math.PI*2);ctx.stroke();ctx.restore();
 }
 // Nests & curled incubation cup + speckled eggs
 for(const nest of world.nests||[]){
  if(nest.x<viewLeft-nest.radius-20||nest.x>viewRight+nest.radius+20||nest.y<viewTop-nest.radius-20||nest.y>viewBottom+nest.radius+20)continue;
  const warmth=Math.max(0,Math.min(1,nest.warmth??.5)),alerting=(world.tick-(nest.alertTick??-999))<35;
  ctx.save();
  const ng=ctx.createRadialGradient(nest.x,nest.y,2,nest.x,nest.y,nest.radius*1.2);
  ng.addColorStop(0,"rgba(255,204,116,"+(.12+warmth*.26).toFixed(3)+")");
  ng.addColorStop(.65,"rgba(116,84,54,.28)");
  ng.addColorStop(1,"rgba(30,22,16,0)");
  ctx.fillStyle=ng;ctx.beginPath();ctx.arc(nest.x,nest.y,nest.radius*1.2,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=alerting?"rgba(255,108,92,.72)":"rgba(196,154,102,.52)";ctx.lineWidth=alerting?1.8:1.2;ctx.setLineDash([5,4]);
  ctx.beginPath();ctx.arc(nest.x,nest.y,nest.radius*.82,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
  ctx.restore();
 }
 for(const egg of world.eggs||[]){
  if(egg.x<viewLeft-16||egg.x>viewRight+16||egg.y<viewTop-16||egg.y>viewBottom+16)continue;
  const prog=Math.max(0,Math.min(1,egg.incubationProgress||0)),massFrac=Math.max(.35,Math.min(1,(egg.mass||.3)/Math.max(.05,egg.initialMass||.3)));
  const er=Math.max(2.2,(egg.radius||4)*(.7+.3*massFrac)),hue=egg.hue??160;
  ctx.save();
  ctx.fillStyle="hsla("+hue+" 42% "+(66+prog*16)+"% / .92)";ctx.strokeStyle="rgba(255,234,178,.85)";ctx.lineWidth=.9;
  ctx.beginPath();ctx.ellipse(egg.x,egg.y,er*1.12,er*.82,(egg.id%7)*.45,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle="rgba(255,212,118,"+(.22+prog*.55).toFixed(3)+")";
  ctx.beginPath();ctx.arc(egg.x,egg.y,er*.45,0,Math.PI*2);ctx.fill();
  if(prog>.72){
   ctx.strokeStyle="rgba(34,24,18,.82)";ctx.lineWidth=.8;
   ctx.beginPath();ctx.moveTo(egg.x-er*.45,egg.y-er*.18);ctx.lineTo(egg.x,egg.y+er*.08);ctx.lineTo(egg.x+er*.42,egg.y-er*.22);ctx.stroke();
  }
  ctx.restore();
 }
 for(const pod of world.fallenFruits||[]){
  if(pod.x<viewLeft-16||pod.x>viewRight+16||pod.y<viewTop-16||pod.y>viewBottom+16)continue;
  const fr=Math.max(2.2,(pod.radius||4)*Math.max(.55,Math.min(1,(pod.food||.3)/.32)));
  ctx.save();ctx.fillStyle="hsla("+(pod.hue??44)+" 92% 66% / .92)";ctx.strokeStyle="rgba(255,244,186,.8)";ctx.lineWidth=.85;
  ctx.beginPath();ctx.arc(pod.x,pod.y,fr,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle="rgba(255,252,226,.85)";ctx.beginPath();ctx.arc(pod.x-fr*.28,pod.y-fr*.28,fr*.34,0,Math.PI*2);ctx.fill();ctx.restore();
 }
 for(const sp of world.splashDroplets||[]){
  if(!sp||!(sp.life>0))continue;
  if(sp.x<viewLeft-10||sp.x>viewRight+10||sp.y<viewTop-10||sp.y>viewBottom+10)continue;
  const a=Math.max(0,Math.min(1,sp.life/Math.max(1,sp.maxLife||18)));
  ctx.fillStyle="rgba(164,242,255,"+(a*.78).toFixed(3)+")";ctx.beginPath();ctx.arc(sp.x,sp.y,sp.size||1.6,0,Math.PI*2);ctx.fill();
 }
 const agentById=sharedMaps?.agentById||new Map();
 let plantDrawById=sharedMaps?.plantLookup;
 if(!plantDrawById){plantDrawById=new Map();for(let i=0;i<habitat.plants.length;i++){const p=habitat.plants[i];plantDrawById.set(-(p.id||i+1),p)}}
 let livingCount=0,coldAffected=0,injuredCount=0,elderCount=0,ancientCount=0;const nowPulse=Math.sin(performance.now()*.012)*.5+.5;
 const deferredRiders=[];
 const drawCentipedeAgent=(a)=>{
  const ascTier=a.ascensionTier||0;
  const cullPad=ascTier>=3?1600:ascTier===2?640:ascTier===1?240:60;
  if(a.x<viewLeft-cullPad||a.x>viewRight+cullPad||a.y<viewTop-cullPad||a.y>viewBottom+cullPad)return;
  if(a.activity==="feeding"&&!a.dead){const target=plantDrawById.get(a.activityTarget),node=target?getPlantNodeMap(target).get(a.activityNodeTarget):null,point=target&&node?{x:target.x+node.x*PLANT_SCALE,y:target.y+node.y*PLANT_SCALE}:target,radius=Math.max(9,(a.radius||3)*(a.massScale||1)+6);if(target&&point){const dx=a.x-point.x,dy=a.y-point.y,d=Math.sqrt(dx*dx+dy*dy)||1,approaching=d<260,progress=Math.max(0,Math.min(1,a.feedProgress||0)),pulse=(a.feedPulse||0)*nowPulse;ctx.save();ctx.lineWidth=1.7;ctx.strokeStyle="rgba(0,0,0,.9)";ctx.beginPath();ctx.arc(a.x,a.y,radius,0,Math.PI*2);ctx.stroke();if(progress>0){ctx.strokeStyle="rgba(18,92,43,"+(.35+progress*.55)+")";ctx.lineCap="round";ctx.beginPath();ctx.arc(a.x,a.y,radius,-Math.PI/2,-Math.PI/2+Math.PI*2*progress);ctx.stroke()}if(pulse>.02){ctx.strokeStyle="rgba(95,255,125,"+(.2+pulse*.8)+")";ctx.lineWidth=1.8+pulse*1.2;ctx.beginPath();ctx.arc(a.x,a.y,radius,0,Math.PI*2);ctx.stroke()}ctx.restore();const edge=radius+1,plantEdge=Math.max(8,target.traits.leafSize*8),available=Math.max(0,d-edge-plantEdge),start=d-edge,end=plantEdge;if(approaching&&available>1){ctx.strokeStyle="rgba(28,105,49,"+(Math.max(.22,1-d/260)*.8)+")";ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(a.x-dx/d*start,a.y-dy/d*start);ctx.lineTo(a.x-dx/d*end,a.y-dy/d*end);ctx.stroke()}}}
  const flash=a.impactFlash,flashAge=flash?world.tick-flash.tick:99;
  if(flash&&flashAge>=0&&flashAge<6){ctx.save();ctx.globalAlpha=(1-flashAge/6)*.72;ctx.translate(flash.x,flash.y);const strength=Math.min(1.8,flash.impulse||.1),radius=1.8+strength*.9+flashAge*.45;ctx.strokeStyle="#e8f8ff";ctx.lineWidth=.65+strength*.2;ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.stroke();for(let spark=0;spark<4;spark++){const theta=spark*Math.PI*2/5+flashAge*.13;ctx.beginPath();ctx.moveTo(Math.cos(theta)*radius*.45,Math.sin(theta)*radius*.45);ctx.lineTo(Math.cos(theta)*(radius+1.5+strength),Math.sin(theta)*(radius+1.5+strength));ctx.stroke()}ctx.restore()}
  const angle=Math.atan2(a.vy,a.vx),p=a.phenotype||phenotype(a.traits),scale=a.massScale||1,r=Math.max(1.5,p.radius*scale),dead=!!a.dead,rot=dead?(a.rot||0):0,decompStage=dead?(a.decompStage||"fresh"):null,hue=((a.traits.hue||195)+(a.traits.speed||1)*17)%360,body=dead?(decompStage==="skeletal"?"#a6afa2":decompStage==="fungal-decay"?"#56634f":decompStage==="autolysis"?"#575343":"#69777b"):"hsl("+hue+" "+(ascTier>=3?82:ascTier===2?70:55)+"% "+(ascTier>=3?62:ascTier===2?54:48)+"%)",trail=a.segmentTrail||[],count=Math.max(1,Math.min(80,a.fusionRenderSegments??a.segments??1)),spriteIndex=Math.min(36,(a.spriteSeed??18)+Math.floor((count-1)/2)),atlasTile=segmentAtlasReady?atlasTileCanvases[spriteIndex]:null;
  const branch=a.morphology?.branch??0,gait=a.gaitPhase??0,drawLegs=!dead&&r*camera.zoom>=2.2,fullJoints=drawLegs&&r*camera.zoom>=4.2;
  ctx.save();
  if(dead){const fadeOut=Math.max(.18,.62-rot*.36);ctx.globalAlpha=fadeOut;if(rot>.06){const auraR=r*(1.8+rot*1.5);const cg=ctx.createRadialGradient(a.x,a.y,r*.2,a.x,a.y,auraR);cg.addColorStop(0,decompStage==="skeletal"?"rgba(155,165,140,.22)":"rgba(108,162,92,.28)");cg.addColorStop(1,"rgba(60,92,54,0)");ctx.fillStyle=cg;ctx.beginPath();ctx.arc(a.x,a.y,auraR,0,Math.PI*2);ctx.fill()}}
  if(!dead&&ascTier>=2){const auraR=r*(ascTier>=3?2.45:1.85);ctx.save();ctx.globalCompositeOperation="screen";const ag=ctx.createRadialGradient(a.x,a.y,r*.18,a.x,a.y,auraR);if(ascTier>=3){ag.addColorStop(0,"rgba(128,250,255,.42)");ag.addColorStop(.5,"rgba(255,214,102,.22)");ag.addColorStop(1,"rgba(128,250,255,0)")}else{ag.addColorStop(0,"rgba(255,218,128,.3)");ag.addColorStop(.55,"rgba(72,240,198,.14)");ag.addColorStop(1,"rgba(72,240,198,0)")}ctx.fillStyle=ag;ctx.beginPath();ctx.arc(a.x,a.y,auraR,0,Math.PI*2);ctx.fill();ctx.restore()}
  ctx.fillStyle=body;ctx.strokeStyle=dead?(decompStage==="skeletal"?"#d4ded0":"#9aa5a7"):(ascTier>=3?"rgba(255,232,148,.85)":ascTier===2?"rgba(255,224,158,.72)":"rgba(230,255,250,.62)");ctx.lineWidth=ascTier>=3?1.2:ascTier===2?.9:.7;
  const segs=a.bodySegments,segAges=a.segmentAges,segHpArr=a.segmentHealth,invMaxSeg=1/Math.max(1,count-1);
  for(let n=count-1;n>=1;n--){
   const pt=segs?.[n]||sampleCentipedeTrail(trail,n*r*.56),prev=segs?.[n-1]||sampleCentipedeTrail(trail,(n-1)*r*.56),segAngle=pt.angle!=null?pt.angle+Math.PI:Math.atan2(prev.y-pt.y,prev.x-pt.x);
   const segHp=(!dead&&Array.isArray(segHpArr))?(segHpArr[n]??1):1,segDmg=Math.max(0,1-segHp);
   ctx.save();ctx.translate(pt.x,pt.y);ctx.rotate(segAngle);
   if(segDmg>.55){const jitter=Math.sin(world.tick*.9+n*2.3)*r*.04*segDmg;ctx.translate(0,jitter)}
   const taper=1-.3*(n*invMaxSeg),segDiam=r*1.06*taper*(dead?Math.max(.55,1-rot*.35):1),segR=segDiam*.42;
   // Procedural two-jointed legs matching each segment's size, taper, gait wave, morphology branch & health
   if(drawLegs){
    const legLen=segDiam*(branch===1?.78:branch===2?.72:branch===5?.66:.64)*(0.55+.45*segHp);
    const legW=Math.max(.55,segDiam*(branch===0?.11:.085));
    const isTail=n===count-1;
    const legColor=branch===0?"rgba(195,165,120,.88)":branch===1?"rgba(128,236,248,.84)":branch===2?"rgba(248,148,136,.88)":branch===3?"rgba(136,242,162,.84)":branch===5?"rgba(176,228,255,.9)":(ascTier>=2?"rgba(255,216,120,.88)":"hsla("+hue+" 68% 66% / .85)");
    ctx.strokeStyle=segHp<.45?"rgba(255,112,96,.85)":legColor;ctx.lineWidth=legW;ctx.lineCap="round";ctx.lineJoin="round";
    for(let side=-1;side<=1;side+=2){
     if(segHp<.24&&((n+side)&1)===0)continue;
     const phase=gait-n*.72+(side>0?Math.PI:0);
     const swing=Math.sin(phase)*(branch===1?.52:.4)*(segHp<.5?.45:1);
     const rootX=-segR*.1,rootY=side*segR*.72;
     const kneeX=rootX+Math.sin(swing)*legLen*.58-(isTail?legLen*.32:0),kneeY=rootY+side*legLen*.56;
     const tipX=kneeX+(Math.sin(swing)*legLen*.35-(isTail?legLen*.75:legLen*.32)),tipY=kneeY+side*(isTail?legLen*.25:legLen*.48);
     ctx.beginPath();ctx.moveTo(rootX,rootY);ctx.lineTo(kneeX,kneeY);
     if(fullJoints){ctx.lineTo(tipX,tipY)}ctx.stroke();
     if(fullJoints&&branch===1){
      ctx.fillStyle="rgba(116,228,242,.38)";ctx.beginPath();ctx.ellipse((kneeX+tipX)*.5,(kneeY+tipY)*.5,legLen*.32,legW*.95,Math.atan2(tipY-kneeY,tipX-kneeX),0,Math.PI*2);ctx.fill();
     }else if(fullJoints&&branch===2){
      ctx.strokeStyle="rgba(255,118,128,.85)";ctx.lineWidth=Math.max(.5,legW*.65);ctx.beginPath();ctx.moveTo(kneeX,kneeY);ctx.lineTo(kneeX-legLen*.28,kneeY+side*legLen*.15);ctx.stroke();ctx.strokeStyle=legColor;ctx.lineWidth=legW;
     }
    }
    if(isTail&&fullJoints){
     // Terminal tail cerci
     ctx.strokeStyle=ascTier>=2?"#ffd978":legColor;ctx.lineWidth=Math.max(.6,legW*.9);
     ctx.beginPath();ctx.moveTo(-segR*.65,-segR*.22);ctx.quadraticCurveTo(-segR*1.45,-segR*.55,-segR*1.95,-segR*.35);ctx.moveTo(-segR*.65,segR*.22);ctx.quadraticCurveTo(-segR*1.45,segR*.55,-segR*1.95,segR*.35);ctx.stroke();
    }
   }
   const evolvedSprite=getCentipedeSprite(centipedeSpriteIndex(a.morphology,segAges?.[n]??Math.max(0,a.age-n*85)));
   ctx.fillStyle=body;ctx.strokeStyle=dead?(decompStage==="skeletal"?"#d4ded0":"#9aa5a7"):(ascTier>=3?"rgba(255,232,148,.85)":ascTier===2?"rgba(255,224,158,.72)":"rgba(230,255,250,.62)");ctx.lineWidth=ascTier>=3?1.2:ascTier===2?.9:.7;
   if(evolvedSprite)ctx.drawImage(evolvedSprite,-segDiam*.5,-segDiam*.5,segDiam,segDiam);
   else if(atlasTile)ctx.drawImage(atlasTile,-segDiam*.5,-segDiam*.5,segDiam,segDiam);
   else{ctx.beginPath();ctx.ellipse(0,0,segR*1.08,segR*.88,0,0,Math.PI*2);ctx.fill();ctx.stroke()}
   // Increasing physical damage cracks & oozing fractures (strictly visual, zero bars/numbers)
   if(segDmg>.10&&!dead){
    ctx.fillStyle="rgba(18,6,10,"+(segDmg*.54).toFixed(3)+")";
    ctx.beginPath();ctx.ellipse(0,0,segR*.95,segR*.76,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="rgba(255,92,76,"+Math.min(.95,.28+segDmg*.72).toFixed(3)+")";
    ctx.lineWidth=Math.max(.65,segR*(.12+segDmg*.16));ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(-segR*.48,-segR*.42);ctx.lineTo(segR*.06,segR*.08);ctx.lineTo(segR*.52,segR*.38);
    if(segDmg>.34){ctx.moveTo(segR*.34,-segR*.48);ctx.lineTo(-segR*.05,segR*.02);ctx.lineTo(-segR*.38,segR*.48)}
    if(segDmg>.58){ctx.moveTo(-segR*.18,-segR*.62);ctx.lineTo(0,0);ctx.lineTo(segR*.15,segR*.62)}
    ctx.stroke();
    if(segDmg>.55){
     ctx.strokeStyle="rgba(255,196,92,"+(.45+nowPulse*.42).toFixed(3)+")";ctx.lineWidth=Math.max(.75,segR*.14);
     ctx.beginPath();ctx.arc(0,0,segR*.95,-.5,.5);ctx.stroke();
    }
   }
   ctx.restore()
  }
  ctx.save();ctx.translate(a.x,a.y);ctx.rotate(angle);ctx.fillStyle=body;const eat=!dead?Math.max(0,Math.min(1,a.eatAnim||0)):0,chomp=eat>.02?Math.sin((a.eatPhase||0)*2.4):0,lunge=eat*Math.max(0,chomp)*r*.18,squash=1+eat*chomp*.12,headDiam=r*1.18*(dead?Math.max(.6,1-rot*.3):1),headR=headDiam*.42,evolvedHead=getCentipedeSprite(centipedeSpriteIndex(a.morphology,segAges?.[0]??a.age));
  ctx.save();if(eat>.02){ctx.translate(lunge,0);ctx.scale(squash,2-squash)}
  if(dead&&decompStage==="skeletal"){ctx.strokeStyle="rgba(218,228,214,.75)";ctx.lineWidth=1.1;ctx.beginPath();ctx.ellipse(0,0,headR*1.15,headR*.82,0,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(-headR*.6,-headR*.4);ctx.lineTo(headR*.6,headR*.4);ctx.moveTo(-headR*.6,headR*.4);ctx.lineTo(headR*.6,-headR*.4);ctx.stroke()}
  else if(evolvedHead)ctx.drawImage(evolvedHead,-headDiam*.5,-headDiam*.5,headDiam,headDiam);
  else if(atlasTile)ctx.drawImage(atlasTile,-headDiam*.5,-headDiam*.5,headDiam,headDiam);
  else{ctx.beginPath();ctx.ellipse(0,0,headR*1.3,headR*.92,0,0,Math.PI*2);ctx.fill();ctx.stroke()}
  if(!dead&&(a.health??1)<.82){
   const hdmg=Math.max(0,1-(a.health??1));
   ctx.strokeStyle="rgba(255,96,78,"+Math.min(.85,hdmg*.85).toFixed(3)+")";ctx.lineWidth=Math.max(.6,headR*.11);
   ctx.beginPath();ctx.moveTo(-headR*.35,-headR*.32);ctx.lineTo(headR*.22,headR*.16);ctx.stroke();
  }
  if(!dead){ctx.fillStyle=ascTier>=3?"#fff4b8":"#eafff7";ctx.beginPath();ctx.arc(headR*.62,-headR*.36,Math.max(.55,headR*.18),0,Math.PI*2);ctx.arc(headR*.62,headR*.36,Math.max(.55,headR*.18),0,Math.PI*2);ctx.fill();ctx.fillStyle="#06121b";ctx.beginPath();ctx.arc(headR*.68,-headR*.36,Math.max(.25,headR*.08),0,Math.PI*2);ctx.arc(headR*.68,headR*.36,Math.max(.25,headR*.08),0,Math.PI*2);ctx.fill();ctx.strokeStyle=ascTier>=2?"#ffd978":body;ctx.lineWidth=Math.max(.65,headR*.12);ctx.beginPath();ctx.moveTo(headR*.82,-headR*.42);ctx.lineTo(headR*1.75,-headR*1.02);ctx.moveTo(headR*.82,headR*.42);ctx.lineTo(headR*1.75,headR*1.02);ctx.stroke()}
  ctx.restore();
  if(dead&&(decompStage==="fungal-decay"||decompStage==="skeletal"||(a.fungalColonized||0)>.18)){const fSeed=a.fungalSeed||.35,hySpread=r*(.85+rot*.75);ctx.strokeStyle="rgba(164,242,178,.58)";ctx.lineWidth=.9;for(let h=0;h<5;h++){const ha=h*(Math.PI*2/5)+fSeed*6.28,hl=hySpread*(.7+(h%2)*.4);ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(Math.cos(ha+.3)*hl*.5,Math.sin(ha+.3)*hl*.5,Math.cos(ha)*hl,Math.sin(ha)*hl);ctx.stroke();if(decompStage==="fungal-decay"&&h%2===0){const mx=Math.cos(ha)*hl*.65,my=Math.sin(ha)*hl*.65;ctx.fillStyle=h===0?"#f4b982":"#b6f5c2";ctx.beginPath();ctx.arc(mx,my,Math.max(1.8,r*.24),0,Math.PI*2);ctx.fill()}}}
  if(dead&&rot>.12&&rot<.92){const wispPhase=(world.tick*.08+(a.id%17))%12;ctx.fillStyle="rgba(156,228,154,"+(.38*(1-wispPhase/12)).toFixed(3)+")";ctx.beginPath();ctx.arc(Math.sin(wispPhase)*r*.35,-r*.4-wispPhase*1.1,Math.max(1.2,r*.16),0,Math.PI*2);ctx.fill()}
  if(!dead){const eatColor=a.eatColor||"#88ffb8",jawSpread=eat>.02?(.14+(.5-chomp*.5)*.72*eat):.18;ctx.strokeStyle=eat>.05?eatColor:(ascTier>=2?"#ffd978":body);ctx.lineWidth=Math.max(.8,headR*(eat>.05?.22:.14));ctx.lineCap="round";ctx.beginPath();ctx.moveTo(headR*.88,-headR*.26);ctx.quadraticCurveTo(headR*1.45,-headR*(.38+jawSpread*.48),headR*1.78,-headR*(.08+jawSpread*.32));ctx.moveTo(headR*.88,headR*.26);ctx.quadraticCurveTo(headR*1.45,headR*(.38+jawSpread*.48),headR*1.78,headR*(.08+jawSpread*.32));ctx.stroke();if(eat>.04){const mx=headR*1.65+lunge;ctx.save();ctx.globalAlpha=Math.min(1,eat*.95);ctx.strokeStyle=eatColor;ctx.lineWidth=Math.max(.85,headR*.15);const arcR=headR*(.45+(1-eat)*.85);ctx.beginPath();ctx.arc(mx,0,arcR,-.8,.8);ctx.stroke();ctx.fillStyle=eatColor;for(let sp=0;sp<4;sp++){const ang=(sp-1.5)*.45+chomp*.25,dist=headR*(.35+(1-eat)*1.2+(sp%2)*.28);ctx.beginPath();ctx.arc(mx+Math.cos(ang)*dist,Math.sin(ang)*dist,Math.max(.75,headR*.15*eat),0,Math.PI*2);ctx.fill()}ctx.restore()}}
  if(!dead&&a.carriedSeeds?.length){ctx.fillStyle="#ffca64";ctx.beginPath();ctx.arc(-headR*1.2,0,Math.max(1,headR*.26),0,Math.PI*2);ctx.fill()}
  if(a.toxinLoad>.08&&!dead){ctx.strokeStyle="#c97dff";ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,r+3.5,0,Math.PI*2*a.toxinLoad);ctx.stroke()}
  if(a.injury>.05&&!dead){ctx.strokeStyle="#ff6b67";ctx.beginPath();ctx.arc(0,0,r+2,0,Math.PI*2*(1-a.health));ctx.stroke()}
  if(!dead&&a.constrictedBy!=null){
   const squeezeR=r*(1.3+.18*nowPulse);
   ctx.strokeStyle="rgba(255,78,86,.88)";ctx.lineWidth=Math.max(1.2,r*.2);ctx.setLineDash([4,3]);ctx.beginPath();ctx.arc(0,0,squeezeR,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
  }
  if(showVectors){ctx.strokeStyle="rgba(210,240,240,.35)";ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(a.vx*9,a.vy*9);ctx.stroke()}
  if(selected===a.id){ctx.strokeStyle="#fff";ctx.lineWidth=1.5/Math.max(.4,camera.zoom);ctx.beginPath();ctx.arc(0,0,r+6,0,Math.PI*2);ctx.stroke()}
  ctx.restore();
  if(!dead&&ascTier>=2&&r*camera.zoom>=2.2){ctx.save();const lblSize=Math.max(10,Math.min(44,11/camera.zoom)),lblY=a.y-r-10/camera.zoom,lbl=ascTier>=3?"ANCIENT":"ELDER";ctx.font="bold "+lblSize+"px ui-monospace,monospace";ctx.textAlign="center";ctx.lineJoin="round";ctx.strokeStyle="rgba(4,10,20,.88)";ctx.lineWidth=Math.max(1.6,2.8/camera.zoom);ctx.strokeText(lbl,a.x,lblY);ctx.fillStyle=ascTier>=3?"#7ef8ff":"#ffd978";ctx.fillText(lbl,a.x,lblY);ctx.restore()}
  ctx.restore();
 };
 for(let ai=0;ai<agentCount;ai++){const a=agents[ai];if(!sharedMaps?.agentById)agentById.set(a.id,a);const ascTier=a.ascensionTier||0;if(!a.dead){livingCount++;if((a.coldStress||0)>.08)coldAffected++;if((a.injury||0)>.05)injuredCount++;if(a.lifeStage==="elder")elderCount++;else if(a.lifeStage==="ancient")ancientCount++}if(showVision&&!a.dead&&a.senses?.length){const rays=a.senses;let hasVis=false;for(let ri=0;ri<rays.length;ri++)if(rays[ri].confidence>0){hasVis=true;break}if(hasVis){ctx.save();ctx.globalAlpha=.10;ctx.fillStyle="#7de7ff";ctx.beginPath();const first=rays[0],lastRay=rays[rays.length-1],coneRange=first.maxRange||settings.perception;ctx.moveTo(a.x,a.y);ctx.lineTo(a.x+Math.cos(first.rayAngle??0)*coneRange,a.y+Math.sin(first.rayAngle??0)*coneRange);ctx.lineTo(a.x+Math.cos(lastRay.rayAngle??0)*coneRange,a.y+Math.sin(lastRay.rayAngle??0)*coneRange);ctx.closePath();ctx.fill();ctx.globalAlpha=.78;for(let ri=0;ri<rays.length;ri++){const ray=rays[ri];ctx.strokeStyle=ray.visible?(ray.kind==="plant"?"#8bff9c":ray.kind==="water"?"#65cfff":"#ffb36b"):"rgba(116,211,235,.42)";ctx.lineWidth=ray.visible?1.25:.65;ctx.beginPath();ctx.moveTo(ray.startX??a.x,ray.startY??a.y);ctx.lineTo(ray.endX??a.x,ray.endY??a.y);ctx.stroke()}ctx.restore()}}if(a.ridingParentId!=null&&!a.dead){deferredRiders.push(a);continue}drawCentipedeAgent(a)}
 for(let ri=0;ri<deferredRiders.length;ri++)drawCentipedeAgent(deferredRiders[ri]);
 for(const hit of world.combatEvents||[]){const age=Math.max(0,world.tick-hit.tick);if(age>8)continue;const fade=1-age/8,r=hit.radius||5;ctx.save();ctx.globalAlpha=fade*.9;ctx.translate(hit.x,hit.y);ctx.rotate(hit.angle||0);ctx.strokeStyle=hit.severed?"#ff3948":hit.wrestleNeckBite?"#ff9848":"#fff0ad";ctx.fillStyle=hit.severed?"rgba(255,42,54,.34)":"rgba(255,221,126,.28)";ctx.lineWidth=Math.max(.8,2.4-age*.2);ctx.beginPath();ctx.arc(0,0,r*(.35+age*.16),0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle=hit.severed?"#ff5961":"#fff7d2";ctx.beginPath();ctx.arc(0,0,Math.max(1.2,r*.24*(1-age*.07)),0,Math.PI*2);ctx.fill();ctx.strokeStyle=hit.severed?"#ff8990":"#fff8d8";ctx.lineWidth=Math.max(.7,1.8-age*.16);for(let ray=0;ray<7;ray++){const a=ray*Math.PI*2/7+(ray%2?1:-1)*age*.13,len=r*(1.05+Math.max(0,3-age)*.17);ctx.beginPath();ctx.moveTo(Math.cos(a)*r*.22,Math.sin(a)*r*.22);ctx.lineTo(Math.cos(a)*len,Math.sin(a)*len);ctx.stroke()}ctx.strokeStyle=hit.severed?"#ff1e37":"#fff4c2";ctx.lineWidth=Math.max(1,2.8-age*.22);ctx.beginPath();ctx.moveTo(-r*.72,-r*.12);ctx.lineTo(r*(.9+age*.08),r*.12);ctx.stroke();if(hit.severed){ctx.strokeStyle="#ff5961";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-r,-r*.7);ctx.lineTo(r,r*.7);ctx.moveTo(-r,r*.7);ctx.lineTo(r,-r*.7);ctx.stroke()}ctx.restore()}
 for(let i=0;i<agentCount;i++){const a=agents[i];if(a.attachedPrey!=null){const prey=agentById.get(a.attachedPrey);if(prey){ctx.strokeStyle="rgba(239,185,116,.55)";ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(prey.x,prey.y);ctx.stroke()}}if(!a.dead&&a.jawLatch?.mode==="wrestle"&&a.id<a.jawLatch.targetId){const opp=agentById.get(a.jawLatch.targetId);if(opp&&!opp.dead){const mx=(a.x+opp.x)*.5,my=(a.y+opp.y)*.5;ctx.save();ctx.strokeStyle="#ff9e58";ctx.lineWidth=1.8;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(opp.x,opp.y);ctx.stroke();ctx.fillStyle="rgba(255,212,118,.88)";ctx.beginPath();ctx.arc(mx,my,3.2+nowPulse*1.4,0,Math.PI*2);ctx.fill();ctx.restore()}}}
 for(const att of world.attachments||[]){if(att.kind!=="parasitism")continue;const host=agentById.get(att.hostId),guest=agentById.get(att.guestId);if(!host||!guest||host.dead||guest.dead)continue;ctx.save();ctx.strokeStyle="rgba(205,126,255,.72)";ctx.lineWidth=1.2;ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(guest.x,guest.y);ctx.lineTo(host.x,host.y);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle="#d88cff";ctx.beginPath();ctx.arc(guest.x,guest.y,2.2,0,Math.PI*2);ctx.fill();ctx.restore()}
 drawParallelFusionLinks(ctx,world);
 ctx.restore();const skyPhase=(habitat.clock%habitat.dayLength)/habitat.dayLength,coldPopulation={total:livingCount,affected:coldAffected};drawClock(skyPhase,skyClimate,coldPopulation);
 stats.textContent=activeScenario?livingCount+" alive · "+elderCount+" elders · "+ancientCount+" ancients · "+(world.fusions?.length||0)+" fusions · "+Math.round(fps)+" FPS":livingCount+" alive · "+elderCount+" elders · "+ancientCount+" ancients · "+habitat.plants.length+" plants · "+(world.combat?.kills||0)+" kills · day "+skyClimate.day;
 const telemetry=$("#scenario-live");if(telemetry&&activeScenario){const active=(world.fusions||[]).filter(f=>f.state==="active").length,events=world.fusionEvents||[];telemetry.textContent="Tick "+Math.floor(world.tick)+" · "+livingCount+" alive ("+elderCount+" E / "+ancientCount+" A) · "+active+" active · "+events.length+" events";}$("#zoom-display").textContent="ZOOM "+Math.round(camera.zoom*100)+"%";
}
function slider(id,label,min,max,step,value,key=id){const bounds=settings.bounds?.[key]||{min,max},lo=bounds.min,hi=bounds.max;return'<div class="control parameter-control"><div class="parameter-slider-head"><label for="'+id+'">'+label+'</label><output id="'+id+'v">'+value+'</output></div><div class="slider-line"><button type="button" class="bound-edit" data-bound="'+key+'" data-side="min" aria-label="Long press to edit minimum">MIN '+lo+'</button><input id="'+id+'" data-setting="'+key+'" type="range" min="'+lo+'" max="'+hi+'" step="'+step+'" value="'+value+'"><button type="button" class="bound-edit" data-bound="'+key+'" data-side="max" aria-label="Long press to edit maximum">MAX '+hi+'</button></div></div>'}
function parameterSlider(item){return slider('param-'+item.key,item.label,item.min,item.max,item.step,settings[item.key],item.key)}
function editParameterBound(button){const key=button.dataset.bound,side=button.dataset.side,item=PARAMETER_GROUPS.flatMap(g=>g.items).find(p=>p.key===key);if(!item)return;const bounds=settings.bounds[key],raw=prompt(`${item.label} ${side==='min'?'minimum':'maximum'}`,String(bounds[side]));if(raw===null)return;const value=Number(raw);if(!Number.isFinite(value)||!(side==='min'?value<bounds.max:value>bounds.min)){alert('Enter a finite value that keeps the minimum below the maximum.');return}bounds[side]=value;settings[key]=Math.max(bounds.min,Math.min(bounds.max,settings[key]));persistSettings();if(key==='nightCooling'&&habitat)habitat.nightCooling=settings.nightCooling;if(key==='plantDensity'&&habitat){const target=Math.floor(worldW*worldH/12000*settings.plantDensity);habitat.plants=habitat.plants.slice(0,target);while(habitat.plants.length<target){const genome=createPlantGenome(()=>randomWorld(world));habitat.plants.push(germinatePlant(randomWorld(world)*worldW,randomWorld(world)*worldH,genome,()=>randomWorld(world)))}}drawPanel()}
function drawHistoryCharts(){for(const [id,key,color] of [["historyPopulation","population","#76e3c5"],["historyCombat","injured","#e99a73"],["historyBiomass","biomass","#b4d78c"],["historyPredation","predation","#e7a16f"],["historyPlantGrowth","meanPlantGrowth","#9fcb83"],["historyAttack","meanAttack","#e8c26f"]]){const cv=$("#"+id);if(!cv)continue;const g=cv.getContext("2d"),data=historySeries(history,key);g.clearRect(0,0,cv.width,cv.height);g.strokeStyle=color;g.lineWidth=1.8;g.beginPath();data.forEach((p,i)=>{const x=i/Math.max(1,data.length-1)*cv.width,y=cv.height-8-p.value/Math.max(1,...data.map(v=>v.value))*(cv.height-18);i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke();g.fillStyle="#9ab5bd";g.font="9px system-ui";g.fillText(key.toUpperCase()+" · "+averageHistory(history,key,12).mean.toFixed(1)+" AVG",5,10)}} 
function parameterPanelHTML(){
 const groups=PARAMETER_GROUPS.map(group=>`<h3>${group.name}</h3>`+group.items.map(parameterSlider).join('')).join('');
 return `<h2>SIMULATION PARAMETERS</h2><div class="control"><label for="worldScale">World size · viewport multiplier</label><select id="worldScale">${[4,6,8,10,12,16].map(v=>`<option value="${v}" ${settings.worldScale===v?"selected":""}>${v}× viewport</option>`).join("")}</select><p class="muted">Changing world size reseeds the field at the selected dimensions.</p></div><p class="muted">Drag a slider to change its value. Long-press the minimum or maximum at either end to edit that bound. Changes are saved on this device.</p>${groups}<p class="muted">Starting population applies when the field is reseeded. Other values update the running simulation.</p><button id="resetParameters">Reset all custom parameters</button>`;
}
function restoreRuntimeSave(save){
 const snapshot=save.snapshot;activeScenario=snapshot.activeScenario?structuredClone(snapshot.activeScenario):null;world=ensureRuntimeWorldShape(structuredClone(snapshot.world));habitat=structuredClone(snapshot.habitat);history=structuredClone(snapshot.history);
 settings=resolveSettings(snapshot.settings||{});persistSettings();worldW=world.width;worldH=world.height;
 for(const agent of world.agents){if(agent.neural)agent.neural=freezeNetwork(agent.neural);if(agent.traits&&!Object.isFrozen(agent.traits))Object.freeze(agent.traits);agent.phenotypeTraitsRef=agent.traits}
 rebuildWaterIndex();camera=structuredClone(snapshot.camera||{x:worldW/2,y:worldH/2,zoom:Math.min(w/worldW,h/worldH)});
 evolution=createEvolutionAdapter({selection:{models:[settings.selectionModel||"natural"],context:{optima:{speed:1,perception:1,metabolism:1,fertility:1}}},random:()=>randomWorld(world),innovationLedger:createInnovationLedger({nextNodeId:41,nextInnovation:180})});evolution.restore?.(snapshot.evolution);
 speciesState=structuredClone(snapshot.speciesState||{species:[],nextSpeciesId:1,extinctions:[]});captureAnalysisBaseline();habitatOverlayCanvas=null;terrainCanvas=null;worldBackdropCanvas=null;selected=snapshot.selected??null;running=!!snapshot.running;const pause=$("#pause");if(pause)pause.textContent=running?"Pause":"Resume";clampCamera();drawPanel();
}
async function refreshRuntimeSaveLibrary(){
 const target=$("#runtime-save-library");if(!target)return;
 try{runtimeSaveStore??=createRuntimeSaveStore();runtimeSaveLibrary=await runtimeSaveStore.list();
 target.innerHTML=runtimeSaveLibrary.length?runtimeSaveLibrary.map((save,index)=>'<div class="metric"><span>'+save.name+' · tick '+Math.floor(save.tick)+'</span><span><button data-load-runtime="'+index+'">Load</button><button data-delete-runtime="'+index+'">Delete</button></span></div>').join(''):'<p class="muted">No runtime saves yet.</p>';
 target.querySelectorAll("[data-load-runtime]").forEach(button=>button.addEventListener("click",()=>restoreRuntimeSave(runtimeSaveLibrary[Number(button.dataset.loadRuntime)])));
 target.querySelectorAll("[data-delete-runtime]").forEach(button=>button.addEventListener("click",async()=>{await runtimeSaveStore.remove(runtimeSaveLibrary[Number(button.dataset.deleteRuntime)].id);refreshRuntimeSaveLibrary()}));
 }catch(error){target.textContent="Runtime save storage unavailable: "+error.message}
}
async function refreshScenarioLibrary(){const target=$("#scenario-library");if(!target)return;try{scenarioStore??=createScenarioStore();scenarioLibrary=await scenarioStore.list();target.innerHTML=scenarioLibrary.length?scenarioLibrary.map((s,i)=>'<div class="metric"><span>'+s.name+'</span><span><button data-open-saved="'+i+'">Open</button><button data-delete-saved="'+i+'">Delete</button></span></div>').join(''):'<p class="muted">No saved scenarios yet.</p>';target.querySelectorAll("[data-open-saved]").forEach(button=>button.addEventListener("click",()=>{activeScenario=structuredClone(scenarioLibrary[Number(button.dataset.openSaved)]);fit();reset();tab="SCENARIOS";drawPanel()}));target.querySelectorAll("[data-delete-saved]").forEach(button=>button.addEventListener("click",async()=>{await scenarioStore.remove(scenarioLibrary[Number(button.dataset.deleteSaved)].id);refreshScenarioLibrary()}))}catch(error){target.textContent="Local scenario storage unavailable: "+error.message}}
function overlayLegendHTML(mode){
 if(mode==="none")return "";
 const meta={
  moisture:{label:"Moisture & Rainfall",grad:"linear-gradient(90deg,#081d2c,#20b4d8,#84f2ff)",lo:"0.0 Dry",mid:"0.5 Moist",hi:"1.0 Saturated"},
  nutrients:{label:"Living Soil Nutrients",grad:"linear-gradient(90deg,#1a170c,#7dc444,#e4ff7a)",lo:"0.0 Depleted",mid:"0.5 Fertile",hi:"1.0 Corpse Bloom"},
  shade:{label:"Canopy Shade Density",grad:"linear-gradient(90deg,#0c1024,#5a46b8,#b492ff)",lo:"0.0 Open Sky",mid:"0.5 Dappled",hi:"1.0 Deep Canopy"}
 }[mode];
 if(!meta)return "";
 return '<div class="overlay-legend"><div class="trait-bar-head"><span>'+meta.label+'</span><b>ACTIVE</b></div><div class="overlay-legend-bar" style="background:'+meta.grad+'"></div><div class="overlay-legend-scale"><span>'+meta.lo+'</span><span>'+meta.mid+'</span><span>'+meta.hi+'</span></div></div>';
}
function plantInspectorHTML(){
 const p=habitat.plants.find(x=>x.id===selectedPlantId);
 if(!p)return '<h2>PLANT INSPECTOR</h2><p class="muted">Tap any plant on the canvas to inspect its guild, lifecycle, defenses, local soil, and chromosome.</p><button id="open-flora-dna" type="button">Open Flora DNA</button>';
 const guildKey=p.guild||classifyPlantGuild(p.traits),gSpec=PLANT_GUILDS[guildKey]||PLANT_GUILDS["lantern-canopy"];
 const env=sampleEnvironment(habitat,p.x,p.y),seasonIdx=((Math.floor(habitat.season||0)%4)+4)%4;
 const pheno=plantPhenology(p,habitat.dayLength,false,seasonIdx),stage=p.stage||classifyPlantStage(p);
 const fruits=p.nodes.filter(n=>n.fruit&&n.fruit.food>.015).length,t=p.traits||{};
 const bar=(label,val,max,color)=>'<div class="trait-bar-row"><div class="trait-bar-head"><span>'+label+'</span><b>'+val.toFixed(2)+'</b></div><div class="trait-bar-track"><div class="trait-bar-fill" style="width:'+Math.min(100,Math.max(2,(val/max)*100)).toFixed(1)+'%;background:'+color+'"></div></div></div>';
 return '<h2>PLANT INSPECTOR #'+p.id+'</h2>'
  +'<div class="plant-meta"><strong style="color:'+gSpec.accent+'">'+gSpec.label+'</strong> ('+(gSpec.habit||gSpec.form||"Flora")+') · '+stage+' · Day '+(pheno.day+1)+'/8'+(pheno.tubeProgress>0?' · Blooming':'')+'</div>'
  +'<p class="muted">'+gSpec.role+'</p>'
  +'<div class="metric"><span>Energy / Biomass nodes</span><b>'+(p.energy||0).toFixed(2)+' · '+p.nodes.length+' nodes</b></div>'
  +'<div class="metric"><span>Age / Luminous fruits</span><b>'+Math.floor(p.age||0)+' ticks · '+fruits+' active</b></div>'
  +'<div class="metric"><span>Twilight glow / Reg. genes</span><b>'+(pheno.twilightGlow*100).toFixed(0)+'% · '+(p.genome?.regulators?.length||0)+'</b></div>'
  +'<h3>DEFENSES &amp; NICHES</h3>'
  +bar("Toxicity (alkaloids)",t.toxicity??.25,2,"#c97dff")
  +bar("Thorns (spines)",t.thorns??.25,2,"#ff6e78")
  +bar("Fruit richness (zoochory)",t.fruitRichness??.45,2,"#ffca64")
  +bar("Canopy height (shade)",t.canopyHeight??.75,2,"#38f2c7")
  +bar("Salinity tolerance",t.salinityTolerance??.18,2,"#2de2b8")
  +bar("Saprotrophy (decomp)",t.saprotrophy??.12,2,"#f4b982")
  +bar("Bioluminescence",t.bioluminescence??.85,2,"#4cd8ff")
  +'<h3>LOCAL MICROCLIMATE</h3>'
  +'<div class="metric"><span>Soil nutrients / Humus</span><b>'+env.nutrients.toFixed(2)+' / '+(env.humus??0).toFixed(2)+'</b></div>'
  +'<div class="metric"><span>Moisture / Water type</span><b>'+env.moisture.toFixed(2)+' · '+(env.waterType||"terrestrial")+' (sal '+(env.salinity??0).toFixed(2)+')</b></div>'
  +'<div class="metric"><span>Understory shade / Ambient temp</span><b>'+(p.localShade??env.shade??0).toFixed(2)+' / '+env.temperature.toFixed(2)+'</b></div>'
  +'<div class="metric"><span>Biome / Season</span><b>'+(env.biome||habitat.preset)+' · '+env.seasonName+'</b></div>'
  +'<h3>EXPRESSED CHROMOSOME</h3>'
  +["growth","branching","rooting","shadeTolerance","droughtTolerance","sporeRate","dispersal","waterAffinity","lightAffinity","salinityTolerance","saprotrophy","leafSize","longevity"].map(k=>'<div class="metric"><span>'+k+'</span><b>'+(t[k]??0).toFixed(3)+'</b></div>').join("")
  +'<button id="center-plant" type="button">Center on plant</button><button id="open-flora-dna" type="button">Flora DNA</button>';
}
function drawPanel(){const s=summarize(world,habitat),analysis=analyzePopulation(world),lineage=analyzeLineage(world.agents),energy=energySummary(world),kinshipIndex=createKinshipIndex(world.agents),kinship=summarizeKinship(world.agents,kinshipIndex),inbred=world.agents.filter(a=>Number.isFinite(a.inbreedingCoefficient)),meanInbreeding=inbred.length?inbred.reduce((n,a)=>n+a.inbreedingCoefficient,0)/inbred.length:0,mean={};for(const k of["speed","perception","metabolism","fertility","hue","size","mass","attack","damage","defense","attackSpeed","aggression","tracking","sexDrive","flee","visionRange","visionArc","maneuverability","attackCost","toxinResistance","frugivory"])mean[k]=world.agents.length?world.agents.reduce((v,a)=>v+(a.traits[k]||0),0)/world.agents.length:0;
 const envSum=environmentSummary(habitat),speciesSum=summarizeSpecies(speciesState),attachSum=attachmentSummary(world),floraSum=summarizeFloraStats(habitat.plants);
 if(tab==="FIELD"){
  const curSeason=seasonLock==null?"auto":String(seasonLock);
  panel.innerHTML='<h2>WORLD &amp; CLIMATE</h2><p class="muted">Archipelago geography, dynamic weather, seasonal shifts, and ecological overlays.</p>'
   +'<div class="control"><label for="landform">Landform</label><select id="landform"><option value="archipelago" '+(settings.landform==="archipelago"?"selected":"")+'>Multi-island archipelago</option><option value="atolls" '+(settings.landform==="atolls"?"selected":"")+'>Open-sea atolls</option><option value="mainland" '+(settings.landform==="mainland"?"selected":"")+'>Single mainland</option></select></div>'
   +'<div class="control"><label for="environment">Biome / watershed</label><select id="environment"><option value="temperate">Temperate coast</option><option value="tropical">Tropical estuary</option><option value="arid">Arid coast</option><option value="alpine">Alpine catchment</option><option value="wetland">Wetland delta</option></select></div>'
   +'<div class="control"><label for="selectionModel">Reproductive selection</label><select id="selectionModel"><option value="natural" '+(settings.selectionModel==="natural"?"selected":"")+'>Natural</option><option value="environmental" '+(settings.selectionModel==="environmental"?"selected":"")+'>Environmental</option><option value="neutral" '+(settings.selectionModel==="neutral"?"selected":"")+'>Neutral drift</option></select></div>'
   +'<h3>MAP OVERLAY</h3><div class="seg-row" role="group" aria-label="Map overlay">'
   +[["none","Off"],["moisture","Moisture"],["nutrients","Nutrients"],["shade","Shade"]].map(([k,lbl])=>'<button type="button" data-overlay="'+k+'" class="'+(overlayMode===k?"active":"")+'">'+lbl+'</button>').join("")
   +'</div>'+overlayLegendHTML(overlayMode)
   +'<h3>WEATHER &amp; SEASONS</h3>'
   +'<div class="seg-row" role="group" aria-label="Season control">'
   +[["auto","Auto"],["0","Spr"],["1","Sum"],["2","Aut"],["3","Win"]].map(([k,lbl])=>'<button type="button" data-season="'+k+'" class="'+(curSeason===k?"active":"")+'">'+lbl+'</button>').join("")
   +'</div>'
   +'<div class="control"><div><label for="world-wind-speed">Wind speed</label><output id="world-wind-speedv">'+(settings.windSpeed??.45).toFixed(2)+'</output></div><input id="world-wind-speed" data-setting="windSpeed" data-format="float2" type="range" min="0" max="2" step="0.05" value="'+(settings.windSpeed??.45)+'"></div>'
   +'<div class="control"><div><label for="world-wind-angle">Wind heading</label><output id="world-wind-anglev">'+Math.round(settings.windAngle??25)+'°</output></div><input id="world-wind-angle" data-setting="windAngle" data-format="deg" type="range" min="0" max="360" step="5" value="'+Math.round(settings.windAngle??25)+'"></div>'
   +'<div class="metric"><span>Season · Active storms</span><b>'+envSum.seasonName+' · '+envSum.activeStorms+'</b></div>'
   +'<div class="metric"><span>Mean nutrients / shade</span><b>'+envSum.meanNutrients.toFixed(2)+' / '+envSum.meanShade.toFixed(2)+'</b></div>'
   +'<div class="metric"><span>Soil nutrients recycled</span><b>'+envSum.soilRecycled.toFixed(2)+'</b></div>'
   +'<button id="summon-storm" type="button">Summon rainstorm</button>'
   +'<h3>VISIBILITY</h3><div class="toggles"><label><input id="plants" type="checkbox" '+(showPlants?"checked":"")+'> Bioluminescent flora</label><label><input id="vectors" type="checkbox" '+(showVectors?"checked":"")+'> Movement vectors</label><label><input id="vision" type="checkbox" '+(showVision?"checked":"")+'> Show vision cones &amp; rays</label></div>'
   +'<button id="reseed" type="button">Reseed field</button><button id="center" type="button">Reset camera</button>'
   +'<p class="muted">Drag to pan · pinch or wheel to zoom · tap any organism or plant to inspect.</p>';
 }
 else if(tab==="PLANT")panel.innerHTML=plantInspectorHTML();
 else if(tab==="SCENARIOS"){const current=activeScenario||figureCages[0];panel.innerHTML='<h2>SCENARIO LAB</h2><p class="muted">Figure cages, compact fusion cages, colossal archipelago, 10× test suite, and runtime saves.</p><h3>FEATURED DEMO WORLD</h3><div class="metric"><span><strong style="color:#38f2c7">Colossal Demo World</strong><br><small style="color:#86a2ab">7200×4800 · 6 species · 420 centipedes · Juveniles, Adults, Elders &amp; Ancients</small></span><button id="load-colossal-demo" type="button">Launch</button></div><button id="focus-ancient" type="button">Focus Ancient</button><button id="focus-elder" type="button">Focus Elder</button><h3>FIGURE &amp; COMPACT CAGES</h3>'+figureCages.map((s,i)=>'<div class="metric"><span>'+s.name+'<br><small style="color:#86a2ab">'+s.world.width+'×'+s.world.height+' · '+s.population.centipedes.length+' centipedes</small></span><button data-load-cage="'+i+'">Load</button></div>').join('')+'<h3>FUSION TEST SUITE (10× SCALE)</h3>'+scenarioSuite.map((s,i)=>'<div class="metric"><span>'+s.name+'<br><small style="color:#86a2ab">'+s.world.width+'×'+s.world.height+' · '+s.population.centipedes.length+' centipedes</small></span><button data-load-scenario="'+i+'">Load</button></div>').join('')+'<h3>ACTIVE SCENARIO</h3><p>'+(activeScenario?activeScenario.name:'Normal world')+'</p><div class="metric"><span>World</span><b>'+worldW+' × '+worldH+'</b></div><div class="metric"><span>Centipedes</span><b>'+world.agents.length+'</b></div><div class="metric"><span>Plants</span><b>'+habitat.plants.length+'</b></div><div id="scenario-live" class="metric">Waiting for simulation telemetry…</div><button id="scenario-normal">Return to normal world</button><button id="scenario-save">Save template</button><button id="scenario-export">Export scenario JSON</button><button id="runtime-save">Save current runtime</button><button id="runtime-export">Export runtime save</button><label class="control">Import scenario or runtime save<input id="scenario-import" type="file" accept="application/json,.json"></label><h3>RUNTIME SAVE LIBRARY</h3><div id="runtime-save-library"><p class="muted">Loading runtime saves…</p></div><details open><summary>STRUCTURED SCENARIO EDITOR</summary><p class="muted">Adjust common test dimensions and population without hand-editing JSON. Changes apply to a new in-memory scenario configuration.</p><div class="control"><label for="scenario-name">Scenario name</label><input id="scenario-name" value="" /></div><div class="control"><label for="scenario-seed">Deterministic seed</label><input id="scenario-seed" type="number" step="1" value="" /></div><div class="control"><label for="scenario-width">World width</label><input id="scenario-width" type="number" min="32" max="16384" step="16" value="" /></div><div class="control"><label for="scenario-height">World height</label><input id="scenario-height" type="number" min="32" max="16384" step="16" value="" /></div><div class="control"><label for="scenario-population">Centipede count</label><input id="scenario-population" type="number" min="2" max="2000" step="1" value="" /></div><div class="control"><label for="scenario-plant-count">Plant count</label><input id="scenario-plant-count" type="number" min="0" max="1000" step="1" value="" /></div><div class="toggles"><label><input id="scenario-plants-enabled" type="checkbox" '+(current.simulation.enabledSystems?.plants?'checked':'')+' /> Plants</label><label><input id="scenario-climate-enabled" type="checkbox" '+(current.simulation.enabledSystems?.climate?'checked':'')+' /> Climate</label><label><input id="scenario-reproduction-enabled" type="checkbox" '+(current.simulation.enabledSystems?.reproduction?'checked':'')+' /> Reproduction</label><label><input id="scenario-combat-enabled" type="checkbox" '+(current.simulation.enabledSystems?.combat?'checked':'')+' /> Combat</label></div><button id="scenario-apply-structured">Apply structured changes</button><button id="scenario-duplicate">Duplicate as new scenario</button></details><details><summary>Advanced scenario editor · full JSON</summary><p class="muted">Edit exact world geometry, entity coordinates, segment ages, genes, neural nodes and connections, system toggles and mechanic parameters. Unknown extension fields are preserved.</p><textarea id="scenario-json" class="scenario-json" spellcheck="false"></textarea><button id="scenario-apply-json">Validate and apply</button></details><h3>SAVED SCENARIOS</h3><div id="scenario-library"><p class="muted">Loading local library…</p></div>';
  panel.querySelector("#load-colossal-demo")?.addEventListener("click",()=>{activeScenario=structuredClone(colossalDemoScenario);fit();reset();tab="SCENARIOS";drawPanel()});
  panel.querySelectorAll("[data-load-cage]").forEach(button=>button.addEventListener("click",()=>{activeScenario=structuredClone(figureCages[Number(button.dataset.loadCage)]);fit();reset();tab="SCENARIOS";drawPanel()}));
  panel.querySelectorAll("[data-load-scenario]").forEach(button=>button.addEventListener("click",()=>{activeScenario=structuredClone(scenarioSuite[Number(button.dataset.loadScenario)]);fit();reset();tab="SCENARIOS";drawPanel()}));
  const jsonEditor=panel.querySelector("#scenario-json");if(jsonEditor)jsonEditor.value=JSON.stringify(current,null,2);
  panel.querySelector("#scenario-name").value=current.name;panel.querySelector("#scenario-seed").value=current.seed;panel.querySelector("#scenario-width").value=current.world.width;panel.querySelector("#scenario-height").value=current.world.height;panel.querySelector("#scenario-population").value=current.population.centipedes.length;panel.querySelector("#scenario-plant-count").value=(current.population.plants||[]).length;
  panel.querySelector("#scenario-apply-structured")?.addEventListener("click",()=>{try{const next=structuredClone(current),count=Math.max(2,Math.min(2000,Math.floor(Number(panel.querySelector("#scenario-population").value)||2))),width=Math.max(32,Math.min(16384,Math.floor(Number(panel.querySelector("#scenario-width").value)||1440))),height=Math.max(32,Math.min(16384,Math.floor(Number(panel.querySelector("#scenario-height").value)||960))),seed=Math.floor(Number(panel.querySelector("#scenario-seed").value));if(!Number.isFinite(seed))throw new Error("Seed must be a finite integer.");next.name=panel.querySelector("#scenario-name").value.trim()||"Untitled scenario";next.seed=seed;next.world.width=width;next.world.height=height;next.world.landmasses=(next.world.landmasses||[]).map(shape=>({...shape,points:shape.points.map(([x,y])=>[x/Math.max(1,current.world.width)*width,y/Math.max(1,current.world.height)*height])}));const source=next.population.centipedes;const plantCount=Math.max(0,Math.min(1000,Math.floor(Number(panel.querySelector("#scenario-plant-count").value)||0))),existingPlants=next.population.plants||[];next.population.plants=Array.from({length:plantCount},(_,i)=>{const plant=structuredClone(existingPlants[i]||{id:i+1,age:180,energy:.8,health:1,branches:3});plant.id=i+1;if(!Number.isFinite(plant.x))plant.x=width*(.12+.76*((i%10)/9));if(!Number.isFinite(plant.y))plant.y=height*(.18+.64*(Math.floor(i/10)/Math.max(1,Math.ceil(plantCount/10)-1)));return plant});next.population.centipedes=Array.from({length:count},(_,i)=>{const base=structuredClone(source[i%Math.max(1,source.length)]||source[0]);base.id=i+1;const cluster=Math.floor(i/4),member=i%4,clusters=Math.max(1,Math.ceil(count/4)),centerX=width*(clusters===1?.5:.15+.7*cluster/(clusters-1));base.x=Math.max(4,Math.min(width-4,centerX+[-5,5,-5,5][member]));base.y=Math.max(4,Math.min(height-4,height*.5+[0,0,18,18][member]));base.fusionId=null;base.fusionRole=null;base.fusionTopology=null;return base});next.simulation.enabledSystems={...next.simulation.enabledSystems,plants:panel.querySelector("#scenario-plants-enabled").checked,climate:panel.querySelector("#scenario-climate-enabled").checked,reproduction:panel.querySelector("#scenario-reproduction-enabled").checked,combat:panel.querySelector("#scenario-combat-enabled").checked};activeScenario=importScenario(next);fit();reset();tab="SCENARIOS";drawPanel()}catch(error){alert("Structured scenario edit rejected: "+error.message)}});
  panel.querySelector("#scenario-duplicate")?.addEventListener("click",async()=>{try{const copy=structuredClone(activeScenario||current);copy.id=copy.id+"-copy-"+Date.now().toString(36);copy.name=copy.name+" (copy)";copy.createdAt=new Date().toISOString();activeScenario=importScenario(copy);scenarioStore??=createScenarioStore();await scenarioStore.save(activeScenario);await refreshScenarioLibrary();tab="SCENARIOS";drawPanel()}catch(error){alert("Scenario duplication failed: "+error.message)}});
  panel.querySelector("#scenario-apply-json")?.addEventListener("click",()=>{try{activeScenario=importScenario(jsonEditor.value);fit();reset();tab="SCENARIOS";drawPanel()}catch(error){alert("Scenario validation failed: "+error.message)}});
  panel.querySelector("#scenario-normal")?.addEventListener("click",()=>{activeScenario=null;fit(true);reset();tab="SCENARIOS";drawPanel()});
  panel.querySelector("#scenario-save")?.addEventListener("click",async()=>{try{scenarioStore??=createScenarioStore();await scenarioStore.save(activeScenario||current);await refreshScenarioLibrary()}catch(error){alert("Scenario save failed: "+error.message)}});
  panel.querySelector("#scenario-export")?.addEventListener("click",()=>{try{downloadJson((activeScenario||current).id+".scenario.json",exportScenario(activeScenario||current))}catch(error){alert(error.message)}});
  panel.querySelector("#runtime-save")?.addEventListener("click",async()=>{try{const save=buildRuntimeSaveObject();runtimeSaveStore??=createRuntimeSaveStore();await runtimeSaveStore.save(save);await refreshRuntimeSaveLibrary()}catch(error){alert("Runtime save failed: "+error.message)}});
  panel.querySelector("#runtime-export")?.addEventListener("click",()=>{try{const save=buildRuntimeSaveObject();downloadJson(save.id+".boids-save.json",exportRuntimeSave(save))}catch(error){alert(error.message)}});
  panel.querySelector("#scenario-import")?.addEventListener("change",async event=>{const file=event.target.files?.[0];if(!file)return;try{const parsed=JSON.parse(await file.text());if(parsed.kind==="boids-runtime-save"){const save=importRuntimeSave(parsed);runtimeSaveStore??=createRuntimeSaveStore();await runtimeSaveStore.save(save);restoreRuntimeSave(save)}else{const scenario=importScenario(parsed);scenarioStore??=createScenarioStore();await scenarioStore.save(scenario);activeScenario=scenario;fit();reset();tab="SCENARIOS";drawPanel()}}catch(error){alert("Import rejected: "+error.message)}});
  refreshScenarioLibrary();refreshRuntimeSaveLibrary();
 }
 else if(tab==="PERF")panel.innerHTML=perfPanelHTML();
 else if(tab==="SETTINGS")panel.innerHTML=parameterPanelHTML();
 else if(tab==="DNA"){
  const aliveAgents=world.agents.filter(a=>!a.dead);
  const stageCounts=Object.fromEntries(CENTIPEDE_STAGE_ORDER.map(st=>[st,st==="egg"?(world.eggs?.length||0):0]));
  const speciesNames=new Map();
  for(const a of aliveAgents){const st=a.lifeStage||classifyCentipedeStage(a);const key=st==="adult"?"mature":st;stageCounts[key]=(stageCounts[key]||0)+1;if(a.speciesName)speciesNames.set(a.speciesName,(speciesNames.get(a.speciesName)||0)+1)}
  const namedSpeciesHTML=speciesNames.size?'<h3>DISTINCT SPECIES</h3>'+[...speciesNames.entries()].map(([name,cnt])=>'<div class="metric"><span>'+name+'</span><b>'+cnt+'</b></div>').join(''):'';
  panel.innerHTML='<h2>POPULATION &amp; ASCENSION</h2><p class="muted">7-stage life cycle: '+CENTIPEDE_STAGE_ORDER.map(st=>CENTIPEDE_LIFE_STAGES[st].label).join(' → ')+'.</p>'
   +'<h3>LIFE STAGES &amp; NESTING</h3>'
   +'<div class="metric"><span>Eggs / Infants (riding)</span><b>'+stageCounts.egg+' / '+stageCounts.infant+'</b></div>'
   +'<div class="metric"><span>Juveniles / Mature</span><b>'+stageCounts.juvenile+' / '+stageCounts.mature+'</b></div>'
   +'<div class="metric"><span style="color:#b8f4d4">Venerable (22–35 segs)</span><b>'+stageCounts.venerable+'</b></div>'
   +'<div class="metric"><span style="color:#ffd978">Elder Centipedes (30–53 segs)</span><b>'+stageCounts.elder+'</b></div>'
   +'<div class="metric"><span style="color:#7ef8ff">Ancient Centipedes (48–80 segs · 5×)</span><b>'+stageCounts.ancient+'</b></div>'
   +'<div class="metric"><span>Active nests · Hatched / Eaten</span><b>'+(world.nests?.length||0)+' · '+(world.eggsHatched||0)+' / '+(world.eggsEaten||0)+'</b></div>'
   +'<div class="metric"><span>Ascensions (Ven / Elder / Ancient)</span><b>'+(world.venerableAscensions||0)+' / '+(world.elderAscensions||0)+' / '+(world.ancientAscensions||0)+'</b></div>'
   +'<div class="metric"><span>Carnivory activations · Parasites</span><b>'+(world.carnivoryActivations||0)+' · '+attachSum.active+'</b></div>'
   +'<button id="focus-ancient" type="button">Focus Ancient</button><button id="focus-elder" type="button">Focus Elder</button><button id="focus-nest" type="button">Focus Nest</button>'
   +namedSpeciesHTML
   +'<h3>CLADE SPECIATION</h3>'
   +'<div class="metric"><span>Active clades / Assigned</span><b>'+speciesSum.speciesCount+' / '+speciesSum.totalMembers+'</b></div>'
   +'<div class="metric"><span>Largest / Smallest clade</span><b>'+speciesSum.largestSpecies+' / '+speciesSum.smallestSpecies+'</b></div>'
   +'<div class="metric"><span>Clade extinctions</span><b>'+speciesSum.extinctions+'</b></div>'
   +'<h3>TRAIT MEANS</h3>'
   +Object.entries(mean).map(([k,v])=>'<div class="metric"><span>'+k+'</span><b>'+v.toFixed(3)+'</b></div>').join("")
   +'<div class="metric"><span>Chromosome variants</span><b>'+new Set(world.agents.map(a=>a.genome)).size+'</b></div><div class="metric"><span>Mean neural connections</span><b>'+(world.agents.reduce((n,a)=>n+(a.neural?.connections.length||0),0)/Math.max(1,world.agents.length)).toFixed(1)+'</b></div><div class="metric"><span>Mean population kinship</span><b>'+kinship.meanKinship.toFixed(4)+'</b></div><div class="metric"><span>Recorded offspring inbreeding</span><b>'+meanInbreeding.toFixed(4)+' ('+inbred.length+')</b></div><div class="metric"><span>Close-relative mate rejections</span><b>'+(world.kinshipRejections||0)+'</b></div>';
 }
 else if(tab==="PLANTS"){
  const plants=habitat.plants;
  panel.innerHTML='<h2>FLORA / CO-EVOLUTION &amp; GUILDS</h2><p class="muted">Tap any plant on the canvas to inspect its individual chromosome, defenses, and soil microclimate.</p>'
   +'<h3>BOTANICAL GUILDS</h3>'
   +PLANT_GUILD_IDS.map(gid=>'<div class="metric"><span style="color:'+PLANT_GUILDS[gid].accent+'">'+PLANT_GUILDS[gid].label+'</span><b>'+floraSum.guildCounts[gid]+'</b></div>').join('')
   +'<h3>CO-EVOLUTION &amp; SOIL LOOP</h3>'
   +'<div class="metric"><span>Seeds dispersed (zoochory)</span><b>'+(world.seedsDispersed||0)+'</b></div>'
   +'<div class="metric"><span>Thorn hits / Toxin exposures</span><b>'+(world.thornHits||0)+' / '+(world.toxinExposures||0)+'</b></div>'
   +'<div class="metric"><span>Soil nutrients / Humus patches</span><b>'+envSum.soilRecycled.toFixed(2)+' / '+(world.humusPatches?.length||0)+'</b></div>'
   +'<div class="metric"><span>Active fungal colonies</span><b>'+floraSum.fungalCount+'</b></div>'
   +'<div class="metric"><span>Spores released / germinated</span><b>'+habitat.sporesReleased+' / '+habitat.sporesGerminated+'</b></div>'
   +'<div class="metric"><span>Clonal buds / plant deaths</span><b>'+habitat.asexualBuds+' / '+habitat.plantDeaths+'</b></div>'
   +'<div class="metric"><span>Drifting spores / living plants</span><b>'+habitat.spores.length+' / '+plants.length+'</b></div>'
   +'<h3>TRAIT MEANS</h3>'
   +FLORA_TRAIT_KEYS.map(k=>'<div class="metric"><span>'+k+'</span><b>'+floraSum.traitMeans[k].toFixed(3)+'</b></div>').join('')
   +'<div class="metric"><span>Distinct chromosomes / regulators</span><b>'+floraSum.chromosomeCount+' / '+floraSum.regulatorCount+'</b></div>'
   +'<div class="metric"><span>Seedlings / juveniles / mature / senescent</span><b>'+floraSum.stages.seedling+' / '+floraSum.stages.juvenile+' / '+floraSum.stages.mature+' / '+floraSum.stages.senescent+'</b></div>';
 }
 else if(tab==="NEURAL"){const a=world.agents.find(x=>x.id===selected)||world.agents.find(x=>!x.dead&&x.neural),g=a?.neural;panel.innerHTML="<h2>NEURAL NETWORK ANALYSIS</h2><p class=muted>Organism #"+(a?.id??"none")+"</p>"+(g?"<div class=metric><span>Nodes / connections</span><b>"+g.nodes.length+" / "+g.connections.length+"</b></div><div class=metric><span>Inputs / hidden / outputs</span><b>"+g.nodes.filter(n=>n.kind==="input").length+" / "+g.nodes.filter(n=>n.kind==="hidden").length+" / "+g.nodes.filter(n=>n.kind==="output").length+"</b></div>"+g.connections.map(c=>"<div class=metric><span>"+c.source+" → "+c.destination+"</span><b>"+c.weight.toFixed(3)+"</b></div>").join(""):"No network") }
 else if(tab==="ANALYSIS"){
  const liveSnap={tick:world.tick,births:world.births,deaths:world.deaths,agents:world.agents.filter(a=>!a.dead)};
  const epochCmp=epochBaseline?compareSnapshots(epochBaseline,liveSnap):null;
  const epochHTML=epochCmp?'<h3>EPOCH DRIFT (SINCE SEED)</h3>'
   +'<div class="metric"><span>Population / Births / Deaths Δ</span><b>'+(epochCmp.populationDelta>=0?'+':'')+epochCmp.populationDelta+' / +'+(epochCmp.birthDelta)+' / +'+(epochCmp.deathDelta)+'</b></div>'
   +['speed','size','defense','attack','carnivory','toxinResistance','frugivory','perception'].map(k=>{const d=epochCmp.traitDelta[k]||0;return'<div class="metric"><span>Δ '+k+'</span><b>'+(d>=0?'+':'')+d.toFixed(4)+'</b></div>'}).join(''):'';
  panel.innerHTML="<h2>HISTORICAL ANALYSIS</h2><p class=muted>Recorded population, trait drift, and ecology trends</p>"+epochHTML+'<h3>ROLLING HISTORY</h3>'+["population","meanEnergy","meanHealth","injured","predation","kills","biomass","meanSpeed","meanAttack","meanDefense","meanPlantGrowth","meanPlantBranching"].map(k=>{const v=averageHistory(history,k,24);return "<div class=metric><span>"+k+"</span><b>"+v.mean.toFixed(3)+" · Δ "+v.delta.toFixed(3)+" · "+v.min.toFixed(3)+"–"+v.max.toFixed(3)+"</b></div>"}).join("")+"<div class=historyCharts>"+["population","meanEnergy","injured","predation","biomass","meanSpeed"].map((k,i)=>"<canvas id=analysis"+i+" height=90></canvas>").join("")+"</div>";
 }
 else panel.innerHTML='<h2>EVOLUTIONARY OBSERVATORY</h2><div class="metric"><span>Simulation tick</span><b>'+Math.floor(s.tick)+'</b></div><div class="metric"><span>Population</span><b>'+s.population+'</b></div><div class="metric"><span>Births / deaths</span><b>'+s.births+' / '+s.deaths+'</b></div><div class="metric"><span>Mean energy</span><b>'+s.meanEnergy.toFixed(3)+'</b></div><div class="metric"><span>Mean age</span><b>'+s.meanAge.toFixed(1)+'</b></div><div class="metric"><span>Mean speed</span><b>'+s.meanSpeed.toFixed(3)+'</b></div><div class="metric"><span>Species (largest · ext.)</span><b>'+speciesSum.speciesCount+' ('+speciesSum.largestSpecies+' · '+speciesSum.extinctions+')</b></div><div class="metric"><span>Active parasites</span><b>'+attachSum.active+'</b></div><div class="metric"><span>Mean neural connections</span><b>'+(world.agents.reduce((n,a)=>n+(a.neural?.connections.length||0),0)/Math.max(1,world.agents.length)).toFixed(1)+'</b></div><div class="metric"><span>Speed trait variance</span><b>'+(analysis.traits.speed?.variance??0).toFixed(4)+'</b></div><div class="metric"><span>Lineage records / founders</span><b>'+lineage.records+' / '+lineage.founders.length+'</b></div><div class="metric"><span>Plant biomass</span><b>'+s.plants+'</b></div><div class="metric"><span>Corpse biomass / detritus</span><b>'+world.agents.filter(a=>a.dead&&!a.decomposed).reduce((n,a)=>n+(a.mass||0),0).toFixed(2)+' / '+(world.detritus||0).toFixed(2)+'</b></div><div class="metric"><span>Fungal colonies / humus patches</span><b>'+floraSum.fungalCount+' / '+(world.humusPatches?.length||0)+'</b></div><div class="metric"><span>Soil recycled / Seeds dispersed</span><b>'+envSum.soilRecycled.toFixed(2)+' / '+(world.seedsDispersed||0)+'</b></div><div class="metric"><span>Rotting corpses / sickness events</span><b>'+world.agents.filter(a=>a.dead&&(a.rot||0)>.12).length+' / '+(world.sicknessEvents||0)+'</b></div><div class="metric"><span>Herbivory / plant intake</span><b>'+(world.totalGrazing||0)+' / '+(world.totalPlantIntake||0).toFixed(2)+'</b></div><div class="metric"><span>Predation / kills</span><b>'+(world.combat?.hits||0)+' / '+(world.combat?.kills||0)+'</b></div><div class="metric"><span>Injured / dead</span><b>'+combatSummary(world.agents).injured+' / '+combatSummary(world.agents).dead+'</b></div><div class="metric"><span>Mean attack / defence</span><b>'+combatSummary(world.agents).meanAttack.toFixed(2)+' / '+combatSummary(world.agents).meanDefense.toFixed(2)+'</b></div><div class="metric"><span>Biome / season / day</span><b>'+habitat.preset+' / '+envSum.seasonName+' / '+habitat.day+'</b></div><div class="metric"><span>Mean moisture / nutrients / shade</span><b>'+envSum.meanMoisture.toFixed(2)+' / '+envSum.meanNutrients.toFixed(2)+' / '+envSum.meanShade.toFixed(2)+'</b></div><div class="metric"><span>12-sample population mean / trend</span><b>'+averageHistory(history,"population",12).mean.toFixed(1)+' / '+averageHistory(history,"population",12).delta.toFixed(1)+'</b></div><div class="metric"><span>12-sample injury mean / trend</span><b>'+averageHistory(history,"injured",12).mean.toFixed(1)+' / '+averageHistory(history,"injured",12).delta.toFixed(1)+'</b></div><div class="metric"><span>12-sample biomass mean / trend</span><b>'+averageHistory(history,"biomass",12).mean.toFixed(2)+' / '+averageHistory(history,"biomass",12).delta.toFixed(2)+'</b></div><div class="metric"><span>12-sample predation mean / trend</span><b>'+averageHistory(history,"predation",12).mean.toFixed(1)+' / '+averageHistory(history,"predation",12).delta.toFixed(1)+'</b></div><div class="metric"><span>12-sample plant growth mean / trend</span><b>'+averageHistory(history,"meanPlantGrowth",12).mean.toFixed(2)+' / '+averageHistory(history,"meanPlantGrowth",12).delta.toFixed(2)+'</b></div><div class="metric"><span>Water coverage / mean light</span><b>'+envSum.waterCoverage.toFixed(2)+' / '+envSum.meanLight.toFixed(2)+'</b></div><h3>ENERGY ECONOMICS / CUMULATIVE</h3>'+["basal","tissue","brain","vision","movement","aggression","attack","reproduction","maintenance","total"].map(k=>'<div class="metric"><span>'+k+'</span><b>'+(energy[k]||0).toFixed(4)+'</b></div>').join('')+'<h3>BOID PHENOTYPE MEANS</h3>'+Object.entries(mean).map(([k,v])=>'<div class="metric"><span>'+k+'</span><b>'+v.toFixed(3)+'</b></div>').join('')+'<h3>FLORA PHENOTYPE MEANS</h3>'+FLORA_TRAIT_KEYS.map(k=>'<div class="metric"><span>'+k+'</span><b>'+floraSum.traitMeans[k].toFixed(3)+'</b></div>').join('')+'<div class="metric"><span>Plant chromosome diversity / regulators</span><b>'+floraSum.chromosomeCount+' / '+floraSum.regulatorCount+'</b></div><div class="metric"><span>Plant stages / spores / buds</span><b>'+floraSum.stages.seedling+' / '+floraSum.stages.juvenile+' / '+floraSum.stages.mature+' / '+floraSum.stages.senescent+' · '+habitat.spores.length+' · '+habitat.asexualBuds+'</b></div><div class="historyCharts"><canvas id="historyPopulation" height="90"></canvas><canvas id="historyCombat" height="90"></canvas><canvas id="historyBiomass" height="90"></canvas><canvas id="historyPredation" height="90"></canvas><canvas id="historyPlantGrowth" height="90"></canvas><canvas id="historyAttack" height="90"></canvas></div><button id="export">Export world + habitat + history</button>';
 panel.querySelectorAll('input[type="range"]').forEach(el=>el.addEventListener("input",()=>{const v=Number(el.value),key=el.dataset.setting,fmt=el.dataset.format,out=$("#"+el.id+"v");if(out)out.textContent=fmt==="float2"?v.toFixed(2):fmt==="deg"?Math.round(v)+"°":v;if(key){settings[key]=v;if(key==="plantDensity"){const target=Math.floor(worldW*worldH/12000*v);habitat.plants=habitat.plants.slice(0,target);while(habitat.plants.length<target){const genome=createPlantGenome(()=>randomWorld(world));habitat.plants.push(germinatePlant(randomWorld(world)*worldW,randomWorld(world)*worldH,genome,()=>randomWorld(world)))}}if(key==="nightCooling"&&habitat)habitat.nightCooling=v;if(key==="windSpeed"&&habitat)setEnvironmentWind(habitat,{speed:v});if(key==="windAngle"&&habitat)setEnvironmentWind(habitat,{angle:v});if(key==="stormRate"&&habitat)habitat.stormRate=v;persistSettings()}}));
 // World tab interactive weather, season, landform, and overlay bindings
 panel.querySelector("#landform")?.addEventListener("change",e=>{settings.landform=e.target.value;persistSettings();reset()});
 panel.querySelectorAll("[data-overlay]").forEach(btn=>btn.addEventListener("click",()=>{overlayMode=btn.dataset.overlay;settings.overlayMode=overlayMode;showHabitat=overlayMode!=="none";habitatOverlayTick=-Infinity;persistSettings();drawPanel()}));
 panel.querySelectorAll("[data-season]").forEach(btn=>btn.addEventListener("click",()=>{const val=btn.dataset.season;seasonLock=val==="auto"?null:Number(val);setEnvironmentSeason(habitat,seasonLock);drawPanel()}));
 // Plant & ascension focus actions
 panel.querySelector("#center-plant")?.addEventListener("click",()=>{const p=habitat.plants.find(x=>x.id===selectedPlantId);if(p){camera.x=p.x;camera.y=p.y;camera.zoom=Math.max(camera.zoom,1.35);clampCamera()}});
 panel.querySelector("#open-flora-dna")?.addEventListener("click",()=>openTab("PLANTS"));
 panel.querySelector("#focus-ancient")?.addEventListener("click",()=>focusLifeStage("ancient"));
 panel.querySelector("#focus-elder")?.addEventListener("click",()=>focusLifeStage("elder"));
 panel.querySelector("#focus-nest")?.addEventListener("click",()=>focusNest());
 let boundHold=null,boundEditing=false;
 panel.querySelectorAll("[data-bound]").forEach(button=>{
  const edit=()=>{if(boundEditing)return;boundEditing=true;editParameterBound(button)};
  button.addEventListener("pointerdown",()=>{boundEditing=false;boundHold=setTimeout(edit,500)});
  for(const event of ["pointerup","pointerleave","pointercancel"] )button.addEventListener(event,()=>{clearTimeout(boundHold);boundHold=null});
  button.addEventListener("contextmenu",e=>{e.preventDefault();clearTimeout(boundHold);edit()});
 });
 panel.querySelector("#resetParameters")?.addEventListener("click",()=>{if(!confirm("Reset every custom parameter and slider bound to its default value?"))return;try{localStorage.removeItem(SETTINGS_KEY)}catch{}settings=resolveSettings();overlayMode=settings.overlayMode||"none";seasonLock=null;if(habitat)habitat.nightCooling=settings.nightCooling;reset();tab="SETTINGS";drawPanel()});
 panel.querySelector("#worldScale")?.addEventListener("change",e=>{settings.worldScale=Number(e.target.value);persistSettings();fit(true);reset();tab="SETTINGS";drawPanel()});panel.querySelector("#environment")&&(panel.querySelector("#environment").value=settings.environment);panel.querySelector("#selectionModel")?.addEventListener("change",e=>{settings.selectionModel=e.target.value;persistSettings();evolution.setSelection({models:[settings.selectionModel],context:{optima:{speed:1,perception:1,metabolism:1,fertility:1}}})});panel.querySelector("#environment")?.addEventListener("change",e=>{settings.environment=e.target.value;persistSettings();reset()});panel.querySelector("#plants")?.addEventListener("change",e=>showPlants=e.target.checked);panel.querySelector("#vectors")?.addEventListener("change",e=>showVectors=e.target.checked);panel.querySelector("#vision")?.addEventListener("change",e=>showVision=e.target.checked);panel.querySelector("#reseed")?.addEventListener("click",reset);panel.querySelector("#center")?.addEventListener("click",()=>{selected=null;camera={x:worldW/2,y:worldH/2,zoom:activeScenario?(activeScenario.observation?.camera?.zoom||Math.min(w/worldW,h/worldH)):.25};clampCamera()});
 if(tab==="OBSERVATORY")drawHistoryCharts();
 if(tab==="PERF"){updatePerfPanelLive();panel.querySelector("#perf-sweep-btn")?.addEventListener("click",runBrowserStressSweep);panel.querySelector("#perf-copy-btn")?.addEventListener("click",copyPerfTelemetry)}
 panel.querySelector("#export")?.addEventListener("click",()=>{downloadJson("boids-world.json",{version:3,world,habitat,history,settings})});
}
function perfPanelHTML(){
 return '<h2>LIVE BENCHMARK</h2><p class="muted">Zero-GC 120-frame rolling timings, spatial hash load, and offscreen canvas cache telemetry.</p><div class="perf-grid"><div class="perf-kpi"><span>Frame Rate</span><b id="perf-fps">--</b></div><div class="perf-kpi"><span>Avg / P95 Frame</span><b id="perf-frame">--</b></div><div class="perf-kpi"><span>Sim / Render</span><b id="perf-split">--</b></div><div class="perf-kpi"><span>60 FPS Budget</span><b id="perf-budget">--</b></div></div><canvas id="perf-spark" class="perf-spark" width="270" height="78"></canvas><h3>PHASE BREAKDOWN (AVG MS)</h3>'+PERF_PHASES.map(([key,label,color])=>'<div class="perf-bar-row"><div class="perf-bar-head"><span>'+label+'</span><b id="perf-v-'+key+'">0.00 ms</b></div><div class="perf-bar-track"><div id="perf-b-'+key+'" class="perf-bar-fill" style="width:0%;background:'+color+'"></div></div></div>').join("")+'<h3>ENGINE &amp; OFFSCREEN CACHES</h3><div class="metric"><span>Living / total agents</span><b id="perf-agents">--</b></div><div class="metric"><span>Plants / spores / fusions</span><b id="perf-eco">--</b></div><div class="metric"><span>Backdrop cache hits / builds</span><b id="perf-backdrop">--</b></div><div class="metric"><span>Clock dial / sprite canvases</span><b id="perf-sprites">--</b></div><button id="perf-sweep-btn" type="button">Run 250 / 500 sweep</button><button id="perf-copy-btn" type="button">Copy telemetry</button><div id="perf-status" class="perf-status"></div><div id="perf-sweep-out" class="perf-sweep">'+(perf.sweepResults||"")+'</div>';
}
function updatePerfPanelLive(){
 if(tab!=="PERF"||!panel.classList.contains("open"))return;
 const avgFrame=perfMean(perf.frame),p95Frame=perfP95(perf.frame),avgSim=perfMean(perf.sim),avgDraw=perfMean(perf.draw),budgetPct=(avgFrame/16.6667)*100;
 const setTxt=(id,val)=>{const el=document.getElementById(id);if(el)el.textContent=val};
 setTxt("perf-fps",(fps?Math.round(fps):0)+" FPS");
 setTxt("perf-frame",avgFrame.toFixed(2)+" / "+p95Frame.toFixed(2)+" ms");
 setTxt("perf-split",avgSim.toFixed(2)+" / "+avgDraw.toFixed(2)+" ms");
 setTxt("perf-budget",budgetPct.toFixed(0)+"%");
 const denom=Math.max(.5,avgFrame);
 for(let i=0;i<PERF_PHASES.length;i++){const [key]=PERF_PHASES[i],ms=perfMean(perf[key]);setTxt("perf-v-"+key,ms.toFixed(2)+" ms");const bar=document.getElementById("perf-b-"+key);if(bar)bar.style.width=Math.min(100,(ms/denom)*100).toFixed(1)+"%"}
 let living=0;for(let i=0;i<world.agents.length;i++)if(!world.agents[i].dead)living++;
 setTxt("perf-agents",living+" / "+world.agents.length);
 setTxt("perf-eco",habitat.plants.length+" / "+(habitat.spores?.length||0)+" / "+(world.fusions?.length||0));
 setTxt("perf-backdrop",perf.backdropHits+" / "+perf.backdropRebuilds);
 setTxt("perf-sprites",(clockDialCanvas?"ready":"idle")+" · "+perf.spriteCacheCount+" seg / "+(segmentAtlasReady?37:0)+" atlas");
 const cv=document.getElementById("perf-spark");
 if(cv&&perf.count){const g=cv.getContext("2d"),cw=cv.width,ch=cv.height,n=perf.count;g.clearRect(0,0,cw,ch);let maxMs=20;for(let i=0;i<n;i++)if(perf.frame[i]>maxMs)maxMs=perf.frame[i];maxMs=Math.min(80,Math.ceil(maxMs/4)*4);const y16=ch-6-(16.6667/maxMs)*(ch-14);g.strokeStyle="rgba(255,176,102,.45)";g.setLineDash([4,3]);g.lineWidth=1;g.beginPath();g.moveTo(0,y16);g.lineTo(cw,y16);g.stroke();g.setLineDash([]);g.fillStyle="rgba(255,176,102,.75)";g.font="9px ui-monospace,monospace";g.fillText("16.7ms (60fps)",4,Math.max(10,y16-3));g.strokeStyle="#00f5c4";g.lineWidth=1.6;g.beginPath();for(let i=0;i<n;i++){const idx=(perf.index-n+i+PERF_WINDOW)%PERF_WINDOW,val=perf.frame[idx],x=(i/Math.max(1,n-1))*cw,y=ch-6-Math.min(1,val/maxMs)*(ch-14);if(i===0)g.moveTo(x,y);else g.lineTo(x,y)}g.stroke();g.fillStyle="#8bf0ce";g.fillText("MAX "+maxMs+"ms",cw-56,11)}
}
function runBrowserStressSweep(){
 const status=$("#perf-status"),outEl=$("#perf-sweep-out");if(status)status.textContent="Running isolated 250 / 500-agent sweep…";
 setTimeout(()=>{
  const runCase=count=>{
   const wTest=ensureRuntimeWorldShape(createWorld(3200,2000,count,7301)),hTest=createEnvironment(3200,2000,7301,{cols:32,rows:20});
   initWorldRuntimeState(wTest);initHabitatFloraState(hTest);
   const rng=()=>randomWorld(wTest);
   for(let pi=0;pi<18;pi++)hTest.plants.push(germinatePlant(rng()*3200,rng()*2000,createPlantGenome(rng),rng));
   for(const a of wTest.agents){a.sex=rng()<.5?"female":"male";a.traits=Object.freeze(createTraits(rng));a.phenotype=phenotype(a.traits);a.radius=a.phenotype.radius;a.mass=a.phenotype.mass;a.baseMass=a.mass;a.massScale=1;a.health=1;a.injury=0;a.age=3000;a.energy=1.6;a.kind="centipede";a.segments=8;a.segmentAges=[3000,2600,2200,1800,1400,1000,600,200];a.morphology=createCentipedeMorphology(a.traits,rng);a.segmentTrail=Array.from({length:16},(_,k)=>({x:a.x-k*2,y:a.y}));a.neural=freezeNetwork(createNetworkGenome({inputs:36,outputs:5,random:rng}))}
   const ticks=12,acc={vision:0,repro:0,step:0,fusion:0,combat:0,bodies:0,eco:0};
   for(let t=0;t<ticks+3;t++){
    const rec=t>=3;let s0=performance.now();
    const vf=createVisionField(wTest.agents,wTest.width,wTest.height,110);for(const a of wTest.agents)if(!a.dead)castVision(a,wTest.agents,{field:vf,rays:settings.visionRays,range:settings.perception});
    if(rec)acc.vision+=performance.now()-s0;s0=performance.now();
    updateReproduction(wTest,1,{maxPopulation:count+40,random:rng,inheritTraits:(a,b)=>inheritTraits(a,b,rng)});
    if(rec)acc.repro+=performance.now()-s0;s0=performance.now();
    stepWorld(wTest,1,{perception:0,separation:0,reproduction:false,maxSpeed:settings.maxSpeed,energyCost:(a,dt)=>calculateEnergyCost(a,dt,wTest.tick),behaviour:a=>{const o=evaluateNetwork(a.neural,neuralSenseVector(a,4,settings.perception,settings.maxSpeed));return{turn:(o[0]-.5)*.2,thrust:.5+o[1]*.5}}});
    if(rec)acc.step+=performance.now()-s0;s0=performance.now();
    updateParallelFusion(wTest,1);updateSharedTrunkFusion(wTest,1);updateHierarchicalFusion(wTest,1);updateSerialFusion(wTest,1);updateModularFusion(wTest,1);
    if(rec)acc.fusion+=performance.now()-s0;s0=performance.now();
    updateCombat(wTest,1,{random:rng});
    if(rec)acc.combat+=performance.now()-s0;s0=performance.now();
    updateCentipedeBodies(wTest.agents,{width:wTest.width,height:wTest.height,tick:wTest.tick});
    if(rec)acc.bodies+=performance.now()-s0;s0=performance.now();
    const pGrid=buildSpatialGrid(hTest.plants,96);
    advanceEnvironment(hTest,1);updatePlantCollisionsAndRustle(wTest.agents,hTest.plants,pGrid,wTest,1,{plantScale:PLANT_SCALE,gridNearby,worldW:3200,worldH:2000});updateFluidAndTerrainPhysics(wTest.agents,hTest,wTest,1,{sampleFlow});
    if(rec)acc.eco+=performance.now()-s0;
   }
   const total=(acc.vision+acc.repro+acc.step+acc.fusion+acc.combat+acc.bodies+acc.eco)/ticks;
   return{count,total,vision:acc.vision/ticks,repro:acc.repro/ticks,step:acc.step/ticks,fusion:acc.fusion/ticks,combat:acc.combat/ticks,bodies:acc.bodies/ticks,eco:acc.eco/ticks};
  };
  const r250=runCase(250),r500=runCase(500);
  const html='<b>Browser Sweep (12 ticks, 8-seg + 36-in NEAT)</b><br>'
   +`N=250: <b>${r250.total.toFixed(2)} ms/tick</b> (vis ${r250.vision.toFixed(1)}, step ${r250.step.toFixed(1)}, bodies ${r250.bodies.toFixed(1)}, fusion ${r250.fusion.toFixed(1)})<br>`
   +`N=500: <b>${r500.total.toFixed(2)} ms/tick</b> (vis ${r500.vision.toFixed(1)}, step ${r500.step.toFixed(1)}, bodies ${r500.bodies.toFixed(1)}, fusion ${r500.fusion.toFixed(1)})`;
  perf.sweepResults=html;
  if(outEl)outEl.innerHTML=html;
  if(status)status.textContent="Sweep complete.";
 },16);
}
async function copyPerfTelemetry(){
 const lines=["| Metric | Value |","|---|---|",`| FPS | ${Math.round(fps)} |`,`| Avg / P95 Frame | ${perfMean(perf.frame).toFixed(2)} / ${perfP95(perf.frame).toFixed(2)} ms |`,`| Sim / Render | ${perfMean(perf.sim).toFixed(2)} / ${perfMean(perf.draw).toFixed(2)} ms |`,...PERF_PHASES.map(([k,label])=>`| ${label} | ${perfMean(perf[k]).toFixed(2)} ms |`),`| Backdrop Cache Hits / Builds | ${perf.backdropHits} / ${perf.backdropRebuilds} |`,`| Cached Segment Sprites | ${perf.spriteCacheCount} |`];
 const status=$("#perf-status");
 try{await navigator.clipboard.writeText(lines.join("\n"));if(status)status.textContent="Telemetry copied to clipboard."}catch{if(status)status.textContent="Clipboard unavailable in this frame."}
}
const moreBtn=$("#more-tabs"),moreMenu=$("#more-menu");
function setMoreMenu(open){if(!moreMenu||!moreBtn)return;moreMenu.hidden=!open;moreBtn.setAttribute("aria-expanded",String(open))}
if(moreBtn)moreBtn.onclick=e=>{e.stopPropagation();setMoreMenu(moreMenu.hidden)};
document.addEventListener("click",e=>{if(moreMenu&&!moreMenu.hidden&&!moreMenu.contains(e.target)&&!moreBtn?.contains(e.target))setMoreMenu(false)});
function openTab(nextTab){tab=nextTab;panel.classList.add("open");setMoreMenu(false);drawPanel();document.querySelectorAll("[data-tab]").forEach(x=>x.classList.toggle("active",x.dataset.tab===nextTab))}
document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{if(b.id==="settings-btn"&&tab==="SETTINGS"&&panel.classList.contains("open"))panel.classList.remove("open");else openTab(b.dataset.tab)});
$("#fps").onclick=()=>{if(tab==="PERF"&&panel.classList.contains("open"))panel.classList.remove("open");else openTab("PERF")};
document.querySelector("#close").onclick=()=>panel.classList.remove("open");$("#pause").onclick=e=>{running=!running;e.target.textContent=running?"Pause":"Resume"};$("#reset").onclick=reset;
canvas.addEventListener("pointerdown",e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===1)gesture={x:e.clientX,y:e.clientY,cx:camera.x,cy:camera.y,moved:false}});
canvas.addEventListener("pointermove",e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===1&&gesture){const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;if(Math.abs(dx)+Math.abs(dy)>5){gesture.moved=true;selected=null}camera.x=gesture.cx-dx/camera.zoom;camera.y=gesture.cy-dy/camera.zoom;clampCamera()}});
function zoomAt(x,y,factor){const fitZoom=Math.min(w/Math.max(1,worldW),h/Math.max(1,worldH)),minZoom=Math.max(.04,fitZoom*.65),before=screenToWorld(x,y);camera.zoom=Math.max(minZoom,Math.min(32,camera.zoom*factor));const after=screenToWorld(x,y);camera.x+=before.x-after.x;camera.y+=before.y-after.y;clampCamera()}
canvas.addEventListener("wheel",e=>{e.preventDefault();zoomAt(e.clientX,e.clientY,e.deltaY<0?1.12:.89)},{passive:false});
canvas.addEventListener("pointerup",e=>{const was=gesture?.moved;pointers.delete(e.pointerId);pinchDistance=0;if(pointers.size===0){if(!was){const p=screenToWorld(e.clientX,e.clientY);const pickRadius=Math.max(14,18/Math.max(.35,camera.zoom));selected=world.agents.reduce((best,a)=>{const d=Math.hypot(a.x-p.x,a.y-p.y);return d<(best?.d??pickRadius)?{id:a.id,d}:best},null)?.id??null;if(selected!==null){selectedPlantId=null;const a=world.agents.find(a=>a.id===selected);const stageSpec=CENTIPEDE_LIFE_STAGES[a.lifeStage||classifyCentipedeStage(a)]||CENTIPEDE_LIFE_STAGES.mature;const branchName=MORPHOLOGY_BRANCHES[a.morphology?.branch]?.name||"Basal carapace";const selEval=evaluateSelection(a,{models:[settings.selectionModel||"natural"],context:{optima:{speed:1,perception:1,metabolism:1,fertility:1}}});const parasOn=(world.attachments||[]).filter(att=>att.hostId===a.id).length,parasOf=(world.attachments||[]).find(att=>att.guestId===a.id);const roleParts=[];if(a.ridingParentId!=null)roleParts.push('riding #'+a.ridingParentId);if(a.nestRole)roleParts.push('nest '+a.nestRole);if(a.jawLatchId!=null)roleParts.push('wrestling #'+a.jawLatchId);if(a.constrictingId!=null)roleParts.push('constricting #'+a.constrictingId);if(a.constrictedBy!=null)roleParts.push('constricted');if(parasOf)roleParts.push('parasitizing #'+parasOf.hostId);if(parasOn)roleParts.push(parasOn+' parasite(s)');const roleText=roleParts.length?' · '+roleParts.join(' · '):'';const genomeRows=describeGenome(a.traits).filter(({key})=>["speed","attack","damage","defense","carnivory","frugivory","toxinResistance","maneuverability"].includes(key)).map(({key,value})=>'<div class="metric"><span>'+key+'</span><b>'+value.toFixed(3)+'</b></div>').join('');tab="DNA";panel.classList.add("open");drawPanel();panel.insertAdjacentHTML("beforeend",'<h3>Selected organism #'+a.id+(a.speciesName?' · '+a.speciesName:'')+'</h3><p><strong style="color:'+(a.ascensionTier>=3?'#7ef8ff':a.ascensionTier===2?'#ffd978':'#38f2c7')+'">'+stageSpec.label+'</strong> · '+(a.segments||1)+' segments · '+branchName+' · HP '+(a.hp??a.maxHp??a.health??1).toFixed(1)+'/'+(a.maxHp??1).toFixed(1)+roleText+'</p><p>Energy '+a.energy.toFixed(3)+' · age '+Math.floor(a.age)+' · selection '+selEval.score.toFixed(3)+' · toxin '+(a.toxinLoad||0).toFixed(2)+'</p>'+genomeRows)}else if(showPlants){const hitPlant=habitat.plants.reduce((best,pl)=>{const d=Math.hypot(pl.x-p.x,pl.y-p.y);return d<(best?.d??Math.max(64,pickRadius*2.4))?{id:pl.id,d}:best},null);if(hitPlant){selectedPlantId=hitPlant.id;tab="PLANT";panel.classList.add("open");drawPanel()}else{selectedPlantId=null}}}gesture=null}});
let pinchDistance=0;canvas.addEventListener("pointermove",()=>{if(pointers.size===2){const pts=[...pointers.values()],d=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);if(pinchDistance)zoomAt((pts[0].x+pts[1].x)/2,(pts[0].y+pts[1].y)/2,d/pinchDistance);pinchDistance=d}else pinchDistance=0});
addEventListener("resize",()=>fit(false));fit(true);reset();
function loop(t){
 const frameStart=performance.now();
 const now=Number.isFinite(t)?t:frameStart;
 const rawDt=last?(now-last)/50:1;
 const dt=Math.max(.05,Math.min(Number.isFinite(rawDt)&&rawDt>0?rawDt:1,2));last=now;fpsFrames++;if(!fpsStamp)fpsStamp=now;
 if(now-fpsStamp>=500){const measured=fpsFrames*1000/(now-fpsStamp);fps=fps?fps*.65+measured*.35:measured;const out=$("#fps");if(out)out.textContent="FPS "+Math.round(fps)+" · "+perfMean(perf.frame).toFixed(1)+"ms";fpsFrames=0;fpsStamp=now}
 let tVision=0,tRepro=0,tStep=0,tFusion=0,tCombat=0,tBodies=0,tPlants=0;
 let sharedMaps=null;
 if(running){for(let stepIdx=0;stepIdx<settings.speed;stepIdx++){
  let p0=performance.now();
  const agentGrid=buildSpatialGrid(world.agents,96),plantGrid=buildSpatialGrid(habitat.plants,96);
  const plantLookup=new Map(),plantIdByRef=new Map(),agentById=new Map();
  for(let pi=0;pi<habitat.plants.length;pi++){const p=habitat.plants[pi],pid=-(p.id||pi+1);plantLookup.set(pid,p);plantIdByRef.set(p,pid)}
  for(let ai=0;ai<world.agents.length;ai++){const a=world.agents[ai];agentById.set(a.id,a)}
  sharedMaps={agentById,plantLookup};
  if(!activeScenario||activeScenario.simulation.enabledSystems?.vision===true){
   const sensoryPopulation=[];
   for(let ai=0;ai<world.agents.length;ai++){const a=world.agents[ai];if(!a.dead)sensoryPopulation.push(a)}
   for(let pi=0;pi<habitat.plants.length;pi++){const p=habitat.plants[pi];sensoryPopulation.push({id:-(p.id||pi+1),x:p.x,y:p.y,vx:0,vy:0,radius:16+p.traits.leafSize*14,kind:"plant",traits:p.traits})}
   for(let wi=0;wi<waterTargets.length;wi++)sensoryPopulation.push(waterTargets[wi]);
   const visionField=createVisionField(sensoryPopulation,worldW,worldH,110);
   const fovRad=settings.visionFov*Math.PI/180;
   for(let ai=0;ai<world.agents.length;ai++){const a=world.agents[ai];if(a.dead)continue;a.visionClock=(a.visionClock||0)+dt;if(a.visionClock>=settings.visionUpdate){castVision(a,sensoryPopulation,{field:visionField,rays:settings.visionRays,range:settings.perception*(a.traits.visionRange||1)*(a.headSenseBoost>0?1.25:1),fieldOfView:fovRad*(a.traits.visionArc||1),memoryDecay:settings.visionMemory,noise:settings.visionNoise,precision:settings.visionPrecision,dt:a.visionClock});a.visionClock=0}}
  }
  tVision+=performance.now()-p0;p0=performance.now();
  const cagePoly=activeScenario?.world?.cageWalls?activeScenario.world.landmasses?.[0]?.points:null;
  updatePreCollisionFeelers(world.agents,habitat.plants,plantGrid,gridNearby,cagePoly,worldW,worldH);
  if(!activeScenario||activeScenario.simulation.enabledSystems?.reproduction===true)updateReproduction(world,dt,{maxPopulation:800,eggLaying:true,onLayClutch:({mother,father,livingFather,site,clutch})=>createNestWithEggs(world,mother,livingFather||father,site,clutch,()=>randomWorld(world)),random:()=>randomWorld(world),expressTraits:(genome,traits,context)=>expressChromosome(genome,traits,context).traits,inheritTraits:(a,b)=>inheritTraits(a,b,()=>randomWorld(world)),inheritOrganism:(a,b)=>({...evolution.inherit(a,b),morphology:inheritCentipedeMorphology(a.morphology,b.morphology,()=>randomWorld(world))}),environmentAt:a=>sampleEnvironment(habitat,a.x,a.y),birthInterval:settings.birthInterval,broodSize:settings.broodSize,selectionScore:a=>speciesSharedFitness(a,speciesState,{models:[settings.selectionModel||"natural"],context:{optima:{speed:1,perception:1,metabolism:1,fertility:1}}}),isValidBirthSite:(x,y)=>!cagePoly||pointInPolygon(x,y,cagePoly,10),findBirthSite:(mother,random)=>{const motherR=Math.max(2,(mother.radius||2)*(mother.massScale||1));for(let i=0;i<16;i++){const angle=random()*Math.PI*2,r=motherR+8+random()*46,x=Math.max(0,Math.min(worldW,mother.x+Math.cos(angle)*r)),y=Math.max(0,Math.min(worldH,mother.y+Math.sin(angle)*r)),env=sampleEnvironment(habitat,x,y);if(!env.water&&env.moisture>.2&&env.temperature>.2&&(!cagePoly||pointInPolygon(x,y,cagePoly,10)))return{x,y}}return mother}});
  tRepro+=performance.now()-p0;p0=performance.now();
  stepWorld(world,dt,{perception:0,separation:0,alignment:0,cohesion:0,separationForce:0,maxSpeed:settings.maxSpeed,maxAge:Infinity,reproduction:false,energyCost:(a,dt)=>calculateEnergyCost(a,dt,world.tick),behaviour:(activeScenario&&activeScenario.simulation.enabledSystems?.behaviour!==true)?undefined:(a)=>{
   if(a.ridingParentId!=null)return{turn:Math.atan2(a.vy||0,a.vx||1),thrust:0,stop:true,activity:"riding"};
   if(a.activity==="parasitizing")return{turn:Math.atan2(a.vy||0,a.vx||1),thrust:0,stop:true,activity:"parasitizing"};
   const out=a.neural?evaluateNetwork(a.neural,neuralSenseVector(a,4,settings.perception,settings.maxSpeed)):[.5,.4,.5,.5,.5],climate=sampleEnvironment(habitat,a.x,a.y);
   const thirst=a.thirst||0;
   let activity=a.activity||null,activityTarget=a.activityTarget??null,activityNodeTarget=a.activityNodeTarget??null,waterTarget=a.waterTarget??null,nesting=!!a.nesting,feedCooldown=Math.max(0,(a.feedCooldown||0)-dt),feedTicks=a.feedTicks||0;
   const selfR=Math.max(2,(a.radius||3)*(a.massScale||1)),waveSpd=Math.hypot(a.waveVx||0,a.waveVy||0);
   const control=(turn,thrust,stop=false)=>({turn,thrust,stop,activity,activityTarget,activityNodeTarget,waterTarget,nesting,feedCooldown,feedTicks});
   const nestCmd=steerNestParents(a,world,settings.maxTurnRate??.12,world.tick);
   if(nestCmd){activity=nestCmd.activity;nesting=!!nestCmd.nesting;return control(nestCmd.turn,nestCmd.thrust,nestCmd.stop)}
   if(a.constrictedBy!=null){const base=Math.atan2(a.vy||0,a.vx||1);return control(base+Math.sin(world.tick*.55+a.id)*.65,.22,false)}
   if(climate.water&&!activeScenario?.world?.cageWalls&&a.morphology?.branch!==1){activity=null;activityTarget=null;activityNodeTarget=null;waterTarget=null;feedTicks=0;const bank=nearestLandPoint(a.x,a.y,320);if(bank)return control(Math.atan2(bank.y-a.y,bank.x-a.x),1.25);return control(Math.atan2(worldH/2-a.y,worldW/2-a.x),.8)}
   if(waveSpd>.26){if(waveSpd>.38){activity=null;activityTarget=null;activityNodeTarget=null;waterTarget=null;nesting=false;feedTicks=0}const wAng=Math.atan2(a.waveVy||0,a.waveVx||0),curAng=Math.atan2(a.vy||0,a.vx||1),blend=Math.min(.68,waveSpd*.38),turn=Math.atan2(Math.sin(curAng)*(1-blend)+Math.sin(wAng)*blend,Math.cos(curAng)*(1-blend)+Math.cos(wAng)*blend);return control(turn,Math.min(1.45,Math.max(.82,.65+waveSpd*.45)),false)}
   const sensed=nearestSensed(a.senses);
   // Meat chunk natural attraction (gives chance to activate carnivory on bite)
   if((!activity||activity==="constricting")&&a.lifeStage!=="infant"&&a.energy<2.35&&world.meatChunks?.length){
    const mRange=240*(a.traits.perception||1);let bestM=null,bestScore=mRange*mRange;
    for(let mi=0;mi<world.meatChunks.length;mi++){
     const ch=world.meatChunks[mi],dx=ch.x-a.x,dy=ch.y-a.y,d2=dx*dx+dy*dy;
     if(d2>bestScore)continue;
     const stageMul=ch.stage==="brown"?2.1:ch.stage==="spoiled"?1.35:1.0;
     if(d2*stageMul<bestScore){bestScore=d2*stageMul;bestM=ch}
    }
    if(bestM&&activity!=="constricting"){activity=null;return control(Math.atan2(bestM.y-a.y,bestM.x-a.x),1.15)}
   }
   // Larger centipedes surround & constrict smaller prey
   if((!activity||activity==="constricting")&&(a.segments||1)>=8&&((a.traits.carnivory||0)>.14||a.constrictingId!=null||(a.traits.aggression||0)>.45)){
    let coilTarget=a.constrictingId!=null?agentById.get(a.constrictingId):null;
    if(!coilTarget||coilTarget.dead){
     const huntR=Math.max(105,selfR*5.5),nearRivals=gridNearby(agentGrid,a.x,a.y,huntR);
     let bestD2=huntR*huntR;coilTarget=null;
     for(let ri=0;ri<nearRivals.length;ri++){
      const o=nearRivals[ri];
      if(!o||o.dead||o.id===a.id||o.ridingParentId!=null||(o.nestId!=null&&o.nestId===a.nestId))continue;
      if(!((a.mass||1)>=(o.mass||1)*1.18||(a.segments||1)>=(o.segments||1)*1.4))continue;
      const dx=o.x-a.x,dy=o.y-a.y,d2=dx*dx+dy*dy;
      if(d2<bestD2){bestD2=d2;coilTarget=o}
     }
    }
    if(coilTarget&&!coilTarget.dead){
     const preyR=Math.max(2,(coilTarget.radius||3)*(coilTarget.massScale||1)),coilR=Math.max(selfR*1.1+preyR,preyR*1.7+5);
     const rx=a.x-coilTarget.x,ry=a.y-coilTarget.y,d=Math.hypot(rx,ry)||1;
     const dir=(a.id%2===0?1:-1),radAng=Math.atan2(ry,rx),tanAng=radAng+dir*(Math.PI*.5),inBias=Math.max(-.4,Math.min(.95,(d-coilR)/Math.max(6,coilR)));
     const steerAng=Math.atan2(Math.sin(tanAng)-Math.sin(radAng)*inBias,Math.cos(tanAng)-Math.cos(radAng)*inBias);
     activity="constricting";activityTarget=coilTarget.id;
     return control(steerAng,1.32);
    }else if(activity==="constricting"){activity=null;activityTarget=null}
   }
   if(!activity&&sensed&&sensed.kind!=="plant"&&(a.traits.carnivory||0)>.18&&a.energy<2.15)return control(Math.atan2(sensed.y-a.y,sensed.x-a.x),1.35);
   if(!activity&&a.nestId==null&&a.energy<2.05&&world.eggs?.length){
    const egg=findNearestEdibleEgg(a,world,180*(a.traits.perception||1));
    if(egg)return control(Math.atan2(egg.y-a.y,egg.x-a.x),1.05);
   }
   let feedPlant=activity==="feeding"?plantLookup.get(activityTarget):null,feedNode=feedPlant?getPlantNodeMap(feedPlant).get(activityNodeTarget):null;
   if(activity==="feeding"){
    feedTicks+=dt;
    if(a.energy>=2.05||feedTicks>135){activity=null;activityTarget=null;activityNodeTarget=null;feedCooldown=a.energy>=2.05?160:95;feedTicks=0;feedPlant=null;feedNode=null}
    else if(!feedPlant||!feedNode||(feedNode.food??1)<=.015){const candidates=ediblePlantNodes(feedPlant);let bestNode=null,bestD2=Infinity;for(let ci=0;ci<candidates.length;ci++){const c=candidates[ci],dx=feedPlant.x+c.x*PLANT_SCALE-a.x,dy=feedPlant.y+c.y*PLANT_SCALE-a.y,d2=dx*dx+dy*dy;if(d2<bestD2){bestD2=d2;bestNode=c}}feedNode=bestNode;if(feedNode)activityNodeTarget=feedNode.id;else{activity=null;activityTarget=null;activityNodeTarget=null;feedCooldown=60;feedTicks=0}}
   }else{feedTicks=0}
   if(!activity&&feedCooldown<=0&&a.energy<1.82){const nearPlants=gridNearby(plantGrid,a.x,a.y,260),frug=a.traits.frugivory??.45,toxRes=a.traits.toxinResistance??.35;let bestP=null,bestN=null,bestScore=67600,bestId=null;for(let pi=0;pi<nearPlants.length;pi++){const p=nearPlants[pi],nodes=ediblePlantNodes(p),toxPenalty=Math.max(0,(p.traits.toxicity??.25)-toxRes*.9)*1800,thornPenalty=Math.max(0,(p.traits.thorns??.25)-(a.traits.defense??1)*.5)*900;for(let ni=0;ni<nodes.length;ni++){const node=nodes[ni],dx=p.x+node.x*PLANT_SCALE-a.x,dy=p.y+node.y*PLANT_SCALE-a.y,d2=dx*dx+dy*dy;const fruitBonus=node.fruit?.food>.015?frug*3800:0;const score=d2+toxPenalty+thornPenalty-fruitBonus;if(d2<67600&&score<bestScore){bestScore=score;bestP=p;bestN=node;bestId=plantIdByRef.get(p)}}}if(bestP){activity="feeding";activityTarget=bestId;activityNodeTarget=bestN.id;feedPlant=bestP;feedNode=bestN;feedTicks=0}}
   if(!activity&&thirst>.48){let best=null,bestD2=Infinity,candidates=gridNearby(waterGrid,a.x,a.y,240);if(!candidates.length)candidates=waterTargets;for(let ci=0;ci<candidates.length;ci++){const pt=candidates[ci],dx=pt.x-a.x,dy=pt.y-a.y,d2=dx*dx+dy*dy;if(d2<bestD2){bestD2=d2;best=pt}}if(best){activity="drinking";waterTarget=nearestLandPoint(best.x,best.y,36)||best}}
   if(activity==="feeding"||activity==="drinking"){const point=activity==="feeding"?(feedPlant&&feedNode?{x:feedPlant.x+feedNode.x*PLANT_SCALE,y:feedPlant.y+feedNode.y*PLANT_SCALE,traits:feedPlant.traits}:null):waterTarget;if(point){const dx=point.x-a.x,dy=point.y-a.y,d2=dx*dx+dy*dy;if(activity==="feeding"){const grazeReach=selfR+Math.max(8,point.traits.leafSize*8);if(d2<grazeReach*grazeReach){const dir=(a.id%2?1:-1),nibbleSweep=Math.sin(world.tick*.24+a.id*1.3)*.55;return control(Math.atan2(dy,dx)+dir*1.15+nibbleSweep,.42,false)}return control(Math.atan2(dy,dx),.75)}const stopDist=13;if(d2<stopDist*stopDist)return control(Math.atan2(dy,dx),0,true);return control(Math.atan2(dy,dx),.7)}activity=null;activityTarget=null;activityNodeTarget=null}
   if((a.coldStress>.08||(climate.daylight<.12&&climate.temperature<settings.coldThreshold))&&activity!=="feeding"&&activity!=="drinking"){const pocket=localHuddleTarget(a,gridNearby(agentGrid,a.x,a.y,settings.huddleRadius),settings.huddleRadius,5,settings.huddleSpacing);nesting=!!pocket;if(pocket){activity="huddling";const dx=pocket.x-a.x,dy=pocket.y-a.y;if(dx*dx+dy*dy>49)return control(Math.atan2(dy,dx),.42);return control(Math.atan2(a.vy,a.vx),.12,false)}if(activity==="huddling"){activity=null;nesting=false}}else if(activity==="huddling"){activity=null;nesting=false}
   if(a.reproductiveTarget!=null&&!activity){const mate=agentById.get(a.reproductiveTarget);if(mate&&!mate.dead){const dx=mate.x-a.x,dy=mate.y-a.y;if(dx*dx+dy*dy>484)return control(Math.atan2(dy,dx),.48);return control(Math.atan2(dy,dx)+1.05,.22,false)}}
   if(a.reproductiveState==="courting"&&a.matePartner!=null){const mate=agentById.get(a.matePartner);if(mate&&!mate.dead){const dx=mate.x-a.x,dy=mate.y-a.y;if(dx*dx+dy*dy<900)return control(Math.atan2(dy,dx)+1.05,.22,false)}}
   const threat=!!(sensed&&sensed.kind!=="plant"&&sensed.size>selfR*1.25),drive=sensed?(sensed.kind==="plant"?(a.energy<1.25&&feedCooldown<=0?out[2]*.75:0):(threat?-out[3]:out[2]*(a.traits.aggression||.5))):0,bearing=sensed?sensed.bearing:0;
   return control(Math.atan2(a.vy,a.vx)+(out[0]-.5)*.16*(a.traits.maneuverability||1)+bearing*drive*.13+(a.feelerTurn||0)*.85,.38+out[1]*.75+(sensed?.1:0))
  }});
  tStep+=performance.now()-p0;p0=performance.now();
  resolveAllBodyWallCollisions(world.agents,cagePoly,worldW,worldH,dt,world.tick,world);
  if(!activeScenario||activeScenario.simulation.enabledFusionTopologies.includes("1A-parallel"))updateParallelFusion(world,dt);
  if(!activeScenario||activeScenario.simulation.enabledFusionTopologies.includes("1B-shared-trunk"))updateSharedTrunkFusion(world,dt);
  if(!activeScenario||activeScenario.simulation.enabledFusionTopologies.includes("2C-hierarchical"))updateHierarchicalFusion(world,dt,activeScenario?.simulation.fusionOptions);
  if(!activeScenario||activeScenario.simulation.enabledFusionTopologies.includes("4C-serial"))updateSerialFusion(world,dt);
  if(!activeScenario||activeScenario.simulation.enabledFusionTopologies.includes("7C-modular"))updateModularFusion(world,dt);
  if(activeScenario&&Number.isFinite(activeScenario.observation.stopAfterFusionEvents)&&activeScenario.observation.stopAfterFusionEvents<900000&&(world.fusionEvents?.length||0)>=activeScenario.observation.stopAfterFusionEvents){running=false;const pause=$("#pause");if(pause)pause.textContent="Resume"}
  for(let ai=0;ai<world.agents.length;ai++){const a=world.agents[ai],justBorn=!a.bornInitialized,traitsChanged=a.phenotypeTraitsRef!==a.traits;if(!a.segmentAges?.length)a.segmentAges=Array.from({length:Math.max(1,a.segments||1)},(_,segment)=>Math.max(0,(a.age||0)-segment*420));else if(a.segmentAges.length<(a.segments||1))while(a.segmentAges.length<(a.segments||1))a.segmentAges.push(0);for(let segment=0;segment<a.segmentAges.length;segment++)a.segmentAges[segment]+=dt;if(justBorn){a.bornInitialized=true;if(a.parents){a.segments=1;a.segmentAges=[0];seedCentipedeSprite(a);a.growthAccumulator=0;a.kind="centipede";a.juvenileScale=a.juvenileScale??1;a.health=1;a.injury=0;a.dead=false;a.senses=[];a.thirst=.1;a.activity=a.ridingParentId!=null?"riding":null;a.attachedPrey=null}}if(traitsChanged&&a.age===0){a.health=1;a.injury=0;a.dead=false}a.gaitPhase=(a.gaitPhase||0)+Math.hypot(a.vx||0,a.vy||0)*dt*.65;a.juvenileScale=Math.min(1,(a.juvenileScale??1)+dt/1000);syncCentipedeStats(a,world,{resetHp:justBorn||traitsChanged});if(justBorn&&!a.dead)initUnfurledTrail(a)}
  tFusion+=performance.now()-p0;p0=performance.now();
  const getDecomposerBoost=(x,y)=>{
   const nearF=gridNearby(plantGrid,x,y,88);
   let boost=0;
   for(let fi=0;fi<nearF.length;fi++){const fp=nearF[fi];if(isFungalGuild(fp))boost+=.45}
   return Math.min(1.5,boost);
  };
  if(!activeScenario||activeScenario.simulation.enabledSystems?.combat===true)updateCombat(world,dt,{
   random:()=>randomWorld(world),
   onNutrientRelease:(x,y,amount)=>depositSoilNutrients(habitat,x,y,amount,1),
   environmentAt:(x,y)=>sampleEnvironment(habitat,x,y),
   getDecomposerBoost,
   onDecomposeStage:(corpse,stage,env)=>{
    if(stage==="fungal-decay"&&habitat.plants.length<780&&(!env?.water)){
     const nearF=gridNearby(plantGrid,corpse.x,corpse.y,75).filter(fp=>isFungalGuild(fp));
     if(nearF.length<2){
      const guildId=randomWorld(world)<.55?"sporecap-fungus":"shelf-mycelium";
      const ox=Math.max(8,Math.min(worldW-8,corpse.x+(randomWorld(world)-.5)*26)),oy=Math.max(8,Math.min(worldH-8,corpse.y+(randomWorld(world)-.5)*26));
      if(!sampleEnvironment(habitat,ox,oy).water){
       const fg=createPlantGenome(()=>randomWorld(world),null,guildId),fungi=germinatePlant(ox,oy,fg,()=>randomWorld(world));
       fungi.energy=.62;habitat.plants.push(fungi);
      }
     }
    }
   },
   onCarcassComplete:(corpse)=>{
    addHumusPatch(world,corpse.x,corpse.y,{radius:Math.min(54,18+(corpse.initialMass||.5)*22),richness:Math.min(1.4,.55+(corpse.initialMass||.5)*.65),maxLife:4800,kind:"carcass",hue:128,seed:corpse.id||1});
   },
   onChunkDisintegrate:(chunk)=>{
    for(let p=0;p<6;p++){
     const ang=(p/6)*Math.PI*2+(chunk.id||1)*.7;
     const sp=.25+((p%3)*.18);
     spawnFloraParticle(world,chunk.x,chunk.y,Math.cos(ang)*sp,Math.sin(ang)*sp,28,1.7,26,"spore");
    }
   }
  });
  updateNestsAndEggs(world,habitat,dt,{random:()=>randomWorld(world),maxPopulation:850,environmentAt:(x,y)=>sampleEnvironment(habitat,x,y),onEggDust:egg=>spawnFloraParticle(world,egg.x,egg.y,0,-.3,44,1.8,22,"petal")});
  forageEggs(world,dt);
  updateInfantRiders(world,dt);
  updateParasiticAttachments(world,agentGrid,agentById,dt);
  if(!activeScenario||activeScenario.simulation.enabledSystems?.needs===true)updateNeeds(dt,agentGrid);
  tCombat+=performance.now()-p0;p0=performance.now();
  if(!activeScenario||activeScenario.simulation.enabledSystems?.climate===true)advanceEnvironment(habitat,dt);if(activeScenario)updateScenarioTides();
  if(Math.floor(world.tick)%4===0)updateCanopyShade(habitat,habitat.plants);
  updateHumusPatches(world,dt,(x,y,amt)=>depositSoilNutrients(habitat,x,y,amt,1));
  const wWind=habitat.wind||{vx:.08,vy:.03};
  for(let pi=0;pi<habitat.plants.length;pi++){const p=habitat.plants[pi],env=sampleEnvironment(habitat,p.x,p.y);p.currentDaylight=env.daylight;let detritusBoost=0;if(isFungalGuild(p)){const hList=world.humusPatches;if(hList?.length)for(let hi=0;hi<hList.length;hi++){const hp=hList[hi],dx=hp.x-p.x,dy=hp.y-p.y;if(dx*dx+dy*dy<5625)detritusBoost+=hp.richness*.45}const nearA=gridNearby(agentGrid,p.x,p.y,75);for(let ai=0;ai<nearA.length;ai++)if(nearA[ai].dead)detritusBoost+=.5}p.localDetritusBoost=Math.min(1.5,detritusBoost);const grown=growPlant(p,env,dt*.15,()=>randomWorld(world));if(grown.nutrientUptake>0)consumeSoilNutrients(habitat,p.x,p.y,grown.nutrientUptake);const cycle=advancePlantPhenology(p,dt,habitat.dayLength);if(cycle.releaseSpores&&habitat.spores.length<8000){const genome=inheritPlantGenome(p.genome,p.genome,()=>randomWorld(world)),count=16+Math.floor(randomWorld(world)*18),gHue=p.traits?.pigment??162,disp=p.traits?.dispersal??.6;for(let i=0;i<count&&habitat.spores.length<8000;i++){const angle=randomWorld(world)*Math.PI*2,speed=(.035+randomWorld(world)*.18)*(.7+disp*.5);habitat.spores.push({x:p.x+(randomWorld(world)-.5)*5,y:p.y+(randomWorld(world)-.5)*5,vx:Math.cos(angle)*speed+wWind.vx*(.8+disp*.4),vy:Math.sin(angle)*speed+wWind.vy*(.8+disp*.4),age:0,genome,hue:gHue,aquatic:isAquaticGuild(p.guild),fungal:isFungalGuild(p.guild),salinityPref:p.traits?.salinityTolerance??.18,cloudId:p.id})}habitat.sporesReleased+=count}}
  const maxSporeAge=habitat.dayLength*2,keptSpores=[];
  for(let si=0;si<habitat.spores.length;si++){const sp=habitat.spores[si],flow=sampleFlow(habitat,sp.x,sp.y);sp.vx=sp.vx*.996+wWind.vx*.008+flow.vx*(sp.aquatic?.045:.014)+Math.sin((sp.cloudId||0)*.001+sp.age*.0002)*.0008;sp.vy=sp.vy*.996+wWind.vy*.008+flow.vy*(sp.aquatic?.045:.014);sp.x+=sp.vx*dt;sp.y+=sp.vy*dt;sp.age+=dt;if(sp.age>520&&randomWorld(world)<.000012*dt){const env=sampleEnvironment(habitat,sp.x,sp.y),okMoisture=sp.aquatic?env.moisture>.42:env.moisture>.28,okLight=sp.fungal?(env.nutrients>.38||(env.humus??0)>.28):env.light>.1,okWater=sp.aquatic?(!env.water||env.shoreline||(env.elevation??0)>.18):!env.water,okSalt=!sp.aquatic||((sp.salinityPref??.18)>.8?(env.salinity??0)>=.25:(env.salinity??0)<.45);if(okWater&&okMoisture&&okLight&&okSalt&&habitat.plants.length<780){const seedling=germinatePlant((sp.x+worldW)%worldW,(sp.y+worldH)%worldH,sp.genome,()=>randomWorld(world)),sinceDawn=((habitat.clock-habitat.dayLength*.25)%habitat.dayLength+habitat.dayLength)%habitat.dayLength;seedling.phenologyTicks=sinceDawn<dt?0:habitat.dayLength-sinceDawn;seedling.energy=.32;habitat.plants.push(seedling);habitat.sporesGerminated++;sp.age=1e9}}if(sp.age<maxSporeAge&&sp.x>=0&&sp.x<=worldW&&sp.y>=0&&sp.y<=worldH)keptSpores.push(sp)}
  habitat.spores=keptSpores;
  for(let pi=0;pi<habitat.plants.length;pi++){const p=habitat.plants[pi];p.stage=classifyPlantStage(p);p.budCooldown=(p.budCooldown??180)-dt;if(p.stage==="mature"&&p.energy>1.05&&p.budCooldown<=0&&randomWorld(world)<.0007*dt&&habitat.plants.length<780){const angle=randomWorld(world)*Math.PI*2,nx=(p.x+Math.cos(angle)*48+worldW)%worldW,ny=(p.y+Math.sin(angle)*48+worldH)%worldH,nEnv=sampleEnvironment(habitat,nx,ny);if(!nEnv.water||(isAquaticGuild(p.guild)&&(nEnv.shoreline||nEnv.elevation>.16))){const genome=inheritPlantGenome(p.genome,p.genome,()=>randomWorld(world));habitat.plants.push(germinatePlant(nx,ny,genome,()=>randomWorld(world)));p.energy-=.16;p.budCooldown=180;habitat.asexualBuds++}}}
  foragePlants(plantLookup,dt);
  updatePlantCollisionsAndRustle(world.agents,habitat.plants,plantGrid,world,dt,{plantScale:PLANT_SCALE,gridNearby,worldW,worldH,spores:habitat.spores,onDropFruit:(p,n,vx,vy)=>dropFruitPod(world,p,n,vx,vy,PLANT_SCALE)});
  updateStormBodyAndFloraForces(world.agents,habitat.plants,world,habitat,dt,{onDropFruit:(p,n,vx,vy)=>dropFruitPod(world,p,n,vx,vy,PLANT_SCALE)});
  updateFallenFruits(world,habitat,habitat.plants,cagePoly,dt,{random:()=>randomWorld(world)});
  updateMeatChunkAndCarcassCollisions(world,habitat.plants,cagePoly,dt);
  updateTremors(world,world.agents,habitat.plants,dt);
  shearParasitesOnObstacles(world,habitat.plants,dt);
  const plantContests=resolvePlantContests(world.agents,habitat.plants,dt,world.tick);world.plantConflicts=(world.plantConflicts||0)+plantContests.conflicts;if(plantContests.events.length){world.combatEvents=world.combatEvents||[];world.combatEvents.push(...plantContests.events);if(world.combatEvents.length>160)world.combatEvents.splice(0,world.combatEvents.length-160)}
  const survivors=[];for(let pi=0;pi<habitat.plants.length;pi++){const p=habitat.plants[pi],alive=p.energy>.015&&p.age<(p.traits.longevity||1)*12*habitat.dayLength;if(alive)survivors.push(p);else{depositSoilNutrients(habitat,p.x,p.y,.16+p.nodes.length*.012,1);addHumusPatch(world,p.x,p.y,{radius:22+Math.min(28,p.nodes.length*1.8),richness:.65,maxLife:4600,kind:(p.guild==="lantern-canopy"||p.guild==="star-cypress")?"stump":"litter",hue:p.traits?.pigment??130,seed:p.id||1});if(selectedPlantId===p.id)selectedPlantId=null}}habitat.plantDeaths+=habitat.plants.length-survivors.length;habitat.plants=survivors;
  tPlants+=performance.now()-p0;p0=performance.now();
  updateFluidAndTerrainPhysics(world.agents,habitat,world,dt,{sampleFlow});
  for(let ai=0;ai<world.agents.length;ai++){const a=world.agents[ai];if(a.dead)continue;const trail=a.segmentTrail||(a.segmentTrail=[]);if(!trail.length){trail.push({x:a.x,y:a.y})}else{const dx=a.x-trail[0].x,dy=a.y-trail[0].y;if(dx*dx+dy*dy>=.25)trail.unshift({x:a.x,y:a.y})}const bodyLength=Math.max(3,a.segments||1)*Math.max(1.5,(a.radius||2)*(a.massScale||1))*.59,limitLen=bodyLength*1.25;let retained=0,keep=1;for(let i=1;i<trail.length;i++){const dx=trail[i-1].x-trail[i].x,dy=trail[i-1].y-trail[i].y;retained+=Math.sqrt(dx*dx+dy*dy);keep=i+1;if(retained>=limitLen)break}trail.length=Math.min(trail.length,keep,4096)}
  updateCentipedeBodies(world.agents,{width:world.width,height:world.height,tick:world.tick,dt});updateSharedTrunkGeometry(world);
  resolveAllBodyWallCollisions(world.agents,cagePoly,worldW,worldH,dt,world.tick,world);
  updateCentipedeFootprints(world,habitat,dt);
  tBodies+=performance.now()-p0;
  if(Math.floor(world.tick/120)>Math.floor((world.tick-dt)/120))speciesState=assignSpecies(world.agents.filter(a=>a.neural&&!a.dead).map(a=>({id:a.id,genome:{neural:a.neural,traits:a.traits}})),{threshold:1.25,distance:organismCompatibilityDistance,previous:speciesState.species,nextSpeciesId:speciesState.nextSpeciesId});
  world.speciesCount=speciesState.species.length;recordHistory(history,world,{...habitat,sporeCount:habitat.spores?.length||0},habitat.plants);if(tab==="OBSERVATORY"&&panel.classList.contains("open"))drawHistoryCharts();
 }}
 const drawStart=performance.now();
 draw(sharedMaps);
 const drawMs=performance.now()-drawStart,frameMs=performance.now()-frameStart,simMs=tVision+tRepro+tStep+tFusion+tCombat+tBodies+tPlants;
 const pi=perf.index;
 perf.frame[pi]=frameMs;perf.sim[pi]=simMs;perf.vision[pi]=tVision;perf.repro[pi]=tRepro;perf.step[pi]=tStep;perf.fusion[pi]=tFusion;perf.combat[pi]=tCombat;perf.bodies[pi]=tBodies;perf.plants[pi]=tPlants;perf.draw[pi]=drawMs;
 perf.index=(pi+1)%PERF_WINDOW;if(perf.count<PERF_WINDOW)perf.count++;
 if(tab==="PERF"&&panel.classList.contains("open")&&t-perf.lastUiStamp>=250){perf.lastUiStamp=t;updatePerfPanelLive()}
 requestAnimationFrame(loop);
}
function updateParasiticAttachments(targetWorld,agentGrid,agentById,dt){
 const attachedGuests=new Set((targetWorld.attachments||[]).map(att=>att.guestId));
 for(let i=0;i<targetWorld.agents.length;i++){
  const a=targetWorld.agents[i];
  if(a.dead||a.lifeStage==="infant"||a.ridingParentId!=null||a.fusionId!=null||a.jawLatchId!=null||a.constrictingId!=null||a.energy>=1.25||attachedGuests.has(a.id))continue;
  const near=gridNearby(agentGrid,a.x,a.y,26);
  for(let j=0;j<near.length;j++){
   const host=near[j];
   if(!host||host.dead||host.id===a.id||(a.mass||1)/(host.mass||1)>.35)continue;
   const r=(host.radius||3)*(host.massScale||1)+8;
   if((host.x-a.x)**2+(host.y-a.y)**2<=r*r){
    const res=attachOrganisms(targetWorld,host,a,{kind:"parasitism",maxGuestHostRatio:.35});
    if(res.ok){attachedGuests.add(a.id);break}
   }
  }
 }
 updateAttachmentRelationships(targetWorld,dt);
 for(const att of [...(targetWorld.attachments||[])]){
  if(att.kind!=="parasitism")continue;
  const host=agentById.get(att.hostId),guest=agentById.get(att.guestId);
  if(!host||!guest||host.dead||guest.dead)continue;
  if(guest.energy>=2.15||att.age>480){guest.activity=null;detachOrganism(targetWorld,att.id,"satiated");continue}
  guest.x=att.anchor.x;guest.y=att.anchor.y;guest.vx=host.vx;guest.vy=host.vy;guest.activity="parasitizing";
  const siphon=Math.min(.0012*dt,Math.max(0,host.energy-.25));
  if(siphon>0){host.energy-=siphon;guest.energy=Math.min(2.4,guest.energy+siphon*1.15)}
 }
}
function updateNeeds(dt,sharedGrid){
 const agents=world.agents,grid=sharedGrid||buildSpatialGrid(agents,96);
 let coldStressTotal=0,livingCount=0,huddlingCount=0;
 for(let i=0;i<agents.length;i++){
  const a=agents[i];if(a.dead)continue;livingCount++;
  const local=sampleEnvironment(habitat,a.x,a.y);
  a.thirst=Math.min(1.5,(a.thirst??.25)+settings.thirstRate*dt);
  const nearWaterTarget=a.waterTarget&&((a.waterTarget.x-a.x)**2+(a.waterTarget.y-a.y)**2)<196;
  if(a.activity==="drinking"&&(local.water||nearWaterTarget)){a.thirst=Math.max(0,a.thirst-.025*dt);a.energy=Math.min(2.8,a.energy+.0004*dt);if(a.thirst<.08){a.activity=null;a.waterTarget=null}}
  const near=countNearby(grid,a.x,a.y,72,a,96);
  coldStressTotal+=applyThermalStress(a,local,near,dt,settings);
  if(a.activity==="huddling")huddlingCount++;
 }
 world.socialGroups=huddlingCount;
 world.meanColdStress=livingCount?coldStressTotal/livingCount:0;
}
function foragePlants(sharedLookup,dt=1){let bites=0,intake=0;const plantById=sharedLookup||new Map(habitat.plants.map((p,i)=>[-(p.id||i+1),p]));for(let i=0;i<world.agents.length;i++){const a=world.agents[i];a.feedPulse=Math.max(0,(a.feedPulse||0)-.012*dt);a.eatAnim=Math.max(0,(a.eatAnim||0)-.09*dt);a.eatPhase=(a.eatPhase||0)+(a.eatAnim>.02?.58*dt:0);if(a.dead)continue;if(a.carriedSeeds?.length){for(let si=a.carriedSeeds.length-1;si>=0;si--){const seed=a.carriedSeeds[si];seed.timer-=dt;if(seed.timer<=0){const env=sampleEnvironment(habitat,a.x,a.y);if(!env.water&&habitat.plants.length<750){const seedling=germinatePlant(a.x,a.y,seed.genome,()=>randomWorld(world));seedling.energy=.42;habitat.plants.push(seedling);depositSoilNutrients(habitat,a.x,a.y,.08,0);world.seedsDispersed=(world.seedsDispersed||0)+1}a.carriedSeeds.splice(si,1)}}}if(a.activity!=="feeding"||a.energy>=2.8)continue;const target=plantById.get(a.activityTarget),node=target?getPlantNodeMap(target).get(a.activityNodeTarget):null;if(!target||!node)continue;const fruit=node.fruit?.food>.015;node.food=node.food??(fruit?node.fruit.food:1);const dx=target.x+node.x*PLANT_SCALE-a.x,dy=target.y+node.y*PLANT_SCALE-a.y,headR=Math.max(2,(a.radius||3)*(a.massScale||1)),reach=headR+Math.max(10,target.traits.leafSize*9.5);if(dx*dx+dy*dy>reach*reach)continue;const bite=Math.min((fruit?.22:.055)*settings.foodAbundance,node.food,2.8-a.energy);if(bite<=0)continue;node.food-=bite;target.energy=Math.max(0,target.energy-bite*.12);target.rustleVx=Math.max(-3.5,Math.min(3.5,(target.rustleVx||0)+Math.cos(a.id+world.tick*.3)*.14));target.rustleVy=Math.max(-3.5,Math.min(3.5,(target.rustleVy||0)+Math.sin(a.id+world.tick*.3)*.14));target.rustleIntensity=Math.max(target.rustleIntensity||0,.35);a.eatAnim=1;a.eatPhase=(a.eatPhase||0)+.85;a.eatColor=fruit?"#ffd166":target.guild==="venomfern"?"#d79bff":target.guild==="thornbriar"?"#ff8896":target.guild==="tide-reed"?"#6ae4ff":target.guild==="salt-mangrove"?"#4ff5c8":target.guild==="star-cypress"?"#7cf08f":target.guild==="sporecap-fungus"?"#ffbe7b":target.guild==="shelf-mycelium"?"#a6f59e":"#7effb2";const def=applyPlantDefenseOnBite(target,a,bite,{isFruit:fruit,random:()=>randomWorld(world)});if(def.thornDamage>0)world.thornHits=(world.thornHits||0)+1;if(def.toxinAdded>0)world.toxinExposures=(world.toxinExposures||0)+1;const nutrition=bite*(fruit?(node.fruit?.energy||3.8):1.45)*def.nutritionMult;a.energy=Math.min(2.8,a.energy+nutrition);if(fruit){node.fruit.food=Math.max(0,node.fruit.food-bite);if(node.fruit.food<=.015)node.fruit=null}a.feedProgress=(a.feedProgress||0)+bite;if(node.food<=.015){let hasChild=false;for(let ni=0;ni<target.nodes.length;ni++)if(target.nodes[ni].parent===node.id){hasChild=true;break}if(!hasChild){target.nodes=target.nodes.filter(n=>n!==node);target._nodeMapLen=-1}}if(a.feedProgress>=1){a.feedProgress-=1;a.feedPulse=1}a.growthAccumulator=(a.growthAccumulator||0)+nutrition;const maxSegs=80;while(a.growthAccumulator>=.18/Math.max(.35,a.traits.segmentGrowth||1)&&(a.segments||1)<maxSegs){a.growthAccumulator-=.18;a.segments=(a.segments||1)+1;(a.segmentAges||(a.segmentAges=[Math.max(0,a.age||0)])).push(0);ensureSegmentHealth(a);applyCentipedeAscension(a,world);a.massScale=computeMassScale(a)}bites++;intake+=nutrition}world.totalGrazing=(world.totalGrazing||0)+bites;world.totalPlantIntake=(world.totalPlantIntake||0)+intake;return bites}
requestAnimationFrame(loop);
