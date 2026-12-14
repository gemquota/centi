// Per-organism energy economics. Costs are explicit and observable, not hidden in one metabolism scalar.
const enabledConnectionsCache = new WeakMap();
function countEnabledConnections(neural) {
  const connections = neural?.connections;
  if (!connections || !connections.length) return 0;
  if (Object.isFrozen(neural)) {
    const cached = enabledConnectionsCache.get(neural);
    if (cached !== undefined) return cached;
    let count = 0;
    for (let i = 0; i < connections.length; i++) {
      if (connections[i].enabled !== false) count++;
    }
    enabledConnectionsCache.set(neural, count);
    return count;
  }
  let count = 0;
  for (let i = 0; i < connections.length; i++) {
    if (connections[i].enabled !== false) count++;
  }
  return count;
}
export function calculateEnergyCost(agent, dt = 1, tick = 0) {
  const t = agent.traits || {}, p = agent.phenotype || {};
  const vx = agent.vx || 0, vy = agent.vy || 0;
  const speedSq = vx * vx + vy * vy;
  const mass = Math.max(.2, agent.mass || p.mass || 1);
  const tier = agent.ascensionTier || 0;
  const bioMass = mass > 3
    ? 3 * Math.pow(mass / 3, tier >= 2 ? 0.25 : tier === 1 ? 0.32 : 0.36)
    : mass;
  const hunger = agent.energy < .55 ? 1 + (.55 - agent.energy) * 3.2 : 1;
  const basal = .00009 * (t.metabolism ?? 1) * hunger * dt;
  const tissue = .00003 * bioMass * dt;
  const nodes = agent.neural?.nodes?.length || 0;
  const connections = countEnabledConnections(agent.neural);
  const brain = (nodes * .000001 + connections * .0000005) * dt;
  const vision = (agent.senses?.length || 0) * .00001 * (t.visionRange ?? 1) * dt;
  const movement = .000005 * speedSq * bioMass * hunger * dt;
  const aggression = .000003 * (t.aggression ?? 0) * dt;
  const attack = agent.lastAttackTick === tick ? .000012 * (t.attackCost ?? 1) : 0;
  const reproduction = .000008 * (t.sexDrive ?? 1) * dt;
  const maintenance = (.00003 * bioMass * hunger + .000004 * (t.toxinResistance ?? 0)) * dt;
  const efficiency = tier >= 3 ? .62 : tier === 2 ? .8 : 1;
  const total = (basal + tissue + brain + vision + movement + aggression + attack + reproduction + maintenance) * efficiency;
  return { total, basal: basal * efficiency, tissue: tissue * efficiency, brain: brain * efficiency, vision: vision * efficiency, movement: movement * efficiency, aggression: aggression * efficiency, attack: attack * efficiency, reproduction: reproduction * efficiency, maintenance: maintenance * efficiency };
}
export function energySummary(world) { return { ...(world.energySpent || {}), total: (world.energySpent || {}).total || 0 }; }
