import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as BF from '../scripts/battlefield.mjs';
import {gearProfile} from '../scripts/army-gear.mjs';

const grid=(cols=24,rows=16,size=100)=>{const out=[];for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)out.push({key:`${c},${r}`,x:c*size*0.866+(r%2?size*0.433:0),y:r*size*0.75});return out;};
test('шаги по высотам: перепад 1 — можно, больше — только кошка (всё движение), вниз — гравишют',()=>{
  assert.equal(BF.stepAllowed(0,1),'ok');assert.equal(BF.stepAllowed(1,-1),'blocked');
  assert.equal(BF.stepAllowed(0,3,{climb:true}),'climb');assert.equal(BF.stepAllowed(3,-4,{gravChute:true}),'ok');
  assert.equal(BF.stepAllowed(-4,0,{gravChute:true}),'blocked');
  assert.ok(BF.needsBelay(3,4));assert.ok(!BF.needsBelay(4,4));
});
test('высота в бою и погода',()=>{
  assert.equal(BF.heightRangeBonus(2,0),1);assert.equal(BF.heightDamage(1,0),1);assert.equal(BF.heightDamage(0,2),-1);assert.equal(BF.heightDamage(0,1),0);
  assert.ok(BF.heightBlocksSight(3,0,2));assert.ok(!BF.heightBlocksSight(2,0,2));
  assert.equal(BF.weatherRange(5,'dust'),3);assert.equal(BF.weatherRange(2,'dust'),1);assert.equal(BF.weatherRange(1,'dust',true),1);
  assert.equal(BF.weatherRange(8,'wind'),7);assert.equal(BF.weatherRange(5,'wind'),5);
});
test('генератор: горы дают высоты, болото — зоны, края ровные и без урона, повторяемость по seed',()=>{
  const cells=grid();
  const m=BF.generateField(cells,{center:'m',seed:7}),s=BF.generateField(cells,{center:'s',seed:7});
  const hs=Object.values(m.cells).map(c=>c.h);assert.ok(Math.max(...hs)>=2);
  assert.ok(Object.values(s.cells).some(c=>['swamp','water','quicksand'].includes(c.z)));
  for(const f of [m,s])for(const [k,c] of Object.entries(f.cells)){assert.ok(c.h>=-4&&c.h<=4);}
  assert.deepEqual(BF.generateField(cells,{center:'m',seed:7}),m);
  assert.ok(BF.WEATHER[m.weather]);
  const edge=cells.filter(c=>c.x<150||c.x>cells.at(-1).x-150).map(c=>m.cells[c.key]).filter(Boolean);
  assert.ok(edge.every(c=>Math.abs(c.h)<=1&&!BF.DAMAGE_ZONES.includes(c.z)));
});
test('соседние гексы глобальной карты заходят на края поля',()=>{
  const cells=grid(),f=BF.generateField(cells,{center:'p',neighbors:['l','l','l','l','l','l'],seed:3});
  assert.ok(Object.values(f.cells).some(c=>c.z==='lava'||c.h>0));
});
test('снаряжение мобильности',()=>{
  const p=gearProfile({gear:['Прыжковый ранец','Кошка','Страховка','Гравишют']});
  assert.equal(p.jump,3);assert.ok(p.climb&&p.belay&&p.gravChute);
});
