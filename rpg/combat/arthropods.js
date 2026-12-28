/**
 * Species-specific arthropod body plans layered onto the shared combat solver.
 * The solver owns position and collisions; these profiles own visible anatomy:
 * body proportions, shell architecture, limb geometry, sensory layout and
 * terminal structures. Profiles are normalized so they work at any body length.
 */
const freezeProfile = value => Object.freeze(value);

export const RPG_ARTHROPODS = Object.freeze({
  grasshopper: freezeProfile({
    name:"Grasshopper Raider",segments:6,hue:42,size:1.05,speed:1.34,attack:1.08,defense:.9,aggression:.92,
    legStride:2,legSpan:1.7,headScale:1.12,width:[1.12,1.02,.82,.72,.84,1.05],armor:0,headForm:"hopper",
    bodyProfile:{length:1.08,height:.82,profile:[.92,1.02,.82,.7,.78,.92],keel:.16},
    legStyle:"saltatorial",legJointCount:3,antennaScale:1.15,eyeStyle:"lateral",rearFeatures:"cerci",
    shellStyle:"tegmina",headShape:"wedge"
  }),
  scarab: freezeProfile({
    name:"Palace Scarab",segments:5,hue:190,size:1.22,speed:.68,attack:1.16,defense:1.65,aggression:.58,
    legStride:2,legSpan:1.28,headScale:1.05,width:[1.42,1.5,1.48,1.2,.9],armor:.35,headForm:"scarab",
    bodyProfile:{length:1.02,height:1.18,profile:[1.12,1.22,1.18,1.02,.78],keel:.3},
    legStyle:"fossorial",legJointCount:3,antennaScale:.55,eyeStyle:"small-lateral",rearFeatures:"none",
    shellStyle:"elytra",headShape:"shield",pronotum:.32
  }),
  mantis: freezeProfile({
    name:"Ruin Mantis",segments:6,hue:104,size:.96,speed:1.28,attack:1.42,defense:.78,aggression:1.12,
    legStride:2,legSpan:1.82,headScale:.92,width:[.72,.78,.82,.76,.68,.62],armor:0,headForm:"mantis",
    bodyProfile:{length:1.28,height:.62,profile:[.72,.78,.8,.72,.62,.56],keel:.08},
    legStyle:"raptorial",legJointCount:3,antennaScale:.9,eyeStyle:"bulging",rearFeatures:"none",
    shellStyle:"leaf-wings",headShape:"triangular",raptorialForelegs:true
  }),
  roach: freezeProfile({
    name:"Wall Runner",segments:7,hue:28,size:.88,speed:1.62,attack:.82,defense:.78,aggression:.72,
    legStride:3,legSpan:1.55,headScale:.86,width:[.82,1.02,1.12,1.16,1.1,.9,.68],armor:0,headForm:"roach",
    bodyProfile:{length:1.22,height:.52,profile:[.82,1.02,1.12,1.16,1.08,.9,.68],keel:.04},
    legStyle:"cursorial",legJointCount:3,antennaScale:2.1,eyeStyle:"wide",rearFeatures:"cerci",
    shellStyle:"overlapping-tergites",headShape:"tucked"
  }),
  spider: freezeProfile({
    name:"Vault Weaver",segments:4,hue:276,size:1.08,speed:1.02,attack:1.18,defense:.96,aggression:.84,
    legStride:1,legSpan:2.35,headScale:1.16,width:[1.28,1.34,1.22,1.04],armor:0,headForm:"weaver",
    bodyProfile:{length:1.08,height:.98,profile:[1.15,1.22,1.12,.86],keel:.12},
    legStyle:"arachnid",legJointCount:4,antennaScale:0,eyeStyle:"clustered",rearFeatures:"spinnerets",
    shellStyle:"soft-abdomen",headShape:"cephalothorax",pedipalps:true
  })
});

const clamp=(v,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(v))?Number(v):min));
function sampleProfile(values,t){
  if(!Array.isArray(values)||!values.length)return 1;
  const p=clamp(t,0,1)*(values.length-1),i=Math.floor(p),f=p-i;
  return values[i]+((values[Math.min(values.length-1,i+1)]??values[i])-values[i])*f;
}

export function getRpgArthropodProfile(speciesId){
  const form=RPG_ARTHROPODS[speciesId];
  if(!form)throw new TypeError("Unknown RPG arthropod morphology: "+speciesId);
  return form;
}

export function getRpgSegmentShape(speciesId,index,count){
  const form=getRpgArthropodProfile(speciesId),t=count<=1?0:index/(count-1);
  return {
    width:sampleProfile(form.width,t),
    length:form.bodyProfile.length*(.9+.1*sampleProfile(form.bodyProfile.profile,t)),
    height:form.bodyProfile.height*sampleProfile(form.bodyProfile.profile,t)
  };
}

export function applyRpgArthropodMorphology(entity,speciesId){
  const form=getRpgArthropodProfile(speciesId);
  if(!entity)throw new TypeError("An entity is required");
  entity.name=form.name;
  entity.traits={...entity.traits,hue:form.hue,size:form.size,speed:form.speed,attack:form.attack,defense:form.defense,aggression:form.aggression,segmentWidthProfile:form.width,legSpanMultiplier:form.legSpan};
  entity.rpgMorphology={
    speciesId,legStride:form.legStride,legSpan:form.legSpan,headScale:form.headScale,headForm:form.headForm,armor:form.armor,
    bodyProfile:form.bodyProfile,legStyle:form.legStyle,legJointCount:form.legJointCount,antennaScale:form.antennaScale,
    eyeStyle:form.eyeStyle,rearFeatures:form.rearFeatures,shellStyle:form.shellStyle,headShape:form.headShape,
    pronotum:form.pronotum||0,raptorialForelegs:!!form.raptorialForelegs,pedipalps:!!form.pedipalps
  };
  entity.rpgBaseHeadRadius??=entity.headRadius;
  entity.headRadius=entity.rpgBaseHeadRadius*form.headScale;
  entity.rpgBaseSegmentRadii??=entity.segments.map(segment=>segment.r);
  entity.rpgBaseSegmentArmor??=entity.segments.map(segment=>segment.armor??1);
  entity.rpgBaseLegs??=entity.legs.slice();
  entity.rpgBaseMaxHealth??=entity.maxHealth;
  const baseRadii=entity.rpgBaseSegmentRadii;
  for(let i=0;i<entity.segments.length;i++){
    const t=i/Math.max(1,entity.segments.length-1);
    const width=sampleProfile(form.width,t);
    entity.segments[i].r=Math.max(4.5,(baseRadii[i]??baseRadii.at(-1)??10)*width);
    entity.segments[i].armor=(entity.rpgBaseSegmentArmor[i]??1)*(1+form.armor);
  }
  entity.legs=entity.rpgBaseLegs.filter(leg=>leg.segIndex%form.legStride===0);
  entity.maxHealth=entity.rpgBaseMaxHealth*form.defense;
  entity.currentHp=entity.maxHealth;
  return entity;
}
