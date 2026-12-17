import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
let seq=0;
globalThis.foundry={utils:{randomID:()=>String(++seq),setProperty:(o,p,v)=>{const k=p.split('.');let x=o;while(k.length>1){const h=k.shift();x=x[h]??={};}x[k[0]]=v;}}};
globalThis.game={time:{worldTime:0},user:{name:'Игрок',isGM:false,id:'p'},users:[]};
globalThis.Hooks={once(){},on(){}};
const {ELITE_PACKAGES,buyElite,elitesOf,eliteGrants}=await import('../origins/elite-packages.mjs');
const {careerAdvanceView,buyCareerAdvance}=await import('../origins/career-advances.mjs');
const {hasTalent}=await import('../talents/model.mjs');
const {altRankCheckOptions}=await import('../talents/alt-ranks.mjs');
const {personalInitiative}=await import('../talents/initiative.mjs');
function actor(){const sys=explorer();sys.bio=sys.bio||{};sys.bio.originPath={career:{value:'Сенешаль'}};
  const a={uuid:'Actor.x',name:'Тест',type:'acolyte',system:sys,flags:{koronus:{talents:{},xpHistory:[]}},items:[],getFlag(n,k){return this.flags[n]?.[k];},async setFlag(n,k,v){this.flags[n][k]=v;},
    async update(d){for(const [p,v] of Object.entries(d)){if(p.includes('.-=')){const [h,t]=p.split('.-=');const o=h.split('.').reduce((x,k)=>x?.[k],this);if(o)delete o[t];continue;}foundry.utils.setProperty(this,p,v);if(p==='system.experience.used')this._source.system.experience.used=v;}}};
  a.system.experience={total:20000,used:7000};a._source={system:{experience:{used:7000}}};return a;}
test('четыре элитных набора «Сквозь шторм» с ценами книги',()=>{
  assert.deepEqual(ELITE_PACKAGES.map(p=>[p.name,p.cost]),[['Агент Трона',600],['Дозволенный ксенос',800],['Космический ужас',400],['Ритуал двойного естества',1000]]);
  assert.equal(ELITE_PACKAGES[0].rows.length,23);assert.equal(ELITE_PACKAGES[2].rows.length,25);
});
test('Ритуал двойного естества: опыт, особенность, «Хорошая репутация» без требований, −5 инициатива',async()=>{
  const a=actor(),before=personalInitiative(a);
  await buyElite(a,'binaryCortex');
  assert.equal(a.system.experience.used,8000);
  assert.ok(hasTalent(a,'Церебральный дуализм'));
  assert.ok(Object.values(a.flags.koronus.talents).some(t=>t.name==='Хорошая репутация (Адептус Механикус)'));
  assert.equal(personalInitiative(a),Math.max(0,before-5));
  await assert.rejects(buyElite(a,'binaryCortex'),/уже взят/);
  assert.equal(eliteGrants(a,'binaryCortex').rows.length,1);
});
test('Агент Трона: «Связи» по выбору, таблица набора в окне улучшений и покупка из неё',async()=>{
  const a=actor();await assert.rejects(buyElite(a,'throneAgent'),/Кому служит/);
  await buyElite(a,'throneAgent',{spec:'Инквизиция'});
  assert.ok(Object.values(a.flags.koronus.talents).some(t=>t.name==='Связи (Инквизиция)'));
  assert.ok(altRankCheckOptions(a,{skill:'command'}).some(o=>o.id==='writOfAuthority'));
  const v=careerAdvanceView(a);assert.equal(v.elites.length,1);
  const row=v.elites[0].rows.find(r=>r.canBuy&&r.kind==='skill');
  await buyCareerAdvance(a,row.idx);
  const h=a.flags.koronus.xpHistory.at(-1);assert.equal(h.elite,'throneAgent');assert.equal(h.via,'Элитный набор');
  assert.equal(eliteGrants(a,'throneAgent').rows.length,2);
});
test('Космический ужас: 2к10 в порчу или безумие',async()=>{
  const a=actor();a.system.corruption=3;
  await buyElite(a,'cosmicHorror',{scarTo:'corruption',scarRoll:12});
  assert.equal(a.system.corruption,15);assert.ok(hasTalent(a,'Нечестивое озарение'));
  assert.deepEqual(elitesOf(a).map(x=>x.id),['cosmicHorror']);
});
