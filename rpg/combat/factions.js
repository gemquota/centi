/**
 * Shared RPG faction policy.
 *
 * Crownfall is protected royal territory: only Grasshopper Dominion troops
 * are hostile there. Elsewhere, explicitly matching factions are allied;
 * different or unassigned factions may fight.
 */
export function canRpgEngage(a, b, zoneId) {
  if (!a || !b || a === b || a.dead || b.dead || a.rpgProtected || b.rpgProtected) return false;
  if (zoneId === "crownfall" || zoneId === "palaceward") {
    const hostileFaction = zoneId === "crownfall" ? "grasshopper-dominion" : "arthropod-wild";
    const aInvader = a.rpgFaction === hostileFaction;
    const bInvader = b.rpgFaction === hostileFaction;
    return aInvader !== bInvader;
  }
  if (a.rpgFaction && b.rpgFaction && a.rpgFaction === b.rpgFaction) return false;
  return true;
}
