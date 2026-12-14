import{decodeChromosome}from"./genome.js";
// Expanded heritable boid phenotype. Traits drive both physical form and organism economics.
const TRAIT_DEFAULTS=Object.freeze({
 speed:1,perception:1,metabolism:1,fertility:1,hue:195,size:1,mass:1,segmentGrowth:1,
 aggression:.16,attack:.55,damage:.35,defense:1,attackSpeed:.7,tracking:.7,carnivory:0,
 sexDrive:1,maturity:1,gestation:1,clutchSize:1.35,parentalCare:.8,courtship:1,seasonality:.6,flee:1,visionRange:1,visionArc:1,maneuverability:1,attackCost:1,fusionAffinity:.5,coordination:.7,fusionArchitecture:.5,
 toxinResistance:.35,frugivory:.45
});
const TRAIT_KEYS=Object.freeze(Object.keys(TRAIT_DEFAULTS));
export const TRAIT_LIMITS={hue:[0,360],speed:[.35,2.4],perception:[.35,2.2],metabolism:[.3,2.4],fertility:[.2,2],size:[.45,1.8],mass:[.35,2.4],aggression:[0,2],attack:[.15,2.5],damage:[.1,2.5],defense:[.25,2.5],attackSpeed:[.2,2.5],tracking:[.1,2],carnivory:[0,1],sexDrive:[0,2],maturity:[.5,1.8],gestation:[.5,2],clutchSize:[1,4],parentalCare:[0,2],courtship:[.3,2],seasonality:[0,1],flee:[0,2],visionRange:[.3,2.2],visionArc:[.35,1.5],maneuverability:[.25,2.2],attackCost:[.25,2.5],segmentGrowth:[.35,2.5],fusionAffinity:[0,2],coordination:[0,2],fusionArchitecture:[0,1],toxinResistance:[0,2],frugivory:[0,2]};
const LIMITS=TRAIT_LIMITS;
export function createTraits(random=Math.random){
 const out={};for(const key of TRAIT_KEYS){const [lo,hi]=LIMITS[key];const base=TRAIT_DEFAULTS[key];out[key]=key==="hue"?Math.max(0,Math.min(360,base+(random()-.5)*90)):key==="carnivory"?0:key==="fusionArchitecture"?random():Math.max(lo,Math.min(hi,base*(.72+random()*.56)))}return out;
}
export function inheritTraits(a,b,random=Math.random){
 const out={};for(const key of TRAIT_KEYS){const [lo,hi]=LIMITS[key],av=Number(a?.[key]??TRAIT_DEFAULTS[key]),bv=Number(b?.[key]??av);let value=random()<.5?av:bv;
  if(random()<(key==="carnivory"?.018:.11)){if(key==="carnivory")value=random()<.5?Math.max(.18,random()*.55):Math.min(1,Math.max(.25,value+random()*.35));else value+=(random()-.5)*(key==="hue"?28:Math.max(.08,(hi-lo)*.11));}
  out[key]=key==="hue"?((value%360)+360)%360:Math.max(lo,Math.min(hi,value));
 }
 // Explicit biomechanical trade-offs: tiny fast forms are light but pay higher mass-normalised upkeep.
 const size=out.size;out.mass=Math.max(.35,Math.min(2.4,out.mass*.65+size*.35));
 out.speed=Math.max(.35,Math.min(2.4,out.speed*(1.08-.12*size)));
 out.metabolism=Math.max(.3,Math.min(2.4,out.metabolism*(.72+.28/Math.max(.5,size))*(.82+.18*out.speed)));
 return out;
}
export function phenotype(traits={}){
 const t={...TRAIT_DEFAULTS,...traits},size=t.size*Math.max(.72,Math.min(1.12,1.18-.2*t.speed));
 return{radius:1.4*size,mass:Math.max(.0625,t.mass*size*size*.25),length:1.1*size*(.72+t.attack*.34),width:.8*size*(.62+t.defense*.48),height:.65*size*(.72+t.size*.28),tail:.55*size*(.65+t.speed*.3),fin:.25*size*(.5+t.maneuverability*.5),metabolicCost:t.metabolism*(.72+.28/Math.max(.4,size))*(.85+.15*t.speed),attackPower:t.attack*t.damage,turnRate:t.maneuverability/(.65+size*.35)};
}
export function describeGenome(traits={}){return TRAIT_KEYS.map(key=>({key,value:Number(traits[key]??TRAIT_DEFAULTS[key])}))}


// Express inherited alleles first, then apply regulatory genes and context signals.
export function expressChromosome(sequence,fallbackTraits={},context={}){
 return expressProgram(compileChromosome(sequence),fallbackTraits,context);
}


// Environmental signals are explicit inputs, never hidden global state.
// Values are normalised to [-1, 1]. Missing or invalid signals are neutral.
const SIGNAL_FOR_TRAIT=Object.freeze({
 speed:"temperature",metabolism:"temperature",size:"development",mass:"development",
 aggression:"stress",attack:"stress",damage:"stress",defense:"stress",flee:"stress",toxinResistance:"stress",
 perception:"light",visionRange:"light",visionArc:"light",fertility:"nutrients",
 clutchSize:"nutrients",parentalCare:"nutrients",frugivory:"nutrients",segmentGrowth:"moisture"
});
const signalValue=(context,key)=>{
 const value=Number(context?.[key]);
 return Number.isFinite(value)?Math.max(-1,Math.min(1,value)):0;
};
export function compileChromosome(sequence){
 const genes=decodeChromosome(sequence||"");
 const alleles=Object.create(null),effects=Object.create(null);
 for(const gene of genes){
  if(gene.type==="trait"&&Object.hasOwn(TRAIT_DEFAULTS,gene.name))alleles[gene.name]=gene.value;
  else if(gene.type==="regulator"){
   const key=TRAIT_KEYS[gene.target];if(key)effects[key]=(effects[key]||0)+gene.value;
  }
 }
 return Object.freeze({alleles:Object.freeze(alleles),effects:Object.freeze(effects)});
}
export function expressProgram(program,fallbackTraits={},context={}){
 const traits={...TRAIT_DEFAULTS,...fallbackTraits,...program?.alleles},expressed={};
 for(const [key,baseEffect] of Object.entries(program?.effects||{})){
  const signal=SIGNAL_FOR_TRAIT[key],environment=signal?signalValue(context,signal):0;
  // Environmental state gates inherited regulatory strength without changing the genome.
  const effect=baseEffect*(1+environment*.75);
  const [lo,hi]=TRAIT_LIMITS[key],base=traits[key]??TRAIT_DEFAULTS[key];
  const value=key==="hue"?base+effect*30:base*Math.exp(Math.max(-1,Math.min(1,effect)));
  traits[key]=key==="hue"?((value%360)+360)%360:Math.max(lo,Math.min(hi,value));
  expressed[key]=effect;
 }
 return{traits,regulatoryEffects:expressed};
}
