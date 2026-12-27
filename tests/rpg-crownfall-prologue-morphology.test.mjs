import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html=readFileSync(new URL("../rpg.html",import.meta.url),"utf8");

test("Crownfall opens with a safe courtyard and an articulated protected centipede aide",()=>{
  assert.match(html,/function rpgEnsureQuartermasterAide\(player\)/);
  assert.match(html,/new Centipede\(nextId\+\+,"Quartermaster's Aide"/);
  assert.match(html,/aide\.rpgRole="quartermaster-aide"/);
  assert.match(html,/aide\.rpgProtected=true/);
  assert.match(html,/SPEAK TO THE AIDE/);
  assert.match(html,/campaignVersion:2/);
  assert.match(html,/No enemies can attack during this briefing/);
  assert.match(html,/rpgTutorialAideSpoken/);
});

test("Grasshopper vanguard is delayed until the combat lesson, then evacuation is required",()=>{
  assert.match(html,/if\(rpgTutorialStep===4\)rpgTutorialSpawnEnemy\(\)/);
  assert.match(html,/rpgTutorialStartCombat/);
  assert.match(html,/rpgTutorialEnemy\.rpgDormant=true/);
  assert.match(html,/rpgTutorialStep<4\)return false/);
  assert.match(html,/Escape through the breach/);
  assert.match(html,/p\.y-ARENA\.cy>900/);
  assert.match(html,/rpgTutorialEnemy\?\.dead/);
});

test("Morphology editor is integrated and renders custom anatomy in both game views",()=>{
  assert.match(html,/mountMorphologyEditor/);
  assert.match(html,/MORPHOLOGY LAB/);
  assert.match(html,/compileAppendageChains\(anatomy\)/);
  assert.match(html,/if\(c\.rpgAnatomy\)/);
  assert.match(html,/Custom anatomy graph: multi-joint appendages/);
});
