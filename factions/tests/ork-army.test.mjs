import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as OA from '../scripts/ork-army.mjs';
import {templateToUnit,ALL_ROSTER_BY_ID} from '../../battle/scripts/roster.mjs';
import {gearProfile} from '../../battle/scripts/army-gear.mjs';

const boyz=()=>({...templateToUnit(ALL_ROSTER_BY_ID['ork-boyz'],'orks'),id:'u1',name:'Бойз',designName:'Бойз',status:'active'});
test('древо эволюций: из Бойз — пехота, из Нобз — техника, Грототанки из гретчинов, цепочки титанов',()=>{
  const from=id=>OA.evolutionsOf(id).map(e=>e.id);
  assert.ok(from('ork-boyz').includes('ork-nobz')&&from('ork-boyz').includes('ork-painboy'));
  assert.ok(from('ork-nobz').includes('ork-trukk')&&from('ork-nobz').includes('ork-gorkanaft'));
  assert.deepEqual(from('ork-gretchin'),['ork-grot-tanks']);assert.deepEqual(from('ork-stompa'),['ork-gargant']);
});
test('эволюция: платят зубы и металл, снаряжение ступени меняется, купленное совпавшее теряется, улучшения остаются',()=>{
  const data={resources:{teeth:100,orkMetal:50}},u={...boyz(),gear:['Прыжковый ранец','Медицинская сумка'],upgrades:['ork:dakka:1'],activeUpgrades:['ork:dakka:1']};
  const r=OA.evolveUnit(data,u,'ork-stormboyz');
  assert.equal(data.resources.teeth,65);assert.equal(data.resources.orkMetal,45);
  assert.deepEqual(r.unit.baseGear,['Ракетный ранец']);assert.deepEqual(r.unit.gear,['Медицинская сумка']);assert.deepEqual(r.lost,['Прыжковый ранец']);
  assert.deepEqual(r.unit.upgrades,['ork:dakka:1']);assert.equal(r.unit.templateId,'ork-stormboyz');assert.equal(r.unit.name,'Штурмбойз');
  assert.equal(gearProfile(r.unit).jump,3);
  assert.throws(()=>OA.evolveUnit({resources:{teeth:1,orkMetal:0}},boyz(),'ork-nobz'),/Нужно/);
  assert.throws(()=>OA.evolveUnit(data,boyz(),'ork-meganobz'),/только из/);
  const v=OA.evolveUnit({resources:{teeth:999,orkMetal:999}},{...OA.evolveUnit({resources:{teeth:999,orkMetal:999}},boyz(),'ork-nobz').unit,gear:['Медицинская сумка']},'ork-trukk');
  assert.deepEqual(v.unit.gear,[]);assert.deepEqual(v.lost,['Медицинская сумка']);
});
test('улучшения за металл: простые дорожают на 5, слоты ВАААГХ',()=>{
  const data={resources:{orkMetal:100},orkMechanics:{waaaghLevel:1}};
  let u=boyz();u=OA.buyOrkUpgrade(data,u,'dakka').unit;assert.equal(data.resources.orkMetal,85);
  assert.equal(OA.orkUpgradeCost(u,'dakka'),20);
  assert.throws(()=>OA.buyOrkUpgrade(data,u,'dakka'),/слотов/);
});
test('снаряжение за металл и низшая каста',()=>{
  const data={resources:{orkMetal:10}},u={...boyz(),baseGear:['Магнокль']};
  const r=OA.buyOrkGear(data,u,'Ауспик или сканер');assert.equal(data.resources.orkMetal,1);assert.deepEqual(r.unit.gear,['Нюх-трещалка']);
  assert.throws(()=>OA.buyOrkGear(data,u,'Магнокль'),/эволюции/);
  const units=Array.from({length:4},()=>({templateId:'ork-gretchin'}));
  assert.match(OA.lowCasteError(units,'ork-gretchin'),/не больше 4/);assert.equal(OA.lowCasteError([],'ork-snoriki'),null);
  assert.match(OA.lowCasteError([],'ork-nobz'),/не покупают/);
});
test('сбор ВАААГХ: раз в 10 ходов 10% от живых и погибших, остаток копится',()=>{
  let m={seen:Array.from({length:25},(_,i)=>'d'+i)};
  let r=OA.orkMuster(m,['a','b','c','d','e'],9);assert.equal(r.boyz,0);
  r=OA.orkMuster(r.muster,['a','b','c','d','e'],10);assert.equal(r.boyz,3);assert.equal(r.muster.acc,0);
  r=OA.orkMuster(r.muster,['a'],10);assert.equal(r.boyz,0);
  r=OA.orkMuster({seen:[]},Array.from({length:7},(_,i)=>'x'+i),20);assert.equal(r.boyz,0);assert.equal(r.muster.acc,35);
});
test('обменник орков: курс по умолчанию и от ведущего, тратится только обменянное',()=>{
  const data={resources:{teeth:10,orkMetal:5}};
  assert.deepEqual(OA.exchangeRates(data),{metalToTeeth:2,teethToMetal:3,mood:1,base:{metalToTeeth:2,teethToMetal:3}});
  assert.equal(OA.exchangeMood({},6),1.3,'без обменов курс растёт с начала кампании');
  // 5 металла: 2+1.98+1.96+1.94+1.92 = 9.8 → 9 зубов; настроение 0.95
  assert.deepEqual(OA.orkExchange(data,'metal',5,0),{give:'metal',spend:5,got:9,mood:0.95});assert.deepEqual(data.resources,{teeth:19,orkMetal:0});
  // тот же ход: курс хуже (3/0.95≈3.16 зуба за металл)
  assert.equal(OA.exchangeRates(data,0).teethToMetal,3.16);
  // 10 ходов тишины: 0.95+0.5 → потолок 1.5
  assert.equal(OA.exchangeMood(data,10),1.45);assert.equal(OA.exchangeMood(data,30),1.5);
  const r=OA.orkExchange(data,'teeth',10,30);assert.equal(r.got,4);assert.ok(r.spend<=10);
  assert.throws(()=>OA.orkExchange(data,'metal',9,30),/только 4/);
  // нижний предел 0.5
  const d2={resources:{orkMetal:500,teeth:0}};OA.orkExchange(d2,'metal',200,0);assert.equal(d2.orkMechanics.exchange.mood,0.5);
  d2.orkMechanics.exchange.metalToTeeth=5;assert.equal(OA.exchangeRates(d2,0).metalToTeeth,2.5);
});
test('хорошая драка: только здоровая армия вне боя, −50% хитов от максимума, 1d4×5 зубов без низшей касты, раз в 10 ходов',()=>{
  const u=(id,tid,hp=10)=>({id,templateId:tid,hp,maxHp:10});
  const army={units:[u('a','ork-boyz'),u('b','ork-nobz'),u('c','ork-gretchin')]};
  const r=OA.orkBrawl(army,5,()=>0.99);
  assert.deepEqual(r.army.units.map(x=>x.hp),[5,5,5]);assert.equal(r.teeth,40);assert.equal(r.army.brawlTurn,5);
  assert.match(OA.brawlError(r.army,6),/ранены|ходу 15/);
  assert.match(OA.brawlError({...army,brawlTurn:5},14),/ходу 15/);
  assert.equal(OA.brawlError({...army,brawlTurn:5},15),'');
  assert.match(OA.brawlError({...army,engaged:'x'},20),/в бою/);
});
