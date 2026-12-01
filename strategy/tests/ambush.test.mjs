import test from 'node:test';
import assert from 'node:assert/strict';
import * as AM from '../ambush.mjs';
import {blankMap} from '../map.mjs';

test('шанс заметить засаду: местность, размер, скрытность, восприятие/2, Карреон −20, артефакт +100, без пределов', () => {
  assert.equal(AM.spotChance({terrain:'p',units:10,stealth:40}),40);
  assert.equal(AM.spotChance({terrain:'f',units:4}),15);
  assert.equal(AM.spotChance({terrain:'h',units:8,perception:35}),57);
  assert.equal(AM.spotChance({terrain:'f',units:3,stealth:60}),-45);
  assert.equal(AM.spotChance({terrain:'f',units:3,carreon:true}),-5);
  assert.equal(AM.spotChance({terrain:'f',units:3,stealth:60,artifact:true}),55);
});
test('броски: только чужие армии в 2 гексах, раскрытые не бросают', () => {
  const m=blankMap({width:1200,height:800,cols:20});m.terrain='p'.repeat(m.grid.cols*m.grid.rows);
  const u=n=>Array.from({length:n},()=>({hp:5}));
  const forces=[{jid:'a',armies:[{id:'x',name:'Засада',hex:45,ambush:'army',units:u(4)}]},{jid:'b',armies:[{id:'y',name:'Близко',hex:46,units:u(2)},{id:'z',name:'Далеко',hex:5,units:u(2)}]}];
  let c=AM.ambushChecks(m,forces,{roll:()=>50});assert.equal(c.length,1);assert.equal(c[0].by,'Близко');assert.equal(c[0].chance,70);assert.ok(c[0].seen);
  c=AM.ambushChecks(m,forces,{roll:()=>90});assert.ok(!c[0].seen);
  assert.equal(AM.ambushChecks(m,forces,{revealed:()=>true}).length,0);
  assert.equal(AM.ambushChecks(m,forces,{stealthOf:()=>60,roll:()=>11})[0].seen,false);
  assert.equal(AM.ambushChecks(m,forces,{perceptionOf:id=>id==='y'?40:0,roll:()=>1})[0].chance,90);
});
test('кража данных — только у героев Дон Карреона (rt3); пеленг раз в 10 ходов', async () => {
  const H=await import('../heroes.mjs');const h={role:'scholar'};
  assert.ok(!H.heroActions(h).includes('stealSignal'));assert.ok(H.heroActions(h,{slot:'rt3'}).includes('stealSignal'));
  assert.match(H.canAct(h,'stealSignal',5,0,{slot:'rt1'}),/недоступно/);
  assert.match(H.canAct({...h,lastUsed:{signal:3}},'signal',8,0),/раз в 10/);
});
test('пеленг: роль с навыком — везде; остальные — только у своего пеленгатора', async () => {
  const H=await import('../heroes.mjs');const s={role:'scholar'},w={role:Object.keys(H.ROLES).find(k=>!H.ROLES[k].actions.includes('signal')&&!H.ROLES[k].legacy)};
  assert.ok(H.heroActions(s).includes('signal'));assert.ok(!H.heroActions(w).includes('signal'));assert.ok(H.heroActions(w,{auspex:true}).includes('signal'));
  const {signalStageDos}=await import('../signal.mjs');assert.equal(signalStageDos({}),15);
});
