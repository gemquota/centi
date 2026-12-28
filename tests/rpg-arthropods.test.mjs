import test from "node:test";
import assert from "node:assert/strict";
import {RPG_ARTHROPODS,applyRpgArthropodMorphology,getRpgArthropodProfile,getRpgSegmentShape} from "../rpg/combat/arthropods.js";
test("arthropod roster uses constrained variants of the articulated segment rig",()=>{
 assert.deepEqual(Object.keys(RPG_ARTHROPODS),["grasshopper","scarab","mantis","roach","spider"]);
 for(const form of Object.values(RPG_ARTHROPODS)){
  assert.ok(form.segments>=4&&form.segments<=7);
  assert.ok(form.legStride>=1&&form.legStride<=3);
  assert.equal(form.width.length,form.segments);
  assert.ok(form.segments<=7,"non-hopper fauna should have compact insect bodies");
 }
});
test("morphology application perturbs width, legs and head without replacing the solver rig",()=>{
 const entity={name:"base",traits:{hue:0,size:1,speed:1,attack:1,defense:1},headRadius:10,mass:10,maxHealth:100,currentHp:100,segments:Array.from({length:RPG_ARTHROPODS.scarab.segments},(_,i)=>({r:10,armor:1})),legs:Array.from({length:RPG_ARTHROPODS.scarab.segments},(_,segIndex)=>({segIndex}))};
 applyRpgArthropodMorphology(entity,"scarab");
 assert.equal(entity.rpgMorphology.speciesId,"scarab");
 assert.ok(entity.segments[0].r>entity.segments[4].r);
 assert.equal(entity.name,"Palace Scarab");
 assert.equal(entity.segments.length,RPG_ARTHROPODS.scarab.segments);
 assert.equal(entity.legs.length,3,"scarab should have three walking-leg pairs");
});

test("each alternate species exposes a distinct anatomical body and locomotion profile",()=>{
 const styles=new Set();
 for(const [id,form] of Object.entries(RPG_ARTHROPODS)){
  assert.ok(form.bodyProfile.length>0&&form.bodyProfile.height>0,id+" body proportions");
  assert.ok(form.bodyProfile.profile.length===form.segments,id+" axial profile");
  assert.ok(form.legStyle&&form.legJointCount>=3,id+" limb architecture");
  assert.ok(form.shellStyle&&form.headShape&&form.eyeStyle,id+" anatomical identity");
  styles.add(form.legStyle);
  const head=getRpgSegmentShape(id,0,form.segments);
  const tail=getRpgSegmentShape(id,form.segments-1,form.segments);
  assert.ok(head.width>0&&tail.height>0,id+" normalized shape");
 }
 assert.equal(styles.size,5,"all five species use different locomotion limb plans");
 assert.throws(()=>getRpgArthropodProfile("unknown"),/Unknown RPG arthropod/);
});

test("morphology scales body segments by normalized species profile without changing the solver chain",()=>{
 for(const id of Object.keys(RPG_ARTHROPODS)){
  const entity={name:"base",traits:{hue:0,size:1,speed:1,attack:1,defense:1},headRadius:10,mass:10,maxHealth:100,currentHp:100,
   segments:Array.from({length:9},()=>({r:10,armor:1})),
   legs:Array.from({length:9},(_,segIndex)=>({segIndex}))};
  applyRpgArthropodMorphology(entity,id);
  assert.equal(entity.segments.length,9,id+" preserves solver segment count");
  assert.equal(entity.rpgMorphology.legStyle,RPG_ARTHROPODS[id].legStyle);
  assert.equal(entity.rpgMorphology.shellStyle,RPG_ARTHROPODS[id].shellStyle);
  assert.ok(entity.segments.every(segment=>segment.r>=4.5),id+" valid segment radii");
  assert.ok(entity.legs.length>0,id+" retains locomotion limbs");
 }
});

test("applying the same morphology twice does not compound segment or head scaling",()=>{
 const entity={traits:{},headRadius:10,maxHealth:100,currentHp:100,
  segments:Array.from({length:6},()=>({r:10,armor:1})),
  legs:Array.from({length:6},(_,segIndex)=>({segIndex}))};
 applyRpgArthropodMorphology(entity,"scarab");
 const radii=entity.segments.map(segment=>segment.r),head=entity.headRadius;
 applyRpgArthropodMorphology(entity,"scarab");
 assert.deepEqual(entity.segments.map(segment=>segment.r),radii);
 assert.equal(entity.headRadius,head);
});

test("species can be switched without progressively losing legs or compounding armour and health",()=>{
 const entity={traits:{},headRadius:10,maxHealth:100,currentHp:100,
  segments:Array.from({length:8},()=>({r:10,armor:1})),
  legs:Array.from({length:8},(_,segIndex)=>({segIndex}))};
 applyRpgArthropodMorphology(entity,"roach");
 applyRpgArthropodMorphology(entity,"spider");
 assert.equal(entity.legs.length,8,"spider restores all original leg anchors");
 assert.equal(entity.maxHealth,96);
 assert.ok(entity.segments.every(segment=>segment.armor===1));
 applyRpgArthropodMorphology(entity,"scarab");
 assert.equal(entity.maxHealth,165);
 assert.ok(entity.segments.every(segment=>segment.armor===1.35));
});
