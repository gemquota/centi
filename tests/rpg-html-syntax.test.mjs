import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("RPG module script parses as JavaScript",()=>{
 const html=readFileSync(new URL("../rpg.html",import.meta.url),"utf8");
 const match=html.match(/<script type="module">([\\s\\S]*?)<\\/script>/);
 assert.ok(match,"RPG module script exists");
 const source=match[1].replace(/^import\\s+[^;]+;\\s*/gm,"");
 assert.doesNotThrow(()=>new Function(source));
});
