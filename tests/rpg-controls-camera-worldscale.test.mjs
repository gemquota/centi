import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("RPG touch controls are configurable from the settings drawer",()=>{
 const html=readFileSync(new URL("../rpg.html",import.meta.url),"utf8");
 assert.match(html,/id="rpg-settings-trigger"/);
 assert.match(html,/id="setting-joystick"/);
 assert.match(html,/id="setting-combat"/);
 assert.match(html,/id="setting-control-hints"/);
 assert.match(html,/controls-hidden/);
 assert.match(html,/applyTouchControlSettings/);
 assert.doesNotMatch(html,/body\.zen-mode #action-pad/);
 assert.match(html,/Combat essentials must never inherit a stale hidden state/);
 assert.match(html,/#action-pad\{width:188px;height:188px;right:8px;bottom:8px;z-index:180\}/);
});

test("3D follow camera aims above the player and keeps a wider follow distance",()=>{
 const html=readFileSync(new URL("../rpg.html",import.meta.url),"utf8");
 assert.match(html,/const cameraDistance = 1400 \* portraitFactor/);
 assert.match(html,/const targetY = ty \+ 34/);
 assert.match(html,/targetY \+ cameraDistance \* 0\.56/);
 assert.match(html,/player\.y - ARENA\.cy/);
});

test("RPG world scale is expanded and mobile combat controls remain compact",()=>{
 const html=readFileSync(new URL("../rpg.html",import.meta.url),"utf8");
 assert.match(html,/const ARENA_SCALE = 12\.0/);
 assert.match(html,/#action-pad \.action-btn\{width:56px;height:56px\}/);
});
