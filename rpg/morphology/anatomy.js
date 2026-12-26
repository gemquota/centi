/**
 * General arthropod anatomy graph.
 * The graph is the source of truth for morphology; movement/combat solvers consume
 * compiled appendage chains while renderers consume the same segment and feature data.
 */
export const MORPHOLOGY_PRESETS = Object.freeze({
  grasshopper: { label:"Grasshopper", body:[{length:1.15,width:.86,height:.72},{length:1.05,width:1,height:.8},{length:1.1,width:.82,height:.72},{length:1.15,width:.7,height:.62},{length:1.05,width:.64,height:.58},{length:.9,width:.58,height:.54}], legs:{pairs:3,joints:3,span:1.55,hindScale:1.8}, head:{scale:1.05,eyes:2,eyeScale:1,antennae:2,antennaLength:1.3,mandibles:2,jawScale:.8}, wings:{pairs:2,spread:1.15,folded:true}, stinger:null, forks:[] },
  mantis: { label:"Praying mantis", body:[{length:1.2,width:.62,height:.58},{length:1.25,width:.7,height:.62},{length:1.2,width:.66,height:.6},{length:1,width:.55,height:.5},{length:.9,width:.5,height:.48}], legs:{pairs:3,joints:3,span:1.7,hindScale:1.1}, head:{scale:.9,eyes:2,eyeScale:1.35,antennae:2,antennaLength:1.1,mandibles:2,jawScale:.8}, wings:{pairs:2,spread:1,folded:true}, stinger:null, forks:[], raptorialArms:2 },
  scorpion: { label:"Scorpion", body:[{length:1.15,width:1.05,height:.9},{length:1.2,width:1.12,height:.95},{length:1.15,width:1.05,height:.9},{length:1.05,width:.82,height:.75},{length:.95,width:.7,height:.66},{length:.9,width:.58,height:.56},{length:.82,width:.46,height:.48}], legs:{pairs:4,joints:4,span:1.55,hindScale:1}, head:{scale:1.1,eyes:6,eyeScale:.65,antennae:0,antennaLength:0,mandibles:2,jawScale:.7}, wings:null, stinger:{segments:5,scale:1.2,curve:1.1}, forks:[{id:"pedipalp-left",parent:"head",kind:"pincer",side:-1,joints:3},{id:"pedipalp-right",parent:"head",kind:"pincer",side:1,joints:3}] },
  scarab: { label:"Scarab beetle", body:[{length:1.15,width:1.28,height:1.1},{length:1.2,width:1.35,height:1.18},{length:1.1,width:1.22,height:1.05},{length:1,width:.95,height:.85},{length:.85,width:.7,height:.65}], legs:{pairs:3,joints:3,span:1.3,hindScale:1}, head:{scale:.9,eyes:2,eyeScale:.85,antennae:2,antennaLength:.6,mandibles:2,jawScale:.7}, wings:{pairs:2,spread:.9,folded:true,elytra:true}, stinger:null, forks:[] },
  roach: { label:"Cockroach", body:[{length:1.05,width:.82,height:.62},{length:1.1,width:1,height:.7},{length:1.15,width:1.08,height:.72},{length:1.15,width:1.1,height:.72},{length:1.05,width:1,height:.68},{length:.95,width:.82,height:.6},{length:.8,width:.62,height:.5}], legs:{pairs:3,joints:3,span:1.55,hindScale:1.25}, head:{scale:.78,eyes:2,eyeScale:.8,antennae:2,antennaLength:2.2,mandibles:2,jawScale:.65}, wings:{pairs:2,spread:1.3,folded:true}, stinger:null, forks:[] },
  spider: { label:"Spider", body:[{length:1.1,width:1.1,height:.9},{length:1.3,width:1.35,height:1.1},{length:1.25,width:1.45,height:1.2},{length:1.1,width:1.3,height:1.05}], legs:{pairs:4,joints:4,span:2.1,hindScale:1}, head:{scale:1.05,eyes:8,eyeScale:.65,antennae:0,antennaLength:0,mandibles:2,jawScale:.8}, wings:null, stinger:null, forks:[] },
  centipede: { label:"Centipede", body:Array.from({length:12},()=>({length:.9,width:.72,height:.68})), legs:{pairs:12,joints:2,span:1.05,hindScale:1}, head:{scale:1,eyes:2,eyeScale:.7,antennae:2,antennaLength:.8,mandibles:2,jawScale:.8}, wings:null, stinger:null, forks:[] }
});

