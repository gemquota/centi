// Local contest resolution for shared plant feeding sites.
import { requestCombatIntent } from "./combat.js";
// It is deliberately bounded: a contested leaf creates a shove and minor injury,
// not a second full combat simulation layered on top of organism combat.
export function resolvePlantContests(agents,plants,dt=1,tick=0){
 const plantById=new Map(plants.map((plant,index)=>[-(plant.id||index+1),plant]));
 const groups=new Map();
 for(const agent of agents){
  if(agent.dead||agent.activity!=="feeding"||agent.activityTarget==null)continue;
  const plant=plantById.get(agent.activityTarget),node=plant?.nodes.find(item=>item.id===agent.activityNodeTarget);
  if(!plant||!node)continue;
  const key=agent.activityTarget+":"+node.id;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push({agent,plant,node});
 }
 const events=[];
 for(const group of groups.values()){
  if(group.length<2)continue;
  for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){
   const a=group[i].agent,b=group[j].agent;
   if((a.plantContestCooldown||0)>0||(b.plantContestCooldown||0)>0)continue;
   const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||.001;
   const reach=(a.radius||3)+(b.radius||3)+10;
   if(d>reach)continue;
   const nx=dx/d,ny=dy/d;
   const score=agent=>(Number(agent.traits?.aggression)||0)*.48+(Number(agent.traits?.attack)||0)*.34+(Number(agent.traits?.defense)||0)*.12+Math.min(1,Math.max(0,agent.energy||0))*.06;
   const aScore=score(a),bScore=score(b),winner=aScore>=bScore?a:b,loser=winner===a?b:a;
   // Only sustained, evenly matched aggressive rivals escalate a feeding dispute.
   // The physical strike is resolved by the shared combat pass on the following tick.
   const mutualAggression=Math.min(Number(a.traits?.aggression)||0,Number(b.traits?.aggression)||0);
   const mutualAttack=Math.min(Number(a.traits?.attack)||0,Number(b.traits?.attack)||0);
   if(mutualAggression>.42&&mutualAttack>.8&&Math.abs(aScore-bScore)<.22){
    requestCombatIntent(winner,loser,"resource",tick,42);
    if(mutualAggression>.62)requestCombatIntent(loser,winner,"resource",tick,42);
   }
   const direction=loser===a?-1:1,pressure=Math.min(1.8,.16+Math.abs(aScore-bScore)*.32);
   loser.vx=(loser.vx||0)+nx*pressure*direction*dt;
   loser.vy=(loser.vy||0)+ny*pressure*direction*dt;
   winner.vx=(winner.vx||0)-nx*.025*direction*dt;
   winner.vy=(winner.vy||0)-ny*.025*direction*dt;
   const injury=Math.max(0,Math.max(aScore,bScore)-.42)*.00045*dt;
   loser.health=Math.max(.15,(loser.health??1)-injury);
   loser.injury=Math.min(1,(loser.injury||0)+injury);
   loser.energy=Math.max(0,(loser.energy||0)-.0015*dt);
   a.plantContestCooldown=32;b.plantContestCooldown=32;
   events.push({tick,x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,radius:4+pressure*2,contest:true,winnerId:winner.id,loserId:loser.id});
  }
 }
 for(const agent of agents)agent.plantContestCooldown=Math.max(0,(agent.plantContestCooldown||0)-dt);
 return{conflicts:events.length,events};
}
