import test from "node:test";
import assert from "node:assert/strict";
import {RPG_ARTHROPODS,applyRpgArthropodMorphology} from "../rpg/combat/arthropods.js";
test("arthropod roster uses constrained variants of the articulated segment rig",()=>{
 assert.deepEqual(Object.keys(RPG_ARTHROPODS),["grasshopper","scarab","mantis","roach","spider"]);
 for(const form of Object.values(RPG_ARTHROPODS)){
  assert.ok(form.segments>=6&&form.segments<=11);
  assert.ok(form.legStride>=1&&form.legStride<=2);
  assert.equal(form.width.length,form.segments);
 }
});
test("morphology application perturbs width, legs and head without replacing the solver rig",()=>{
 const entity={name:"base",traits:{hue:0,size:1,speed:1,attack:1,defense:1},headRadius:10,mass:10,maxHealth:100,currentHp:100,segments:Array.from({length:8},(_,i)=>({r:10,armor:1})),legs:Array.from({length:8},(_,segIndex)=>({segIndex}))};
 applyRpgArthropodMorphology(entity,"scarab");
 assert.equal(entity.rpgMorphology.speciesId,"scarab");
 assert.ok(entity.segments[0].r>entity.segments[7].r);
 assert.equal(entity.legs.length,4);
 assert.equal(entity.name,"Palace Scarab");
});
