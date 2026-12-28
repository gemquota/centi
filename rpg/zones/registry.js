/**
 * Centi RPG region registry.
 * Add a zone by registering its exported descriptor here.
 * Zone descriptors are content data; the runtime owns loading and combat state.
 */
export const RPG_ZONES = [];

export function registerRpgZone(zone) {
  if (!zone || typeof zone.id !== "string" || !/^[a-z0-9-]+$/.test(zone.id)) throw new TypeError("Zone id must be lowercase kebab-case");
  if (!zone.name || !Array.isArray(zone.foes) || zone.foes.length === 0) throw new TypeError("Zone needs a name and at least one foe");
  if (RPG_ZONES.some(existing => existing.id === zone.id)) throw new Error("Duplicate RPG zone: " + zone.id);
  const normalized = Object.freeze({
    id: zone.id, name: String(zone.name), tag: String(zone.tag || "Frontier"),
    level: Math.max(1, Math.floor(Number(zone.level) || 1)),
    unlock: Math.max(1, Math.floor(Number(zone.unlock) || 1)),
    hue: ((Number(zone.hue) || 0) % 360 + 360) % 360,
    desc: String(zone.desc || ""), foes: Object.freeze(zone.foes.map(String)),
    encounterCount: Math.max(1, Math.min(12, Math.floor(Number(zone.encounterCount) || 4))),
    exits: Object.freeze((zone.exits || []).map(exit => Object.freeze({side: exit.side, to: exit.to, unlock: Math.max(1, Math.floor(Number(exit.unlock) || 1))}))),
    xpMultiplier: Math.max(.25, Math.min(5, Number(zone.xpMultiplier) || 1))
  });
  RPG_ZONES.push(normalized);
  return normalized;
}

registerRpgZone({id:"crownfall",name:"Crownfall Citadel",tag:"Occupied royal seat",level:1,unlock:1,hue:42,desc:"A ruined refuge battered into the palace inner wall: collapsed royal gallery, armoury, sentry niche and the long breach tunnel into the Outer Ward.",foes:["Grasshopper Raider","Siege Hopper"],exits:[{side:"south",to:"palaceward",unlock:1}],encounterCount:1,xpMultiplier:1.15});
registerRpgZone({id:"palaceward",name:"The Outer Ward",tag:"Between the palace walls",level:2,unlock:1,hue:34,desc:"A broad ring-shaped district between the palace inner and outer walls, enclosed by two broken ramparts. Explore the Broken Aviary, Mason’s Court, Old Muster, West Barracks, Collapsed Gallery and Dry Cistern.",foes:["Palace Scarab","Ruin Mantis","Wall Runner","Vault Weaver"],exits:[{side:"north",to:"crownfall",unlock:1},{side:"south",to:"rootwild",unlock:2}],encounterCount:5,xpMultiplier:1.25});
registerRpgZone({id:"rootwild",name:"The Rootwild",tag:"Disputed frontier",level:1,unlock:1,hue:112,desc:"A living root labyrinth: Heartroot Hollow opens into Moss Cathedral, Resin Orchard, Refuge Burrow and the Spore Reservoir. Roots and fungal growths constrict the side routes.",foes:["Bark Beetle","Leaf Mantis","Root Runner"],exits:[{side:"north",to:"palaceward",unlock:1},{side:"east",to:"glassfen",unlock:3},{side:"south",to:"ironhollow",unlock:6}]});
registerRpgZone({id:"glassfen",name:"Glassfen Mire",tag:"Venom wetlands",level:4,unlock:3,hue:166,desc:"A drowned crystal wetland of Mirror Pool, Glass Reed Maze and Venom Grotto. Slick causeways, reed beds and glass growths break sightlines.",foes:["Fen Skater","Glass Weaver","Mire Beetle"],exits:[{side:"west",to:"rootwild",unlock:1},{side:"south",to:"palegrave",unlock:10}]});
registerRpgZone({id:"ironhollow",name:"Ironhollow",tag:"Armoured depths",level:8,unlock:6,hue:32,desc:"A volcanic foundry network: Old Smeltery, Shaft of Bells and Chitin Foundry. Basalt columns, ore seams and slag machinery dominate the chambers.",foes:["Iron Scarab","Cinder Mantis","Burrow Roach"],exits:[{side:"north",to:"rootwild",unlock:1},{side:"east",to:"palegrave",unlock:10}]});
registerRpgZone({id:"palegrave",name:"The Palegrave",tag:"Apex territory",level:14,unlock:10,hue:278,desc:"A fossil cathedral and apex nesting ground. Bone Orchard, Silent Ossuary and Cathedral Nest are linked by narrow, echoing passages and pale crystal formations.",foes:["Pale Weaver","Grave Scarab","Cathedral Mantis"],exits:[{side:"north",to:"glassfen",unlock:3},{side:"west",to:"ironhollow",unlock:6}]});
