import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CENTIPEDE_SPRITES, MORPHOLOGY_BRANCHES, centipedeProgression,
  createCentipedeMorphology, inheritCentipedeMorphology,
  centipedeSpriteIndex, applyCentipedeAscension, classifyCentipedeStage,
  centipedeLengthScale, centipedeMaxHealth, ensureSegmentHealth,
  sampleCentipedeTrail, updateCentipedeBodies, triggerCentipedeWave
} from '../organisms/centipedes.js';

const agent = (overrides = {}) => ({
  id: 1, x: 12, y: 24, age: 0, energy: 0.9,
  traits: { hue: 180, speed: 1, perception: 1, metabolism: 1, fertility: 1, segmentGrowth: 1 },
  ...overrides
});

test('the artwork tree exposes four stages with 1, 36, 216 and 1296 sprites', () => {
  assert.equal(MORPHOLOGY_BRANCHES.length, 6);
  assert.equal(CENTIPEDE_SPRITES.length, 1549);
  assert.equal(CENTIPEDE_SPRITES.filter(sprite => sprite.stage === 0).length, 1);
  assert.equal(CENTIPEDE_SPRITES.filter(sprite => sprite.stage === 1).length, 36);
  assert.equal(CENTIPEDE_SPRITES.filter(sprite => sprite.stage === 2).length, 216);
  assert.equal(CENTIPEDE_SPRITES.filter(sprite => sprite.stage === 3).length, 1296);
  assert.ok(CENTIPEDE_SPRITES.every(sprite => sprite.src.startsWith('./art/segments/')));
});

test('each inherited morphology resolves to a four-stage art path', () => {
  const morphology = { branch: 2, form: 4, variant: 1, apex: 5 };
  const path = centipedeProgression(morphology);
  assert.equal(path.length, 4);
  assert.equal(path[0], 0);
  assert.equal(CENTIPEDE_SPRITES[path[1]].stage, 1);
  assert.equal(CENTIPEDE_SPRITES[path[1]].branch, 2);
  assert.equal(CENTIPEDE_SPRITES[path[1]].form, 4);
  assert.equal(CENTIPEDE_SPRITES[path[2]].stage, 2);
  assert.equal(CENTIPEDE_SPRITES[path[2]].branch, 2);
  assert.equal(CENTIPEDE_SPRITES[path[2]].form, 4);
  assert.equal(CENTIPEDE_SPRITES[path[2]].variant, 1);
  assert.equal(CENTIPEDE_SPRITES[path[3]].stage, 3);
  assert.equal(CENTIPEDE_SPRITES[path[3]].branch, 2);
  assert.equal(CENTIPEDE_SPRITES[path[3]].form, 4);
  assert.equal(CENTIPEDE_SPRITES[path[3]].variant, 1);
  assert.equal(CENTIPEDE_SPRITES[path[3]].apex, 5);
  assert.deepEqual([
    centipedeSpriteIndex(morphology, 0),
    centipedeSpriteIndex(morphology, 1200),
    centipedeSpriteIndex(morphology, 5000),
    centipedeSpriteIndex(morphology, 12000)
  ], path);
});

test('initial morphology is trait-weighted and uses the seeded random source', () => {
  const random = () => 0.5;
  const morphology = createCentipedeMorphology({ speed: 1.2, perception: 1.4, metabolism: 0.8, hue: 155 }, random);
  assert.ok(morphology.branch >= 0 && morphology.branch < 6);
  assert.equal(morphology.form, 3);
  assert.equal(morphology.variant, 3);
  assert.equal(morphology.apex, 3);
});

test('offspring morphology recombines parental branch forms with bounded mutation', () => {
  const child = inheritCentipedeMorphology(
    { branch: 1, form: 2, variant: 4, apex: 3 },
    { branch: 4, form: 5, variant: 1, apex: 2 },
    () => 0.4
  );
  assert.ok(child.branch >= 0 && child.branch < 6);
  assert.ok(child.form >= 0 && child.form < 6);
  assert.ok(child.variant >= 0 && child.variant < 6);
  assert.ok(child.apex >= 0 && child.apex < 6);
});

