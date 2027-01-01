import test from "node:test";
import assert from "node:assert/strict";
import { RPG_ZONES } from "../rpg/zones/registry.js";
import { getRpgTunnelMap } from "../rpg/world/tunnels.js";

test("every region has a distinct connected map and every registered gate has matching tunnel geometry",()=>{
  for(const zone of RPG_ZONES){
    const map=getRpgTunnelMap(zone,1400);
    assert.ok(map.chambers.length>=3,zone.id+" should have named chambers");
    assert.ok(map.paths.length>=zone.exits.length+2,zone.id+" should have side routes");
    for(const exit of zone.exits){
      const path=map.paths.find(item=>item.gate===exit.side);
      assert.ok(path,zone.id+" missing "+exit.side+" gate path");
      assert.ok(path.points.length>=3,zone.id+" gate path should be curved and legible");
      const end=path.points.at(-1);
      const expected=zone.id==="palaceward"?{north:[0,-476],south:[0,1092]}[exit.side]:{north:[0,-1260],south:[0,1260],east:[1260,0],west:[-1260,0]}[exit.side];
      assert.ok(Math.hypot(end.x-expected[0],end.y-expected[1])<1,zone.id+" gate endpoint must match the world boundary");
    }
  }
});

test("frontier regions use separate spawn locations rather than stacking duplicate species",()=>{
  const iron=RPG_ZONES.find(zone=>zone.id==="ironhollow");
  const map=getRpgTunnelMap(iron,1400);
  assert.ok(map.spawnPoints.length>=3);
  const points=map.spawnPoints.map(p=>p.x.toFixed(2)+":"+p.y.toFixed(2));
  assert.equal(new Set(points).size,points.length);
});

test("the Crownfall opening is safe until the combat lesson and the tutorial is six stages",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../rpg.html",import.meta.url),"utf8");
  assert.match(html,/viewMode: "3d"/);
  assert.match(html,/toggleViewMode\("3d"\)/);
  assert.match(html,/campaignVersion:2/);
  assert.match(html,/rpgTutorialStep===4\)rpgTutorialSpawnEnemy\(\)/);
  assert.match(html,/rpgTutorialStep<4\)return false/);
  assert.ok(html.includes("foe.rpgDormant=true"));
  assert.match(html,/\/ 06/);
  assert.match(html,/settingsPanel\.appendChild\(arenaMenu\)/);
});

test("game canvases size and map input against the actual viewport container",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../rpg.html",import.meta.url),"utf8");
  assert.match(html,/function getCanvasViewport\(\)/);
  assert.match(html,/canvasContainer\.getBoundingClientRect\(\)/);
  assert.match(html,/threeRenderer\.setSize\(width, height, false\)/);
  assert.match(html,/new ResizeObserver\(scheduleCanvasResize\)/);
  assert.match(html,/window\.visualViewport\?\.addEventListener\("resize", scheduleCanvasResize\)/);
  assert.match(html,/\(\(e\.clientX - viewport\.left\) \/ viewport\.width\) \* 2 - 1/);
  assert.match(html,/\(e\.clientY - viewport\.top\) \/ viewport\.height/);
});

test("3D camera hard-locks its target to the live player position every render frame",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../rpg.html",import.meta.url),"utf8");
  const start=html.indexOf("function render3D()");
  const end=html.indexOf("// Settings own the visibility",start);
  assert.ok(start>=0&&end>start,"render3D camera update must exist");
  const render=html.slice(start,end);
  assert.match(render,/centipedes\.find\(c => c\.isPlayer && !c\.dead\)/);
  assert.match(render,/threeControls\.update\(\)/);
  assert.match(render,/_camOffset3D\.subVectors\(threeCamera\.position, threeControls\.target\)/);
  assert.match(render,/threeControls\.target\.copy\(_camTarget3D\)/);
  assert.match(render,/threeCamera\.position\.copy\(_camTarget3D\)\.add\(_camOffset3D\)/);
  assert.match(render,/threeCamera\.lookAt\(_camTarget3D\)/);
  assert.match(html,/threeControls\.enableDamping = false/);
});
