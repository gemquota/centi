// Behaviour-driven sexual reproduction: mate choice, courtship, gestation and parental care.
import { requestCombatIntent } from "./combat.js";
import { createKinshipIndex } from "./kinship.js";
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const living=(a)=>a&&!a.dead;
// Capture the sire at conception so gestation is not genetically rewritten if he dies
// or his live state changes before birth. Neural genomes are immutable in the runtime.
const snapshotParent=(a)=>({id:a.id,traits:{...(a.traits||{})},genome:a.genome||"",neural:a.neural||null,fitness:a.fitness,energy:a.energy,parents:[...(a.parents||[])],morphology:a.morphology??null});
const adult=(a)=>living(a)&&!a.nestId&&a.ridingParentId==null&&a.age>=(a.traits?.maturity??1)*900&&a.age<18000&&a.energy>1.02&&(a.health??1)>.4;
const clearPair=(a,b)=>{if(a){a.matePartner=null;a.courtshipProgress=0;a.matePairTicks=0;a.reproductiveTarget=null;a.reproductiveState=null}if(b?.matePartner===a?.id){b.matePartner=null;b.courtshipProgress=0;b.matePairTicks=0;b.reproductiveTarget=null;b.reproductiveState=null}};
export function updateReproduction(world,dt=1,{maxPopulation=800,birthInterval=48,broodSize=1,random=Math.random,inheritTraits=(a)=>({...a}),inheritOrganism=()=>({}),environmentAt=null,findBirthSite=null,isValidBirthSite=null,maxKinship=0.0625,selectionScore=null,expressTraits=null,pairingTimeout=1800,mateSearchRadius=260,eggLaying=false,onLayClutch=null,enabled=true}={}){
 if(!enabled)return{births:0,pregnancies:0,courting:0};
 const allAgents=world.agents;
 const agents=[],byId=new Map();
 for(let i=0;i<allAgents.length;i++){const a=allAgents[i];if(living(a)){agents.push(a);byId.set(a.id,a)}}
 let kinship=null;
 const getKinship=()=>kinship||(kinship=createKinshipIndex(world.agents));
 let births=0,livingCount=agents.length;
 // Gestation progresses independently of the mating search. Developing offspring cost energy.
 for(let mi=0;mi<agents.length;mi++){
  const mother=agents[mi];
  if(!mother.pregnancy)continue;
  const pregnancy=mother.pregnancy;
  mother.energy-=.00018*dt;
  pregnancy.remaining-=dt;
  mother.reproductiveState="gestating";
  const livingFather=byId.get(pregnancy.fatherId);
  const father=pregnancy.fatherSnapshot||livingFather;
  if(pregnancy.remaining>0)continue;
  if(mother.energy<.3){mother.pregnancy=null;mother.reproductiveState=null;mother.reproductiveCooldown=900;continue}
  const count=Math.max(1,Math.min(12,pregnancy.clutchSize||1));let litter=0;
  const clutchSpecs=[];
  const nestSite=findBirthSite?.(mother,random)||mother;
  for(let i=0;i<count&&livingCount<maxPopulation;i++){
   const baseAngle=random()*Math.PI*2,inherited=inheritOrganism(mother,father||mother)||{},baseTraits=inheritTraits(mother.traits||{},father?.traits||mother.traits||{}),site=eggLaying?nestSite:(findBirthSite?.(mother,random)||mother);
   const motherR=Math.max(2,(mother.radius||mother.traits?.size||2)*(mother.massScale||1)),childR=Math.max(1.5,(baseTraits.size||1)*.85),minDist=motherR+childR+5;
   let bx=clamp(site.x+Math.cos(baseAngle)*minDist,0,world.width),by=clamp(site.y+Math.sin(baseAngle)*minDist,0,world.height),foundClear=false;
   for(let attempt=0;attempt<16&&!foundClear;attempt++){
    const candAngle=baseAngle+(attempt/16)*Math.PI*2,candDist=eggLaying?(3+(attempt%3)*3):minDist+(attempt%3)*7;
    const candSite=attempt>0&&!eggLaying&&findBirthSite?findBirthSite(mother,random)||site:site;
    const cx=clamp(candSite.x+Math.cos(candAngle)*candDist,0,world.width),cy=clamp(candSite.y+Math.sin(candAngle)*candDist,0,world.height);
    if(environmentAt&&environmentAt({x:cx,y:cy})?.water)continue;
    if(isValidBirthSite&&!isValidBirthSite(cx,cy))continue;
    if(eggLaying){bx=cx;by=cy;foundClear=true;break}
    let overlaps=false;
    for(let k=0;k<agents.length;k++){
     const o=agents[k];if(o.dead)continue;
     const or=Math.max(2,(o.radius||o.traits?.size||2)*(o.massScale||1))+childR+1.5;
     if((o.x-cx)**2+(o.y-cy)**2<or*or){overlaps=true;break}
     const segs=o.bodySegments;
     if(segs){for(let s=1;s<segs.length;s++){const sr=or*.42;if((segs[s].x-cx)**2+(segs[s].y-cy)**2<sr*sr){overlaps=true;break}}if(overlaps)break}
    }
    if(!overlaps){bx=cx;by=cy;foundClear=true}
   }
   const angle=Math.atan2(by-mother.y,bx-mother.x);
   const environment=environmentAt?.({x:bx,y:by})||environmentAt?.(site)||environmentAt?.(mother)||{},expressionContext={temperature:clamp((Number(environment.temperature)||0)*2-1,-1,1),light:clamp((Number(environment.daylight)||0)*2-1,-1,1),moisture:clamp((Number(environment.moisture)||0)*2-1,-1,1),nutrients:clamp((Number(environment.nutrients??environment.food)||0)*2-1,-1,1),stress:clamp(Number(mother.stress??mother.coldStress??0),-1,1),development:-1},traits=expressTraits?expressTraits(inherited.genome,baseTraits,expressionContext):baseTraits;
   if(eggLaying&&onLayClutch){
    clutchSpecs.push({x:bx,y:by,traits,inherited,inbreedingCoefficient:pregnancy.inbreedingCoefficient??getKinship().coefficient(mother,father||mother),sex:random()<.5?"female":"male"});
    continue;
   }
   const child={...mother,...inherited,id:world.nextId++,x:bx,y:by,vx:mother.vx*.35+Math.cos(angle)*.12,vy:mother.vy*.35+Math.sin(angle)*.12,energy:.62,age:0,traits,parents:[mother.id,father?.id??mother.id],motherId:mother.id,fatherId:father?.id??mother.id,inbreedingCoefficient:pregnancy.inbreedingCoefficient??getKinship().coefficient(mother,father||mother),sex:random()<.5?"female":"male",pregnancy:null,matePartner:null,courtshipProgress:0,reproductiveTarget:null,reproductiveState:"juvenile",reproductiveCooldown:0,careUntil:1100,juvenileScale:.4,massScale:.4,bornInitialized:false,activity:null,activityTarget:null,activityNodeTarget:null};
   world.agents.push(child);agents.push(child);byId.set(child.id,child);births++;litter++;livingCount++;
  }
  if(eggLaying&&onLayClutch&&clutchSpecs.length){
   onLayClutch({mother,father,livingFather:livingFather||null,site:nestSite,clutch:clutchSpecs});
  }
  mother.energy=Math.max(0,mother.energy-.12);
  mother.pregnancy=null;mother.reproductiveState=eggLaying?"incubating":"parent";const recoveryRate=Math.max(.35,Number(mother.traits?.fertility??1));mother.reproductiveCooldown=(birthInterval*45.833333)/recoveryRate;
  if(livingFather){livingFather.reproductiveState=eggLaying?"patrolling":"parent";livingFather.reproductiveCooldown=(birthInterval*45.833333)/Math.max(.35,Number(livingFather.traits?.fertility??1))}
  world.births=(world.births||0)+litter;
 }
 const current=agents,currentById=byId,nCurrent=current.length;
 // Precompute species membership sizes once per tick to avoid per-pair Map rebuilds.
 let speciesSizes=null;
 if(!selectionScore&&world.speciesState?.species?.length){
  speciesSizes=new Map();
  for(const sp of world.speciesState.species){
   const sz=Math.max(1,sp.size||sp.members?.length||1);
   for(const id of sp.members||[])speciesSizes.set(id,sz);
  }
 }
 // Mate discovery is spatially bounded. Preserve world-array order within each query so
 // seeded tie-breaking remains reproducible when the index is enabled.
 const mateRadius=Math.max(1,Number(mateSearchRadius)||260),mateRadius2=mateRadius*mateRadius;
 const mateCellSize=Math.max(34,mateRadius),invCell=1/mateCellSize,mateCellReach=Math.ceil(mateRadius/mateCellSize);
 const mateGrid=new Map();
 const cellKey=(gx,gy)=>gx*1048576+gy;
 const isAdultArr=new Uint8Array(nCurrent);
 let anyUnpairedAdult=false;
 for(let i=0;i<nCurrent;i++){
  const agent=current[i];
  agent.matingConflictCooldown=Math.max(0,(agent.matingConflictCooldown||0)-dt);
  agent.reproductiveCooldown=Math.max(0,(agent.reproductiveCooldown||0)-dt);
  const ok=adult(agent);
  isAdultArr[i]=ok?1:0;
  if(ok&&!agent.pregnancy&&agent.matePartner==null){
   anyUnpairedAdult=true;
   const k=cellKey(Math.floor(agent.x*invCell),Math.floor(agent.y*invCell));
   let bucket=mateGrid.get(k);
   if(!bucket){bucket=[];mateGrid.set(k,bucket)}
   bucket.push(i);
  }
 }
 const candidateScratch=[];
 const collectOrdered=(agent,reach)=>{
  candidateScratch.length=0;
  const gx=Math.floor(agent.x*invCell),gy=Math.floor(agent.y*invCell);
  for(let y=gy-reach;y<=gy+reach;y++){
   for(let x=gx-reach;x<=gx+reach;x++){
    const bucket=mateGrid.get(cellKey(x,y));
    if(!bucket)continue;
    for(let k=0;k<bucket.length;k++)candidateScratch.push(bucket[k]);
   }
  }
  if(candidateScratch.length>1)candidateScratch.sort((u,v)=>u-v);
  return candidateScratch;
 };
 // Young organisms receive a small, explicit energy subsidy from nearby parents.
 for(let i=0;i<nCurrent;i++){
  const child=current[i];
  if(!(child.age<(child.careUntil??0))||!child.parents)continue;
  let careCount=0,careDriveSum=0,careBudget=0;
  let p0=null,p1=null;
  const parents=child.parents;
  for(let j=0;j<parents.length;j++){
   const p=currentById.get(parents[j]);
   if(!p||p.energy<=.45)continue;
   const dx=p.x-child.x,dy=p.y-child.y;
   if(dx*dx+dy*dy>=11025)continue;
   const pc=clamp(p.traits?.parentalCare??.8,0,2);
   careDriveSum+=p.traits?.parentalCare??.8;
   careBudget+=Math.max(0,p.energy-.4)*.00008*dt*pc;
   if(careCount===0)p0=p;else if(careCount===1)p1=p;
   careCount++;
  }
  if(careCount){
   const care=Math.min(.00022*dt*clamp(careDriveSum/careCount,0,2),careBudget);
   child.energy=Math.min(1.5,child.energy+care);
   const share=care/careCount*.35;
   if(careCount<=2){if(p0)p0.energy-=share;if(p1)p1.energy-=share;}
   else{for(let j=0;j<parents.length;j++){const p=currentById.get(parents[j]);if(p&&p.energy>.45&&(p.x-child.x)**2+(p.y-child.y)**2<11025)p.energy-=share}}
   child.parentalCare=clamp((child.parentalCare||0)+.001*dt,0,1);
  }
  else child.parentalCare=Math.max(0,(child.parentalCare||0)-.0007*dt);
 }
 // Expire invalid pairings and find nearby, unrelated, opposite-sex partners.
 for(let i=0;i<nCurrent;i++){
  const a=current[i];
  if(a.pregnancy)continue;
  if(!isAdultArr[i]||a.reproductiveCooldown>0){if(a.matePartner!=null)clearPair(a,currentById.get(a.matePartner));continue}
  const partner=a.matePartner!=null?currentById.get(a.matePartner):null;
  if(partner&&(!adult(partner)||partner.sex===a.sex||partner.pregnancy||partner.matePartner!==a.id)){clearPair(a,partner)}
  if(a.matePartner!=null||!anyUnpairedAdult)continue;
  const aParents=a.parents,aSex=a.sex,aSeas=(a.traits?.seasonality??0)>.5,aSexDrive=a.traits?.sexDrive??1;
  let climateA=undefined;
  let best=null,bestScore=-Infinity;
  const candidates=collectOrdered(a,mateCellReach);
  for(let ci=0;ci<candidates.length;ci++){
   const b=current[candidates[ci]];
   if(b===a||b.matePartner!=null||b.pregnancy||b.sex===aSex||b.reproductiveCooldown>0)continue;
   const bParents=b.parents;
   if(aParents?.length){
    let related=false;
    for(let k=0;k<aParents.length;k++){const id=aParents[k];if(id===b.id||(bParents&&bParents.includes(id))){related=true;break}}
    if(related)continue;
   }
   if(bParents?.length&&bParents.includes(a.id))continue;
   if(getKinship().coefficient(a,b)>=maxKinship){world.kinshipRejections=(world.kinshipRejections||0)+1;continue;}
   const dx=a.x-b.x,dy=a.y-b.y,d2=dx*dx+dy*dy;
   if(d2>mateRadius2)continue;
   if(aSeas){if(climateA===undefined)climateA=environmentAt?.(a);if((climateA?.temperature??1)<.38)continue}
   if((b.traits?.seasonality??0)>.5&&(environmentAt?.(b)?.temperature??1)<.38)continue;
   const d=Math.sqrt(d2);
   const attraction=aSexDrive*(b.traits?.sexDrive??1)*(b.traits?.fertility??1);
   let sharedFitness=1;
   if(selectionScore)sharedFitness=Math.max(0,Number(selectionScore(b))||0);
   else if(speciesSizes){const raw=clamp(b.fitness??b.performance??b.survival??b.energy??.5,0,1);sharedFitness=raw/(speciesSizes.get(b.id)||1)}
   const score=attraction*sharedFitness/(1+d/70)+(random()-.5)*.04;
   if(score>bestScore){best=b;bestScore=score}
  }
  if(best){a.matePartner=best.id;best.matePartner=a.id;a.courtshipProgress=0;best.courtshipProgress=0;a.matePairTicks=0;best.matePairTicks=0;a.reproductiveState="seeking";best.reproductiveState="seeking"}
 }
 // Partners approach and court. Mating requires sustained close contact, not a timer that births organisms.
 const rivalReach=Math.ceil(34/mateCellSize);
 for(let i=0;i<nCurrent;i++){
  const a=current[i];
  if(a.matePartner==null||a.pregnancy||a.id>a.matePartner)continue;
  const b=currentById.get(a.matePartner);if(!b||b.matePartner!==a.id)continue;
  const d=distance(a,b);
  a.matePairTicks=(a.matePairTicks||0)+dt;b.matePairTicks=a.matePairTicks;
  if(a.matePairTicks>pairingTimeout){clearPair(a,b);continue}
  // A nearby same-sex rival can contest access to an actively courting partner.
  // Conflict is explicit and time-bounded; it does not change mate eligibility or imply predation.
  if(d<=42&&a.matingConflictCooldown<=0&&(Number(a.traits?.aggression)||0)>.48&&anyUnpairedAdult){
   let rival=null;
   const nearRivals=collectOrdered(a,rivalReach);
   for(let ri=0;ri<nearRivals.length;ri++){
    const candidate=current[nearRivals[ri]];
    if(candidate.id===a.id||candidate.id===b.id||candidate.sex!==a.sex||candidate.pregnancy||candidate.matePartner!=null||candidate.matingConflictCooldown>0||(Number(candidate.traits?.aggression)||0)<=.48)continue;
    const daX=candidate.x-a.x,daY=candidate.y-a.y;
    if(daX*daX+daY*daY>=1156)continue;
    const dbX=candidate.x-b.x,dbY=candidate.y-b.y;
    if(dbX*dbX+dbY*dbY>=2304)continue;
    rival=candidate;break;
   }
   if(rival){
    requestCombatIntent(rival,a,"mating",world.tick,36);
    if((Number(a.traits?.aggression)||0)>.62)requestCombatIntent(a,rival,"mating",world.tick,36);
    rival.matingConflictCooldown=90;a.matingConflictCooldown=90;
   }
  }
  if(d>22){a.reproductiveTarget=b.id;b.reproductiveTarget=a.id;a.reproductiveState="courtship";b.reproductiveState="courtship";a.courtshipProgress=Math.max(0,(a.courtshipProgress||0)-dt*.15);b.courtshipProgress=a.courtshipProgress;continue}
  a.reproductiveTarget=null;b.reproductiveTarget=null;
  const courtshipDuration=180/Math.max(.4,((a.traits?.courtship??1)+(b.traits?.courtship??1))*.5);const progress=Math.min(courtshipDuration,(Math.min(a.courtshipProgress||0,b.courtshipProgress||0)+dt));
  a.courtshipProgress=progress;b.courtshipProgress=progress;a.reproductiveState="courting";b.reproductiveState="courting";
  if(progress<courtshipDuration)continue;
  const mother=a.sex==="female"?a:b,father=mother===a?b:a;
  if(mother.pregnancy||father.pregnancy||mother.energy<.5||father.energy<.5){clearPair(a,b);continue}
  const fertility=(Number(mother.traits?.fertility??1)+Number(father.traits?.fertility??1))*.5;
  const gestationScale=clamp(mother.traits?.gestation??1,.5,2);
  const clutchSize=Math.round(clamp(broodSize*(Number(mother.traits?.clutchSize??1.35)/1.35),1,12));
  mother.energy-=.13;father.energy-=.09;
  mother.pregnancy={fatherId:father.id,fatherSnapshot:snapshotParent(father),inbreedingCoefficient:getKinship().coefficient(mother,father),remaining:Math.max(240,900*gestationScale/Math.max(.65,fertility*.5+.5)),clutchSize};
  mother.reproductiveState="gestating";father.reproductiveState="mated";
  mother.matePartner=null;father.matePartner=null;mother.reproductiveTarget=null;father.reproductiveTarget=null;
  mother.courtshipProgress=0;father.courtshipProgress=0;mother.matePairTicks=0;father.matePairTicks=0;const breedingRate=Math.max(.35,(Number(mother.traits?.fertility??1)+Number(father.traits?.fertility??1))*.5);mother.reproductiveCooldown=(birthInterval*37.5)/breedingRate;father.reproductiveCooldown=(birthInterval*37.5)/breedingRate;
 }
 let courting=0,pregnancies=0;
 for(let i=0;i<nCurrent;i++){
  const a=current[i];
  if(a.pregnancy)pregnancies++;
  if(a.reproductiveState==="seeking"||a.reproductiveState==="courtship"||a.reproductiveState==="courting")courting++;
 }
 return{births,pregnancies,courting};
}
