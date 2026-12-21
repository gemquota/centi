import test from "node:test";
import assert from "node:assert/strict";
import { getRpgTerrainFeatures, findRpgPoi, RPG_TERRAIN_CHUNK_SIZE } from "../rpg/world/terrain.js";

test("terrain generation is deterministic and chunk-addressed", () => {
  const bounds = {minX:-100,minY:-100,maxX:600,maxY:600};
  const a = getRpgTerrainFeatures("rootwild", bounds);
  const b = getRpgTerrainFeatures("rootwild", bounds);
  assert.deepEqual(a, b);
  assert.ok(a.length > 7);
  assert.equal(RPG_TERRAIN_CHUNK_SIZE, 520);
});

test("different regions produce distinct terrain features", () => {
  const bounds = {minX:0,minY:0,maxX:520,maxY:520};
  assert.notDeepEqual(getRpgTerrainFeatures("rootwild", bounds), getRpgTerrainFeatures("glassfen", bounds));
});

test("resource points are discoverable by proximity and have stable IDs", () => {
  const features = getRpgTerrainFeatures("rootwild", {minX:0,minY:0,maxX:520,maxY:520});
  const poi = features.find(feature => feature.poi);
  if (!poi) return;
  assert.equal(findRpgPoi("rootwild", poi.x, poi.y)?.id, poi.id);
  assert.equal(findRpgPoi("rootwild", poi.x + 10000, poi.y), null);
});
