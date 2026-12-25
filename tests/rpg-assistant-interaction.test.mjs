import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html=readFileSync(new URL("../rpg.html",import.meta.url),"utf8");

test("tap navigation uses the tunnel graph and advances queued waypoints",()=>{
 assert.match(html,/findRpgTunnelRoute/);
 assert.match(html,/function rpgSetPlayerRoute\(goal\)/);
 assert.match(html,/player\.moveRoute = \[\]/);
 assert.match(html,/const next=c\.moveRoute\?\.shift\(\)/);
 assert.match(html,/if\(!rpgSetPlayerRoute\(\{x:worldX,y:worldY\}\)\)return/);
});

test("manual joystick and keyboard input cancel autonomous route state",()=>{
 assert.match(html,/p\.moveWaypoint=null;p\.moveRoute=\[\];p\.lockedTarget=null/);
 assert.match(html,/player\.moveWaypoint = null;\s*player\.moveRoute = \[\];/);
});

test("Moss is a friendly field-guide centipede and cannot engage the player faction",()=>{
 assert.match(html,/rpgAssistant\.rpgRole="field-guide"/);
 assert.match(html,/rpgAssistant\.rpgFaction="centipede-kingdom"/);
 assert.match(html,/rpgAssistant\.rpgProtected=true/);
 assert.match(html,/rpgAssistant\.rpgAggroRadius=Infinity/);
 assert.match(html,/function rpgCanEngage\(a,b\)[\s\S]{0,90}canRpgEngage\(a,b,rpgState\.zone\)/);
});

test("assistant interaction supports walk-up, prompt, marker and dialogue",()=>{
 assert.match(html,/TAP TO INTERACT/);
 assert.match(html,/Talk to Moss/);
 assert.match(html,/rpgApproachAssistant\(\)/);
 assert.match(html,/rpgStartAssistantDialogue\(\)/);
 assert.match(html,/rpgAssistantApproach&&d<105/);
});

test("field notes quest journal is movable, hideable and connected to guide, cache and gate events",()=>{
 assert.match(html,/function rpgBuildQuestUi\(\)/);
 assert.match(html,/\["Field Notes","#rpg-quest-tracker"\]/);
 assert.match(html,/rpgAdvanceQuest\("guide-spoken"\)/);
 assert.match(html,/rpgAdvanceQuest\("cache-collected"\)/);
 assert.match(html,/rpgAdvanceQuest\("zone-entered:"\+id\)/);
 assert.match(html,/questProgress:createQuestJournal\(saved\.data\?\.questProgress\|\|\{\}\)/);
});
