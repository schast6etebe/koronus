import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
let seq=0;globalThis.foundry={utils:{randomID:()=>String(++seq),setProperty:(o,p,v)=>{const k=p.split('.');let x=o;while(k.length>1){const h=k.shift();x=x[h]??={};}x[k[0]]=v;}}};globalThis.game={time:{worldTime:0}};
const {WEIRDBOY_ADVANCES,advancePlan,weirdboyAdvanceView,buyWeirdboyAdvance}=await import('../origins/weirdboy-advances.mjs');
function actor(){const a={system:explorer(),flags:{koronus:{talents:{},xpHistory:[]}},items:[],getFlag(n,k){return this.flags[n]?.[k];},async setFlag(n,k,v){this.flags[n][k]=v;},
  async update(d){for(const [p,v] of Object.entries(d))foundry.utils.setProperty(p.startsWith('flags.')||p.startsWith('system.')?this:this,p,v);}};
  a.system.experience={total:5000,used:0};a._source={system:{experience:{used:0}}};return a;}
test('таблицы улучшений чудилы: 8 рангов, цены и типы из книги',()=>{
  assert.equal(WEIRDBOY_ADVANCES.length,8);
  assert.deepEqual(WEIRDBOY_ADVANCES.map(r=>r.length),[12,15,17,14,12,15,14,14]);
  assert.ok(WEIRDBOY_ADVANCES.flat().every(r=>r.cost>0&&['Умение','Талант','Особенность'].includes(r.type)));
  assert.equal(WEIRDBOY_ADVANCES[0].find(r=>r.name==='Хватит!').cost,500);
});
test('покупка: умение из справочника, ручная запись особенности, закрытый ранг',async()=>{
  const a=actor();
  const view=weirdboyAdvanceView(a);assert.ok(view[0].open);assert.ok(!view[1].open);
  const sk=WEIRDBOY_ADVANCES[0].findIndex(r=>r.name==='Психическое чутьё');
  assert.equal(advancePlan(a,WEIRDBOY_ADVANCES[0][sk],1).kind,'skill');
  await buyWeirdboyAdvance(a,`0:${sk}`);
  assert.equal(a.system.experience.used,200);
  await assert.rejects(buyWeirdboyAdvance(a,'1:0'),/ещё не открыт/);
});
test('пси-рейтинг и специализации из таблиц применяются к листу',async()=>{
  const a=actor();a.system.experience={total:20000,used:13000};a._source.system.experience.used=13000;
  a.flags.koronus.talents={c:{name:'Пси-рейтинг',rank:1}};
  const i=WEIRDBOY_ADVANCES[2].findIndex(r=>r.name==='Пси-рейтинг 2');
  assert.equal(advancePlan(a,WEIRDBOY_ADVANCES[2][i],3).kind,'talent');
  const j=WEIRDBOY_ADVANCES[0].findIndex(r=>r.name.startsWith('Обыденное знание (Пространство'));
  const p=advancePlan(a,WEIRDBOY_ADVANCES[0][j],1);assert.equal(p.kind,'speciality');assert.equal(p.sub,'koronusExpanse');
  await buyWeirdboyAdvance(a,`0:${j}`);
  assert.equal(a.system.skills.commonLore.specialities.koronusExpanse.advance,1);
});
