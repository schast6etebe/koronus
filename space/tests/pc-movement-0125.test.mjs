import test from 'node:test';
import assert from 'node:assert/strict';
import {pcLimits,pcInvalid,pcInertia} from '../rules.mjs';
import {pcManeuverOptions} from '../preview.mjs';
const ship=(hullClass,speed,man=0)=>({hullClass,base:{speed,manoeuvrability:man,detection:10,shields:1},components:[],effects:{}});
test('ПК-движение: путь от половины до полной скорости, инерция по классу', () => {
  assert.deepEqual(pcLimits(ship('cruiser',6)),{min:3,max:6,inertia:3,step:45,canTurn:true});
  assert.equal(pcInertia(ship('frigate',9,25)),1);
  assert.equal(pcInertia(ship('grandCruiser',5,-15)),5);
});
test('ПК-движение: проверка поворотов', () => {
  const s=ship('cruiser',6);
  assert.equal(pcInvalid(s,{dist:6,turns:[{at:3,delta:45}]}),null);
  assert.match(pcInvalid(s,{dist:6,turns:[{at:2,delta:45}]}),/по прямой 3/);
  assert.match(pcInvalid(s,{dist:6,turns:[{at:3,delta:45},{at:5,delta:45}]}),/по прямой 3/);
  assert.match(pcInvalid(s,{dist:2}),/от 3 до 6/);
  assert.match(pcInvalid(s,{dist:6,turns:[{at:4,delta:90}]}),/45/);
});
test('ПК-движение: варианты без тестов, все пути допустимы', () => {
  const s=ship('frigate',8,20),opts=pcManeuverOptions(s,{x:20,y:20},90,{cols:60,rows:60});
  assert.ok(opts.length>10);
  assert.ok(opts.every(o=>o.mod==null&&o.difficulty.key==='free'));
  assert.ok(opts.every(o=>pcInvalid(s,o.input)===null));
  assert.ok(opts.some(o=>o.turns.length>=2),'фрегат может повернуть несколько раз');
});
