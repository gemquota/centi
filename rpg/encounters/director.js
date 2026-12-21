/**
 * Regional encounter director.
 * Stable encounter identities make individual enemy defeats persist across visits.
 */
const hash = value => {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return h >>> 0;
};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export const RPG_ENCOUNTER_SIZE = 4;

export function createRpgEncounter(zone, origin, options = {}) {
  if (!zone?.id || !Array.isArray(zone.foes) || !zone.foes.length) throw new TypeError("Encounter requires a registered zone");
  if (!Number.isFinite(origin?.x) || !Number.isFinite(origin?.y)) throw new TypeError("Encounter origin must have finite coordinates");
  const encounterId = options.encounterId || `${zone.id}:frontier`;
  const seed = hash(encounterId);
  const levelScale = 1 + (zone.level - 1) * 0.075;
  const count = clamp(Math.floor(options.count || RPG_ENCOUNTER_SIZE), 1, 8);
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 + (seed % 6283) / 1000;
    const radius = 245 + index * 34;
    const x = origin.x + Math.cos(angle) * radius;
    const y = origin.y + Math.sin(angle) * radius;
    const patrolRadius = 72 + (index % 2) * 24;
    const phase = ((seed >>> (index % 16)) % 628) / 100;
    const patrolPoints = [0, 1, 2].map(step => ({
      x: x + Math.cos(phase + step * Math.PI * 2 / 3) * patrolRadius,
      y: y + Math.sin(phase + step * Math.PI * 2 / 3) * patrolRadius
    }));
    return {
      id: `${encounterId}:${index}`,
      encounterId,
      name: zone.foes[index % zone.foes.length],
      x,
      y,
      segments: 12 + index,
      traits: {
        hue: (zone.hue + index * 29) % 360,
        size: (0.86 + index * 0.09) * levelScale,
        attack: (1 + index * 0.08) * levelScale,
        defense: (0.9 + index * 0.1) * levelScale,
        speed: 1 + index * 0.06,
        carnivory: 0.8
      },
      brain: {
        zoneId: zone.id,
        homeX: x,
        homeY: y,
        patrolPoints,
        patrolIndex: 0,
        mode: "patrol",
        aggroRadius: 390,
        leashRadius: 720
      }
    };
  });
}

/**
 * Returns a steering target and mutates only the small per-enemy brain state.
 * Damage provokes an enemy even when the player attacked from outside detection range.
 */
export function tickRpgEncounter(brain, x, y, player, provoked = false) {
  if (!brain) return null;
  const playerDistance = player && Number.isFinite(player.x) && Number.isFinite(player.y)
    ? Math.hypot(player.x - x, player.y - y)
    : Infinity;

  if (provoked || playerDistance <= brain.aggroRadius) brain.mode = "pursue";
  if (brain.mode === "pursue" && playerDistance > brain.leashRadius) brain.mode = "return";

  if (brain.mode === "pursue" && player) {
    return { mode: "pursue", x: player.x, y: player.y, distance: playerDistance };
  }

  if (brain.mode === "return") {
    const distance = Math.hypot(brain.homeX - x, brain.homeY - y);
    if (distance <= 34) {
      brain.mode = "patrol";
      brain.patrolIndex = 0;
    } else {
      return { mode: "return", x: brain.homeX, y: brain.homeY, distance };
    }
  }

  const points = brain.patrolPoints || [];
  if (!points.length) return { mode: "idle", x, y, distance: 0 };
  let target = points[brain.patrolIndex % points.length];
  let distance = Math.hypot(target.x - x, target.y - y);
  if (distance <= 28) {
    brain.patrolIndex = (brain.patrolIndex + 1) % points.length;
    target = points[brain.patrolIndex];
    distance = Math.hypot(target.x - x, target.y - y);
  }
  return { mode: "patrol", x: target.x, y: target.y, distance };
}

export function isRpgEncounterComplete(encounterIds, defeatedIds) {
  return Array.isArray(encounterIds) && encounterIds.length > 0 &&
    encounterIds.every(id => defeatedIds.includes(id));
}
