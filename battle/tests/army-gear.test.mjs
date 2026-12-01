import test from 'node:test';import assert from 'node:assert/strict';
import {gearProfile,gearErrors,gearPrice,stealthMoveLimit,gasCheck,mergeOrkGear,markBonus,findGear} from '../scripts/army-gear.mjs';
const unit=(gear,improvements=[])=>({kind:'infantry',gear,improvements});
test('невидимость: +1 уровень за предмет, молчун и покров усиливают, предел 6',()=>{
  assert.equal(gearProfile(unit(['Ночной плащ'])).stealthLevel,1);
  assert.equal(gearProfile(unit(['Молчун'])).stealthLevel,0);
  assert.equal(gearProfile(unit(['Ночной плащ','Хамелеолиновый плащ','Молчун'],['Ночной покров'])).stealthLevel,4);
  assert.equal(gearProfile(unit(['Синтекожа','Ночной плащ','Хамелеолиновый плащ','Голокостюм','Молчун'],['Ночной покров'])).stealthLevel,6);
  assert.equal(gearProfile({...unit(['Ночной плащ','Молчун','Голокостюм']),stealthBase:4}).stealthLevel,6);
});
test('скорость в невидимости: ½ → ¾ → полная +1',()=>{assert.equal(stealthMoveLimit(4,0),2);assert.equal(stealthMoveLimit(4,1),3);assert.equal(stealthMoveLimit(3,2),3);assert.equal(stealthMoveLimit(4,3),5);});
test('обнаружение: лучший радиус + 1 за каждый ещё один вид, один вид не складывается',()=>{
  assert.equal(gearProfile(unit(['Ауспик «Локк»','Фотовизор'])).detectRadius,3);
  assert.equal(gearProfile(unit(['Ауспик','Визор хищника','Фотовизор'])).detectRadius,2);
  assert.equal(gearProfile({...unit(['Эфирные очки','Ауспик']),weapon:{scope:true}}).detectRadius,4);
  assert.equal(gearProfile(unit(['Ауспик'],['Датчик захвата цели'])).detectRadius,2);
});
test('ограничения набора',()=>{
  assert.match(gearErrors(['Ночной плащ','Ночной плащ']).join(),/повторы/);
  assert.match(gearErrors(['Респиратор','Фильтры-затычки']).join(),/один вариант/);
  assert.match(gearErrors(['Ночной плащ'],{kind:'heavyTank'}).join(),/пехоты/);
  assert.match(gearErrors(['Ночной покров','Герметичный корпус']).join(),/одного улучшения/);
  assert.deepEqual(gearErrors(['Ночной покров','Герметичный корпус'],{faction:'orks'}),[]);
  assert.match(gearErrors(['Молчун']).join(),/усиливает/);
  assert.equal(gearPrice(['Ночной плащ','Молчун','Неизвестная вещь']),9);
});
test('газ: заряды респиратора по зонам, затычки только в ход атаки, иммунитет',()=>{
  const r=gearProfile(unit(['Респиратор']));let s={};
  let x=gasCheck(r,s,{zones:2});assert.equal(x.protected,true);assert.equal(x.state.charges,3);
  x=gasCheck(r,{charges:1},{zones:2});assert.equal(x.protected,false);
  const p=gearProfile(unit(['Фильтры-затычки']));assert.equal(gasCheck(p,{},{attacked:false}).protected,false);assert.equal(gasCheck(p,{},{attacked:true,round:3}).protected,true);
  assert.equal(gasCheck(gearProfile(unit(['Корабельный аварийный набор'])),{}).protected,true);
  assert.equal(gearProfile(unit(['Корабельный аварийный набор'])).damage,-3);
  assert.equal(gearProfile(unit(['Лёгочный фильтр'])).move,1);
});
test('метки и слияние орков',()=>{
  assert.equal(markBonus('mark',5),1);assert.equal(markBonus('mark',4),0);assert.equal(markBonus('improved',4),1);
  assert.deepEqual(mergeOrkGear(['Граната','Ауспик'],['Синтекожа','Ночной плащ','Голокостюм']),['Граната','Ауспик','Голокостюм']);
  assert.equal(mergeOrkGear(Array.from({length:10},(_,i)=>'g'+i),['g1','g2','g3']).length,8);
  assert.ok(findGear('ФОТОВИЗОР'));
});
import {placedMarkLevel,healAmount,apMax,isRod,gearQuality} from '../scripts/army-gear.mjs';
import {qualityOf,moralePenaltyOf} from '../scripts/omens.mjs';
import {getTurnState,makeUnit} from '../scripts/rules.mjs';
test('метка с уровнями и Хроно',()=>{
  assert.equal(markBonus({level:1},5),1);assert.equal(markBonus({level:1},4),0);
  assert.equal(markBonus({level:2},4),1);assert.equal(markBonus({level:3},4),2);assert.equal(markBonus({level:3},3),0);
  const chrono=gearProfile({gear:['Магнокль','Хроно']});
  assert.equal(placedMarkLevel('mark',chrono),2);assert.equal(placedMarkLevel('improved',chrono),3);
  assert.equal(placedMarkLevel('improved',gearProfile({gear:['Хроно','Ловчий ястреб']})),3);
});
test('медицина и ремонт',()=>{
  const med=gearProfile({gear:['Медицинская сумка','Диагностор']});
  assert.equal(healAmount(med.heal,med),15);
  const plus=gearProfile({gear:['Улучшенная медицинская сумка','Диагностор']});assert.equal(healAmount(plus.heal,plus),30);
  const tool=gearProfile({gear:['Комбиинструмент','Диагностор']});assert.equal(healAmount(tool.repair,tool),15);
  assert.ok(gearErrors(['Медицинская сумка','Улучшенная медицинская сумка']).length);
  assert.deepEqual(gearErrors(['Комбиинструмент'],{kind:'heavyTank'}),[]);
  assert.ok(gearErrors(['Медицинская сумка'],{kind:'heavyTank'}).length);
  assert.equal(gearPrice(['Медицинская сумка','Улучшенная медицинская сумка','Диагностор','Инъектор','Комбиинструмент']),45);
});
test('техника — 3 ОД, пехота — 2',()=>{
  assert.equal(apMax({kind:'infantry'}),2);assert.equal(apMax({kind:'mediumTank'}),3);
  assert.deepEqual(getTurnState(null,1,3),{round:1,ap:3,moves:0,attacked:false});
  assert.equal(getTurnState({round:1,ap:3},1,3).ap,3);
});
test('связь: вокс к мастерству, взаимоисключение, жезл',()=>{
  assert.equal(gearQuality({gear:['Вокс-бусина']}),10);assert.equal(gearQuality({gear:['Вокс-вещатель']}),15);
  assert.ok(gearErrors(['Вокс-бусина','Вокс-вещатель']).length);
  assert.equal(qualityOf({quality:40,gear:['Вокс-вещатель']}),55);assert.equal(qualityOf({quality:95,gear:['Вокс-вещатель']}),100);
  assert.ok(isRod('Жезл лорда-капитана'));assert.ok(!isRod('Жезл'));
  assert.equal(moralePenaltyOf({quality:40,maxHp:20,moralePenalty:10,moraleBoost:15}),-5);
  const u=makeUnit({kind:'infantry',mark:{type:'mark',level:2},medUsed:true});assert.deepEqual(u.mark,{type:'mark',level:2});assert.equal(u.medUsed,true);
});
test('броня, щиты, поля и метка 4-го уровня',async()=>{
  const {gearProfile:gp,gearErrors:ge,markBonus:mb,placedMarkLevel:pl,FIELD_OVERLOAD}=await import('../scripts/army-gear.mjs');
  const p=gp({gear:['Силовая броня']});assert.equal(p.armorValue,8);assert.equal(p.gas.mode,'immune');assert.equal(p.detectRadius,1);
  assert.equal(gp({gear:['Сетчатая броня']}).move,1);assert.equal(gp({gear:['Терминаторская броня']}).move,-1);
  assert.equal(gp({gear:['Разведброня тау']}).stealthLevel,4);assert.equal(gp({gear:['Разведброня тау','Ночной плащ','Молчун']}).stealthLevel,6);
  assert.ok(ge(['Флак-броня','Панцирная броня']).length);assert.ok(ge(['Боевой щит','Штурмовой щит']).length);assert.ok(ge(['Комбинезон из синтекожи','Разведброня тау']).length);
  assert.equal(gp({gear:['Отражающее поле']}).field,30);assert.equal(FIELD_OVERLOAD.common,10);
  assert.equal(mb({level:4},3),2);assert.equal(mb({level:4},2),0);assert.equal(pl('improved',{markBoost:2}),4);
});

