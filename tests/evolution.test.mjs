import test from"node:test";
import assert from"node:assert/strict";
import{encodeChromosome,decodeChromosome,mutateChromosome,recombineChromosomes}from"../organisms/genome.js";
import{createNetworkGenome,mutateNetworkGenome,crossoverNetworkGenomes,evaluateNetwork,compatibilityDistance}from"../organisms/neural.js";
import{assignSpecies}from"../organisms/speciation.js";
import{evaluateSelection,selectParents}from"../organisms/selection.js";
import{analyzePopulation,compareSnapshots}from"../labs/analysis.js";
const rng=()=>.37;
test("hex chromosomes round-trip typed genes and integer neural indices",()=>{const genes=[{type:"trait",locus:1,name:"speed",value:1.25},{type:"node",locus:2,id:12,kind:"hidden",bias:.1},{type:"connection",locus:3,source:12,destination:27,weight:.734,innovation:9}];const decoded=decodeChromosome(encodeChromosome(genes));assert.equal(decoded[0].value,1.25);assert.equal(decoded[1].id,12);assert.equal(decoded[2].source,12);assert.equal(decoded[2].destination,27);assert.ok(Math.abs(decoded[2].weight-.734)<1e-6)});
test("chromosome mutation and recombination preserve valid encoding",()=>{const a=encodeChromosome([{type:"trait",locus:1,name:"speed",value:1}]);const b=encodeChromosome([{type:"trait",locus:1,name:"speed",value:2},{type:"trait",locus:2,name:"hue",value:90}]);assert.doesNotThrow(()=>decodeChromosome(mutateChromosome(a,{rate:0,random:rng})));assert.ok(decodeChromosome(recombineChromosomes(a,b,rng)).length>=1)});
test("neural genomes use integer node references and evolve topology",()=>{const a=createNetworkGenome({inputs:2,outputs:1,random:rng});assert.equal(typeof a.connections[0].source,"number");assert.ok(Number.isInteger(a.connections[0].source));const b=mutateNetworkGenome(a,{random:()=>0,addConnectionRate:1,addNodeRate:1,weightRate:0});assert.ok(b.nodes.length>a.nodes.length);assert.doesNotThrow(()=>evaluateNetwork(b,[.2,.8]))});
test("neural crossover and compatibility are defined",()=>{const a=createNetworkGenome({inputs:2,outputs:1,random:rng}),b=mutateNetworkGenome(a,{random:()=>0,addNodeRate:1,addConnectionRate:0,weightRate:0});const c=crossoverNetworkGenomes(a,b,{random:rng,fitnessA:1,fitnessB:2});assert.ok(c.nodes.length>=a.nodes.length);assert.ok(compatibilityDistance(a,b)>=0)});
test("species assignment groups compatible genomes and reports extinction",()=>{const a=createNetworkGenome({inputs:2,outputs:1,random:rng}),b=structuredClone(a);b.connections[0].weight+=.01;const result=assignSpecies([{id:1,genome:a},{id:2,genome:b}],{threshold:2});assert.equal(result.species.length,1);assert.equal(result.species[0].size,2)});
test("selection models compose and parent selection is seeded",()=>{const population=[{id:1,fitness:.9,traits:{speed:.8}},{id:2,fitness:.2,traits:{speed:.1}}];const x=evaluateSelection(population[0],{models:["natural","environmental"],context:{optima:{speed:.8}}});assert.ok(x.score>.8);assert.equal(selectParents(population,{models:["neutral"],random:rng}).first.id,1)});
test("analysis consumes snapshots without mutating them",()=>{const snapshot={tick:5,births:2,deaths:1,agents:[{id:1,traits:{speed:1}},{id:2,traits:{speed:3}}]},before=JSON.stringify(snapshot);const a=analyzePopulation(snapshot);assert.equal(a.traits.speed.mean,2);assert.equal(JSON.stringify(snapshot),before);assert.equal(compareSnapshots(snapshot,{...snapshot,tick:6,agents:snapshot.agents.slice(0,1)}).populationDelta,-1)});

test("shared innovation ledger assigns homologous node splits consistently",async()=>{const{createNetworkGenome,mutateNetworkGenome,createInnovationLedger}=await import("../organisms/neural.js");const seed=createNetworkGenome({inputs:2,outputs:1,random:rng}),ledger=createInnovationLedger({nextNodeId:seed.nextNodeId,nextInnovation:seed.nextInnovation}),opts={random:()=>0,addConnectionRate:0,addNodeRate:1,weightRate:0,innovationLedger:ledger};const a=mutateNetworkGenome(seed,opts),b=mutateNetworkGenome(seed,opts);const na=a.nodes.find(n=>n.kind==="hidden"),nb=b.nodes.find(n=>n.kind==="hidden");assert.equal(na.id,nb.id);assert.deepEqual(a.connections.filter(c=>c.innovation>=seed.nextInnovation).map(c=>c.innovation),b.connections.filter(c=>c.innovation>=seed.nextInnovation).map(c=>c.innovation))});

