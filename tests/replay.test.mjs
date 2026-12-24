import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// replay.js is a classic browser script; load it the way the browser does.
const sandbox = { console, performance, Date, Math };
sandbox.globalThis = sandbox;
vm.runInNewContext(readFileSync(new URL("../replay.js", import.meta.url), "utf8"), sandbox);
const R = sandbox.CentiReplay;

test("mulberry32 is deterministic per seed and differs across seeds", () => {
  const a = R.mulberry32(42), b = R.mulberry32(42), c = R.mulberry32(43);
  const seqA = Array.from({ length: 100 }, () => a());
  const seqB = Array.from({ length: 100 }, () => b());
  const seqC = Array.from({ length: 100 }, () => c());
  assert.equal(JSON.stringify(seqA), JSON.stringify(seqB));
  assert.notEqual(JSON.stringify(seqA), JSON.stringify(seqC));
  assert.ok(seqA.every((v) => v >= 0 && v < 1));
});

test("installDeterminism seeds Math.random and virtualises the clock, restore undoes both", () => {
  const det = R.installDeterminism(7);
  const first = [Math.random(), Math.random()];
  const t0 = performance.now();
  det.advance(60);
  const t1 = performance.now();
  det.restore();
  const det2 = R.installDeterminism(7);
  assert.equal(JSON.stringify([Math.random(), Math.random()]), JSON.stringify(first));
  det2.restore();
  assert.equal(t0, 0);
  assert.ok(Math.abs(t1 - 1000) < 0.01);
});

test("telemetry aggregates loss/regrowth by source incl. VOID WELL", () => {
  const t = R.createTelemetry();
  t.record({ step: 10, kind: "loss", fighter: "Crimson Scythe", source: "VOID WELL", segments: 2 });
  t.record({ step: 40, kind: "loss", fighter: "Crimson Scythe", source: "VOID WELL", segments: 1 });
  t.record({ step: 55, kind: "loss", fighter: "Jade Crusher", source: "combat:Crimson Scythe", segments: 5 });
  t.record({ step: 80, kind: "regrowth", fighter: "Crimson Scythe", source: "regrowth:meat", segments: 1 });
  t.record({ step: 90, kind: "death", fighter: "Cobalt Viper", source: "VOID WELL", segments: 12 });
  const s = t.summarize();
  assert.equal(s.bySource["VOID WELL"].loss, 3);
  assert.equal(s.bySource["VOID WELL"].deaths, 1);
  assert.equal(s.byFighter["Crimson Scythe"].net, -2);
  assert.equal(s.totals.loss, 8);
  assert.equal(s.totals.regrowth, 1);
  const md = R.formatBalanceExport(s, { seed: 7, steps: 600, arena: "deadsquare" });
  assert.match(md, /\| VOID WELL \| 3 \| 0 \| 1 \| 3 \|/);
  assert.match(md, /Segments lost: 8/);
});

test("compareOutcomes: identical is exact, any drift is named divergence", () => {
  const outcome = {
    fighters: [{ id: 1, name: "A", segments: 18, dead: false, x: 1.5, y: -2, hp: 300 }],
    kills: 0, segmentsSevered: 0
  };
  assert.equal(R.compareOutcomes(outcome, structuredClone(outcome)).exact, true);
  const drifted = structuredClone(outcome);
  drifted.fighters[0].segments = 16;
  const cmp = R.compareOutcomes(outcome, drifted);
  assert.equal(cmp.exact, false);
  assert.equal(cmp.diverged, true);
  assert.match(cmp.diffs[0], /A\.segments: recorded 18 vs replay 16/);
  assert.equal(R.compareOutcomes(null, outcome).diverged, true);
});

test("input snapshot/apply round-trips physics fields and keys", () => {
  const input = { x: 100.123456, y: 50, isDown: true, attack: true, keys: { KeyW: true, KeyA: false }, touchDir: 1.25 };
  const frame = R.snapshotInput(input);
  const target = { keys: {} };
  R.applyInput(target, frame);
  assert.equal(target.attack, true);
  assert.equal(target.touchDir, 1.25);
  assert.equal(target.keys.KeyW, true); assert.equal(Object.keys(target.keys).length, 1);
  assert.equal(JSON.parse(JSON.stringify(frame)).x, frame.x);
});
