import test from 'node:test';import assert from 'node:assert/strict';
import {freshDynasty,routeJumps,visitSystem,setRouteState,toCount,toResource,validateMembership,desiredShares} from '../scripts/model.mjs';
test('initial dynasties have a single S node and no jumps',()=>{const d=freshDynasty();assert.equal(d.route.length,1);assert.equal(routeJumps(d),0)});
test('new visits turn current blue into supply green',()=>{const d=freshDynasty();visitSystem(d,'Люмен');visitSystem(d,'Дамар');assert.deepEqual(d.route.map(n=>n.status),['start','supply','current']);assert.equal(routeJumps(d),2)});
test('raided and captured routes remain marked',()=>{const d=freshDynasty();visitSystem(d,'Люмен');setRouteState(d,d.route[1].id,'raided');visitSystem(d,'Дамар');assert.equal(d.route[1].status,'raided');setRouteState(d,d.route[1].id,'captured');assert.equal(d.route[1].status,'captured')});
test('goal adds one completed jump',()=>{const d=freshDynasty();visitSystem(d,'Люмен');visitSystem(d,'Дамар');d.arrived=true;assert.equal(routeJumps(d),3)});
test('invalid numeric input cannot create arbitrary ships/resources',()=>{assert.equal(toCount('3'),3);assert.throws(()=>toCount('2.5'));assert.throws(()=>toCount('200000'));assert.equal(toResource('11.25'),11.25);assert.throws(()=>toResource('-1'))});
test('membership forbids cross-dynasty actor/user duplication',()=>{const d=freshDynasty();d.userIds=['p1'];d.leaderActorId='a1';assert.throws(()=>validateMembership('mine',d,[{id:'other',data:{userIds:['p1'],leaderActorId:'a2'}}]));assert.throws(()=>validateMembership('mine',d,[{id:'other',data:{userIds:['p2'],leaderActorId:'a1'}}]));validateMembership('mine',d,[{id:'other',data:{userIds:['p2'],leaderActorId:'a2'}}]);assert.equal(desiredShares(d).a1.p1,2)});

test('GM may have multiple faction memberships, ordinary players may not',async()=>{
  const {freshDynasty,validateMembership,desiredShares,factionType,factionLabel}=await import('../scripts/model.mjs');
  const orks=freshDynasty('Орки','orks');orks.userIds=['gm','p1'];
  const chaos=freshDynasty('Хаос','chaos');chaos.userIds=['gm','p2'];
  validateMembership('ork',orks,[{id:'chaos',data:chaos}],['gm']);
  assert.equal(factionType(orks),'orks');assert.equal(factionLabel(chaos),'Хаос');
  assert.equal(factionType({route:[]}), 'rogue-trader');
  orks.leaderActorId='a1';
  assert.deepEqual(desiredShares(orks,['gm']),{a1:{p1:2}});
  chaos.userIds.push('p1');
  assert.throws(()=>validateMembership('ork',orks,[{id:'chaos',data:chaos}],['gm']));
});
