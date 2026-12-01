import test from 'node:test';
import assert from 'node:assert/strict';
import {blankMap,pickSeeds,growRegions,fortLevelOf} from '../map.mjs';
import * as ST from '../start.mjs';
import {garrisonAlive} from '../garrison.mjs';
import {colRow} from '../hexgrid.mjs';

const mk=(seed=7)=>{const m=blankMap({width:2400,height:1600,cols:40});return growRegions(m,pickSeeds(m,26,seed));};
const tpl=[{id:'g',kind:'infantry'},{id:'h',kind:'infantry'},{id:'c',kind:'lightVehicle'},{id:'r',kind:'mediumTank'},{id:'a',kind:'artillery'},{id:'f',kind:'aircraft',air:true}];
const price={g:20,h:34,c:200,r:350,a:300,f:100};
const kit={templates:tpl,priceOf:t=>price[t.id],makeUnit:t=>({id:Math.random().toString(36).slice(2),templateId:t.id,kind:t.kind,hp:10,maxHp:10})};

test('старт: только у края и не ближе 12 гексов к чужой базе', () => {
  const m=mk(),c=ST.startCandidates(m,'a');
  assert.ok(c.length>=5);assert.ok(c.every(r=>ST.edgeDistance(m.grid,r.capital)<=ST.START_EDGE));
  const inner=m.regions.find(r=>r.capital>=0&&ST.edgeDistance(m.grid,r.capital)>ST.START_EDGE);
  if(inner)assert.match(ST.startError(m,'a',inner.id),/края/);
  const r=ST.claimStart(m,'a',c[0].id,kit).region;
  assert.equal(r.building,'base');assert.equal(fortLevelOf(r),5);
  assert.match(ST.startError(m,'a',c[1].id),/уже выбрана/);
  assert.ok(ST.startCandidates(m,'b').every(x=>x.id!==r.id));
});
test('старт: гарнизон 20 отрядов из самых дешёвых шаблонов, без авиации', () => {
  const m=mk(),c=ST.startCandidates(m,'a'),{region:r,filled}=ST.claimStart(m,'a',c[0].id,kit);
  assert.deepEqual(filled,{infantry:13,tank:5,artillery:2});
  const g=garrisonAlive(r);assert.equal(g.length,20);
  assert.ok(g.filter(u=>u.slot==='infantry').every(u=>u.templateId==='g'));
  assert.ok(g.filter(u=>u.slot==='tank').every(u=>u.templateId==='c'));
});
test('отмена старта ведущим: регион ничейный, укрепление 1, можно выбрать снова', () => {
  const m=mk(),c=ST.startCandidates(m,'a');ST.claimStart(m,'a',c[0].id,kit);
  const r=ST.cancelStart(m,'a');assert.equal(r.owner,'');assert.equal(r.building,'');assert.equal(fortLevelOf(r),1);assert.ok(!r.garrison);
  assert.equal(ST.startError(m,'a',c[0].id),'');assert.throws(()=>ST.cancelStart(m,'a'),/нет стартовой базы/);
});
test('сид карты меняет регионы', () => {
  const a=mk(7).regions.map(r=>r.capital).join(),b=mk(11).regions.map(r=>r.capital).join();assert.notEqual(a,b);
  assert.ok(colRow(mk().grid,0).col===0);
});
test('базовые отряды гарнизона: заданные по фракции важнее дешёвых', () => {
  const p=ST.garrisonPicks(tpl,t=>price[t.id],{tank:'r'});assert.equal(p.tank.id,'r');assert.equal(p.infantry.id,'g');
  assert.equal(ST.garrisonPicks(tpl,t=>price[t.id],{tank:'нет'}).tank.id,'c');
  assert.deepEqual(Object.keys(ST.START_GARRISON),['rogue-trader','orks','chaos']);
});
test('карта с точками интереса: экспорт и импорт (ледяной мир)', async () => {
  const M=await import('../map.mjs');const fs=await import('node:fs');
  const m=M.importMap(fs.readFileSync(new URL('../../maps/ice-world.json',import.meta.url),'utf8'));
  assert.equal(m.regions.length,22);assert.equal(m.pois.length,8);assert.ok(m.pois.every(p=>p.discovered.length===0));
  const again=M.importMap(M.exportMap(m));assert.equal(again.pois.length,8);assert.equal(again.terrain,m.terrain);
});
