import test from 'node:test';
import assert from 'node:assert/strict';
import {originEffects,initialWounds,homeFate,ORIGIN_ROWS} from '../origins/catalog.mjs';
import {statSources,editStat} from '../character/scripts/progression.mjs';
import {applyOriginDerived} from '../origins/runtime.mjs';
import {talentRank,hasTalent} from '../talents/model.mjs';
import {mutationAt,relicAt} from '../origins/rewards.mjs';
import {withoutOriginAssets,withOriginAssets,syncCareerPowerItems} from '../origins/assets.mjs';
import {CAREER_KITS} from '../origins/career-gear.mjs';
import {CARRY_KG} from '../equipment/weight.mjs';

function actor(home='Мир смерти',birth='Нищий',motivation='Тяга к испытаниям'){
  const flags={originSelections:{homeWorld:{hardened:'Сопротивляемость (Токсины)'},birthright:{stat:'wp',talent:'Непримечательный',scar:'insanity'}}};
  return {flags,system:{bio:{originPath:{homeWorld:{value:home},birthright:{value:birth},motivation:{value:motivation}}},characteristics:{toughness:{base:35,advance:0,modifier:5}}},getFlag(ns,key){return this.flags[key]}};
}
test('base book paths are unrestricted and home-world wounds follow the recorded d5',()=>{
  assert.equal(ORIGIN_ROWS.length,12) // 0.133.0: +5 шагов Only War;
  const a=actor();
  assert.equal(originEffects(a).stats.toughness,5);
  assert.equal(initialWounds(a,4),14); // 2 × 4 TB + 4 + 1 world + 1 ambition.
});
test('origin bonuses recalculate from selections and do not enter purchased characteristic data',()=>{
  const a=actor();
  assert.equal(originEffects(a).stats.willpower,-2); // -5 home +3 birth
  assert.ok(originEffects(a).talents.some(t=>t.name==='Непримечательный'));
  const before=originEffects(a);
  a.system.bio.originPath.birthright.value='Проходимец';
  assert.equal(originEffects(a).stats.willpower,-5);
  assert.ok(!originEffects(a).talents.some(t=>t.name==='Непримечательный'));
  assert.equal(before.stats.willpower,-2);
});
test('characteristic editor excludes the derived origin bonus on save',()=>{
  const s={characteristics:{toughness:{base:35,advance:0,modifier:5}}};
  const f={originStatBonus:{t:5},characteristicSources:{}};
  assert.equal(statSources(s,f,'t').origin,5);
  assert.equal(editStat(s,f,'t',35,5,5)['system.characteristics.toughness.modifier'],5);
});
test('noble fate 4–5 follows the corrected table interval',()=>{
  assert.equal(homeFate('Аристократия',4),3);
  assert.equal(homeFate('Аристократия',5),3);
  assert.equal(homeFate('Аристократия',6),3);
  assert.equal(homeFate('Мир смерти',10),3);
});
test('unconfirmed origin removes rewards and refunds derived experience without touching purchases',()=>{
  const a=actor('Имперский мир','','');
  a.system.bio.originPath.lureOfTheVoid={value:'Скверна'};
  a.flags.originSelections.lureOfTheVoid={path:'mutant'};
  a.flags.originMutation={name:'Прочная шкура',method:'choose'};
  a.flags.originConfirmed={lureOfTheVoid:'Скверна'};
  a.system.experience={total:5000,used:4600};
  a._source={system:structuredClone(a.system)};
  applyOriginDerived(a);
  assert.equal(a.system.experience.used,4800);
  assert.ok(originEffects(a).talents.some(t=>t.name==='Мутант: Прочная шкура'));
  a.flags.originConfirmed.lureOfTheVoid='';
  a.system=structuredClone(a._source.system);
  applyOriginDerived(a);
  assert.equal(a.system.experience.used,4600);
  assert.ok(!originEffects(a).talents.some(t=>t.name==='Мутант: Прочная шкура'));
});
test('discarding one origin reward leaves unrelated possessions intact',()=>{
  const a=actor();
  a.flags.combatData={weapons:[{id:'mine'},{id:'relic',originRow:'motivation'}],gear:[{id:'seal',originRow:'motivation'},{id:'my-gear'}],cyber:[{id:'implant',originRow:'lureOfTheVoid'}],armorItems:[{id:'armor',originRow:'motivation'}]};
  const next=withoutOriginAssets(a,'motivation');
  assert.deepEqual(next.weapons.map(i=>i.id),['mine']);
  assert.deepEqual(next.gear.map(i=>i.id),['my-gear']);
  assert.deepEqual(next.cyber.map(i=>i.id),['implant']);
  assert.equal(next.armorItems.length,0);
});
test('all eight careers grant their chosen kit, and Explorator implants start installed and reverse cleanly',()=>{
  let serial=0;globalThis.foundry={utils:{randomID:()=>`origin${++serial}`}};
  for(const [career,kit] of Object.entries(CAREER_KITS)){
    const a=actor('Имперский мир','','');
    a.system.bio.originPath.career={value:career};
    a.flags.originSelections.career=Object.fromEntries(kit.groups.map(g=>[g.id,g.options[0].key]));
    if(career==='Эксплоратор')Object.assign(a.flags.originSelections.career,{implant1:'bionicHeart',implant2:'calculus',implantUpgrade:'implant1Best'});
    a.flags.combatData={weapons:[{id:'personal'}],gear:[],cyber:[],armorItems:[]};
    a.flags.combatData=withOriginAssets(a,'career');
    assert.ok(a.flags.combatData.weapons.length+a.flags.combatData.gear.length+a.flags.combatData.armorItems.length>2,career);
    if(career==='Эксплоратор'){
      assert.equal(a.flags.combatData.cyber.length,2);
      assert.ok(a.flags.combatData.cyber.every(i=>i.installed&&i.status==='installed'));
      assert.equal(a.flags.combatData.cyber.find(i=>i.profileId==='bionicHeart').quality,'best');
      assert.equal(originEffects(a).originCost,400);
    }
    const removed=withoutOriginAssets(a,'career');
    assert.deepEqual(removed.weapons.map(i=>i.id),['personal']);
    assert.equal(removed.gear.length+removed.cyber.length+removed.armorItems.length,0);
  }
});
test('every career equipment choice resolves to a usable inventory profile',()=>{
  let serial=0;globalThis.foundry={utils:{randomID:()=>`choice${++serial}`}};
  for(const [career,kit] of Object.entries(CAREER_KITS))for(const group of kit.groups)for(const option of group.options){
    const a=actor('Имперский мир','','');
    a.system.bio.originPath.career={value:career};
    a.flags.originSelections.career=Object.fromEntries(kit.groups.map(g=>[g.id,g.options[0].key]));
    a.flags.originSelections.career[group.id]=option.key;
    if(career==='Эксплоратор')Object.assign(a.flags.originSelections.career,{implant1:'none',implant2:'none'});
    a.flags.combatData={weapons:[],gear:[],cyber:[],armorItems:[]};
    assert.doesNotThrow(()=>withOriginAssets(a,'career'),`${career}: ${group.label}: ${option.name}`);
  }
});
test('mutation and relic tables reject an absent d100 result; carrying capacity matches book at SB+TB 7',()=>{
  assert.equal(mutationAt(0),null);
  assert.equal(mutationAt(90),null);
  assert.equal(relicAt(0),null);
  assert.equal(relicAt(75).kind,'armor');
  assert.equal(CARRY_KG[7],45);
  assert.equal(CARRY_KG[8],56);
});
test('derived origin effects can be recalculated without consuming purchased advances',()=>{
  const a=actor('Мир смерти','Нищий','Тяга к испытаниям');
  a.system.characteristics.strength={base:32,advance:5,modifier:0};
  a.system.characteristics.willpower={base:33,advance:0,modifier:0};
  a.system.skills={survival:{advance:1}};
  a.system.wounds={value:12,max:10};a.system.fate={value:3,max:3};a.system.insanity=2;a.system.corruption=0;
  a.flags.originWoundsDie=4;a.flags.originFateDie=10;a.flags.originScarRoll=3;
  a._source={system:structuredClone(a.system)};
  applyOriginDerived(a);
  assert.equal(a.system.characteristics.toughness.modifier,10);
  assert.equal(a.system.characteristics.strength.advance,5);
  assert.equal(a.system.skills.survival.advance,2);
  assert.equal(a.system.wounds.max,14); // 2×4 TB + 4 + 1 death world + 1 ambition
  assert.equal(a.system.fate.max,3);
  assert.equal(a.system.insanity,5);
  a.system=structuredClone(a._source.system);a.system.bio.originPath.trialsAndTravails={value:'Потеря корабля'};
  applyOriginDerived(a);
  assert.equal(a.system.skills.survival.advance,3); // Existing 1 + two origin grants.
  a.system=structuredClone(a._source.system);
  a.system.bio.originPath.homeWorld.value='Пустота';a.system.bio.originPath.birthright.value='Дитя веры';
  applyOriginDerived(a);
  assert.equal(a.system.characteristics.toughness.modifier,5);
  assert.equal(a.system.skills.survival.advance,1);
  assert.equal(a.system.insanity,2);
});
test('career grants include the astropath starting psy rating without buying a duplicate talent',()=>{
  const a=actor('Имперский мир','','');
  a.system.bio.originPath.career={value:'Великий астропат'};
  assert.equal(talentRank(a,'Пси-рейтинг'),2);
  assert.ok(originEffects(a).skills.includes('psyniscience'));
  assert.ok(hasTalent(a,'Обострённые чувства'));
  a.system.bio.originPath.career.value='Сенешаль';
  assert.equal(talentRank(a,'Пси-рейтинг'),0);
  assert.ok(originEffects(a).skills.includes('commerce'));
});
test('career implant quality expense refunds on undo without removing purchased XP',()=>{
  const a=actor('Имперский мир','','');
  a.system.bio.originPath.career={value:'Эксплоратор'};
  a.flags.originSelections.career={implant1:'bionicHeart',implant2:'none',implantUpgrade:'implant1Best'};
  a.flags.originConfirmed={career:'Эксплоратор'};
  a.system.experience={total:5000,used:500};
  a._source={system:structuredClone(a.system)};
  applyOriginDerived(a);
  assert.equal(a.system.experience.used,900);
  a.flags.originConfirmed.career='';
  a.system=structuredClone(a._source.system);
  applyOriginDerived(a);
  assert.equal(a.system.experience.used,500);
});
test('astropath starting powers are real items and undo removes only career powers',async()=>{
  const a=actor('Имперский мир','','');
  a.system.bio.originPath.career={value:'Великий астропат'};
  a.flags.originConfirmed={career:'Великий астропат'};
  a.flags.originSelections.career={telepathy1:'thoughtSending',telepathy2:'none'};
  a.items=[];
  a.createEmbeddedDocuments=async(_type,rows)=>a.items.push(...rows.map((row,i)=>({id:`career${i}`,type:row.type,name:row.name,flags:row.flags,getFlag(ns,key){return this.flags?.[ns]?.[key]}})));
  a.deleteEmbeddedDocuments=async(_type,ids)=>{a.items=a.items.filter(i=>!ids.includes(i.id));};
  await syncCareerPowerItems(a);
  assert.equal(a.items.length,2);
  assert.ok(a.items.some(i=>i.getFlag('koronus','psychic').powerId==='astralTelepathy'));
  a.flags.originConfirmed.career='';
  await syncCareerPowerItems(a);
  assert.equal(a.items.length,0);
});
test('manual mutation has its own feature and persists when an unrelated origin is undone',()=>{
  const a=actor('Имперский мир','','');
  a.flags.extraMutations=[{id:'mine',name:'Прочная шкура'}];
  a.flags.originConfirmed={birthright:''};
  assert.ok(originEffects(a).talents.some(t=>t.name==='Мутант: Прочная шкура'));
  assert.equal(originEffects(a).mutationArmor,2);
  a.system.bio.originPath.birthright.value='';
  assert.equal(originEffects(a).mutationArmor,2);
});
test('career language specialities add a level without overwriting purchased training',()=>{
  const a=actor('Имперский мир','','');
  a.system.bio.originPath.career={value:'Вольный торговец'};
  a.system.skills={speakLanguage:{specialities:{highGothic:{advance:0,taken:false},lowGothic:{advance:1,taken:true}}}};
  a._source={system:structuredClone(a.system)};
  applyOriginDerived(a);
  assert.equal(a.system.skills.speakLanguage.specialities.highGothic.advance,1);
  assert.equal(a.system.skills.speakLanguage.specialities.lowGothic.advance,2);
  a.system=structuredClone(a._source.system);a.system.bio.originPath.career.value='Архимилитант';
  applyOriginDerived(a);
  assert.equal(a.system.skills.speakLanguage.specialities.highGothic.advance,0);
  assert.equal(a.system.skills.speakLanguage.specialities.lowGothic.advance,2);
});
test('duplicate origin talent exchanges for Gifted or 50 available XP and reverses on path change',()=>{
  const a=actor();a.flags.talents={owned:{name:'Непримечательный'}};
  a.system.experience={total:5000,used:4500};a.system.skills={logic:{advance:0,specialities:{}}};
  const duplicate=originEffects(a).duplicates.find(row=>row.name==='Непримечательный');
  assert.ok(duplicate);
  a.flags.originDuplicateChoices={[duplicate.id]:{choice:'xp'}};
  assert.equal(originEffects(a).xpBonus,50);
  a._source={system:structuredClone(a.system)};applyOriginDerived(a);
  assert.equal(a.system.experience.total,5050);
  a.flags.originDuplicateChoices[duplicate.id]={choice:'gifted',skill:'Логика'};
  assert.ok(originEffects(a).talents.some(t=>t.name==='Одарённый (Логика)'));
  assert.equal(originEffects(a).xpBonus,0);
  a.system.bio.originPath.birthright.value='Дитя веры';
  assert.equal(originEffects(a).duplicates.length,0);
  assert.equal(originEffects(a).xpBonus,0);
});
