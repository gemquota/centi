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
