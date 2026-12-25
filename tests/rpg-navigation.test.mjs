import test from "node:test";
import assert from "node:assert/strict";
import { getRpgTunnelMap } from "../rpg/world/tunnels.js";
import { findRpgTunnelRoute } from "../rpg/world/navigation.js";

const zone={id:"rootwild",exits:[{side:"east",to:"glassfen"},{side:"south",to:"ironhollow"}]};

test("tap navigation routes between connected tunnel branches",()=>{
 const map=getRpgTunnelMap(zone,1400),east=map.paths.find(p=>p.gate==="east"),south=map.paths.find(p=>p.gate==="south");
 const start=east.points[1],goal=south.points[2];
 const route=findRpgTunnelRoute(zone,start,goal,18,1400);
 assert.ok(route&&route.length>=3);
 assert.ok(Math.hypot(route[0].x-start.x,route[0].y-start.y)<0.01);
 assert.ok(Math.hypot(route.at(-1).x-goal.x,route.at(-1).y-goal.y)<0.01);
 assert.ok(route.some(p=>Math.hypot(p.x,p.y)<1),"route returns through the shared heart chamber");
});

test("navigation snaps nearby wall taps to a corridor and rejects distant unreachable taps",()=>{
 const map=getRpgTunnelMap(zone,1400),path=map.paths.find(p=>p.gate==="east"),a=path.points[1],b=path.points[2];
 const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
 const snapped=findRpgTunnelRoute(zone,path.points[0],{x:mid.x+path.width*.5+35,y:mid.y},18,1400,120);
 assert.ok(snapped&&snapped.length>=2);
 assert.equal(findRpgTunnelRoute(zone,path.points[0],{x:1400,y:-1400},18,1400,20),null);
});
