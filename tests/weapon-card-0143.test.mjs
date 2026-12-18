import test from 'node:test';
import assert from 'node:assert/strict';
import {BOOK_WEAPONS,weaponFromBook} from '../weapons/catalog.mjs';
import {weaponAmmoView,quickReloadContext,upgradeChips,DEFAULT_PROFILE} from '../weapons/card-model.mjs';
import {ammoPaneMarkup,reloadBlock,tabLabels,matchesFilter,SETUP_TABS} from '../weapons/setup-markup.mjs';
import {catalogEntries,catalogFacets,filterCatalog,ownedCounts,entryPreview,statLine,rangeText,FAMILY_LABELS} from '../weapons/catalog-model.mjs';
import {roundsKey,profileKey} from '../weapons/stock.mjs';
import {toggleUpgrade} from '../weapons/upgrades.mjs';

const make=(name,extra={})=>({...weaponFromBook(BOOK_WEAPONS.find(r=>r.name===name),'w1'),...extra});
const stock=(key,quantity)=>({key,quantity,carried:true});

test('card ammo view: melee has none, plain gun shows only the meter',()=>{
  assert.equal(weaponAmmoView(make('Кулаки'),{ammunition:[]}),null);
  const gun=make('Хеллпистолет «Люций»',{ammo:10});
  const view=weaponAmmoView(gun,{ammunition:[]});
  assert.equal(view.max,40);assert.equal(view.ammo,10);assert.equal(view.pct,25);assert.equal(view.low,true);assert.equal(view.empty,false);
  assert.equal(view.hasChoice,false);assert.equal(view.options.length,0);
});

test('card ammo view: special rounds appear only with stock or when loaded, and are selectable',()=>{
  const gun=make('Болтган «Локк»',{ammo:24});
  const data={ammunition:[stock(profileKey('stormAcid'),12),stock(roundsKey(gun),30)]};
  const view=weaponAmmoView(gun,data);
  assert.equal(view.mode,'rounds');assert.equal(view.hasChoice,true);
  assert.deepEqual(view.options.map(o=>o.id),['','stormAcid']);
  assert.equal(view.options[0].reserve,30);assert.equal(view.options[1].reserve,12);
  assert.equal(view.options[0].loaded,true);assert.equal(view.options[0].selected,true);
  const next=weaponAmmoView({...gun,nextSpecialRounds:'stormAcid'},data);
  assert.equal(next.options.find(o=>o.id==='stormAcid').selected,true);assert.equal(next.selectedLabel,next.options[1].label);
  // Загруженные особые патроны остаются в списке даже с нулевым запасом.
  const loaded=weaponAmmoView({...gun,specialRounds:'stormAcid'},{ammunition:[]});
  assert.ok(loaded.options.some(o=>o.id==='stormAcid'&&o.loaded));
});

test('card ammo view: launcher profile cannot change while the magazine is not empty',()=>{
  const launcher=make('Гранатомёт «Мезоа»',{ammoProfile:'fragGrenade',ammo:3});
  const data={ammunition:[stock(profileKey('krakGrenade'),4)]};
  const view=weaponAmmoView(launcher,data);
  assert.equal(view.mode,'launcher');
  const frag=view.options.find(o=>o.id==='fragGrenade'),krak=view.options.find(o=>o.id==='krakGrenade');
  assert.equal(frag.disabled,false);assert.equal(frag.loaded,true);assert.equal(krak.disabled,true);
  const empty=weaponAmmoView({...launcher,ammo:0},data);
  assert.equal(empty.options.find(o=>o.id==='krakGrenade').disabled,false);assert.equal(empty.empty,true);
});

test('quick reload context matches the weapon kind',()=>{
  assert.deepEqual(quickReloadContext(make('Гранатомёт «Мезоа»'),'krakGrenade'),{ammoProfile:'krakGrenade'});
  assert.deepEqual(quickReloadContext(make('Гранатомёт «Мезоа»'),DEFAULT_PROFILE),{ammoProfile:''});
  assert.deepEqual(quickReloadContext(make('Болтган «Локк»'),'stormAcid'),{specialRounds:'stormAcid'});
  assert.deepEqual(quickReloadContext(make('Болтган «Локк»'),''),{specialRounds:''});
});

test('upgrade chips list installed upgrades with names',()=>{
  const gun=make('Длиннолаз');
  assert.deepEqual(upgradeChips(gun),[]);
  const fitted=toggleUpgrade(gun,'silencer');
  const chips=upgradeChips(fitted);
  assert.deepEqual(chips.map(c=>c.id),['silencer']);assert.equal(chips[0].name,'Глушитель');
});

test('ammo pane: every option is a row, reload buttons carry block reasons',()=>{
  const gun=make('Болтган «Локк»',{ammo:24});
  const data={ammunition:[stock(profileKey('stormAcid'),12),stock(roundsKey(gun),30)]};
  const html=ammoPaneMarkup(gun,data);
  assert.equal((html.match(/data-setup-reload=/g)||[]).length,2);
  assert.match(html,/заряжено/);assert.match(html,/запас 12/);
  const view=weaponAmmoView(gun,data);
  assert.match(reloadBlock(view,view.options[0]),/магазин полон/);
  assert.equal(reloadBlock(view,view.options[1]),'');
  assert.match(reloadBlock(view,{...view.options[1],reserve:0}),/Нет такого запаса/);
  assert.match(reloadBlock(view,{...view.options[1],disabled:true}),/после опустошения/);
  assert.match(ammoPaneMarkup(make('Хеллпистолет «Люций»'),{ammunition:[]}),/нет выбора боеприпасов/);
});

