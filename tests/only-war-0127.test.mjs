import test from 'node:test';
import assert from 'node:assert/strict';
import {ONLY_WAR_WEAPONS} from '../weapons/only-war-catalog.mjs';
import {ONLY_WAR_AMMUNITION} from '../weapons/only-war-ammunition.mjs';
import {ammoChoices} from '../weapons/ammunition.mjs';
import * as catalog from '../weapons/catalog.mjs';
import {ARMORS} from '../defenses/armor-catalog.mjs';
import {FIELD_TEMPLATES} from '../defenses/field-catalog.mjs';
import {ADDITIONAL_EQUIPMENT} from '../equipment/additional-catalog.mjs';

const book=catalog.BOOK_WEAPONS;
test('Only War оружие добавлено без дублей имён с Rogue Trader',()=>{
  const names=book.map(w=>w.name);
  assert.equal(new Set(names).size,names.length);
  assert.ok(ONLY_WAR_WEAPONS.length>=60);
  for(const w of ONLY_WAR_WEAPONS){
    assert.match(w.book,/^Only War/);
    assert.ok(['Пистолет','Основное','Тяжёлое','Метательное','Холодное','Двуручное'].includes(w.weaponClass),w.name);
    assert.ok(['Ударный','Энергетический','Взрывной','Режущий'].includes(w.damageType),w.name);
    const x=catalog.weaponFromBook(w,'t');
    assert.equal(x.name,w.name);
  }
  assert.ok(names.includes('Лазган «Аккатран Mk IV»')&&names.includes('Огненная граната'));
});
test('станковое → тяжёлое с примечанием, «Лёгкое» → «Основное»',()=>{
  const g=ONLY_WAR_WEAPONS.find(w=>w.name==='Крупнокалиберная пушка');
  assert.equal(g.weaponClass,'Тяжёлое');assert.match(g.notes,/Станковое/);
  assert.equal(ONLY_WAR_WEAPONS.find(w=>w.name==='Лазмушкет').weaponClass,'Основное');
});
test('пусковое оружие Only War видит свои снаряды',()=>{
  const long=ONLY_WAR_WEAPONS.find(w=>w.launcherType==='longshot');
  assert.equal(ammoChoices(long).length,4);
  assert.ok(ammoChoices({launcherType:'heavyMortar',name:'x'}).length===4);
  assert.ok(ammoChoices({launcherType:'mortar',name:'x'}).some(a=>a.id==='owFragMine'));
  assert.ok(ammoChoices({name:'Гранатомёт'}).some(a=>a.id==='owFireGrenade'));
  const ids=ONLY_WAR_AMMUNITION.map(a=>a.id);assert.equal(new Set(ids).size,ids.length);
});
test('доспехи, поля и снаряжение Only War',()=>{
  for(const id of ['owFlakVest','owCarapaceGreaves','owCrimsonArmor','owSacredVestments'])assert.ok(ARMORS.some(a=>a.id===id),id);
  assert.ok(FIELD_TEMPLATES.some(f=>f.id==='owPowerFieldPersonal'));
  assert.ok(ADDITIONAL_EQUIPMENT.filter(e=>/^Only War/.test(e.source.book)).length>=19);
});
