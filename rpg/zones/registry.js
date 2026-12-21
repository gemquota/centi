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
    xpMultiplier: Math.max(.25, Math.min(5, Number(zone.xpMultiplier) || 1))
  });
  RPG_ZONES.push(normalized);
  return normalized;
}

registerRpgZone({id:"rootwild",name:"The Rootwild",tag:"Safe frontier",level:1,unlock:1,hue:112,desc:"Moss corridors, scavengers and small pack hunters.",foes:["Mossback","Root Stalker","Barkjaw"]});
registerRpgZone({id:"glassfen",name:"Glassfen Mire",tag:"Venom wetlands",level:4,unlock:3,hue:166,desc:"Acid pools and ambush predators. Venom and mobility are rewarded.",foes:["Fen Ripper","Glass Widow","Mire Brute"]});
registerRpgZone({id:"ironhollow",name:"Ironhollow",tag:"Armoured depths",level:8,unlock:6,hue:32,desc:"Dense chitin, narrow tunnels and heavily armoured rivals.",foes:["Ironback","Cinder Mauler","Burrow King"]});
registerRpgZone({id:"palegrave",name:"The Palegrave",tag:"Apex territory",level:14,unlock:10,hue:278,desc:"An unstable frontier ruled by large apex organisms.",foes:["Pale Reaver","Wraith Coil","The Old Hunger"]});
