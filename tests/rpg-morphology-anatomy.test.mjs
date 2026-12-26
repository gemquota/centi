import test from "node:test";
import assert from "node:assert/strict";
import { createArthropodAnatomy, validateAnatomy, compileAppendageChains, addAnatomyFork, resizeAnatomyBody, setAnatomyDimension, MORPHOLOGY_PRESETS } from "../rpg/morphology/anatomy.js";

test("species presets encode distinct arthropod body plans",()=>{
  assert.ok(MORPHOLOGY_PRESETS.grasshopper.legs.pairs===3);
  assert.ok(MORPHOLOGY_PRESETS.mantis.raptorialArms===2);
  assert.ok(MORPHOLOGY_PRESETS.scorpion.stinger.segments===5);
  assert.ok(MORPHOLOGY_PRESETS.spider.legs.pairs===4);
  assert.notEqual(createArthropodAnatomy("grasshopper").body.segments.length,createArthropodAnatomy("scorpion").body.segments.length);
});
test("mantis arms compile into independently articulated multi-joint chains",()=>{
  const a=createArthropodAnatomy("mantis"),chains=compileAppendageChains(a);
  assert.equal(chains.length,2);assert.ok(chains.every(c=>c.points.length===4));
});
test("scorpion tail and pincer forks are represented as branches",()=>{
  const a=createArthropodAnatomy("scorpion");
  assert.equal(a.appendages[0].kind,"tail");
  const forked=addAnatomyFork(a,{id:"extra-claw",parent:"body-2",kind:"pincer",side:-1,joints:4});
  assert.equal(forked.forks.length,3);
  assert.ok(compileAppendageChains(forked).some(chain=>chain.id==="extra-claw"));
});
test("segment count and dimensions are editable but bounded",()=>{
  let a=resizeAnatomyBody(createArthropodAnatomy("grasshopper"),9);
  a=setAnatomyDimension(a,"body.segments.1.width",1.7);
  assert.equal(a.body.segments.length,9);assert.equal(a.body.segments[1].width,1.7);
  assert.equal(resizeAnatomyBody(a,100).body.segments.length,64);
});
test("invalid appendage parents and broken segment ancestry are rejected",()=>{
  const a=createArthropodAnatomy("grasshopper");a.appendages.push({id:"bad",parent:"missing",joints:[{length:1,angle:0}]});
  assert.throws(()=>validateAnatomy(a),TypeError);
});
