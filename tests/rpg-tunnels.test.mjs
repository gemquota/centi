import test from "node:test";
import assert from "node:assert/strict";
import { getRpgTunnelMap, resolveRpgTunnelPosition, findRpgTunnelPoi } from "../rpg/world/tunnels.js";

const zone={id:"rootwild",level:1,hue:112,foes:["Mossback"],exits:[{side:"east",to:"glassfen"},{side:"south",to:"ironhollow"}]};

test("tunnel map connects the central chamber to each registered gate",()=>{
 const map=getRpgTunnelMap(zone,1400);
 assert.equal(map.paths.length,4);
 for(const path of map.paths.filter(p=>p.gate)){
  const end=path.points.at(-1);
  assert.ok(Math.abs(end.x)>1200||Math.abs(end.y)>1200);
  assert.deepEqual(path.points[0],map.hub);
 }
});

test("tunnel map generation is deterministic and regionally decorated",()=>{
 assert.deepEqual(getRpgTunnelMap(zone,1400),getRpgTunnelMap(zone,1400));
 assert.ok(getRpgTunnelMap(zone,1400).chambers.length>=3);
 assert.ok(getRpgTunnelMap(zone,1400).resources.length>=3);
});

test("tunnel collision permits corridor travel and blocks movement through walls",()=>{
 const map=getRpgTunnelMap(zone,1400);
 const corridor=map.paths[0];
 const a=corridor.points[0],b=corridor.points[1];
 const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
 assert.equal(resolveRpgTunnelPosition(zone,mid.x,mid.y,18,1400).collided,false);
 const outside=resolveRpgTunnelPosition(zone,mid.x+0,y=mid.y+900,18,1400);
 assert.equal(outside.collided,true);
});

test("tunnel resources can be found by proximity",()=>{
 const poi=getRpgTunnelMap(zone,1400).resources[0];
 assert.equal(findRpgTunnelPoi(zone,poi.x,poi.y,30,1400)?.id,poi.id);
 assert.equal(findRpgTunnelPoi(zone,poi.x+5000,poi.y,30,1400),null);
});
