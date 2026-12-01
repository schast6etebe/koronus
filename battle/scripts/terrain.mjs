/** Rule primitives for Galactic Warfare tactical terrain; not Foundry-specific. */
import {cubeDist,hexLine,sameCube} from './occupancy.mjs';
export const COVER_STRENGTHS=Object.freeze({none:0,light:1,medium:2,heavy:3});
export const COVER_ARCS=Object.freeze({one:1,two:2,three:3,all:6});
export const HEX_DIRECTIONS=Object.freeze([
  {q:1,r:0,s:-1},{q:1,r:-1,s:0},{q:0,r:-1,s:1},
  {q:-1,r:0,s:1},{q:-1,r:1,s:0},{q:0,r:1,s:-1}
]);
const key=h=>`${h.q}:${h.r}:${h.s}`;
/** Which of six hex directions is the attack arriving from? */
export function arrivalDirection(defender,attacker){
  if(!defender||!attacker||sameCube(defender,attacker))return null;
  const v={q:attacker.q-defender.q,r:attacker.r-defender.r,s:attacker.s-defender.s};
  let best=-Infinity,index=0;
  HEX_DIRECTIONS.forEach((d,i)=>{const score=d.q*v.q+d.r*v.r+d.s*v.s;if(score>best){best=score;index=i;}});
  return index;
}
export function coveredDirection(cover,defender,attacker){
  const mode=cover?.coverArc||cover?.arc||'all';
  if(mode==='all')return true;
  const a=arrivalDirection(defender,attacker);
  if(a===null)return false;
  const facing=((Math.floor(Number(cover.coverFacing??cover.facing)||0)%6)+6)%6;
  const diff=(a-facing+6)%6;
  if(mode==='one')return diff===0;
  if(mode==='two')return diff===0||diff===1;
  if(mode==='three')return diff===0||diff===1||diff===5;
  return false;
}
export function coverArmor(cover,defender,attacker){
  if(!coveredDirection(cover,defender,attacker))return 0;
  const strength=cover?.coverStrength||cover?.strength||null;
  return COVER_STRENGTHS[strength] ?? Math.max(0,Math.min(3,Math.floor(Number(cover?.coverBonus)||0)));
}
/** Line of sight along a hex line; ignore endpoints (shooter and target). */
export function lineObstructed(from,to,blocked){
  return hexLine(from,to).slice(1,-1).some(cell=>blocked(cell));
}
/** A* pathfinder. Returns a path to the goal or the closest reachable cell if blocked.
 * Expansion limit prevents accidental frame stalls on unusually large maps.
 */
export function findHexPath(from,to,blocked,{maxNodes=2400,penalty=()=>0,directions=HEX_DIRECTIONS,goalBlocked=false}={}){
  if(!from||!to)return {path:[],reached:false,truncated:false};
  if(sameCube(from,to))return {path:[from],reached:true,truncated:false};
  const nodes=new Map([[key(from),{cell:from,g:0,f:cubeDist(from,to),prev:null}]]);
  const open=new Set([key(from)]),closed=new Set();
  let closest=nodes.get(key(from)),reached=false,truncated=false;
  while(open.size){
    let best=null;
    for(const k of open){const n=nodes.get(k);if(!best||n.f<best.f||(n.f===best.f&&n.g>best.g))best=n;}
    const k=key(best.cell);open.delete(k);closed.add(k);
    if(cubeDist(best.cell,to)<cubeDist(closest.cell,to) ||
       (cubeDist(best.cell,to)===cubeDist(closest.cell,to)&&best.g<closest.g))closest=best;
    if(sameCube(best.cell,to)){closest=best;reached=true;break;}
    if(goalBlocked&&cubeDist(best.cell,to)===1){closest=best;break;}
    if(closed.size>=maxNodes){truncated=true;break;}
    for(const d of directions){
      const cell={q:best.cell.q+d.q,r:best.cell.r+d.r,s:best.cell.s+d.s},nk=key(cell);
      if(closed.has(nk)||blocked(cell,best.cell))continue;
      const p=Math.max(0,Math.min(50,Number(penalty(cell))||0));
      const cost=best.g+1+p;
      const old=nodes.get(nk);
      if(old && old.g<=cost)continue;
      nodes.set(nk,{cell,g:cost,f:cost+cubeDist(cell,to),prev:k});open.add(nk);
    }
  }
  const path=[];
  let node=closest;
  while(node){path.push(node.cell);node=node.prev===null?null:nodes.get(node.prev);}
  path.reverse();
  return {path,reached,truncated};
}
export function destinationWithinPath(path,points){
  const count=Math.max(0,Math.floor(Number(points)||0));
  const last=Math.min(count,Math.max(0,path.length-1));
  return {cell:path[last]||null,moved:last};
}
