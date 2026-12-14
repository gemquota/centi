// Explicit conflict intents let non-carnivores defend resources, mates or themselves.
// This module decides whether an intent is valid; physical impact remains shared with predation.
export const COMBAT_MOTIVES = Object.freeze(["predation", "resource", "mating", "defense"]);

export function requestCombatIntent(attacker, target, motive, tick = 0, duration = 90) {
  if (!attacker || !target || attacker === target || attacker.dead || target.dead) return false;
  if (!COMBAT_MOTIVES.includes(motive)) return false;
  attacker.combatIntent = {
    targetId: target.id,
    motive,
    createdAt: Math.max(0, Number(tick) || 0),
    expiresAt: Math.max(0, Number(tick) || 0) + Math.max(1, Number(duration) || 1)
  };
  return true;
}

export function getCombatIntent(attacker, target, tick = 0) {
  const intent = attacker?.combatIntent;
  if (!intent) return null;
  if (attacker.dead || (Number(tick) || 0) > intent.expiresAt) {
    attacker.combatIntent = null;
    return null;
  }
  if (target && intent.targetId !== target.id) return null;
  return intent;
}

export function clearCombatIntent(attacker, targetId = null) {
  if (!attacker?.combatIntent) return false;
  if (targetId != null && attacker.combatIntent.targetId !== targetId) return false;
  attacker.combatIntent = null;
  return true;
}

export function canEngageCombat(attacker, defender, intent, tick = 0) {
  if (!attacker || !defender || attacker.dead || defender.dead || !intent) return false;
  if (intent.targetId !== defender.id || !COMBAT_MOTIVES.includes(intent.motive)) return false;
  if ((Number(tick) || 0) > intent.expiresAt) return false;
  if ((attacker.attackCooldown || 0) > 0) return false;
  if (intent.motive === "predation" && (Number(attacker.traits?.carnivory) || 0) <= 0.18) return false;
  return true;
}
