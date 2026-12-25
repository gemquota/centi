export const RPG_QUESTS = Object.freeze([
 Object.freeze({id:"moss-wayfinder",title:"A Guide in the Dark",description:"Meet Moss and learn the tunnels.",event:"guide-spoken",target:1,rewardXp:35,next:"first-cache"}),
 Object.freeze({id:"first-cache",title:"Old Burrow Cache",description:"Find and gather one tunnel cache.",event:"cache-collected",target:1,rewardXp:55,next:"rootwild-frontier"}),
 Object.freeze({id:"rootwild-frontier",title:"The Rootwild Frontier",description:"Reach the Rootwild through the southern world gate.",event:"zone-entered:rootwild",target:1,rewardXp:90,next:null})
]);
export function createQuestJournal(saved={}) {
 const progress={...saved};
 for(const quest of RPG_QUESTS)progress[quest.id]=Math.max(0,Math.min(quest.target,Math.floor(Number(progress[quest.id])||0)));
 return progress;
}
export function activeRpgQuest(progress={}) {
 return RPG_QUESTS.find(quest=>(progress[quest.id]||0)<quest.target)||null;
}
export function advanceRpgQuest(progress,event) {
 const state=createQuestJournal(progress),quest=activeRpgQuest(state);
 if(!quest||quest.event!==event)return {progress:state,completed:null,next:quest};
 state[quest.id]=Math.min(quest.target,state[quest.id]+1);
 return {progress:state,completed:state[quest.id]>=quest.target?quest:null,next:activeRpgQuest(state)};
}
export function questJournalSummary(progress={}) {
 const state=createQuestJournal(progress),active=activeRpgQuest(state);
 return {active,completed:RPG_QUESTS.filter(q=>(state[q.id]||0)>=q.target),progress:state};
}
