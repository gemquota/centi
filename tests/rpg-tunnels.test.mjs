import test from "node:test";
import assert from "node:assert/strict";
import { getRpgTunnelMap, resolveRpgTunnelPosition, findRpgTunnelPoi, getRpgCavernProfile } from "../rpg/world/tunnels.js";

const zone={id:"rootwild",level:1,hue:112,foes:["Mossback"],exits:[{side:"east",to:"glassfen"},{side:"south",to:"ironhollow"}]};

test("tunnel map connects the central chamber to each registered gate",()=>{
 const map=getRpgTunnelMap(zone,1400);
 assert.equal(map.paths.length,15);
 assert.equal(map.paths.filter(path=>path.gate).length,2);
 assert.equal(map.paths.filter(path=>path.branch).length,13);
 for(const path of map.paths.filter(p=>p.gate)){
  const end=path.points.at(-1);
  assert.ok(Math.abs(end.x)>1200||Math.abs(end.y)>1200);
  assert.deepEqual(path.points[0],map.hub);
 }
});

test("tunnel map generation is deterministic, wider and regionally decorated",()=>{
 const map=getRpgTunnelMap(zone,1400);
 assert.deepEqual(map,getRpgTunnelMap(zone,1400));
 assert.ok(map.chambers.length>=3);
 assert.ok(map.resources.length>=3);
 const routes=map.paths.filter(path=>path.gate);
 assert.ok(routes.every(path=>path.width>=228));
 assert.ok(new Set(routes.map(path=>path.width)).size>1);
 assert.ok(map.paths.filter(path=>path.branch).every(path=>path.width>=142));
});

test("tunnel collision permits corridor travel and blocks movement through walls",()=>{
 const map=getRpgTunnelMap(zone,1400);
 const corridor=map.paths[0];
 const a=corridor.points[0],b=corridor.points[1];
 const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
 assert.equal(resolveRpgTunnelPosition(zone,mid.x,mid.y,18,1400).collided,false);
 const outside=resolveRpgTunnelPosition(zone,mid.x+900,mid.y+900,18,1400);
 assert.equal(outside.collided,true);
});

test("tunnel resources can be found by proximity",()=>{
 const poi=getRpgTunnelMap(zone,1400).resources[0];
 assert.equal(findRpgTunnelPoi(zone,poi.x,poi.y,30,1400)?.id,poi.id);
 assert.equal(findRpgTunnelPoi(zone,poi.x+5000,poi.y,30,1400),null);
});

test("each region has a distinct underground cavern biome profile",()=>{
 const ids=["palaceward","rootwild","glassfen","ironhollow","palegrave"];
 const profiles=ids.map(id=>getRpgCavernProfile(id));
 assert.equal(new Set(profiles.map(p=>p.name)).size,5);
 assert.equal(new Set(profiles.map(p=>p.floor)).size,5);
 assert.equal(new Set(profiles.map(p=>p.flora)).size,5);
 assert.ok(profiles.every(p=>p.ceiling>=1900));
});

