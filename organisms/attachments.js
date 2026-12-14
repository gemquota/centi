// Shared attachment primitives for distinct biological relationships.
// Parasitism, interlocking and anatomical fusion share identity/anchor bookkeeping,
// but their behaviour remains in separate systems.
export const ATTACHMENT_KINDS = Object.freeze(["parasitism", "interlocking", "fusion", "modular"]);

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const living = organism => Boolean(organism && !organism.dead);
const organismMass = organism => Math.max(0.001, Number(organism?.mass ?? organism?.baseMass ?? 1));
const organismRadius = organism => Math.max(1, Number(organism?.radius ?? organism?.phenotype?.radius ?? 2));

export function canAttachOrganisms(host, guest, { kind = "parasitism", existing = [], maxGuests = 12, maxGuestHostRatio = 0.35 } = {}) {
  if (!ATTACHMENT_KINDS.includes(kind)) return { ok: false, reason: "unsupported-kind" };
  if (!living(host) || !living(guest)) return { ok: false, reason: "organism-not-living" };
  if (host.id === guest.id) return { ok: false, reason: "self-attachment" };
  if (existing.some(item => item.hostId === host.id && item.guestId === guest.id)) return { ok: false, reason: "already-attached" };
  if (existing.some(item => item.guestId === guest.id)) return { ok: false, reason: "guest-already-attached" };
  const hostCount = existing.filter(item => item.hostId === host.id).length;
  if (hostCount >= maxGuests) return { ok: false, reason: "host-capacity-reached" };
  if (kind === "parasitism" && organismMass(guest) / organismMass(host) > clamp(maxGuestHostRatio, 0.01, 1)) {
    return { ok: false, reason: "guest-too-large" };
  }
  return { ok: true, reason: null };
}

// The preferred mane zone is immediately behind the head, offset dorsolaterally.
// Slots spread parasites along the first few body widths without changing host motion.
export function cephalicManeAnchor(host, slot = 0) {
  const heading = Math.atan2(Number(host?.vy) || 0, Number(host?.vx) || 1);
  const radius = organismRadius(host);
  const index = Math.max(0, Math.floor(Number(slot) || 0));
  const row = Math.floor(index / 2);
  const side = index % 2 === 0 ? -1 : 1;
  const behind = radius * (1.35 + row * 1.05);
  const lateral = side * radius * (0.62 + row * 0.12);
  const forwardX = Math.cos(heading), forwardY = Math.sin(heading);
  const sideX = -forwardY, sideY = forwardX;
  return {
    x: Number(host?.x || 0) - forwardX * behind + sideX * lateral,
    y: Number(host?.y || 0) - forwardY * behind + sideY * lateral,
    angle: heading,
    zone: "cephalic-dorsolateral"
  };
}

export function attachOrganisms(world, host, guest, {
  kind = "parasitism",
  zone = kind === "parasitism" ? "cephalic-dorsolateral" : "body",
  slot = null,
  maxGuests = kind === "parasitism" ? 12 : 2,
  maxGuestHostRatio = 0.35
} = {}) {
  world.attachments ??= [];
  world.attachmentEvents ??= [];
  world.nextAttachmentId ??= 1;
  const validation = canAttachOrganisms(host, guest, { kind, existing: world.attachments, maxGuests, maxGuestHostRatio });
  if (!validation.ok) return validation;

  const hostCount = world.attachments.filter(item => item.hostId === host.id).length;
  const anchorSlot = slot == null ? hostCount : Math.max(0, Math.floor(slot));
  const anchor = zone === "cephalic-dorsolateral"
    ? cephalicManeAnchor(host, anchorSlot)
    : { x: host.x, y: host.y, angle: Math.atan2(host.vy || 0, host.vx || 1), zone };

  const relationship = {
    id: world.nextAttachmentId++,
    kind, hostId: host.id, guestId: guest.id, zone, slot: anchorSlot,
    state: "attached", createdAt: Number(world.tick) || 0, age: 0, anchor
  };
  world.attachments.push(relationship);
  world.attachmentEvents.push({
    type: "attached", relationshipId: relationship.id, kind,
    hostId: host.id, guestId: guest.id, tick: relationship.createdAt
  });
  if (world.attachmentEvents.length > 500) world.attachmentEvents.splice(0, world.attachmentEvents.length - 500);
  return { ok: true, relationship };
}

export function detachOrganism(world, relationshipId, reason = "detached") {
  const attachments = world.attachments || [];
  const index = attachments.findIndex(item => item.id === relationshipId);
  if (index < 0) return false;
  const [relationship] = attachments.splice(index, 1);
  world.attachmentEvents ??= [];
  world.attachmentEvents.push({
    type: "detached", relationshipId: relationship.id, kind: relationship.kind,
    hostId: relationship.hostId, guestId: relationship.guestId, reason,
    tick: Number(world.tick) || 0
  });
  if (world.attachmentEvents.length > 500) world.attachmentEvents.splice(0, world.attachmentEvents.length - 500);
  return true;
}

// Maintains relationship validity and world-space anchors. It deliberately does not
// move organisms or apply feeding/energy effects; those belong to the specific systems.
export function updateAttachmentRelationships(world, dt = 1) {
  const byId = new Map((world.agents || []).map(agent => [agent.id, agent]));
  let updated = 0, detached = 0;
  for (const relationship of [...(world.attachments || [])]) {
    const host = byId.get(relationship.hostId), guest = byId.get(relationship.guestId);
    if (!living(host) || !living(guest)) {
      detachOrganism(world, relationship.id, !host || !guest ? "organism-missing" : "organism-dead");
      detached++;
      continue;
    }
    relationship.age += Math.max(0, Number(dt) || 0);
    if (relationship.zone === "cephalic-dorsolateral") {
      relationship.anchor = cephalicManeAnchor(host, relationship.slot);
    } else {
      relationship.anchor = {
        x: Number(host.x) || 0, y: Number(host.y) || 0,
        angle: Math.atan2(host.vy || 0, host.vx || 1), zone: relationship.zone
      };
    }
    updated++;
  }
  return { active: world.attachments?.length || 0, updated, detached };
}

export function attachmentSummary(world) {
  const relationships = world.attachments || [];
  const byKind = Object.fromEntries(ATTACHMENT_KINDS.map(kind => [kind, relationships.filter(item => item.kind === kind).length]));
  return { active: relationships.length, byKind };
}
