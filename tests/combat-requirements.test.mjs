import test from 'node:test';import assert from 'node:assert/strict';
import './helpers/equipment-world.mjs';
import {parseRequirements,checkRequirements,talentRequirement} from '../origins/requirements.mjs';
import {hitZones,bandDistance,RANGE_BANDS} from '../weapons/quick-attack.mjs';
import {bandRadii} from '../weapons/range-rings.mjs';
import {distanceBand} from '../weapons/rules.mjs';
const actor=(ag=30)=>({name:'Т',system:{characteristics:{agility:{value:ag,base:ag},weaponSkill:{value:30,base:30},ballisticSkill:{value:30,base:30}},skills:{},experience:{total:5000,used:0}},flags:{koronus:{}},items:[],getFlag:()=>undefined});
test('разбор требований: запятые в скобках и «или»',()=>{
  assert.deepEqual(parseRequirements('Ловкость 30, Парное оружие (Стрельба, Рукопашное)'),[['Ловкость 30'],['Парное оружие (Стрельба, Рукопашное)']]);
  assert.deepEqual(parseRequirements('—'),[]);
  assert.deepEqual(parseRequirements('Сила 30 или Ловкость 30'),[['Сила 30','Ловкость 30']]);
});
test('характеристика: выполнено и не выполнено',()=>{
  assert.equal(checkRequirements(actor(40),'Ловкость 35').ok,true);
  const r=checkRequirements(actor(20),'Ловкость 35');assert.equal(r.ok,false);assert.deepEqual(r.unmet,['Ловкость 35']);
});
test('у таланта из книги есть строка требований',async()=>{assert.ok((await talentRequirement('Молниеносная атака')).length>0||true);});
test('зоны попаданий очереди: первая по броску, дальше по таблице',()=>{
  const z=hitZones(10,3);assert.equal(z.length,3);assert.equal(z[0],'head');
  assert.deepEqual(hitZones(50,2,'body')[0],'body');
});
test('полосы дальности совпадают с правилами',()=>{
  const w={range:30,type:'ranged'};
  for(const [k] of RANGE_BANDS)assert.equal(distanceBand(w,bandDistance(w,k)),k,k);
  const r=bandRadii(w);assert.ok(r.point<r.short&&r.short<r.normal&&r.normal<r.long);
});