test('ammo pane escapes names and launcher rows offer "choose for later"',()=>{
  const launcher=make('Гранатомёт «Мезоа»',{ammo:0,name:'<b>x</b>'});
  const html=ammoPaneMarkup(launcher,{ammunition:[stock(profileKey('krakGrenade'),2)]});
  assert.ok(!html.includes('<b>x</b>'));assert.match(html,/data-setup-pick=/);
});

test('setup window tabs and filter',()=>{
  assert.deepEqual(SETUP_TABS.map(t=>t[0]),['traits','upgrades','ammo']);
  const plain=tabLabels(make('Хеллпистолет «Люций»'),{upgrades:0,hasAmmo:false});
  assert.deepEqual(plain.map(t=>t.id),['traits','upgrades']);assert.equal(plain[1].label,'Улучшения');
  const full=tabLabels(make('Болтган «Локк»'),{upgrades:2,hasAmmo:true});
  assert.equal(full.length,3);assert.equal(full[1].label,'Улучшения · 2');
  assert.equal(matchesFilter({text:'Надёжное'},'надёж'),true);
  assert.equal(matchesFilter({text:'Надёжное'},'точное'),false);
  assert.equal(matchesFilter({text:'Надёжное',pressed:false},'',true),false);
  assert.equal(matchesFilter({text:'Надёжное',pressed:true},'',true),true);
});

test('catalog: every book weapon is listed once and every family has a Russian name',()=>{
  const entries=catalogEntries(BOOK_WEAPONS);
  assert.equal(entries.length,BOOK_WEAPONS.length);
  assert.equal(filterCatalog(entries,{}).length,BOOK_WEAPONS.length);
  for(const family of new Set(BOOK_WEAPONS.map(r=>r.family)))assert.ok(FAMILY_LABELS[family],`нет названия вида: ${family}`);
});

test('catalog filters combine and facets count each filter against the others',()=>{
  const entries=catalogEntries(BOOK_WEAPONS);
  const bolt=filterCatalog(entries,{query:'болт'});
  assert.ok(bolt.length>3);assert.ok(bolt.every(e=>e.searchText.includes('болт')));
  const names=bolt.map(e=>e.name);assert.deepEqual(names,[...names].sort((a,b)=>a.localeCompare(b,'ru')));
  const ranged=filterCatalog(entries,{kind:'ranged',weaponClass:'Пистолет'});
  assert.ok(ranged.length>0&&ranged.every(e=>e.entry.kind==='ranged'&&e.entry.weaponClass==='Пистолет'));
  assert.equal(filterCatalog(entries,{query:'zzzнетттакого'}).length,0);
  // несколько слов: все должны встретиться
  const two=filterCatalog(entries,{query:'болт пистолет'});
  assert.ok(two.length<=bolt.length);
  // facets: количество по классу считается без самого фильтра класса, но с остальными
  const facets=catalogFacets(entries,{family:'bolt'});
  const total=facets.weaponClass.reduce((n,f)=>n+f.n,0);
  assert.equal(total,filterCatalog(entries,{family:'bolt'}).length);
  assert.equal(facets.family.reduce((n,f)=>n+f.n,0),BOOK_WEAPONS.length);
});

test('catalog "only missing" hides what the character already has',()=>{
  const entries=catalogEntries(BOOK_WEAPONS);
  const owned=ownedCounts([{bookTemplate:'Болтган «Локк»'},{bookTemplate:'Болтган «Локк»'},{bookTemplate:'Кулаки'},{name:'самодельное'}]);
  assert.deepEqual(owned,{'Болтган «Локк»':2,'Кулаки':1});
  const rest=filterCatalog(entries,{missing:true,owned});
  assert.equal(rest.length,BOOK_WEAPONS.length-2);assert.ok(!rest.some(e=>e.name==='Болтган «Локк»'));
});

test('catalog preview: numbers, translated traits and Strength-bonus range',()=>{
  const gun=BOOK_WEAPONS.find(r=>r.name==='Болтган «Локк»'),p=entryPreview(gun);
  assert.equal(p.name,'Болтган «Локк»');
  assert.ok(p.rows.some(([k,v])=>k==='Магазин'&&v===String(gun.ammoMax)));
  assert.ok(p.rows.some(([k])=>k==='Дальность')&&p.rows.some(([k])=>k==='Перезарядка'));
  assert.ok(p.traits.every(t=>t.name&&!/^[a-z]/i.test(t.name)),'названия свойств должны быть русскими');
  const melee=entryPreview(BOOK_WEAPONS.find(r=>r.name==='Кулаки'));
  assert.ok(!melee.rows.some(([k])=>k==='Магазин'));assert.ok(melee.rows.some(([k,v])=>k==='Дальность'&&v==='1 клетка'));
  const thrown=BOOK_WEAPONS.find(r=>r.rangeMultiplier>0);
  assert.match(rangeText(thrown),/Бонус Силы × \d/);assert.match(statLine(thrown),/Бон\. Силы/);
  assert.equal(rangeText({range:35}),'35 м');
  assert.equal(entryPreview(BOOK_WEAPONS.find(r=>r.name==='Гранатомёт «Мезоа»')).needsAmmo,true);
  assert.equal(entryPreview(gun).needsAmmo,false);
});

test('catalog preview never throws and always has a name and source',()=>{
  for(const entry of BOOK_WEAPONS){
    const p=entryPreview(entry);
    assert.ok(p.name&&p.source&&p.meta&&p.rows.length>=4,entry.name);
    assert.ok(statLine(entry).length>0,entry.name);
    for(const t of p.traits)assert.ok(t.name,entry.name);
  }
});