test("Crownfall opens in a four-times chamber and the Outer Ward occupies the belt between two ramparts",()=>{
 const crownfall=getRpgTunnelMap({id:"crownfall",exits:[{side:"south",to:"palaceward"}]},1400);
 assert.equal(crownfall.hub.radius,396);
 assert.equal(crownfall.paths.filter(path=>path.gate).length,1);
 assert.ok(crownfall.paths.find(path=>path.gate==="south").points.length>=6);
 assert.ok(crownfall.paths.find(path=>path.gate==="south").points.at(-1).y>=1259);
 assert.equal(crownfall.defensiveRings[0].gates[0],"south");
 assert.ok(crownfall.chambers.length>=4);
 const ward=getRpgTunnelMap({id:"palaceward",exits:[{side:"north",to:"crownfall"},{side:"south",to:"rootwild"}]},1400);
 assert.ok(Math.abs(ward.hub.y+588)<1e-8);
 assert.equal(ward.paths.filter(path=>path.gate).length,2);
 assert.ok(Math.abs(ward.paths.find(path=>path.gate==="north").points.at(-1).y+476)<1e-8);
 assert.ok(Math.abs(ward.paths.find(path=>path.gate==="south").points.at(-1).y-1092)<1e-8);
 assert.ok(ward.paths.some(path=>path.ring&&path.points.length===65));
 assert.equal(ward.defensiveRings.length,2);
 assert.deepEqual(ward.defensiveRings.map(w=>w.gates),[["north"],["south"]]);
 assert.ok(Math.abs(ward.walkableRegions[0].innerRadius-508)<1e-8);
 assert.ok(Math.abs(ward.walkableRegions[0].outerRadius-1053)<1e-8);
 assert.ok(ward.chambers.length>=7);
 assert.deepEqual(Object.keys(ward.spawns),["scarab","mantis","roach","spider"]);
 for(const point of Object.values(ward.spawns))assert.equal(resolveRpgTunnelPosition({id:"palaceward",exits:[]},point.x,point.y,18,1400).collided,false);
 const middle=(476+1092)/2;
 assert.equal(resolveRpgTunnelPosition({id:"palaceward",exits:[]},middle,0,18,1400).collided,false);
 assert.equal(resolveRpgTunnelPosition({id:"palaceward",exits:[]},0,0,18,1400).collided,true);
 const ruin=ward.obstacles[0];
 assert.equal(resolveRpgTunnelPosition({id:"palaceward",exits:[]},ruin.x,ruin.y,18,1400).collided,true);
});


test("three expansion passes more than double the playable districts in every region",()=>{
 const zones=[
  {id:"crownfall",exits:[{side:"south",to:"palaceward"}]},
  {id:"palaceward",exits:[{side:"north",to:"crownfall"},{side:"south",to:"rootwild"}]},
  {id:"rootwild",exits:[{side:"north",to:"palaceward"},{side:"east",to:"glassfen"},{side:"south",to:"ironhollow"}]},
  {id:"glassfen",exits:[{side:"west",to:"rootwild"},{side:"south",to:"palegrave"}]},
  {id:"ironhollow",exits:[{side:"north",to:"rootwild"},{side:"east",to:"palegrave"}]},
  {id:"palegrave",exits:[{side:"north",to:"glassfen"},{side:"west",to:"ironhollow"}]}
 ];
 for(const zone of zones){
  const map=getRpgTunnelMap(zone,1400);
  assert.equal(map.expansionPass,3,zone.id+" pass marker");
  assert.equal(map.expansionWings,6,zone.id+" new districts");
  assert.equal(map.expansionLoops,3,zone.id+" alternate loops");
  assert.equal(map.expansionLandmarks,6,zone.id+" authored landmarks");
  assert.ok(map.chambers.length>=10,zone.id+" expanded chambers");
  assert.ok(map.paths.length>=12,zone.id+" expanded routes");
  assert.ok(map.landmarks.length>=12,zone.id+" expanded landmarks");
  assert.ok(map.obstacles.length>=7,zone.id+" cover obstacles");
 }
});

test("all six zones expose fixed, region-specific landmarks and additional solid obstacles",()=>{
 const zones=[
  {id:"crownfall",exits:[{side:"south",to:"palaceward"}]},
  {id:"palaceward",exits:[{side:"north",to:"crownfall"},{side:"south",to:"rootwild"}]},
  {id:"rootwild",exits:[{side:"north",to:"palaceward"},{side:"east",to:"glassfen"},{side:"south",to:"ironhollow"}]},
  {id:"glassfen",exits:[{side:"west",to:"rootwild"},{side:"south",to:"palegrave"}]},
  {id:"ironhollow",exits:[{side:"north",to:"rootwild"},{side:"east",to:"palegrave"}]},
  {id:"palegrave",exits:[{side:"north",to:"glassfen"},{side:"west",to:"ironhollow"}]}
 ];
 const kinds=new Set();
 for(const zone of zones){
  const map=getRpgTunnelMap(zone,1400);
  assert.equal(map.landmarks.length,6,zone.id+" landmark count");
  assert.ok(map.obstacles.length>=4,zone.id+" obstacle count");
  for(const landmark of map.landmarks)kinds.add(landmark.kind);
  const obstacle=map.obstacles[0];
  assert.equal(resolveRpgTunnelPosition(zone,obstacle.x,obstacle.y,18,1400).collided,true,zone.id+" obstacle collision");
 }
 assert.ok(kinds.size>=20);
});
