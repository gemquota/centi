/** Small, testable helpers for the RPG zone-gate graph. */
export const ZONE_SIDES = Object.freeze(["north", "east", "south", "west"]);
const OPPOSITE = Object.freeze({north:"south",east:"west",south:"north",west:"east"});
export function oppositeZoneSide(side) {
  const opposite = OPPOSITE[side];
  if (!opposite) throw new RangeError("Unknown zone side: " + side);
  return opposite;
}
export function findZoneExit(zone, side) {
  if (!zone || !ZONE_SIDES.includes(side)) return null;
  return zone.exits.find(exit => exit.side === side) || null;
}
export function zoneEntryPoint(side, halfExtent, inset = 0.72) {
  if (!ZONE_SIDES.includes(side)) throw new RangeError("Unknown zone side: " + side);
  const distance = Math.max(0, Number(halfExtent) || 0) * Math.max(0, Math.min(0.95, Number(inset) || 0));
  return Object.freeze({
    x: side === "east" ? distance : side === "west" ? -distance : 0,
    y: side === "south" ? distance : side === "north" ? -distance : 0
  });
}
export function validateZoneGraph(zones) {
  const byId = new Map(zones.map(zone => [zone.id, zone]));
  const errors = [];
  for (const zone of zones) for (const exit of zone.exits) {
    const target = byId.get(exit.to);
    if (!target) errors.push(zone.id + " points to missing zone " + exit.to);
    else if (!ZONE_SIDES.includes(exit.side)) errors.push(zone.id + " has invalid exit side " + exit.side);
    else if (!target.exits.some(back => back.to === zone.id && back.side === OPPOSITE[exit.side])) errors.push(zone.id + " exit " + exit.side + " to " + exit.to + " has no reciprocal gate");
  }
  return errors;
}
