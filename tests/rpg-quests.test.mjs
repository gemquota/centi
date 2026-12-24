import test from "node:test";
import assert from "node:assert/strict";
import { RPG_QUESTS, createQuestJournal, activeRpgQuest, advanceRpgQuest, questJournalSummary } from "../rpg/quests/journal.js";

test("quest journal starts with the field-guide quest and clamps persisted progress",()=>{
 const state=createQuestJournal({"moss-wayfinder":8,"first-cache":-2,"rootwild-frontier":"bad"});
 assert.equal(activeRpgQuest(state).id,"moss-wayfinder");
 assert.equal(state["moss-wayfinder"],1);
 assert.equal(state["first-cache"],0);
 assert.equal(state["rootwild-frontier"],0);
});

test("quest progression is ordered and unrelated events do not skip objectives",()=>{
 let state=createQuestJournal();
 let result=advanceRpgQuest(state,"cache-collected");
 assert.equal(result.completed,null);
 assert.equal(result.next.id,"moss-wayfinder");
 result=advanceRpgQuest(result.progress,"guide-spoken");
 assert.equal(result.completed.id,"moss-wayfinder");
 assert.equal(result.next.id,"first-cache");
 result=advanceRpgQuest(result.progress,"zone-entered:rootwild");
 assert.equal(result.next.id,"first-cache");
});

test("quest chain completes with bounded one-time progression",()=>{
 let state=createQuestJournal();
 for(const event of ["guide-spoken","cache-collected","zone-entered:rootwild"]){
  const result=advanceRpgQuest(state,event);state=result.progress;
 }
 const summary=questJournalSummary(state);
 assert.equal(summary.active,null);
 assert.deepEqual(summary.completed.map(q=>q.id),RPG_QUESTS.map(q=>q.id));
 assert.equal(advanceRpgQuest(state,"cache-collected").completed,null);
});
