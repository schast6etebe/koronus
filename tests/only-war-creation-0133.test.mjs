import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
let mixed=false;
globalThis.foundry={utils:{randomID:()=>'1',setProperty(){}}};
globalThis.game={settings:{settings:new Map([['koronus.mixedCreation',{}]]),get:(m,k)=>k==='mixedCreation'?mixed:undefined}};
globalThis.Hooks={once(){},on(){}};
const {originRowActive,owPath,owAptitudes,regimentEffects}=await import('../origins/only-war-careers.mjs');
const {owFate,owStartXp,regimentBranches,OW_HOMES,OW_COMMANDERS,OW_TYPES,OW_TRAINING,OW_EQUIPMENT}=await import('../origins/only-war-regiment.mjs');
const {originEffects,initialWounds,originFate,confirmedOriginChoice}=await import('../origins/catalog.mjs');
function actor(path,sel={}){const sys=explorer();sys.bio.originPath=Object.fromEntries(Object.entries(path).map(([k,v])=>[k,{value:v}]));
  return {system:sys,flags:{koronus:{originConfirmed:{...path},originSelections:sel}},getFlag(n,k){return this.flags[n]?.[k];}};}
test('данные полка: базовая + «Молот» + «Щит»',()=>{
  assert.equal(Object.keys(OW_HOMES).length,20);assert.equal(Object.keys(OW_COMMANDERS).length,9);assert.equal(Object.keys(OW_TYPES).length,18);
  assert.equal(Object.keys(OW_TRAINING).length,20);assert.equal(Object.keys(OW_EQUIPMENT).length,9);
});
test('без смешанного создания шаги одного пути скрыты',()=>{
  mixed=false;const ow=actor({career:'Стрелок'}),rt=actor({career:'Сенешаль'});
  assert.ok(originRowActive(ow,'owHome')&&!originRowActive(ow,'homeWorld')&&!originRowActive(ow,'birthright'));
  assert.ok(!originRowActive(rt,'owHome')&&originRowActive(rt,'homeWorld'));
  const old=actor({career:'Стрелок',homeWorld:'Мир смерти'});assert.equal(confirmedOriginChoice(old,'homeWorld'),'');
  mixed=true;assert.ok(originRowActive(ow,'homeWorld')&&originRowActive(ow,'owHome'));assert.ok(!originRowActive(rt,'owHome')&&originRowActive(rt,'homeWorld'),'смешанное создание не влияет на специальность Rogue Trader');mixed=false;
});
test('мир смерти полка: +3/+3, Выживание +10, талант, особенности; раны и судьба по Only War',()=>{
  mixed=false;const a=actor({career:'Стрелок',owHome:'Мир смерти'},{owHome:{st1:'s',st2:'per',talent:'Чуткий сон'}});
  assert.ok(owPath(a));const r=regimentEffects(a);
  assert.deepEqual(r.stats,{s:3,per:3});assert.deepEqual(r.skills,['survival','survival']);assert.ok(r.talents.includes('Чуткий сон'));
  const o=originEffects(a);assert.ok(o.talents.some(t=>t.name==='Неграмотные'&&/Языкознание \(Низкий готический\)/.test(t.notes)));
  assert.equal(o.stats.strength,3-5);
  assert.equal(initialWounds(a,3),8+3+2);
  assert.equal(originFate(a,7),1);assert.equal(originFate(a,9),2);assert.equal(originFate(a,10),3);assert.equal(owFate(11),null);
});
test('доктрина подготовки добавляет склонность (цены дешевле)',()=>{
  const a=actor({career:'Водитель',owHome:'Имперский мир',owTraining:'Крепкие орешки'});
  assert.ok(owAptitudes(a).includes('Выносливость'));
  assert.ok(!owAptitudes(actor({career:'Водитель'})).includes('Выносливость'));
});
test('выборы характеристик и стартовый опыт',()=>{
  assert.deepEqual(regimentBranches('owHome','Аристократия').map(b=>b.id),['st1','st2','talent']);
  assert.equal(owStartXp('Стрелок'),600);assert.equal(owStartXp('Комиссар'),300);
});
test('смешанное создание: два родных мира не дают повторных талантов; специальность Rogue Trader не затронута',()=>{
  mixed=true;
  const a=actor({career:'Стрелок',owHome:'Мир смерти',homeWorld:'Мир смерти'},{owHome:{st1:'s',st2:'per',talent:'Чуткий сон'}});
  const names=originEffects(a).talents.map(t=>t.name);
  assert.equal(new Set(names).size,names.length,'повторов талантов быть не должно');
  const rt=actor({career:'Сенешаль',owHome:'Мир смерти'});
  assert.ok(!originRowActive(rt,'owHome'));assert.deepEqual(regimentEffects(rt),{stats:{},skills:[],talents:[],features:[],apt:[]});
  mixed=false;
});
