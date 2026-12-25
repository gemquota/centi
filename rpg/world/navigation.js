import { getRpgTunnelMap } from "./tunnels.js";
/** Route waypoints through the connected tunnel graph. Coordinates are zone-local. */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function projectToSegment(point,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;
 const t=len2?clamp(((point.x-a.x)*dx+(point.y-a.y)*dy)/len2,0,1):0;
 const projected={x:a.x+t*dx,y:a.y+t*dy};
 return {point:projected,t,distance:distance(point,projected),length:Math.sqrt(len2)};
}
const nodeKey=p=>p.x.toFixed(3)+":"+p.y.toFixed(3);
function addEdge(graph,a,b,weight){
 if(!graph.has(a))graph.set(a,[]);
 if(!graph.has(b))graph.set(b,[]);
 graph.get(a).push({to:b,weight});
 graph.get(b).push({to:a,weight});
}
function nearestProjection(map,point,maxSnap){
 let best=null;
 for(const path of map.paths)for(let i=0;i<path.points.length-1;i++){
  const a=path.points[i],b=path.points[i+1],p=projectToSegment(point,a,b);
  const limit=Math.max(8,path.width*.5);
  if(p.distance>limit+maxSnap)continue;
  const candidate={...p,pathId:path.id,index:i,a,b,aId:nodeKey(a),bId:nodeKey(b),limit};
  if(!best||candidate.distance<best.distance)best=candidate;
 }
 return best;
}
/**
 * Find a shortest route from start to goal through the tunnel centre-lines.
 * The goal may be gently snapped onto a nearby corridor; distant wall clicks
 * are rejected rather than asking the movement controller to push into rock.
 */
export function findRpgTunnelRoute(zone,start,goal,bodyRadius=18,halfExtent=1400,maxSnap=300){
 if(!zone||!start||!goal)return null;
 const map=getRpgTunnelMap(zone,halfExtent);
 const startProjection=nearestProjection(map,start,Math.max(0,bodyRadius+18));
 const goalProjection=nearestProjection(map,goal,Math.max(0,maxSnap));
 if(!startProjection||!goalProjection)return null;
 if(startProjection.distance>startProjection.limit-bodyRadius+24)return null;
 if(goalProjection.distance>goalProjection.limit-bodyRadius+maxSnap)return null;
 const graph=new Map();
 for(const path of map.paths)for(let i=0;i<path.points.length-1;i++){
  const a=path.points[i],b=path.points[i+1],aId=nodeKey(a),bId=nodeKey(b);
  addEdge(graph,aId,bId,distance(a,b));
 }
 // Branch alcoves begin in the middle of a main corridor, not at a main node.
 // Join each branch root to the nearest non-branch segment so the graph remains connected.
 for(const branch of map.paths.filter(path=>path.branch)){
  const root=branch.points[0],rootId=nodeKey(root);let best=null;
  for(const main of map.paths.filter(path=>!path.branch))for(let i=0;i<main.points.length-1;i++){
   const a=main.points[i],b=main.points[i+1],p=projectToSegment(root,a,b);
   if(!best||p.distance<best.distance)best={...p,aId:nodeKey(a),bId:nodeKey(b)};
  }
  if(best&&best.distance<2){
   addEdge(graph,rootId,best.aId,best.t*best.length);
   addEdge(graph,rootId,best.bId,(1-best.t)*best.length);
  }
 }
 const S="__route_start__",G="__route_goal__";
 const connectProjection=(id,p)=>{
  const clearance=Math.max(0,p.distance);
  addEdge(graph,id,p.aId,clearance+p.t*p.length);
  addEdge(graph,id,p.bId,clearance+(1-p.t)*p.length);
 };
 connectProjection(S,startProjection);
 connectProjection(G,goalProjection);
 if(startProjection.pathId===goalProjection.pathId&&startProjection.index===goalProjection.index){
  addEdge(graph,S,G,distance(startProjection.point,goalProjection.point)+startProjection.distance+goalProjection.distance);
 }
 const costs=new Map([[S,0]]),previous=new Map(),pending=new Set(graph.keys());
 while(pending.size){
  let current=null,best=Infinity;
  for(const id of pending){const cost=costs.get(id)??Infinity;if(cost<best){best=cost;current=id}}
  if(current===null||best===Infinity)break;
  if(current===G)break;
  pending.delete(current);
  for(const edge of graph.get(current)||[]){
   if(!pending.has(edge.to))continue;
   const next=best+edge.weight;
   if(next<(costs.get(edge.to)??Infinity)){costs.set(edge.to,next);previous.set(edge.to,current)}
  }
 }
 if(!costs.has(G))return null;
 const ids=[];for(let id=G;id;id=previous.get(id)){ids.push(id);if(id===S)break}
 if(ids.at(-1)!==S)return null;
 ids.reverse();
 const points=[start,startProjection.point];
 for(const id of ids.slice(1,-1)){
  const [x,y]=id.split(":").map(Number);
  points.push({x,y});
 }
 points.push(goalProjection.point,distance(goal,goalProjection.point)<=Math.max(8,goalProjection.limit-bodyRadius)?goal:goalProjection.point);
 const result=[];
 for(const point of points)if(!result.length||distance(result[result.length-1],point)>8)result.push({x:point.x,y:point.y});
 return result;
}