test("species distance includes inherited phenotype and adjusted fitness protects small species",async()=>{const{organismCompatibilityDistance,speciesAdjustedFitness,assignSpecies}=await import("../organisms/speciation.js");const{createNetworkGenome}=await import("../organisms/neural.js");const n=createNetworkGenome({inputs:2,outputs:1,random:rng}),a={id:1,neural:n,traits:{hue:10,speed:1}},b={id:2,neural:n,traits:{hue:190,speed:1}};assert.ok(organismCompatibilityDistance(a,b)>0);const result=assignSpecies([{id:1,genome:{neural:n,traits:a.traits}},{id:2,genome:{neural:n,traits:b.traits}}],{threshold:2,distance:organismCompatibilityDistance});const adjusted=speciesAdjustedFitness([{id:1,energy:1},{id:2,energy:1}],result);assert.ok(adjusted.every(x=>x.adjustedFitness<=1))});


test("evolution adapter keeps expressed neural topology inside the hex chromosome",async()=>{const{createEvolutionAdapter}=await import("../organisms/evolution.js");const{createNetworkGenome}=await import("../organisms/neural.js");const{encodeChromosome,decodeChromosome}=await import("../organisms/genome.js");const neural=createNetworkGenome({inputs:2,outputs:1,random:rng}),genes=[{type:"trait",locus:0,name:"speed",value:1},...neural.nodes.map(n=>({type:"node",locus:n.id,id:n.id,kind:n.kind,bias:n.bias})),...neural.connections.map(c=>({type:"connection",locus:c.innovation,source:c.source,destination:c.destination,weight:c.weight,enabled:c.enabled,innovation:c.innovation}))],parent={id:1,energy:1,genome:encodeChromosome(genes),neural},adapter=createEvolutionAdapter({random:rng,mutationRate:0}),child=adapter.inherit(parent,parent),decoded=decodeChromosome(child.genome);assert.equal(decoded.filter(g=>g.type==="node").length,child.neural.nodes.length);assert.equal(decoded.filter(g=>g.type==="connection").length,child.neural.connections.length);assert.equal(decoded.find(g=>g.type==="connection").source,child.neural.connections[0].source)});


test("chromosome mutation changes numeric genes without corrupting typed records",()=>{
 const genes=[
  {type:"trait",locus:1,name:"speed",value:1},
  {type:"node",locus:2,id:3,kind:"hidden",bias:.2},
  {type:"connection",locus:4,source:1,destination:3,weight:.4,innovation:7},
  {type:"regulator",locus:5,target:1,value:.7}
 ];
 const mutated=decodeChromosome(mutateChromosome(encodeChromosome(genes),{rate:1,scale:.2,random:()=>.25}));
 assert.deepEqual(mutated.map(g=>g.type),genes.map(g=>g.type));
 assert.notEqual(mutated[0].value,genes[0].value);
 assert.notEqual(mutated[1].bias,genes[1].bias);
 assert.notEqual(mutated[2].weight,genes[2].weight);
 assert.notEqual(mutated[3].value,genes[3].value);
});

test("chromosome recombination inherits parental alleles and unique loci",()=>{
 const a=encodeChromosome([{type:"trait",locus:1,name:"speed",value:1},{type:"trait",locus:2,name:"hue",value:120}]);
 const b=encodeChromosome([{type:"trait",locus:1,name:"speed",value:1.8},{type:"trait",locus:3,name:"fertility",value:.7}]);
 const child=decodeChromosome(recombineChromosomes(a,b,()=>.1));
 assert.ok(Math.abs(child.find(g=>g.locus===1).value-1.8)<1e-6);
 assert.ok(Math.abs(child.find(g=>g.locus===2).value-120)<1e-6);
 assert.ok(Math.abs(child.find(g=>g.locus===3).value-.7)<1e-6);
});

test("structural neural mutation produces a valid new topology",()=>{
 const parent=createNetworkGenome({inputs:3,outputs:2,random:()=>.5});
 const child=mutateNetworkGenome(parent,{random:()=>0,weightRate:1,addConnectionRate:1,addNodeRate:1});
 assert.ok(child.nodes.length>parent.nodes.length);
 assert.ok(child.connections.length>parent.connections.length);
 assert.ok(child.connections.some(c=>!parent.connections.some(p=>p.innovation===c.innovation)));
 assert.ok(child.connections.some(c=>parent.connections.some(p=>p.innovation===c.innovation)&&c.weight!==parent.connections.find(p=>p.innovation===c.innovation).weight));
 assert.doesNotThrow(()=>evaluateNetwork(child,[.1,.5,.9]));
});