test('newborn centipedes start as single-segment infants and ascend across life stages', () => {
  const a = agent({ age: 50, segments: 1, traits: { hue: 180, speed: 1, attack: 1, damage: 1, defense: 1, perception: 1, metabolism: 1 } });
  const w = { tick: 10 };
  applyCentipedeAscension(a, w);
  assert.equal(classifyCentipedeStage(a), 'infant');
  assert.equal(a.lifeStage, 'infant');
  assert.ok(centipedeLengthScale(a) < 1);

  a.age = 400; a.segments = 5;
  applyCentipedeAscension(a, w);
  assert.equal(a.lifeStage, 'juvenile');
  assert.ok(centipedeLengthScale(a) > 0.7);

  a.age = 1500; a.segments = 16;
  applyCentipedeAscension(a, w);
  assert.equal(a.lifeStage, 'mature');
  assert.equal(a.ascensionTier, 1);

  a.age = 5500; a.segments = 36;
  applyCentipedeAscension(a, w);
  assert.equal(a.lifeStage, 'elder');
  assert.equal(a.ascensionTier, 2);
});

test('segment health arrays and max health scale with body size and vitality', () => {
  const small = agent({ id: 2, segments: 4, ascensionTier: 0, traits: { defense: 1, size: 1, metabolism: 1 } });
  const large = agent({ id: 3, segments: 32, ascensionTier: 2, traits: { defense: 1.5, size: 1.3, metabolism: 1 } });
  const segH = ensureSegmentHealth(small);
  assert.equal(segH.length, 4);
  assert.ok(segH.every(v => v === 1));
  assert.ok(centipedeMaxHealth(large) > centipedeMaxHealth(small) * 2);
});

test('body segments sample the actual movement trail behind the head', () => {
  const point = sampleCentipedeTrail([{ x: 20, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 0 }], 15);
  assert.deepEqual(point, { x: 5, y: 0, angle: Math.PI });
});


test('body segments follow at a fixed world-distance spacing independent of speed', () => {
  const a = agent({ x: 30, y: 20, vx: 4, vy: 0, radius: 2, segments: 4, massScale: 1, phenotype: { radius: 2 }, segmentTrail: Array.from({ length: 30 }, (_, i) => ({ x: 30 - i * 2, y: 20 })) });
  updateCentipedeBodies([a]);
  assert.equal(a.bodySegments.length, 4);
  for (let i = 1; i < a.bodySegments.length; i++) {
    const previous = a.bodySegments[i - 1], point = a.bodySegments[i];
    const distance = Math.hypot(point.x - previous.x, point.y - previous.y);
    assert.ok(distance >= 2 * .56 - .01 && distance <= 2 * .56 + .01);
  }
});

test('overlapping body segments are separated by segment collision resolution', () => {
  const make = (id, y) => agent({ id, x: 30, y, vx: 0, vy: 0, radius: 2, segments: 2, massScale: 1, phenotype: { radius: 2 }, segmentTrail: [{ x: 30, y }, { x: 25, y }] });
  const a = make(1, 20), b = make(2, 21);
  updateCentipedeBodies([a, b]);
  const distance = Math.hypot(a.bodySegments[1].x - b.bodySegments[1].x, a.bodySegments[1].y - b.bodySegments[1].y);
  assert.ok(distance >= 1.4);
});


test('segment impacts transfer mass-aware momentum and produce rotational response', () => {
  const make = (id, y, vx) => agent({ id, x: 30, y, vx, vy: 0, radius: 3, mass: id === 1 ? 2 : 1, segments: 3, massScale: 1, phenotype: { radius: 3 }, segmentTrail: [{ x: 30, y }, { x: 25, y }, { x: 20, y }] });
  const a = make(1, 20, 2), b = make(2, 21, -2);
  updateCentipedeBodies([a, b]);
  assert.notEqual(a.vx, 2);
  assert.notEqual(b.vx, -2);
  assert.ok(Math.abs(a.vx - 2) < Math.abs(b.vx + 2), 'the heavier organism receives the smaller velocity change');
  assert.ok(Number.isFinite(a.spin) && Number.isFinite(b.spin));
});

