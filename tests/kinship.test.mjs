import test from "node:test";
import assert from "node:assert/strict";
import { createKinshipIndex, inbreedingCoefficient, summarizeKinship } from "../organisms/kinship.js";
import { updateReproduction } from "../organisms/reproduction.js";

const pedigree = [
  { id: 1, parents: [] }, { id: 2, parents: [] },
  { id: 3, parents: [1, 2] }, { id: 4, parents: [1, 2] },
  { id: 5, parents: [3, 6] }, { id: 6, parents: [] },
  { id: 7, parents: [4, 8] }, { id: 8, parents: [] },
  { id: 9, parents: [5, 7] }
];

test("founders are unrelated while self-kinship is one half", () => {
  const index = createKinshipIndex(pedigree);
  assert.equal(index.coefficient(1, 2), 0);
  assert.equal(index.coefficient(1, 1), 0.5);
});
test("parent-offspring and full-sibling kinship are one quarter", () => {
  const index = createKinshipIndex(pedigree);
  assert.equal(index.coefficient(1, 3), 0.25);
  assert.equal(index.coefficient(3, 4), 0.25);
  assert.equal(index.coefficient(4, 3), 0.25);
});
test("half-sibling kinship is one eighth", () => {
  const index = createKinshipIndex([{id:1,parents:[]},{id:2,parents:[]},{id:3,parents:[]},{id:4,parents:[1,2]},{id:5,parents:[1,3]}]);
  assert.equal(index.coefficient(4, 5), 0.125);
});
test("first cousins have kinship one sixteenth", () => {
  const index = createKinshipIndex(pedigree);
  assert.equal(index.coefficient(5, 7), 0.0625);
});
test("offspring inbreeding equals the parents' kinship coefficient", () => {
  const index = createKinshipIndex(pedigree);
  assert.equal(inbreedingCoefficient(5, 7, index), 0.0625);
  assert.equal(index.coefficient(9, 9), 0.53125);
});
test("missing ancestors are treated as unrelated founders and cycles terminate", () => {
  const index = createKinshipIndex([{id:1,parents:[99,2]},{id:2,parents:[1]},{id:3,parents:[100,101]}]);
  assert.ok(Number.isFinite(index.coefficient(1, 2)));
  assert.ok(index.coefficient(1, 3) >= 0);
});
test("kinship summary reports pairwise population structure", () => {
  const index = createKinshipIndex(pedigree);
  const summary = summarizeKinship(pedigree.slice(0, 4), index);
  assert.equal(summary.individuals, 4);
  assert.equal(summary.pairs, 6);
  assert.equal(summary.relatedPairs, 5);
  assert.ok(summary.maxKinship <= 0.5);
});
test("reproductive system rejects first-cousin pairings", () => {
  const records = [
    {id:1,parents:[],age:0,energy:1},{id:2,parents:[],age:0,energy:1},
    {id:3,parents:[1,2],age:0,energy:1},{id:4,parents:[1,2],age:0,energy:1},
    {id:10,parents:[],age:0,energy:1},{id:11,parents:[],age:0,energy:1},
    {id:5,parents:[3,10],age:1200,energy:2,health:1,sex:"female",x:100,y:100,traits:{}},
    {id:6,parents:[4,11],age:1200,energy:2,health:1,sex:"male",x:104,y:100,traits:{}}
  ];
  const world = {width:400,height:300,agents:records,nextId:12,births:0};
  updateReproduction(world,1,{random:()=>0.25});
  assert.equal(world.agents.find(a=>a.id===5).matePartner??null,null);
  assert.equal(world.agents.find(a=>a.id===6).matePartner??null,null);
});
test("offspring records their expected inbreeding coefficient", () => {
  const world = {width:400,height:300,nextId:5,births:0,agents:[
    {id:1,parents:[],age:0,energy:1},
    {id:2,parents:[],age:0,energy:1},
    {id:3,parents:[1,2],age:1800,energy:2,health:1,sex:"female",x:100,y:100,traits:{fertility:1},pregnancy:{fatherId:4,remaining:1,clutchSize:1}},
    {id:4,parents:[1,2],age:1800,energy:2,health:1,sex:"male",x:104,y:100,traits:{fertility:1}}
  ]};
  updateReproduction(world,1,{random:()=>0.25});
  const child=world.agents.find(a=>a.id===5);
  assert.ok(child);
  assert.equal(child.inbreedingCoefficient,0.25);
});
