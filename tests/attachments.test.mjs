import test from "node:test";
import assert from "node:assert/strict";
import {
  ATTACHMENT_KINDS, canAttachOrganisms, cephalicManeAnchor,
  attachOrganisms, detachOrganism, updateAttachmentRelationships, attachmentSummary
} from "../organisms/attachments.js";

const organism = (id, overrides = {}) => ({ id, x: 100, y: 80, vx: 1, vy: 0, mass: 1, radius: 4, dead: false, ...overrides });
const world = (...agents) => ({ agents, tick: 12 });

test("attachment kinds keep parasitism, interlocking, fusion and modularity distinct", () => {
  assert.deepEqual(ATTACHMENT_KINDS, ["parasitism", "interlocking", "fusion", "modular"]);
});

test("parasitic attachment requires a living smaller guest and distinct host", () => {
  const host = organism(1, { mass: 10 }), guest = organism(2, { mass: 2 });
  assert.equal(canAttachOrganisms(host, guest).ok, true);
  assert.equal(canAttachOrganisms(host, organism(1)).reason, "self-attachment");
  assert.equal(canAttachOrganisms(host, organism(3, { mass: 5 })).reason, "guest-too-large");
  assert.equal(canAttachOrganisms(host, organism(4, { dead: true })).reason, "organism-not-living");
});

test("cephalic mane slots occupy a stable region immediately behind the head", () => {
  const host = organism(1);
  const left = cephalicManeAnchor(host, 0), right = cephalicManeAnchor(host, 1);
  assert.ok(left.x < host.x);
  assert.ok(right.x < host.x);
  assert.notEqual(left.y, right.y);
  assert.equal(left.zone, "cephalic-dorsolateral");
});

test("multiple parasites can attach to one host but a guest cannot attach twice", () => {
  const host = organism(1, { mass: 20 });
  const a = organism(2, { mass: 1 }), b = organism(3, { mass: 1 });
  const w = world(host, a, b);
  const first = attachOrganisms(w, host, a), second = attachOrganisms(w, host, b);
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(attachOrganisms(w, host, a).reason, "already-attached");
  assert.equal(attachOrganisms(w, organism(4, { mass: 20 }), a).reason, "guest-already-attached");
  assert.equal(w.attachments.length, 2);
  assert.equal(first.relationship.kind, "parasitism");
  assert.equal(first.relationship.zone, "cephalic-dorsolateral");
});

test("attachment capacity is bounded per host", () => {
  const host = organism(1, { mass: 100 });
  const guests = Array.from({ length: 3 }, (_, i) => organism(i + 2, { mass: 1 }));
  const w = world(host, ...guests);
  assert.equal(attachOrganisms(w, host, guests[0], { maxGuests: 2 }).ok, true);
  assert.equal(attachOrganisms(w, host, guests[1], { maxGuests: 2 }).ok, true);
  assert.equal(attachOrganisms(w, host, guests[2], { maxGuests: 2 }).reason, "host-capacity-reached");
});

test("relationship updates track host movement and detach dead or missing members", () => {
  const host = organism(1, { mass: 20 }), guest = organism(2, { mass: 1 });
  const w = world(host, guest), result = attachOrganisms(w, host, guest);
  host.x = 140;
  const updated = updateAttachmentRelationships(w, 3);
  assert.equal(updated.updated, 1);
  assert.equal(result.relationship.age, 3);
  assert.ok(result.relationship.anchor.x > 100);
  guest.dead = true;
  const removed = updateAttachmentRelationships(w, 1);
  assert.equal(removed.detached, 1);
  assert.equal(w.attachments.length, 0);
  assert.equal(w.attachmentEvents.at(-1).reason, "organism-dead");
});

test("detach records an event and summaries remain separated by relationship kind", () => {
  const host = organism(1, { mass: 20 }), guest = organism(2, { mass: 1 });
  const w = world(host, guest), { relationship } = attachOrganisms(w, host, guest);
  assert.deepEqual(attachmentSummary(w), { active: 1, byKind: { parasitism: 1, interlocking: 0, fusion: 0, modular: 0 } });
  assert.equal(detachOrganism(w, relationship.id, "host-grooming"), true);
  assert.equal(detachOrganism(w, relationship.id), false);
  assert.equal(w.attachmentEvents.at(-1).reason, "host-grooming");
});
