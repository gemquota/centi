import test from "node:test";
import assert from "node:assert/strict";
import { getRpgTerrainFeatures, findRpgPoi, findRpgHazard, resolveRpgObstacle, RPG_TERRAIN_CHUNK_SIZE } from "../rpg/world/terrain.js";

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

test("solid terrain collision pushes the player clear and removes inward velocity", () => {
  const obstacle={x:100,y:100,radius:30};
  const result=resolveRpgObstacle(110,100,-4,2,20,obstacle);
  assert.equal(result.collided,true);
  assert.ok(Math.hypot(result.x-obstacle.x,result.y-obstacle.y)>=51);
  assert.ok(result.vx>=-1e-9);
  assert.equal(result.vy,2);
});

test("terrain collision leaves non-overlapping movement unchanged", () => {
  const result=resolveRpgObstacle(200,100,-4,2,20,{x:100,y:100,radius:30});
  assert.deepEqual(result,{x:200,y:100,vx:-4,vy:2,collided:false});
});

test("regional hazard fields are deterministic and zone-specific", () => {
  const zones=["rootwild","glassfen","ironhollow","palegrave"];
  for(const zone of zones){
    const features=getRpgTerrainFeatures(zone,{minX:0,minY:0,maxX:520,maxY:520});
    assert.ok(features.some(f=>f.solid));
    const hazard=features.find(f=>f.hazard);
    if(hazard)assert.equal(findRpgHazard(zone,hazard.x,hazard.y)?.id,hazard.id);
  }
});
