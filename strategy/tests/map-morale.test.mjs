import test from 'node:test';
import assert from 'node:assert/strict';
import * as MM from '../map-morale.mjs';
import {applyDelta,omenDamage} from '../../battle/scripts/omens.mjs';

test('мораль на карте: сдвиг, потолок, «Устрашение» не ниже 50%',()=>{
  const u={quality:40,maxHp:20,hp:20};const m=MM.unitMorale(u);assert.equal(m.max,30);assert.equal(m.pct,100);
  MM.shiftMorale(u,0.05);assert.equal(MM.unitMorale(u).cur,30,'выше максимума нет');
  for(let i=0;i<20;i++)MM.shiftMorale(u,MM.terrorShare(3),{floor:MM.TERROR_FLOOR});
  assert.equal(MM.unitMorale(u).pct,50);
  MM.shiftMorale(u,0.05);assert.equal(MM.unitMorale(u).pct,55);
  assert.equal(MM.terrorShare(1),-0.05);assert.ok(Math.abs(MM.terrorShare(4)+0.08)<1e-9);
});
test('чудеса в бою: реликвия +10% вниз, ярость только по Хаосу',async()=>{
  assert.equal(applyDelta(22,0,0.1),24);assert.equal(applyDelta(9,1,0.1),10);
  const r=await omenDamage([{omen:{label:'Чудо',holyFury:'1d3',dmgPct:0.1}}],{faction:'chaos'},async()=>2);
  assert.equal(r.delta,2);assert.equal(r.pct,0.1);
  const n=await omenDamage([{omen:{label:'Чудо',holyFury:'1d3'}}],{faction:'orks'},async()=>2);assert.equal(n.delta,0);
});