const clamp=(v,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(v))?Number(v):min));
const copy=value=>JSON.parse(JSON.stringify(value));
const segmentId=(i)=>i===0?"head":`body-${i}`;

export function createArthropodAnatomy(species="grasshopper", overrides={}) {
  const preset=MORPHOLOGY_PRESETS[species]||MORPHOLOGY_PRESETS.grasshopper;
  const body=preset.body.map((s,i)=>({id:segmentId(i),parent:i===0?null:segmentId(i-1),index:i,length:s.length,width:s.width,height:s.height,spacing:.92,angle:0,offset:{x:0,y:0}}));
  const anatomy={
    version:1,species,label:preset.label,
    body:{segments:body},
    head:copy(preset.head),
    legs:{pairs:preset.legs.pairs,joints:preset.legs.joints,span:preset.legs.span,hindScale:preset.legs.hindScale,attachments:[]},
    appendages:[],
    wings:preset.wings?copy(preset.wings):null,
    stinger:preset.stinger?copy(preset.stinger):null,
    forks:copy(preset.forks||[])
  };
  if(species==="mantis") for(const side of [-1,1]) anatomy.appendages.push({id:`raptorial-${side}`,kind:"raptorial",parent:"body-1",side,joints:[{length:.9,angle:.55},{length:.72,angle:-1.15},{length:.38,angle:.85}],claw:{length:.32,curve:.4}});
  if(species==="scorpion") anatomy.appendages.push({id:"tail",kind:"tail",parent:"body-6",side:0,joints:Array.from({length:5},(_,i)=>({length:.68-i*.045,angle:-.28})),terminal:{kind:"stinger",length:.62}});
  return validateAnatomy(mergeAnatomy(anatomy,overrides));
}

function mergeAnatomy(base,patch) {
  const out=copy(base);
  if(!patch||typeof patch!=="object")return out;
  for(const [key,value] of Object.entries(patch)){
    if(value&&typeof value==="object"&&!Array.isArray(value)&&out[key]&&typeof out[key]==="object")out[key]=mergeAnatomy(out[key],value);
    else out[key]=copy(value);
  }
  return out;
}

export function validateAnatomy(anatomy) {
  if(!anatomy||!Array.isArray(anatomy.body?.segments)||!anatomy.body.segments.length)throw new TypeError("Anatomy requires at least one body segment");
  if(anatomy.body.segments.length>64)throw new RangeError("Anatomy is limited to 64 body segments");
  const ids=new Set();
  for(const [i,s] of anatomy.body.segments.entries()){
    if(!s.id||ids.has(s.id))throw new TypeError("Body segment ids must be unique");
    ids.add(s.id);
    for(const key of ["length","width","height","spacing"])s[key]=clamp(s[key],.05,4);
    s.angle=clamp(s.angle,-Math.PI,Math.PI);s.offset ||= {x:0,y:0};s.offset.x=clamp(s.offset.x,-8,8);s.offset.y=clamp(s.offset.y,-8,8);
    if(i===0)s.parent=null;
    else if(!ids.has(s.parent))throw new TypeError(`Segment ${s.id} references a missing or forward parent`);
  }
  const maxJoints=12;
  for(const a of anatomy.appendages||[]){
    if(!ids.has(a.parent)&&a.parent!=="head")throw new TypeError(`Appendage ${a.id} has an invalid parent`);
    if(!Array.isArray(a.joints)||!a.joints.length||a.joints.length>maxJoints)throw new RangeError("Appendages need 1–12 joints");
    for(const joint of a.joints){joint.length=clamp(joint.length,.05,4);joint.angle=clamp(joint.angle,-Math.PI,Math.PI)}
  }
  anatomy.head.eyes=clamp(anatomy.head.eyes,0,12);
  anatomy.head.eyeScale=clamp(anatomy.head.eyeScale,.15,3);
  anatomy.head.antennae=clamp(anatomy.head.antennae,0,6);
  anatomy.head.antennaLength=clamp(anatomy.head.antennaLength,0,5);
  anatomy.head.mandibles=clamp(anatomy.head.mandibles,0,4);
  anatomy.head.jawScale=clamp(anatomy.head.jawScale,.1,3);
  anatomy.legs.pairs=clamp(anatomy.legs.pairs,0,12);
  anatomy.legs.joints=clamp(anatomy.legs.joints,1,8);
  anatomy.legs.span=clamp(anatomy.legs.span,.2,4);
  if(anatomy.stinger){anatomy.stinger.segments=clamp(anatomy.stinger.segments,1,12);anatomy.stinger.scale=clamp(anatomy.stinger.scale,.1,3)}
  if(anatomy.wings){anatomy.wings.pairs=clamp(anatomy.wings.pairs,0,4);anatomy.wings.spread=clamp(anatomy.wings.spread,0,3)}
  return anatomy;
}

