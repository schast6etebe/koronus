import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,ta,tb,queue,W,gm} from './helpers/equipment-world.mjs';
import {hovering,coilCharge} from '../talents/mechanicus.mjs';
beforeEach(()=>{game.combat=null;game.user={...gm,targets:new Set()};});
test('Gun Blessing clears jams on own weapons and allies within 10 m',async()=>{
  a.flags.koronus.talents={g:{name:'Благословение оружия'}};
  a.flags.koronus.combatData.weapons=[{id:'g1',name:'Лазпистолет',kind:'ranged',jammed:true,traits:[],modes:{single:true},shots:{}}];
  tb.x=500;b.flags.koronus.combatData.weapons=[{id:'g2',name:'Болтер',kind:'ranged',jammed:true,traits:[],modes:{single:true},shots:{}}];
  queue.push(5);const {useTalent}=await import('../talents/runtime.mjs');const out=await useTalent(a,{id:'gunBlessing'},'gb',gm);
  assert.equal(W.record(a).weapons[0].jammed,false);assert.equal(W.record(b).weapons[0].jammed,false,out.lines.join(' '));
});
test('Maglev Grace drains the coil; Transcendence uses half',async()=>{
  a.flags.koronus.talents={g:{name:'Магнитная благодать'},t:{name:'Магнитное вознесение'}};
  const {useTalent}=await import('../talents/runtime.mjs');queue.push(5);
  await useTalent(a,{id:'maglevGrace'},'m1',gm);assert.ok(hovering(a));assert.equal(coilCharge(a),0);
  await assert.rejects(()=>useTalent(a,{id:'maglevTranscendence'},'m2',gm),/разряжена/);
  await a.setFlag('koronus','maglevCoil',1);queue.push(5,5);await useTalent(a,{id:'maglevTranscendence'},'m3',gm);assert.equal(coilCharge(a),0.5);
});
