import test from 'node:test';
import assert from 'node:assert/strict';
import {BOOK_WEAPONS,weaponFromBook} from '../weapons/catalog.mjs';
import {AMMUNITION} from '../weapons/ammunition.mjs';
import {CORE_SPECIAL_AMMUNITION} from '../weapons/core-special-ammunition.mjs';
import {STORM_WEAPONS} from '../weapons/storm-catalog.mjs';
import {STORM_GRENADES} from '../weapons/storm-ammunition.mjs';
import {BLACK_MARKET_WEAPONS,TAU_WEAPONS} from '../weapons/additional-catalog.mjs';
import {BESTIARY_WEAPONS} from '../weapons/bestiary-catalog.mjs';
import {WEAPON_PROPERTIES,PROPERTY_BY_ID,effectiveIds,toggleProperty} from '../weapons/registry.mjs';
import {WEAPON_UPGRADES,toggleUpgrade,effectiveWeapon,upgradeIssue,upgradeAttackBonus} from '../weapons/upgrades.mjs';
const book=name=>weaponFromBook(BOOK_WEAPONS.find(row=>row.name===name),name);

test('personal-weapon tables retain every distinct catalogued profile and the shared Tau and Bestiary rows',()=>{
  // 0.51: +3 из «Руководства по персонажам-оркам» (Испепелила с ближним профилем, Потрясная шоковая пушка).
  // 0.115.0: +52 из «Веры и монеты» и «Звёзд неравенства».
  // 0.127.0: +67 из Only War (базовая, «Молот Императора», «Щит Человечества»).
  assert.equal(BOOK_WEAPONS.length,409);
  assert.equal(new Set(BOOK_WEAPONS.map(row=>row.name)).size,409);
  for(const name of ['Медный громоотвод','Сквиговый нож с Бивня'])assert.ok(BOOK_WEAPONS.some(row=>row.name===name&&row.book==='Руководство по персонажам-оркам'),name);
  assert.equal(STORM_WEAPONS.length+STORM_GRENADES.length,102);
  assert.ok(BOOK_WEAPONS.some(row=>row.name==='Тяжёлый паутиномёт'));
  assert.equal(BLACK_MARKET_WEAPONS.length,40);
  assert.equal(TAU_WEAPONS.length,18);
  assert.equal(BESTIARY_WEAPONS.length,18);
  for(const name of ['Большое стреляло','Выжигала','Гротский взрывострел','Орочья ракетница','Смертострел','Стильный ствол','Шоковая пушка орков','Большое рубило','Гротогон','Силовая клешня','Танкрывалка','Воющая винтовка','Лучевая рад-пушка','Остромёт','Радиационный топор','Стращатель рак’голов','Эфирный клинок','Эфирное копьё','Эфирный хлыст','Световой пистолет стриксидов','Световая винтовка стриксидов','Жгучая пушка','Эфирная винтовка'])assert.ok(BOOK_WEAPONS.some(row=>row.name===name),`Бестиарий: ${name}`);
  for(const name of ['Дальнобойная импульсная винтовка','Импульсная винтовка','Импульсный карабин','Импульсный пистолет','Ионная винтовка','Круутская охотничья винтовка','Рельсовая винтовка','Фотонная граната тау','Ионный ускоритель','Ионный циклобластер','Катапульта разделяющегося боеприпаса','Комплекс «умных» ракет','Перчатка-онагр','Плазменная винтовка тау','Ракетный пусковой контейнер','Ракетный пусковой контейнер большой мощности','Скорострельная пушка','Тяжёлая рельсовая винтовка','Тяжёлая скорострельная пушка','Фазированная ионная пушка','Фузионный бластер','Фузионный каскад','Фузионный клинок'])assert.ok(BOOK_WEAPONS.some(row=>row.name===name),`Тау: ${name}`);
});

test('all nine core unusual rounds from table 5-11 are selectable as carried stock profiles',()=>{
  assert.equal(CORE_SPECIAL_AMMUNITION.length,9);
  assert.deepEqual(CORE_SPECIAL_AMMUNITION.map(row=>row.name),['Болты «Буря»','Бронебойные пули','Взрывные стрелы или болты','Патроны «Ампутатор»','Патроны «Инферно»','Патроны «Кровопийца»','Пробивные заряды','Пули «Дум-дум»','Разрывные пули']);
  for(const row of CORE_SPECIAL_AMMUNITION){assert.equal(AMMUNITION.find(profile=>profile.id===row.id),row);assert.ok(row.notes&&row.applies&&row.table==='5-11');}
});

test('all Storm armorer upgrades and all nine Ork fittings appear without losing existing upgrades',()=>{
  const ids=new Set(WEAPON_UPGRADES.map(row=>row.id));
  for(const id of ['stormEmergencyValves','stormToxinSprayer','stormExterminator','orkBigMagazine','orkBigBarrel','orkSparkyBits','orkCombiShoota','orkRedLight','orkSpikes','orkMoreShootiness','orkLoudener','orkCustomWork'])assert.ok(ids.has(id),id);
  const ork=book('Большое стреляло');
  assert.equal(upgradeIssue(ork,'orkBigMagazine'),'');
  assert.ok(upgradeIssue(book('Лазган'),'orkBigMagazine'));
  let altered=toggleUpgrade(toggleUpgrade(ork,'orkBigMagazine'),'orkBigBarrel');
  assert.equal(effectiveWeapon(altered).ammoMax,80);
  assert.equal(effectiveWeapon(altered).range,90);
  assert.equal(effectiveWeapon(altered).weight,6*1.5+2.5);
  altered=toggleUpgrade(altered,'orkRedLight');
  assert.equal(upgradeAttackBonus(altered),10);
  const axe=toggleUpgrade(book('Большое рубило'),'orkSparkyBits');
  assert.ok(effectiveIds(axe).has('shocking'));
});

test('Tau special qualities are selectable and preserved on templates, including X values',()=>{
  assert.equal(WEAPON_PROPERTIES.length,32);
  for(const id of ['felling','proven','overcharge','gyroStabilized','special'])assert.ok(PROPERTY_BY_ID[id]);
  const rail=book('Рельсовая винтовка');
  assert.ok(rail.traits.includes('felling')&&rail.traits.includes('proven'));
  assert.equal(rail.propertyParameters.proven,2);
  const heavy=book('Тяжёлая рельсовая винтовка');
  assert.equal(heavy.propertyParameters.proven,3);
  const ion=book('Ионная винтовка');
  assert.ok(ion.traits.includes('overcharge'));
  assert.equal(ion.propertyParameters.overcharge,6);
  const pulse=book('Импульсная винтовка');
  assert.ok(effectiveIds(pulse).has('gyroStabilized'));
  const removed=toggleProperty(pulse,'gyroStabilized');
  assert.equal(removed.gyroStabilized,false);
  assert.ok(!effectiveIds(removed).has('gyroStabilized'));
  assert.ok(book('Эфирный клинок').traits.includes('special'));
});