test("neural crossover preserves fitter topology and valid integer references",()=>{
 const a=createNetworkGenome({inputs:2,outputs:1,random:()=>.3});
 const b=mutateNetworkGenome(a,{random:()=>0,weightRate:0,addConnectionRate:0,addNodeRate:1});
 const child=crossoverNetworkGenomes(a,b,{random:()=>.1,fitnessA:.1,fitnessB:1});
 const childInnovations=new Set(child.connections.map(c=>c.innovation));
 for(const gene of b.connections)assert.ok(childInnovations.has(gene.innovation));
 const nodeIds=new Set(child.nodes.map(n=>n.id));
 assert.ok(child.connections.every(c=>nodeIds.has(c.source)&&nodeIds.has(c.destination)));
 assert.ok(compatibilityDistance(child,b)>=0);
});


test("species fitness sharing reduces per-capita selection pressure in larger species",async()=>{
 const{speciesSharedFitness,selectParents}=await import("../organisms/selection.js");
 const state={species:[{id:1,members:[1,2,3,4],size:4},{id:2,members:[5],size:1}]};
 const large={id:1,fitness:.8},small={id:5,fitness:.4};
 assert.equal(speciesSharedFitness(large,state),.2);
 assert.equal(speciesSharedFitness(small,state),.4);
 const result=selectParents([large,small],{models:["natural"],speciesState:state,random:()=>.99});
 assert.equal(result.first.id,5);
});


test("regulatory genes modify inherited traits through bounded expression",async()=>{
 const{expressChromosome,TRAIT_LIMITS}=await import("../organisms/genetics.js");
 const sequence=encodeChromosome([
  {type:"trait",locus:0,name:"speed",value:1},
  {type:"trait",locus:1,name:"hue",value:350},
  {type:"regulator",locus:20,target:0,value:.4},
  {type:"regulator",locus:21,target:0,value:.3},
  {type:"regulator",locus:22,target:4,value:.8},
  {type:"regulator",locus:23,target:5,value:.8}
 ]);
 const fallback={speed:.5,hue:350,size:1},before=JSON.stringify(fallback),result=expressChromosome(sequence,fallback);
 assert.ok(Math.abs(result.traits.speed-Math.exp(.7))<1e-6);
 assert.ok(Math.abs(result.traits.hue-14)<1e-5);
 assert.equal(result.traits.size,TRAIT_LIMITS.size[1]);
 assert.ok(Math.abs(result.regulatoryEffects.speed-.7)<1e-5);
 assert.equal(JSON.stringify(fallback),before);
});

test("regulatory alleles survive recombination and are expressed by offspring",async()=>{
 const{createEvolutionAdapter}=await import("../organisms/evolution.js");
 const{expressChromosome}=await import("../organisms/genetics.js");
 const genes=[{type:"trait",locus:0,name:"speed",value:1},{type:"regulator",locus:20,target:0,value:.5}];
 const parent={id:1,energy:1,genome:encodeChromosome(genes)};
 const child=createEvolutionAdapter({random:()=>.4,mutationRate:0}).inherit(parent,parent);
 const decoded=decodeChromosome(child.genome);
 assert.ok(decoded.some(g=>g.type==="regulator"&&g.target===0));
 assert.ok(expressChromosome(child.genome).traits.speed>1);
});


test("environmental signals modulate regulatory expression without mutating genome or cached program",async()=>{
 const{compileChromosome,expressProgram}=await import("../organisms/genetics.js");
 const genome=encodeChromosome([
  {type:"trait",locus:0,name:"speed",value:1},
  {type:"trait",locus:1,name:"aggression",value:1},
  {type:"regulator",locus:20,target:0,value:.4},
  {type:"regulator",locus:21,target:8,value:.5}
 ]);
 const before=genome,program=compileChromosome(genome),programBefore=JSON.stringify(program);
 const neutral=expressProgram(program),warm=expressProgram(program,{}, {temperature:1}),cold=expressProgram(program,{}, {temperature:-1,stress:1});
 assert.ok(warm.traits.speed>neutral.traits.speed);
 assert.ok(cold.traits.speed<neutral.traits.speed);
 assert.ok(cold.traits.aggression>neutral.traits.aggression);
 assert.deepEqual(expressProgram(program,{}, {temperature:1}),expressProgram(program,{}, {temperature:1}));
 assert.deepEqual(expressProgram(program,{}, {temperature:99}),warm);
 assert.deepEqual(expressProgram(program,{}, {temperature:"invalid"}),neutral);
 assert.equal(genome,before);
 assert.equal(JSON.stringify(program),programBefore);
});

test("compiled regulatory programs can be reused across developmental contexts",async()=>{
 const{compileChromosome,expressProgram}=await import("../organisms/genetics.js");
 const genome=encodeChromosome([{type:"trait",locus:0,name:"segmentGrowth",value:1},{type:"regulator",locus:1,target:7,value:.6}]);
 const program=compileChromosome(genome);
 const dry=expressProgram(program,{}, {moisture:-1,development:-.5});
 const wet=expressProgram(program,{}, {moisture:1,development:.5});
 assert.ok(wet.traits.segmentGrowth>dry.traits.segmentGrowth);
 assert.notEqual(wet.traits.segmentGrowth,dry.traits.segmentGrowth);
});
