// Centi deterministic replay + balance telemetry.
//
// A replay is { version, seed, arena, viewport, frames: [inputFrame...],
// outcome, telemetry }. Playback re-seeds Math.random, freezes the wall
// clock to a virtual step clock, and steps physics at fixed dt=1 while
// applying the recorded input frames. If the reproduced outcome differs
// from the recorded outcome the replay is DIVERGED — reported as such,
// never claimed exact.
//
// This file is environment-agnostic (browser + node) so the pure parts
// (RNG, telemetry aggregation, divergence comparison, export formatting)
// are unit-testable without a DOM.
(function (global) {
  "use strict";

  var REPLAY_VERSION = 1;
  var STEP_MS = 1000 / 60;

  // --- Seeded RNG (mulberry32) ---
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Install seeded Math.random + virtual clock. Returns restore().
  // The virtual clock only advances when advance() is called (once per
  // fixed step), so performance.now()/Date.now() reads inside physics
  // are a pure function of step count.
  function installDeterminism(seed) {
    var realRandom = Math.random;
    var realPerfNow = global.performance && global.performance.now;
    var realDateNow = Date.now;
    var virtualMs = 0;
    Math.random = mulberry32(seed);
    if (global.performance) {
      global.performance.now = function () { return virtualMs; };
    }
    Date.now = function () { return 1700000000000 + virtualMs; };
    return {
      advance: function (steps) { virtualMs += (steps == null ? 1 : steps) * STEP_MS; },
      nowMs: function () { return virtualMs; },
      restore: function () {
        Math.random = realRandom;
        if (global.performance && realPerfNow) global.performance.now = realPerfNow;
        Date.now = realDateNow;
      }
    };
  }

  // --- Input frames ---
  // Only the fields physics reads. Kept flat + JSON-safe.
  var INPUT_FIELDS = [
    "x", "y", "isDown", "attack", "constrict", "dash", "shield", "whip",
    "spit", "burrow", "stomp", "vault", "autotomy",
    "isTouchDriving", "touchDir", "touchSpeed"
  ];

  function snapshotInput(input) {
    var frame = {};
    for (var i = 0; i < INPUT_FIELDS.length; i++) {
      var k = INPUT_FIELDS[i];
      var v = input[k];
      frame[k] = typeof v === "number" ? Math.round(v * 10000) / 10000 : !!v;
    }
    frame.keys = {};
    if (input.keys) {
      for (var code in input.keys) if (input.keys[code]) frame.keys[code] = true;
    }
    return frame;
  }

  function applyInput(input, frame) {
    if (!frame) return;
    for (var i = 0; i < INPUT_FIELDS.length; i++) {
      var k = INPUT_FIELDS[i];
      if (k in frame) input[k] = frame[k];
    }
    input.keys = {};
    if (frame.keys) for (var code in frame.keys) input.keys[code] = true;
    input.hasMovedMouse = true;
  }

  // --- Balance telemetry ---
  // Events: { step, kind: "loss"|"regrowth"|"death", fighter, source, segments }
  // Sources are attributed at the call site (e.g. "VOID WELL", "combat",
  // "autotomy", "regrowth:meat"). Aggregation is by source + fighter,
  // never a raw event dump.
  function createTelemetry() {
    var events = [];
    return {
      record: function (ev) { events.push(ev); },
      events: function () { return events.slice(); },
      reset: function () { events.length = 0; },
      summarize: function () { return summarizeTelemetry(events); }
    };
  }

  function summarizeTelemetry(events) {
    var bySource = {}, byFighter = {}, totals = { loss: 0, regrowth: 0, deaths: 0, lossEvents: 0, regrowthEvents: 0 };
    events.forEach(function (ev) {
      var src = ev.source || "unknown";
      bySource[src] = bySource[src] || { loss: 0, regrowth: 0, deaths: 0, events: 0 };
      byFighter[ev.fighter] = byFighter[ev.fighter] || { loss: 0, regrowth: 0, deaths: 0, net: 0 };
      bySource[src].events++;
      if (ev.kind === "loss") {
        bySource[src].loss += ev.segments; byFighter[ev.fighter].loss += ev.segments;
        totals.loss += ev.segments; totals.lossEvents++;
      } else if (ev.kind === "regrowth") {
        bySource[src].regrowth += ev.segments; byFighter[ev.fighter].regrowth += ev.segments;
        totals.regrowth += ev.segments; totals.regrowthEvents++;
      } else if (ev.kind === "death") {
        bySource[src].deaths++; byFighter[ev.fighter].deaths++; totals.deaths++;
      }
    });
    Object.keys(byFighter).forEach(function (f) {
      byFighter[f].net = byFighter[f].regrowth - byFighter[f].loss;
    });
    return { totals: totals, bySource: bySource, byFighter: byFighter, eventCount: events.length };
  }

  function formatBalanceExport(summary, meta) {
    meta = meta || {};
    var lines = [];
    lines.push("# Centi balance export");
    if (meta.seed != null) lines.push("seed: " + meta.seed + " · steps: " + (meta.steps != null ? meta.steps : "?") +
      " (" + ((meta.steps || 0) / 60).toFixed(1) + "s at 60 steps/s)" +
      (meta.arena ? " · arena: " + meta.arena : ""));
    lines.push("");
    lines.push("Segments lost: " + summary.totals.loss + " in " + summary.totals.lossEvents +
      " severing event(s) · regrown: " + summary.totals.regrowth + " in " +
      summary.totals.regrowthEvents + " event(s) · deaths: " + summary.totals.deaths);
    lines.push("");
    lines.push("## Segment loss / regrowth by source");
    lines.push("");
    lines.push("| Source | Lost | Regrown | Deaths | Events |");
    lines.push("|---|---:|---:|---:|---:|");
    Object.keys(summary.bySource).sort(function (a, b) {
      return summary.bySource[b].loss - summary.bySource[a].loss;
    }).forEach(function (src) {
      var s = summary.bySource[src];
      lines.push("| " + src + " | " + s.loss + " | " + s.regrowth + " | " + s.deaths + " | " + s.events + " |");
    });
    if (!Object.keys(summary.bySource).length) lines.push("| (none) | 0 | 0 | 0 | 0 |");
    lines.push("");
    lines.push("## By fighter");
    lines.push("");
    lines.push("| Fighter | Lost | Regrown | Net | Deaths |");
    lines.push("|---|---:|---:|---:|---:|");
    Object.keys(summary.byFighter).forEach(function (f) {
      var s = summary.byFighter[f];
      lines.push("| " + f + " | " + s.loss + " | " + s.regrowth + " | " +
        (s.net > 0 ? "+" : "") + s.net + " | " + s.deaths + " |");
    });
    if (!Object.keys(summary.byFighter).length) lines.push("| (none) | 0 | 0 | 0 | 0 |");
    lines.push("");
    return lines.join("\n");
  }

  // --- Outcome + divergence ---
  // Outcome is the comparable end-state of a fight. Positions/hp rounded
  // so float noise below 1e-3 doesn't read as divergence; anything above
  // it is reported, with the differing fields named.
  function outcomeFromFighters(fighters, stats) {
    return {
      fighters: fighters.map(function (c) {
        return {
          id: c.id, name: c.name, segments: c.segments.length,
          dead: !!c.dead,
          x: Math.round(c.x * 1000) / 1000, y: Math.round(c.y * 1000) / 1000,
          hp: Math.round(c.currentHp * 1000) / 1000
        };
      }),
      kills: stats && stats.kills != null ? stats.kills : null,
      segmentsSevered: stats && stats.segmentsSevered != null ? stats.segmentsSevered : null
    };
  }

  function compareOutcomes(expected, actual) {
    var diffs = [];
    if (!expected) return { exact: false, diverged: true, diffs: ["no recorded outcome to compare against"] };
    var expById = {}, actById = {};
    (expected.fighters || []).forEach(function (f) { expById[f.id] = f; });
    (actual.fighters || []).forEach(function (f) { actById[f.id] = f; });
    Object.keys(expById).forEach(function (id) {
      var e = expById[id], a = actById[id];
      if (!a) { diffs.push(e.name + ": missing in replay"); return; }
      ["segments", "dead", "x", "y", "hp"].forEach(function (k) {
        if (e[k] !== a[k]) diffs.push(e.name + "." + k + ": recorded " + e[k] + " vs replay " + a[k]);
      });
    });
    Object.keys(actById).forEach(function (id) {
      if (!expById[id]) diffs.push(actById[id].name + ": present in replay, absent in recording");
    });
    ["kills", "segmentsSevered"].forEach(function (k) {
      if (expected[k] != null && actual[k] != null && expected[k] !== actual[k]) {
        diffs.push(k + ": recorded " + expected[k] + " vs replay " + actual[k]);
      }
    });
    return { exact: diffs.length === 0, diverged: diffs.length > 0, diffs: diffs };
  }

  var api = {
    REPLAY_VERSION: REPLAY_VERSION,
    STEP_MS: STEP_MS,
    mulberry32: mulberry32,
    installDeterminism: installDeterminism,
    snapshotInput: snapshotInput,
    applyInput: applyInput,
    createTelemetry: createTelemetry,
    summarizeTelemetry: summarizeTelemetry,
    formatBalanceExport: formatBalanceExport,
    outcomeFromFighters: outcomeFromFighters,
    compareOutcomes: compareOutcomes
  };

  global.CentiReplay = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
