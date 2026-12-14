export const DEFAULT_SETTINGS=Object.freeze({
 selectionModel:"natural",environment:"temperate",landform:"archipelago",overlayMode:"none",worldScale:8,separation:24,alignment:.035,cohesion:.0018,separationForce:.035,
 population:400,perception:76,maxSpeed:10,speed:1,
 visionRays:31,visionFov:150,visionPrecision:1.35,visionMemory:.992,visionUpdate:1,visionNoise:.15,
 plantDensity:2.5,foodAbundance:2.2,
 birthInterval:48,broodSize:7,
 nightCooling:.42,coldThreshold:.3,coldDamage:.0001,coldHeatLoss:.00035,huddleWarmth:.30,huddleRadius:125,huddleSpacing:26,dayHeatGain:.00045,thirstRate:.00016,
 windSpeed:.45,windAngle:25,stormRate:.55
});
export const PARAMETER_GROUPS=Object.freeze([
 {name:"Population & movement",items:[
  {key:"population",label:"Starting population",min:10,max:800,step:10,unit:"organisms"},
  {key:"maxSpeed",label:"Movement speed ceiling",min:1,max:10,step:.1},
  {key:"perception",label:"Vision range",min:20,max:300,step:1,unit:"world units"},
  {key:"visionRays",label:"Vision ray count",min:3,max:64,step:1},
  {key:"visionFov",label:"Vision field of view",min:30,max:240,step:1,unit:"degrees"},
  {key:"visionPrecision",label:"Vision precision",min:.5,max:2.5,step:.05},
  {key:"visionMemory",label:"Vision memory persistence",min:.9,max:.999,step:.001},
  {key:"visionUpdate",label:"Vision update interval",min:1,max:12,step:1,unit:"ticks"},
  {key:"visionNoise",label:"Detection noise",min:0,max:12,step:.1},
  {key:"speed",label:"Simulation rate",min:.25,max:3,step:.25,unit:"×"}
 ]},
 {name:"Food & vegetation",items:[
  {key:"plantDensity",label:"Vegetation density",min:.25,max:2.5,step:.05},
  {key:"foodAbundance",label:"Plant food yield",min:.5,max:3,step:.1}
 ]},
 {name:"Survival & climate",items:[
  {key:"nightCooling",label:"Night-time cooling",min:.1,max:.8,step:.01},
  {key:"coldThreshold",label:"Cold stress threshold",min:0,max:.8,step:.01},
  {key:"coldDamage",label:"Cold energy damage",min:0,max:.001,step:.00001},
  {key:"coldHeatLoss",label:"Body heat loss",min:0,max:.003,step:.00005},
  {key:"huddleWarmth",label:"Warmth per nearby organism",min:0,max:.5,step:.01},
  {key:"huddleRadius",label:"Local huddle radius",min:45,max:260,step:5,unit:"world units"},
  {key:"huddleSpacing",label:"Huddle spacing",min:12,max:65,step:1,unit:"world units"},
  {key:"dayHeatGain",label:"Daylight body-heat recovery",min:0,max:.002,step:.00005},
  {key:"thirstRate",label:"Thirst accumulation",min:0,max:.001,step:.00001},
  {key:"windSpeed",label:"Prevailing wind speed",min:0,max:2,step:.05},
  {key:"windAngle",label:"Wind heading",min:0,max:360,step:5,unit:"°"},
  {key:"stormRate",label:"Rainstorm frequency",min:0,max:2,step:.05}
 ]},
 {name:"Reproduction",items:[
  {key:"birthInterval",label:"Reproduction interval",min:24,max:180,step:6,unit:"ticks"},
  {key:"broodSize",label:"Brood size",min:2,max:12,step:1,unit:"offspring"}
 ]}
]);
export function resolveSettings(saved={}){
 const result={...DEFAULT_SETTINGS},bounds={};
 for(const group of PARAMETER_GROUPS)for(const p of group.items){
  const candidate=saved.bounds?.[p.key]||{},min=Number(candidate.min),rawMax=Number(candidate.max),max=p.key==="population"?Math.min(800,rawMax):rawMax;
  const legacyRange=(p.key==="maxSpeed"&&min===.4&&max===3)||(p.key==="perception"&&min===20&&max===150);
  const valid=Number.isFinite(min)&&Number.isFinite(max)&&min<max&&!legacyRange;
  bounds[p.key]=valid?{min:p.key==="population"?Math.min(800,min):min,max}:{min:p.min,max:p.max};
  const value=Number(saved[p.key]);
  if(Number.isFinite(value))result[p.key]=Math.max(bounds[p.key].min,Math.min(p.key==="population"?800:bounds[p.key].max,value));
 }
 // Migrate the old default speed ceiling instead of silently preserving its obsolete .78 value.
 if(saved.maxSpeed===.78)result.maxSpeed=10;
 // Upgrade the previous default sensory profile, while preserving deliberate user tuning.
 if(saved.visionRays===21)result.visionRays=31;
 if(saved.visionFov===120)result.visionFov=150;
 if(saved.visionPrecision===1)result.visionPrecision=1.35;
 if(saved.visionMemory===.985)result.visionMemory=.992;
 if(saved.visionNoise===0)result.visionNoise=.15;
 result.bounds=bounds;
 const worldScale=Number(saved.worldScale);if([4,6,8,10,12,16].includes(worldScale))result.worldScale=worldScale;
 if(["natural","environmental","neutral"].includes(saved.selectionModel))result.selectionModel=saved.selectionModel;
 if(["temperate","tropical","arid","alpine","wetland"].includes(saved.environment))result.environment=saved.environment;
 if(["archipelago","atolls","mainland"].includes(saved.landform))result.landform=saved.landform;
 if(["none","moisture","nutrients","shade"].includes(saved.overlayMode))result.overlayMode=saved.overlayMode;
 return result;
}
