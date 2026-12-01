import {test} from 'node:test';
import assert from 'node:assert/strict';
import {editXpEntry,deleteXpEntry,entryEffect} from '../core/advance.mjs';
// Записи траты опыта: правка цены пересчитывает потраченное, удаление возвращает опыт и снимает эффект.
let form={},confirm=true,warn=[];
globalThis.foundry={utils:{escapeHTML:s=>s},applications:{api:{DialogV2:{input:async()=>form,confirm:async()=>confirm}}}};
globalThis.ui={notifications:{warn:m=>warn.push(m)}};
const mk=history=>{const a={flags:{koronus:{xpHistory:history,talents:{t1:{name:'Мастер'}}}},system:{experience:{total:5000,used:1000},
  characteristics:{agility:{base:30,advance:10,modifier:0}},skills:{dodge:{advance:2}}},items:[],
  getFlag(ns,k){return this.flags[ns]?.[k];},async update(p){this.patch=p;for(const [k,v] of Object.entries(p)){if(k==='system.experience.used')this.system.experience.used=v;if(k==='flags.koronus.xpHistory')this.flags.koronus.xpHistory=v;}}};
  return a;};
test('edit changes cost delta, label and rank',async()=>{
  const a=mk([{id:'x',label:'Обучение',cost:200,rank:1,source:'Запись игрока'}]);
  form={label:'Особое обучение',cost:'350',rank:'1'};await editXpEntry(a,'x');
  assert.equal(a.system.experience.used,1150);assert.equal(a.flags.koronus.xpHistory[0].label,'Особое обучение');
  form={label:'X',cost:'99999',rank:'1'};await assert.rejects(()=>editXpEntry(a,'x'),/Не хватает опыта/);
});
test('delete refunds and reverts stat, skill and talent; old entries recognised by label',async()=>{
  const a=mk([{id:'s',label:'Ловкость +5',cost:250,rank:1,source:'Характеристика'},{id:'k',label:'x',cost:100,rank:1,source:'Умение',type:'skill',key:'dodge'},{id:'t',label:'Мастер',cost:300,rank:1,source:'Талант',grantId:'t1'},{id:'m',label:'Что-то',cost:50,rank:1,source:'Запись игрока'}]);
  assert.deepEqual(entryEffect(a.flags.koronus.xpHistory[0]),{type:'stat',key:'ag'});
  await deleteXpEntry(a,'s');assert.equal(a.patch['system.characteristics.agility.advance'],5);assert.equal(a.system.experience.used,750);
  await deleteXpEntry(a,'t');assert.ok('flags.koronus.talents.-=t1' in a.patch);assert.equal(a.flags.koronus.xpHistory.length,2);
  await deleteXpEntry(a,'m');assert.equal(a.system.experience.used,400);
  confirm=false;await deleteXpEntry(a,'k');assert.equal(a.flags.koronus.xpHistory.length,1);
  confirm=true;await deleteXpEntry(a,'k');assert.equal(a.patch['system.skills.dodge.advance'],1);assert.equal(a.flags.koronus.xpHistory.length,0);
});
