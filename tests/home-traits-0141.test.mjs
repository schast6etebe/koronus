import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
let seq=0;globalThis.foundry={utils:{randomID:()=>String(++seq)}};globalThis.game={time:{worldTime:0},user:{name:'x',isGM:false,id:'p'},users:[]};globalThis.Hooks={once(){},on(){}};
const {originEffects}=await import('../origins/catalog.mjs');
const {applyOriginDerived}=await import('../origins/runtime.mjs');
const {basicTalentAccess}=await import('../talents/model.mjs');
const {HOME_TRAITS,HOME_BASICS,homeTraits}=await import('../origins/home-traits.mjs');
const {subName}=await import('../character/scripts/skills-catalog.mjs');
const actorOf=home=>{
  const a={system:explorer(),flags:{koronus:{originSelections:{},originConfirmed:{homeWorld:home}}},getFlag(s,k){return this.flags[s]?.[k]},items:[]};
  a.system.bio.originPath.homeWorld={value:home};a._source={system:structuredClone(a.system)};return a;
};
const basicsOf=home=>{const f=basicTalentAccess(actorOf(home));return {skills:Object.keys(f.skillBasicAccess||{}).filter(k=>f.skillBasicAccess[k]).sort(),subs:Object.entries(f.specialityBasicAccess||{}).flatMap(([k,v])=>Object.entries(v).filter(([,on])=>on).map(([s])=>`${k}.${s}`)).sort()};};

test('в модели листа есть ульевое и корабельное наречия с русскими названиями',()=>{
  const speak=explorer().skills.speakLanguage.specialities;
  assert.ok(speak.hiveDialect&&speak.shipDialect);
  assert.equal(subName('speakLanguage','hiveDialect'),'Ульевое наречие');assert.equal(subName('speakLanguage','shipDialect'),'Корабельное наречие');
});
test('пустотник получает «Языкознание (Корабельное наречие)» как изученную специализацию',()=>{
  const e=originEffects(actorOf('Пустота'));
  assert.ok(e.specialities.some(([k,s])=>k==='speakLanguage'&&s==='shipDialect'));
  const a=actorOf('Пустота');applyOriginDerived(a);
  assert.equal(a.system.skills.speakLanguage.specialities.shipDialect.taken,true);
  assert.equal(originEffects(actorOf('Мир-улей')).specialities.some(([k,s])=>s==='shipDialect'),false);
});
test('«неизученные базовые умения» родных миров совпадают с книгой',()=>{
  assert.deepEqual(basicsOf('Пустота').subs,['navigation.stellar','pilot.spacecraft']);
  assert.deepEqual(basicsOf('Мир-кузница').subs,['commonLore.cultMechanicus','commonLore.tech']);
  const hive=basicsOf('Мир-улей');assert.deepEqual(hive.subs,['speakLanguage.hiveDialect']);assert.ok(hive.skills.includes('techUse'));
  const imp=basicsOf('Имперский мир');assert.deepEqual(imp.subs,['commonLore.imperialCreed','commonLore.imperium','commonLore.war','speakLanguage.highGothic']);assert.ok(imp.skills.includes('literacy'));
  const nob=basicsOf('Аристократия');assert.deepEqual(nob.subs,['speakLanguage.highGothic','speakLanguage.lowGothic']);assert.ok(nob.skills.includes('literacy'));
  assert.deepEqual(basicsOf('Мир смерти').subs,[]);
});
test('базовый доступ виден на листе как стадия 1, не как изученное умение',async()=>{
  const {displaySkillRows}=await import('../character/scripts/progression.mjs');
  const a=actorOf('Мир-улей'),flags=basicTalentAccess(a);
  const rows=displaySkillRows(a.system,[],flags),lang=rows.find(r=>r.key==='speakLanguage').specialities.find(s=>s.key==='hiveDialect');
  assert.equal(lang.stage,1);assert.equal(lang.known,true);assert.equal(lang.taken,false);
  const tech=rows.find(r=>r.key==='techUse');assert.equal(tech.stage>=1,true);
});
test('все умения из списков родных миров существуют в модели листа',()=>{
  const skills=explorer().skills;
  for(const [home,list] of Object.entries(HOME_BASICS))for(const id of list){const [k,s]=id.split('.');assert.ok(skills[k],home+' '+id);if(s)assert.ok(skills[k].specialities?.[s],home+' '+id);}
});
test('список черт: у каждого из шести миров есть черты с пометкой, как их считает система',()=>{
  assert.deepEqual(Object.keys(HOME_TRAITS).sort(),['Аристократия','Имперский мир','Мир смерти','Мир-кузница','Мир-улей','Пустота'].sort());
  for(const [home,list] of Object.entries(HOME_TRAITS))for(const row of list){assert.ok(row.name&&row.text,home);assert.ok(['auto','check','manual'].includes(row.mode),home+row.name);}
  const manual=Object.values(HOME_TRAITS).flat().filter(r=>r.mode==='manual').map(r=>r.name).sort();
  assert.deepEqual(manual,['Вендетта','Привычка к пустоте','Привычка к толпе']);
  assert.equal(homeTraits('Пустота')[0].statusText.length>0,true);assert.deepEqual(homeTraits('Неизвестный мир'),[]);
});
