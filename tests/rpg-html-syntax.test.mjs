import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("RPG module script parses as JavaScript",()=>{
 const html=readFileSync(new URL("../rpg.html",import.meta.url),"utf8");
 const marker='<script type="module">';
 const start=html.indexOf(marker);
 assert.notEqual(start,-1,"RPG module script exists");
 const bodyStart=start+marker.length;
 const end=html.indexOf("</script>",bodyStart);
 assert.notEqual(end,-1,"RPG module script closes");
 const source=html.slice(bodyStart,end).split("\n").filter(line=>!line.trim().startsWith("import ")).join("\n");
 assert.doesNotThrow(()=>new Function(source));
});

test("Centi Wilds layout and Crownfall opening contracts stay intact",()=>{
 const html=readFileSync(new URL("../rpg.html",import.meta.url),"utf8");
 assert.match(html,/initRpgLayout\(\)/,"movable and hideable HUD manager exists");
 assert.match(html,/id="rpg-world-overview"/,"world map has a regional route graph");
 assert.match(html,/function rpgRenderWorldOverview\(/,"regional route graph renderer exists");
 assert.match(html,/id="rpg-zone-map"/,"world map has a dedicated rendered map surface");
 assert.match(html,/function rpgRenderZoneMap\(/,"world map renderer exists");
 assert.match(html,/rpgMapLastDraw>420/,"open map refreshes live entity positions");
 assert.match(html,/\["Skills \/ Upgrades","#rpg-skills-panel"\]/,"skills and upgrades are in the layout manager");
 assert.match(html,/\["Movement joystick","#touch-joystick-zone"\]/,"system movement controls are movable and hideable");
 assert.match(html,/#rpg-tutorial\{[^}]*right:max\(12px,env\(safe-area-inset-right\)\)/,"tutorial dialogue is constrained by the right viewport edge");
 assert.match(html,/const shouldSpawn=zone\.id!=="crownfall";/,"Crownfall does not spawn an enemy on zone entry");
 assert.match(html,/A true royal centipede aide/,"3D quartermaster aide is a segmented centipede");
 assert.match(html,/unmistakably a centipede/,"2D quartermaster aide is a segmented centipede");
});
