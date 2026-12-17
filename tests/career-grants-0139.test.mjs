import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
let seq=0;globalThis.foundry={utils:{randomID:()=>String(++seq)}};globalThis.game={time:{worldTime:0},user:{name:'x',isGM:false,id:'p'},users:[]};globalThis.Hooks={once(){},on(){}};
const {originEffects,CAREER_GRANTS}=await import('../origins/catalog.mjs');
const {applyOriginDerived}=await import('../origins/runtime.mjs');

// «Базовая книга», гл. II: «Начальные умения» восьми родов занятий (специализации).
const BOOK={
  'Вольный торговец':['commonLore.imperium','scholasticLore.astromancy','speakLanguage.highGothic','speakLanguage.lowGothic'],
  'Архимилитант':['commonLore.war','secretTongue.military','scholasticLore.tacticaImperialis','speakLanguage.lowGothic'],
  'Великий астропат':['forbiddenLore.psykers','commonLore.adeptusAstraTelepathica','scholasticLore.cryptology','speakLanguage.highGothic','speakLanguage.lowGothic'],
  'Миссионер':['forbiddenLore.heresy','commonLore.imperium','commonLore.imperialCreed','scholasticLore.imperialCreed','speakLanguage.highGothic','speakLanguage.lowGothic'],
  'Навигатор':['forbiddenLore.warp','forbiddenLore.navigators','navigation.warp','navigation.stellar','commonLore.navisNobilite','scholasticLore.astromancy','speakLanguage.highGothic','speakLanguage.lowGothic'],
  'Пустотный волк':['forbiddenLore.xenos','navigation.stellar','commonLore.war','commonLore.imperialNavy','pilot.flyers','pilot.spacecraft','scholasticLore.astromancy','speakLanguage.lowGothic'],
  'Сенешаль':['forbiddenLore.archeotech','commonLore.underworld','speakLanguage.lowGothic','speakLanguage.tradersCant'],
  'Эксплоратор':['forbiddenLore.adeptusMechanicus','forbiddenLore.archeotech','commonLore.cultMechanicus','commonLore.tech','trade.technomat','speakLanguage.lowGothic','speakLanguage.technalingua','speakLanguage.exploratorBinary'],
};
const actorOf=career=>{
  const a={system:explorer(),flags:{koronus:{originSelections:{},originConfirmed:{career}}},getFlag(s,k){return this.flags[s]?.[k]},items:[]};
  a.system.bio.originPath.career={value:career};a._source={system:structuredClone(a.system)};return a;
};
test('все стартовые специализации восьми родов занятий выданы по книге',()=>{
  for(const [career,expected] of Object.entries(BOOK)){
    const got=CAREER_GRANTS[career].specialities.map(([k,s])=>`${k}.${s}`);
    assert.deepEqual([...got].sort(),[...expected].sort(),career);
    const e=originEffects(actorOf(career));
    assert.deepEqual(e.specialities.map(([k,s])=>`${k}.${s}`).sort(),[...expected].sort(),career+' (через originEffects)');
  }
});
test('выданные специализации попадают на лист: изучено на уровне +0',()=>{
  const a=actorOf('Великий астропат');applyOriginDerived(a);
  for(const id of BOOK['Великий астропат']){const [k,s]=id.split('.');assert.ok(a.system.skills[k].specialities[s],id);assert.equal(a.system.skills[k].specialities[s].taken,true,id);assert.ok(a.system.skills[k].specialities[s].advance>=1,id);}
  const n=actorOf('Навигатор');applyOriginDerived(n);
  assert.ok(n.system.skills.forbiddenLore.specialities.navigators.advance>=1);assert.ok(n.system.skills.commonLore.specialities.navisNobilite.advance>=1);
});
