import {test} from 'node:test';
import assert from 'node:assert/strict';
globalThis.foundry={utils:{escapeHTML:s=>String(s)}};globalThis.Hooks={once(){},on(){}};
const {visibleTurns,healthState}=await import('../ui/initiative-bar.mjs');
const actor=(w,m,owners=[])=>({system:{wounds:{value:w,max:m}},img:'a.webp',testUserPermission:(u)=>owners.includes(u.id)});
test('players see order without hidden, rough enemy health, exact own health',()=>{
  const p={id:'p',isGM:false},g={id:'g',isGM:true};
  const turns=[{id:'1',name:'Капитан',actor:actor(10,12,['p']),initiative:15},{id:'2',name:'Орк',actor:actor(3,20),initiative:12},{id:'3',name:'Засада',actor:actor(5,5),hidden:true,initiative:9}];
  const combat={turns,combatant:turns[1]};
  const pv=visibleTurns(combat,p);assert.deepEqual(pv.map(t=>t.name),['Капитан','Орк']);
  assert.equal(pv[0].health.label,'10/12 ран');assert.equal(pv[1].health.label,'тяжело ранен');assert.equal(pv[1].health.pct,null);assert.ok(pv[1].current);
  assert.equal(visibleTurns(combat,g).length,3);
  assert.equal(healthState(actor(0,10)).label,'выведен из строя');
});
