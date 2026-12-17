/**
 * Portable combat-engine boundary.
 *
 * This file intentionally contains no renderer, DOM, Three.js, or Boids imports.
 * The fight demo is still the authoritative implementation; this contract is
 * the seam for extracting it without coupling combat to either simulation.
 */
export const COMBAT_PORT_API = "centi-combat/1";

const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, min, max) => Math.max(min, Math.min(max, finite(value, min)));

export function toCombatantState(source, id = source?.id) {
  if (!source || id == null) throw new TypeError("A source organism and stable id are required");
  const segments = Array.isArray(source.segments) ? source.segments : [];
  return {
    id: String(id),
    alive: source.dead !== true && source.alive !== false,
    position: { x: finite(source.x), y: finite(source.y), z: finite(source.z) },
    velocity: { x: finite(source.vx), y: finite(source.vy), z: finite(source.vz) },
    heading: finite(source.heading),
    body: segments.map((segment, index) => ({
      index,
      x: finite(segment.x),
      y: finite(segment.y),
      z: finite(segment.z),
      radius: Math.max(0.01, finite(segment.r, 1)),
      angle: finite(segment.angle),
      pitch: finite(segment.pitch),
      gaitPhase: finite(segment.legPhase)
    })),
    morphology: {
      segmentCount: segments.length,
      bodyRadius: Math.max(0.01, finite(source.bodyRadius, segments[0]?.r ?? 1)),
      traits: source.traits && typeof source.traits === "object" ? { ...source.traits } : {}
    },
    combat: {
      health: finite(source.health, 1),
      maxHealth: Math.max(0.01, finite(source.maxHealth, 1)),
      armour: Math.max(0, finite(source.armour)),
      stamina: finite(source.stamina, 1),
      dead: source.dead === true
    },
    state: {
      attack: source.attackAnim?.type ?? null,
      attackActive: source.attackAnim?.active === true,
      grappled: Boolean(source.grappledBy || source.grappling),
      airborne: source.pounceState?.phase === "airborne",
      rearing: finite(source.rearingLift) > 0
    }
  };
}

/**
 * Build an immutable-by-convention frame for a combat solver.
 * Terrain and contacts are host-owned records; the combat engine must not
 * mutate the simulation's authoritative organism objects through this view.
 */
export function createCombatFrame({ tick = 0, dt = 1, organisms = [], terrain = null, contacts = [] } = {}) {
  return {
    api: COMBAT_PORT_API,
    tick: Math.max(0, Math.floor(finite(tick))),
    dt: clamp(dt, 0, 4),
    organisms: organisms.map((organism, index) =>
      toCombatantState(organism, organism?.id ?? index)
    ),
    terrain,
    contacts: contacts.map(contact => ({ ...contact }))
  };
}

/**
 * Explicit command envelope returned by a future combat step. Commands are
 * data only; the host simulation validates and applies them to its own state.
 */
export function createCombatCommand(type, actorId, targetId = null, data = {}) {
  if (typeof type !== "string" || !type) throw new TypeError("Command type is required");
  if (actorId == null) throw new TypeError("Command actorId is required");
  return {
    api: COMBAT_PORT_API,
    type,
    actorId: String(actorId),
    targetId: targetId == null ? null : String(targetId),
    data: data && typeof data === "object" ? { ...data } : {}
  };
}
