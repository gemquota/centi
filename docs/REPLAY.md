# Deterministic replay + balance telemetry

## What a replay is

A replay JSON is `{ version, seed, arena, viewport, steps, frames, outcome, telemetry }`:

- **seed** — seeds `Math.random` (mulberry32, `replay.js`) for the whole fight.
- **frames** — one recorded input frame per physics step (mouse/touch/keys/buttons, only the fields physics reads).
- **viewport** — pinned because arena geometry derives from window size; a replay must not depend on the playback device.
- **outcome** — end-state snapshot (per-fighter segments/dead/position/hp, kills, segments severed) used for divergence checking.

Playback (`CentiHarness.runReplay(replay)` in `fight.html`) installs the seeded RNG, freezes `performance.now()`/`Date.now()` to a virtual clock that advances exactly one step (16.666…ms) per physics step, resets the arena, then steps `updatePhysics(1)` at fixed dt applying each frame.

## Divergence is reported, never hidden

`runReplay` compares the reproduced outcome against the recorded one and returns `comparison: { exact, diverged, diffs }` with every differing field named (e.g. `Crimson Scythe.segments: recorded 18 vs replay 16`). A diverged replay is a finding — a fix changed the fight, or a nondeterminism source remains — not something to paper over. Known remaining nondeterminism risks: render-loop-only randomness is excluded by construction (playback steps physics only), but any future physics code reading real time, `crypto`, or iteration order over unordered structures will surface here as divergence.

## Recording

The **● REC replay** button (bottom-right in `fight.html`) starts a recording: arena resets under a fresh seed and physics switches to fixed-step (one input frame per step, catch-up capped at 4 steps). **■ STOP + save** downloads the replay JSON. Normal play is unchanged — variable dt, real clock, unseeded RNG.

## Balance telemetry

Segment loss/regrowth/death events are attributed at the call site and aggregated by source — never a raw log dump:

- hazard severing: the zone label (`VOID WELL`, `DEAD ZONE NW`, …)
- combat severing: `combat:<attacker>`
- autotomy: `autotomy`
- regrowth: `regrowth:meat`
- hazard death: the zone label

The **Balance export** button downloads a markdown summary (totals, by-source table, by-fighter table with net). `CentiHarness.balanceSummary()` returns the same data as an object; every replay JSON embeds its telemetry summary.

## Verifying a fix

1. Record a fight that exercises the bug (or reuse a saved replay).
2. After the fix, `CentiHarness.runReplay(replay)` in the console.
3. `comparison.exact === true` → fight unchanged. `diverged` → read `diffs` plus the telemetry delta to see exactly what the fix changed, in segment counts by source.

Pure logic (RNG, telemetry aggregation, divergence comparison, export formatting) is unit-tested in `tests/replay.test.mjs` (`npm test`).
