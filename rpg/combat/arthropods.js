/**
 * Arthropod encounter morphologies derived from the existing articulated
 * segment/leg rig. Each form is a constrained perturbation of that rig:
 * segment count, width profile, leg cadence and head proportions change,
 * while the shared locomotion, collision and combat solvers remain intact.
 */
export const RPG_ARTHROPODS = Object.freeze({
  grasshopper: Object.freeze({name:"Grasshopper Raider",segments:9,hue:42,size:1.05,speed:1.34,attack:1.08,defense:.9,aggression:.92,legStride:2,legSpan:1.55,headScale:1.12,width:[1.12,1.02,.82,.72,.66,.64,.7,.84,1.05],armor:0,headForm:"hopper"}),
  scarab: Object.freeze({name:"Palace Scarab",segments:8,hue:190,size:1.22,speed:.68,attack:1.16,defense:1.65,aggression:.58,legStride:2,legSpan:1.18,headScale:1.05,width:[1.34,1.42,1.48,1.5,1.42,1.2,.98,.82],armor:.35,headForm:"scarab"}),
  mantis: Object.freeze({name:"Ruin Mantis",segments:7,hue:104,size:.96,speed:1.28,attack:1.42,defense:.78,aggression:1.12,legStride:2,legSpan:1.72,headScale:.92,width:[.72,.78,.82,.76,.68,.62,.58],armor:0,headForm:"mantis"}),
  roach: Object.freeze({name:"Wall Runner",segments:11,hue:28,size:.88,speed:1.62,attack:.82,defense:.78,aggression:.72,legStride:2,legSpan:1.42,headScale:.86,width:[.82,1.02,1.12,1.16,1.1,1,.9,.82,.74,.68,.62],armor:0,headForm:"roach"}),
  spider: Object.freeze({name:"Vault Weaver",segments:6,hue:276,size:1.08,speed:1.02,attack:1.18,defense:.96,aggression:.84,legStride:1,legSpan:2.05,headScale:1.16,width:[1.28,1.34,1.22,1.04,.9,.78],armor:0,headForm:"weaver"})
});
export function applyRpgArthropodMorphology(entity, speciesId) {
  const form=RPG_ARTHROPODS[speciesId];
  if(!entity||!form)throw new TypeError("Unknown RPG arthropod morphology: "+speciesId);
  entity.name=form.name;
  entity.traits={...entity.traits,hue:form.hue,size:form.size,speed:form.speed,attack:form.attack,defense:form.defense,aggression:form.aggression,segmentWidthProfile:form.width,legSpanMultiplier:form.legSpan};
  entity.rpgMorphology={speciesId,legStride:form.legStride,legSpan:form.legSpan,headScale:form.headScale,headForm:form.headForm,armor:form.armor};
  entity.headRadius*=form.headScale;
  for(let i=0;i<entity.segments.length;i++){
    const u=i/Math.max(1,entity.segments.length-1),profile=form.width[i]??(1-u*.35);
    entity.segments[i].r=Math.max(4.5,entity.segments[i].r*profile);
    entity.segments[i].armor=(entity.segments[i].armor||1)*(1+form.armor);
  }
  entity.legs=entity.legs.filter(leg=>leg.segIndex%form.legStride===0);
  entity.mass*=form.size;
  entity.maxHealth*=form.defense;
  entity.currentHp=entity.maxHealth;
  return entity;
}
