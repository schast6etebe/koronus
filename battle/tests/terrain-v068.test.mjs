import test from 'node:test';
import assert from 'node:assert/strict';
import {findHexPath,destinationWithinPath,lineObstructed,coveredDirection,coverArmor,arrivalDirection} from '../scripts/terrain.mjs';
const H=(q,r)=>({q,r,s:-q-r});
const blocked=new Set(['1:0:-1','2:0:-2']);
test('A* avoids occupied hexes, respects movement points and reaches goal when possible',()=>{
  const path=findHexPath(H(0,0),H(4,0),h=>blocked.has(`${h.q}:${h.r}:${h.s}`));
  assert.equal(path.reached,true);
  assert.deepEqual(path.path[0],H(0,0));
  assert.deepEqual(path.path.at(-1),H(4,0));
  assert.ok(path.path.length>=6);
  assert.ok(!path.path.some(h=>blocked.has(`${h.q}:${h.r}:${h.s}`)));
  assert.equal(destinationWithinPath(path.path,3).moved,3);
  assert.equal(destinationWithinPath(path.path,0).moved,0);
});
test('A* stops at nearest reachable cell when goal is blocked',()=>{
  const path=findHexPath(H(0,0),H(3,0),h=>h.q===3&&h.r===0,{maxNodes:100});
  assert.equal(path.reached,false);
  assert.ok(path.path.length>=2);
  assert.equal(path.path.at(-1).q!==3,true);
});
test('Cover strength 1/2/3 and directional protection on hexes',()=>{
  const center=H(0,0),one=H(1,0),behind=H(-1,0);
  const facing=arrivalDirection(center,one);
  assert.equal(coverArmor({coverStrength:'light',coverArc:'one',coverFacing:facing},center,one),1);
  assert.equal(coverArmor({coverStrength:'medium',coverArc:'one',coverFacing:facing},center,one),2);
  assert.equal(coverArmor({coverStrength:'heavy',coverArc:'one',coverFacing:facing},center,one),3);
  assert.equal(coverArmor({coverStrength:'heavy',coverArc:'one',coverFacing:facing},center,behind),0);
  assert.equal(coverArmor({coverStrength:'heavy',coverArc:'all'},center,behind),3);
  assert.equal(coveredDirection({coverArc:'three',coverFacing:facing},center,behind),false);
});
test('Mountains or titans between attacker and target block sight',()=>{
  assert.equal(lineObstructed(H(0,0),H(4,0),h=>h.q===2),true);
  assert.equal(lineObstructed(H(0,0),H(4,0),h=>h.q===4),false);
});
test('Version and snapshot actions exist',async()=>{
  const {readFileSync}=await import('node:fs');
  const main=readFileSync(new URL('../scripts/main.mjs',import.meta.url),'utf8');
  const panel=readFileSync(new URL('../templates/panel.hbs',import.meta.url),'utf8');
  assert.match(main,/saveBattleCheckpoint/);assert.match(main,/restoreBattleCheckpoint/);
  assert.match(panel,/data-action="snapshotSave"/);assert.match(panel,/data-action="snapshotRestore"/);
  assert.match(panel,/БЕТА 0\.2\.0/);
});