/** Compile joint chains into local-space points shared by render and hitbox code. */
export function compileAppendageChains(anatomy) {
  validateAnatomy(anatomy);
  const byId=new Map(),segments=anatomy.body.segments;
  let cursor=0,orientation=0;
  for(const segment of segments){orientation+=segment.angle||0;byId.set(segment.id,{...segment,angle:orientation,offset:{x:-(cursor||0)+(segment.offset?.x||0),y:segment.offset?.y||0}});cursor+=(segment.length||1)*(segment.spacing||1)}
  const branches=(anatomy.forks||[]).map(f=>({...f,joints:Array.from({length:clamp(f.joints,1,12)},(_,i)=>({length:.62-i*.06,angle:(f.side||1)*(i%2?.28:-.22)}))}));
  return [...(anatomy.appendages||[]),...branches].map(a=>{
    const parent=byId.get(a.parent),origin={x:parent?.offset?.x||0,y:parent?.offset?.y||0};
    let angle=parent?.angle||0,x=origin.x,y=origin.y;
    const points=[{x,y}];
    for(const joint of a.joints){angle+=joint.angle;x+=Math.cos(angle)*joint.length;y+=Math.sin(angle)*joint.length;points.push({x,y,angle})}
    return {id:a.id,kind:a.kind,parent:a.parent,side:a.side,points,claw:a.claw||null,terminal:a.terminal||null};
  });
}

/** Create editable forks from a parent segment, e.g. a scorpion's paired pincers. */
export function addAnatomyFork(anatomy,{id,parent="head",kind="limb",side=1,joints=2}={}) {
  const next=copy(anatomy);
  if(!next.body.segments.some(s=>s.id===parent)&&parent!=="head")throw new TypeError("Fork parent does not exist");
  next.forks.push({id,parent,kind,side,joints});
  return next;
}

export function resizeAnatomyBody(anatomy,count) {
  const next=copy(anatomy),segments=next.body.segments;
  count=Math.round(clamp(count,1,64));
  while(segments.length>count)segments.pop();
  while(segments.length<count){const i=segments.length,prev=segments[i-1];segments.push({id:segmentId(i),parent:prev.id,index:i,length:prev.length,width:prev.width*.96,height:prev.height*.96,spacing:prev.spacing,angle:0,offset:{x:0,y:0}})}
  next.body.segments.forEach((s,i)=>{s.index=i;s.parent=i?next.body.segments[i-1].id:null});
  return validateAnatomy(next);
}

export function setAnatomyDimension(anatomy,path,value) {
  const next=copy(anatomy),parts=path.split(".");
  let target=next;for(const part of parts.slice(0,-1)){if(!target||!(part in target))throw new TypeError("Unknown anatomy path: "+path);target=target[part]}
  const key=parts.at(-1);if(!target||!(key in target))throw new TypeError("Unknown anatomy path: "+path);
  target[key]=Number(value);return validateAnatomy(next);
}