test('лорные ограничения, лимит снаряжения машины и элита', async () => {
  const G = await import('../scripts/army-gear.mjs');
  const W = await import('../scripts/army-weapons.mjs');
  const e = (lines, o) => G.gearErrors(lines, o);
  assert.match(e(['Демоническая одержимость'], { kind: 'heavyTank', faction: '' }).join(), /не для этой фракции/);
  assert.deepEqual(e(['Демоническая одержимость'], { kind: 'heavyTank', faction: 'chaos' }), []);
  assert.match(e(['Улучшенная связь'], { kind: 'mediumTank', faction: 'orks' }).join(), /не для этой фракции/);
  assert.match(e(['Керамитовое покрытие'], { kind: 'heavyTank', faction: '', templateId: 'rt-russ' }).join(), /только Астартес/);
  assert.deepEqual(e(['Керамитовое покрытие'], { kind: 'heavyTank', faction: 'chaos', templateId: 'chaos-helbrute' }), []);
  const five = ['Дымовые пусковые', 'Бульдозерный отвал', 'Прожектор', 'Маскировочная сеть', 'Гусеничные щитки'];
  assert.match(e(five, { kind: 'heavyTank' }).join(), /не больше 4/);
  assert.deepEqual(e(five, { kind: 'heavyTank', elite: true }), []);
  assert.deepEqual(e(five, { kind: 'heavyTank', faction: 'orks' }), []);
  assert.deepEqual(e(['Дымовые пусковые', 'Прожектор', 'Ветеранский экипаж', 'Бульдозерный отвал', 'Маскировочная сеть'], { kind: 'heavyTank' }), []);
  assert.match(e(['Реликтовое качество оружия'], { kind: 'infantry' }).join(), /элитных/);
  assert.deepEqual(e(['Реликтовое качество оружия'], { kind: 'infantry', elite: true }), []);
  const p = W.weaponProfile({ weapon: { name: 'Лазган' }, gear: ['Реликтовое качество оружия'] });
  assert.equal(p.die, 12); assert.equal(p.damageBonus, 2); assert.equal(p.penBonus, 1);
  const gp = G.gearProfile({ kind: 'heavyTank', gear: ['Минный трал', 'Модификация для бездорожья', 'Улучшенная связь', 'Клинки-уничтожители'] });
  assert.ok(gp.minePlough && gp.roughTerrain); assert.equal(gp.commandAura, 1); assert.equal(gp.ramInfantry, 2);
});
test('шоковая перчатка: «Шок» только оружию ближнего боя', async () => {
  const W = await import('../scripts/army-weapons.mjs');
  const melee = W.weaponProfile({ kind: 'infantry', gear: ['Шоковая перчатка'], weapon: { name: 'Цепной меч', range: 1 } });
  assert.ok(melee.features.has('shock'));
  assert.ok(W.hitEffects(melee, { shockRoll: 3 }).stun); assert.ok(!W.hitEffects(melee, { shockRoll: 4 }).stun);
  const ranged = W.weaponProfile({ kind: 'infantry', gear: ['Шоковая перчатка'], weapon: { name: 'Лазган', range: 5 } });
  assert.ok(!ranged.features.has('shock'));
});