test('small weak attackers cause virtually no displacement or wave on much larger defenders', () => {
  const giant = agent({
    id: 1, x: 100, y: 100, vx: 0, vy: 0, radius: 8, mass: 25, massScale: 2, ascensionTier: 3, segments: 12,
    phenotype: { radius: 8 },
    traits: { hue: 180, speed: 1, attack: 1.8, defense: 2.2, damage: 1.5 },
    segmentTrail: Array.from({ length: 40 }, (_, i) => ({ x: 100 - i * 4, y: 100 }))
  });
  const tiny = agent({
    id: 2, x: 90, y: 102, vx: 0, vy: -3, radius: 2, mass: 0.4, massScale: 0.7, ascensionTier: 0, segments: 4,
    phenotype: { radius: 2 },
    traits: { hue: 180, speed: 1, attack: 0.35, defense: 0.3, damage: 0.25 },
    segmentTrail: Array.from({ length: 16 }, (_, i) => ({ x: 90 - i * 2, y: 102 }))
  });
  updateCentipedeBodies([giant, tiny]);
  assert.ok(Math.hypot(giant.vx, giant.vy) < 0.01, 'giant defender velocity barely changes');
  assert.ok(Math.abs(giant.spin || 0) < 0.01, 'giant defender spin barely changes');
  assert.ok(!giant.bodyWaves?.length, 'tiny collision does not inject large wave into giant');
  assert.ok(Math.hypot(tiny.vx, tiny.vy) > 0.5 || (tiny.bodyWaves?.length || 0) > 0, 'tiny attacker rebounds and ripples');
});

test('segment impact waves ripple outward toward both head and tail and displace attached segments', () => {
  const chain = agent({
    id: 9, x: 200, y: 100, vx: 1, vy: 0, radius: 4, mass: 3, segments: 16, massScale: 1,
    phenotype: { radius: 4 },
    segmentTrail: Array.from({ length: 60 }, (_, i) => ({ x: 200 - i * 2.24, y: 100 }))
  });
  triggerCentipedeWave(chain, 8, 0, 1, 3.0, { speed: 1.5, force: true });
  updateCentipedeBodies([chain]);
  // Attached neighbors around hit index 8 should be visibly displaced in +y
  assert.ok(chain.bodySegments[7].y > 100.3, 'neighbor toward head is displaced');
  assert.ok(chain.bodySegments[8].y > 100.5, 'hit segment is displaced');
  assert.ok(chain.bodySegments[9].y > 100.3, 'neighbor toward tail is displaced');

  // Advance several ticks so waves travel outward toward both ends (head side & tail side)
  for (let t = 0; t < 4; t++) updateCentipedeBodies([chain]);
  const headSideDeflection = Math.max(Math.abs(chain.bodySegments[2].y - 100), Math.abs(chain.bodySegments[3].y - 100));
  const tailSideDeflection = Math.max(Math.abs(chain.bodySegments[13].y - 100), Math.abs(chain.bodySegments[14].y - 100));
  assert.ok(headSideDeflection > 0.15, 'wave ripples toward the head end');
  assert.ok(tailSideDeflection > 0.15, 'wave ripples toward the tail end');
});

test('waves physically propel a stationary centipede instead of oscillating in place', () => {
  const still = agent({
    id: 15, x: 180, y: 120, vx: 0, vy: 0, radius: 4, mass: 3, segments: 12, massScale: 1,
    phenotype: { radius: 4 },
    segmentTrail: Array.from({ length: 48 }, (_, i) => ({ x: 180 - i * 2.24, y: 120 }))
  });
  const startX = still.x, startY = still.y;
  triggerCentipedeWave(still, 5, 0, 1, 3.2, { speed: 1.5, force: true });
  for (let t = 0; t < 12; t++) updateCentipedeBodies([still]);
  assert.ok(still.y - startY > 2.5, 'stationary centipede head translates in wave direction');
  assert.ok(still.bodySegments[still.bodySegments.length - 1].y - startY > 1.5, 'tail follows wave translation rather than staying pinned');
  assert.ok(Math.hypot(still.x - startX, still.y - startY) > 2.5, 'overall body position moves substantially');
});

