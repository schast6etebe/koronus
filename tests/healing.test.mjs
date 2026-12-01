import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,queue,W} from './helpers/equipment-world.mjs';
import {woundState,firstAid,advanceTime} from '../character/healing.mjs';
import {effectiveStat} from '../features/model.mjs';
let tb;
beforeEach(()=>{game.combat=null;tb=effectiveStat(b,'t').bonus;b.system.wounds.max=20;a.system.skills.medicae={...(a.system.skills.medicae||{}),advance:1};});
const dmg=n=>{b.system.wounds.value=b.system.wounds.max-n;};
test('wound categories follow 2×TB and critical below zero; Hardy heals as light',()=>{
  dmg(2*tb);assert.equal(woundState(b,tb).category,'light');dmg(2*tb+1);assert.equal(woundState(b,tb).category,'heavy');
  b.system.wounds.value=-3;const st=woundState(b,tb);assert.equal(st.category,'critical');assert.equal(st.critical,3);
  b.flags.koronus.talents={h:{name:'Это просто царапина'}};assert.equal(woundState(b,tb).treatAs,'light');
});
test('first aid heals IntB on light wounds, 1 otherwise, once per set of wounds',async()=>{
  dmg(2*tb);queue.push(5);const log=W.createEventLog();const ib=effectiveStat(a,'int').bonus;
  const h=await firstAid(a,b,log);assert.equal(h,Math.min(2*tb,ib));
  if(ib<2*tb)await assert.rejects(()=>firstAid(a,b,W.createEventLog()),/уже обработаны/);
  dmg(2*tb+5);queue.push(5);assert.equal(await firstAid(a,b,W.createEventLog()),1,'тяжело раненому — одно очко');
});
test('Laying on Hands: first aid on light wounds heals WPB+IntB',async()=>{
  a.flags.koronus.talents={d:{name:'Наложение рук'}};dmg(19);b.system.wounds.max=40;b.system.wounds.value=40-Math.min(2*tb,30);
  queue.push(5);const expected=Math.min(40-b.system.wounds.value,effectiveStat(a,'int').bonus+effectiveStat(a,'wp').bonus);
  assert.equal(await firstAid(a,b,W.createEventLog()),expected);
});
test('time: light heals 1/day or TB/day in bed; heavy weekly; critical only with rest and a doctor; fatigue and stat damage recover',async()=>{
  dmg(2);let log=W.createEventLog();await advanceTime([b],24,{},log);assert.equal(b.system.wounds.max-b.system.wounds.value,1);
  dmg(2*tb+4);log=W.createEventLog();await advanceTime([b],24*6,{},log);assert.equal(b.system.wounds.max-b.system.wounds.value,2*tb+4,'неделя ещё не прошла');
  await advanceTime([b],24,{},log);assert.equal(b.system.wounds.max-b.system.wounds.value,2*tb+3);
  b.system.wounds.value=-2;await advanceTime([b],24*7,{},log);assert.equal(b.system.wounds.value,-2,'критический сам не лечится');
  b.system.fatigue.value=3;b.flags.koronus.statDamage={s:3};await advanceTime([b],2,{rest:new Set([b.uuid])},log);
  assert.equal(b.system.fatigue.value,1);assert.equal(b.flags.koronus.statDamage.s,1);
  await advanceTime([b],8,{rest:new Set([b.uuid])},log);assert.equal(b.system.fatigue.value,0);
});
test('extended care: success doubles healing plus degrees',async()=>{
  dmg(6);queue.push(1);const log=W.createEventLog();await advanceTime([a,b],24,{care:{[b.uuid]:a.uuid}},log);
  assert.ok(b.system.wounds.max-b.system.wounds.value<=4,log.lines.join(' '));
});
