import {ARMOR_BY_ID} from '../defenses/armor-catalog.mjs';
import {toggleUpgrade,effectiveWeapon} from '../weapons/upgrades.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
import {originEffects,originBranches,initialWounds,ORIGIN_ROWS} from '../origins/catalog.mjs';
import {applyOriginDerived} from '../origins/runtime.mjs';
import {xenosCareer,xenosFate,xenosEffects,xenosCheckEffects,krootFieldcraft,xenosRolls} from '../origins/xenos.mjs';
import {withOriginAssets,withoutOriginAssets} from '../origins/assets.mjs';
import {BOOK_WEAPONS,weaponFromBook} from '../weapons/catalog.mjs';
import {STORM_WEAPONS} from '../weapons/storm-catalog.mjs';
import {STORM_GRENADES} from '../weapons/storm-ammunition.mjs';
import {AMMUNITION,ammoChoices,equipAmmunition} from '../weapons/ammunition.mjs';
import {actorWeaponProfile} from '../weapons/actor-profile.mjs';
import {cleanWeapon,fireModeOptions,handsRequired} from '../character/scripts/combat.mjs';
import {properties,readiness,attackModifier,effectiveBand,inArea,parryModifier} from '../weapons/rules.mjs';
import {effectiveStat,protectionFor} from '../features/model.mjs';
import {hasTalent} from '../talents/model.mjs';
let seq=0;globalThis.foundry={utils:{randomID:()=>String(++seq)}};globalThis.game={time:{worldTime:0}};
function actor(career='',selection={},confirmed=true){const a={system:explorer(),flags:{koronus:{originSelections:{career:selection},originConfirmed:{career:confirmed?career:''}}},items:[],getFlag(n,k){return this.flags[n]?.[k]}};a.system.bio.originPath.career.value=career;a._source={system:structuredClone(a.system)};return a;}
function apply(a){a.system=structuredClone(a._source.system);applyOriginDerived(a);}
const weapon=name=>weaponFromBook(BOOK_WEAPONS.find(w=>w.name===name),name);
test('both xenos careers are in the real origin selector, with conditional clan choices',()=>{
 const row=ORIGIN_ROWS.find(r=>r.key==='career');assert.ok(row.options.includes('Орксар'));assert.ok(row.options.includes('Круут-наёмник'));
 const a=actor('Орксар',{clan:'Кровавые топоры',oddboy:'Водила'});const ids=originBranches(a,'career').map(b=>b.id);
 for(const id of ['clan','oddboy','clanSkill','clanStat','driverSkill','gun','blade','trophy'])assert.ok(ids.includes(id));
 a.flags.koronus.originSelections.career.clan='Гоффы';assert.ok(!originBranches(a,'career').some(b=>b.id==='clanSkill'));
});
test('racial starting baselines follow selected career; other grants require confirmation',()=>{
 const a=actor('Орксар',{clan:'Гоффы',oddboy:'Док'},false);a._source.system.characteristics.strength.advance=10;a._source.system.skills.medicae.advance=1;apply(a);
 assert.equal(a.system.characteristics.strength.modifier,10);assert.equal(xenosCareer(a),'');
 a.flags.koronus.originConfirmed.career='Орксар';apply(a);
 assert.equal(a.system.characteristics.strength.modifier,13);assert.equal(a.system.characteristics.intelligence.modifier,-5);assert.equal(a.system.skills.medicae.advance,2);
 assert.ok(hasTalent(a,'Неистовый натиск'));assert.equal(effectiveStat(a,'t').bonus,6);
 a.flags.koronus.originConfirmed.career='';apply(a);assert.equal(a.system.characteristics.strength.advance,10);assert.equal(a.system.characteristics.strength.modifier,10);assert.equal(a.system.skills.medicae.advance,1);assert.equal(effectiveStat(a,'t').bonus,3);
});
test('all five kindreds grant their own bonuses and green hybrid toughness is excluded from starting wounds',()=>{
 const a=actor('Круут-наёмник',{kindred:'Гибриды зеленокожих'});a.flags.koronus.originWoundsDie=4;apply(a);
 assert.equal(a.system.characteristics.toughness.modifier,10);assert.equal(initialWounds(a,4),11);assert.equal(a.system.wounds.max,11);
 assert.equal(effectiveStat(a,'s').bonus,4);assert.ok(a.system.skills.speakLanguage.specialities.kroot.taken);assert.ok(a.system.skills.speakLanguage.specialities.tau.taken);
 a.flags.koronus.originSelections.career.kindred='Хитроумные гибриды';apply(a);assert.equal(a.system.characteristics.intelligence.modifier,5);
 assert.equal(xenosCheckEffects(a,{skill:'deceive',stat:'fel'}).find(e=>e.type==='modifier').value,5);
});
test('xenos Fate tables replace home world values, use exact boundaries, and max override remains GM-owned',()=>{
 for(const [career,low,high] of [['Орксар',1,2],['Круут-наёмник',2,3]]){
  const a=actor(career);a._source.system.bio.originPath.homeWorld.value='Пустота';a.flags.koronus.originFateDie=5;apply(a);
  assert.equal(xenosFate(a,5),low);assert.equal(xenosFate(a,6),high);assert.equal(a.system.fate.max,low);
  a.flags.koronus.fateMaxOverride=7;apply(a);assert.equal(a.system.fate.max,7);
 }
});
test('Ork corruption is suppressed as a derived rule without erasing the prior personal record',()=>{
 const a=actor('Орксар');a._source.system.corruption=19;apply(a);assert.equal(a.system.corruption,0);assert.equal(a._source.system.corruption,19);
 a.flags.koronus.originConfirmed.career='';apply(a);assert.equal(a.system.corruption,19);
});
test('xenos kits use book profiles, chosen quality, Kroot armour and source-owned natural beak',()=>{
 const a=actor('Орксар',{clan:'Гоффы',oddboy:'none',gun:'slugga',blade:'big',trophy:'skull'});a.flags.koronus.stormRolls={career:{teeth:{value:4,formula:'1d5'}}};
 assert.ok(xenosRolls(a)[0].ready);let kit=withOriginAssets(a,'career');assert.equal(kit.weapons[0].quality,'good');assert.equal(kit.weapons[1].bookTemplate,'Большое рубило');assert.equal(kit.gear.filter(i=>i.name==='Орочьи зубы (валюта)').length,4);
 a.flags.koronus.combatData=kit;assert.equal(withoutOriginAssets(a,'career').weapons.length,0);
 const k=actor('Круут-наёмник',{kindred:'Охотники за головами'});kit=withOriginAssets(k,'career');assert.equal(kit.armorItems[0].profileId,'krootHide');assert.notEqual(ARMOR_BY_ID.krootHide.type,'primitive');const beak=kit.weapons.find(w=>w.natural);assert.deepEqual(beak.traits,['toxic']);assert.ok(protectionFor(k,'toxic'));assert.equal(kit.weapons.find(w=>w.name==='Мононож').traits.includes('primitive'),false);
});
test('Kroot fieldcraft turns off in heavy armour and returns when armour is unequipped',()=>{
 const a=actor('Круут-наёмник');assert.ok(krootFieldcraft(a));assert.equal(xenosCheckEffects(a,{skill:'silentMove'}).find(e=>e.type==='modifier').value,10);
 a.flags.koronus.combatData={armorItems:[{profileId:'guardFlak',carried:true,equipped:true}]};assert.equal(krootFieldcraft(a),false);assert.ok(!xenosCheckEffects(a,{skill:'silentMove'}).some(e=>e.type==='modifier'));
 a.flags.koronus.combatData.armorItems[0].equipped=false;assert.ok(krootFieldcraft(a));
});
test('every additional template round-trips damage, fire modes, properties, reload, weight and source',()=>{
 assert.equal(STORM_WEAPONS.length+STORM_GRENADES.length,102);assert.equal(new Set(BOOK_WEAPONS.map(w=>w.name)).size,BOOK_WEAPONS.length);
 for(const row of [...STORM_WEAPONS,...STORM_GRENADES]){
  const w=cleanWeapon(weaponFromBook(row,row.name));assert.equal(w.damage,row.damage,row.name);assert.equal(w.penetration,row.penetration,row.name);assert.equal(w.reload,row.reload,row.name);assert.equal(w.weight,row.weight,row.name);assert.equal(w.book,'Сквозь шторм');
  const [single,semi,auto]=row.rate.split('/').map(n=>Number(n)||0);assert.deepEqual(fireModeOptions(w).map(([id])=>id),[single&&'single',semi&&'semi',auto&&'auto'].filter(Boolean),row.name);
  assert.deepEqual(w.traits,row.traits,row.name);
 }
 assert.equal(weapon('Плазмомёт «Кловис Mk IV»').shots.auto,5);assert.equal(weapon('Молниемёт').damage,'2d5+4');
});
test('launcher compatibility distinguishes hand grenades, mortars and rockets; EMP cannot be launched',()=>{
 const grenade=weapon('Автогранатомёт'),mortar=weapon('Миномёт «Локк»'),rocket=weapon('Ракетная установка «Локк»');
 assert.equal(grenade.needsAmmoProfile,true);assert.equal(mortar.needsAmmoProfile,false);
 assert.ok(ammoChoices(grenade).some(a=>a.id==='stormInferno'));assert.ok(!ammoChoices(grenade).some(a=>a.id==='stormCluster'));
 assert.ok(ammoChoices(mortar).some(a=>a.id==='stormCluster'));assert.ok(ammoChoices(rocket).some(a=>a.id==='stormMinefield'));assert.ok(!ammoChoices(grenade).some(a=>a.id==='stormEMP'));
 assert.throws(()=>equipAmmunition(grenade,AMMUNITION.find(a=>a.id==='stormMinefield')),/не подходит/);
 const inferno=equipAmmunition(grenade,AMMUNITION.find(a=>a.id==='stormInferno'));assert.equal(inferno.needsAmmoProfile,false);assert.equal(inferno.damage,'1d10+3');assert.equal(inferno.propertyParameters.radius,2);
});
test('unknown translated damage types block attacks until the player saves the GM-chosen type',()=>{
 for(const name of ['Сквигобомба']){const w=weapon(name);assert.ok(w.needsDamageType);assert.throws(()=>readiness({...w,equipped:true}),/Тип урона/);}
 // 0.52: типы урона ракетницы и палки-хваталки взяты из «Руководства по персонажам-оркам».
 assert.equal(weapon('Орочья ракетница').damageType,'Взрывной');assert.ok(!weapon('Палка-хваталка').needsDamageType);
});
test('gyro stabilization reduces only extreme range to long, never long to normal or max distance',()=>{
 const w=weapon('Импульсная винтовка');assert.equal(effectiveBand(w,{distance:350}),'long');assert.equal(effectiveBand(w,{distance:500}),'long');assert.equal(attackModifier(w,{distance:500}),-10);
 assert.throws(()=>readiness({...w,equipped:true},{distance:601}),/вне дальности/);
});
test('Ork reliability and melee tearing follow the wielder without rewriting source items',()=>{
 const ork=actor('Орксар'),human=actor(),gun=weapon('Большое стреляло'),axe=weapon('Большое рубило');
 assert.ok(!properties(actorWeaponProfile(ork,gun)).has('unreliable'));assert.ok(properties(actorWeaponProfile(human,gun)).has('unreliable'));
 assert.ok(properties(actorWeaponProfile(ork,axe)).has('tearing'));assert.ok(!properties(actorWeaponProfile(human,axe)).has('tearing'));assert.ok(axe.traits.includes('tearing'));assert.ok(gun.traits.includes('unreliable'));
});
test('thrown distance uses the actual Strength bonus and the claw adds one multiplier, not doubles an unnatural bonus',()=>{
 const a=actor('Круут-наёмник');apply(a);const w=actorWeaponProfile(a,weapon('Багряный венец'));assert.equal(w.range,16);
 const claw=weapon('Силовая клешня'),profile=actorWeaponProfile(a,claw);assert.equal(profile.damage,'2d10+СИЛ+2');assert.equal(claw.damage,'2d10+СИЛ');assert.equal(actorWeaponProfile(a,profile).damage,profile.damage);
});
test('Salamander has a 45-degree cone without changing ordinary 30-degree cones',()=>{
 const origin={x:0,y:0},aim={x:10,y:0},p={x:8,y:2.8};assert.equal(inArea(p,origin,aim,10,true),false);assert.ok(inArea(p,origin,aim,10,true,weapon('Штурмовой огнемёт «Саламандра Mk VII»').flameAngle));
});

test('printed hand requirements and Eldar parry bonus use the normal equipment and parry rules',()=>{
 assert.equal(handsRequired(weapon('Предплечный клинок')),0);assert.equal(handsRequired(weapon('Силовой топор «Лои»')),2);assert.equal(handsRequired(weapon('Макромолот')),2);
 const sword=weapon('Эльдарский силовой меч');assert.equal(parryModifier(sword,{kind:'melee',traits:[]}),20);
 const a=actor('Круут-наёмник');apply(a);assert.equal(actorWeaponProfile(a,weapon('Громовой молот «Станки»')).damage,'2d10+4+СИЛ+2');
});

test('the two printed primitive throwing weapons can receive Mono through the normal upgrade chooser',()=>{
 for(const name of ['Дротик','Охотничье кольцо']){const w=weapon(name),mono=toggleUpgrade(w,'mono');assert.equal(properties(mono).has('primitive'),false);assert.equal(effectiveWeapon(mono).penetration,2);assert.ok(w.traits.includes('primitive'));}
});
