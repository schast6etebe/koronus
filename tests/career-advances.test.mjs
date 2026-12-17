import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
let seq=0;
globalThis.foundry={utils:{randomID:()=>String(++seq),setProperty:(o,p,v)=>{const k=p.split('.');let x=o;while(k.length>1){const h=k.shift();x=x[h]??={};}x[k[0]]=v;}},applications:{api:{DialogV2:{prompt:async()=>globalThis.__promptAnswer}}}};
globalThis.game={time:{worldTime:0},user:{name:'ГМ',isGM:true,id:'gm'},users:[]};
globalThis.Hooks={once(){},on(){}};
const {CAREER_TABLES,ALT_RANKS,careerAdvanceView,buyCareerAdvance,buyCareerStat}=await import('../origins/career-advances.mjs');
const {approveAdvanceRequest,grantedBySpecial}=await import('../origins/career-advances-ui.mjs');
function actor(career='Сенешаль'){const sys=explorer();sys.bio=sys.bio||{};sys.bio.originPath={career:{value:career}};
  const a={uuid:'Actor.x',name:'Тест',system:sys,flags:{koronus:{talents:{},xpHistory:[]}},items:[],getFlag(n,k){return this.flags[n]?.[k];},async setFlag(n,k,v){this.flags[n][k]=v;},
    async update(d){for(const [p,v] of Object.entries(d)){foundry.utils.setProperty(this,p,v);if(p==='system.experience.used')this._source.system.experience.used=v;}}};
  a.system.experience={total:20000,used:0};a._source={system:{experience:{used:0}}};return a;}
globalThis.fromUuid=async()=>globalThis.__actor;
test('таблицы всех 12 родов деятельности по 8 рангов и 40 альтернативных рангов',()=>{
  assert.equal(Object.keys(CAREER_TABLES).length,12);
  for(const [c,t] of Object.entries(CAREER_TABLES)){assert.equal(t.ranks.length,8,c);assert.ok(t.ranks.every(r=>r.length>=10),c);}
  assert.equal(ALT_RANKS.length,40);
  assert.ok(ALT_RANKS.every(a=>a.rows.length>=15&&a.minRank>=1),'у каждого альтранга есть таблица и минимальный ранг');
});
test('покупка строки и характеристики по таблице карьеры',async()=>{
  const a=actor();
  const v=careerAdvanceView(a);assert.equal(v.career,'Сенешаль');assert.ok(v.ranks[0].open&&!v.ranks[1].open);
  const row=v.ranks[0].rows.find(r=>r.kind==='skill'&&r.canBuy);
  await buyCareerAdvance(a,row.idx);
  assert.equal(a.system.experience.used,row.cost);
  assert.equal(a.flags.koronus.xpHistory.at(-1).via,'Улучшение рода деятельности');
  const before=a.system.experience.used;await buyCareerStat(a,'int');assert.ok(a.system.experience.used>before);
});
test('альтернативный ранг после одобрения подменяет таблицу ранга и даёт таланты из «Особого»',async()=>{
  const a=actor('Эксплоратор');a.system.experience.used=7000;a._source.system.experience.used=7000;globalThis.__actor=a;
  const arch=ALT_RANKS.find(x=>x.name==='Архиеретех');
  assert.deepEqual(grantedBySpecial(arch.special),['Враг (Механикус)']);
  const msg={content:'<p class="kor-gm-only">x</p>',async update(d){this.done=d;}};
  await approveAdvanceRequest(msg,{kind:'alt',id:arch.id,rank:2,actorUuid:a.uuid});
  const v=careerAdvanceView(a);
  assert.equal(v.ranks[1].alt.name,'Архиеретех');
  assert.equal(v.ranks[1].rows.length,arch.rows.length);
  assert.ok(Object.values(a.flags.koronus.talents).some(t=>t.name==='Враг (Механикус)'));
  assert.equal(msg.done['flags.koronus.advanceRequest.status'],'approved');
  await assert.rejects(buyCareerAdvance(a,'c:1:0'),/заменён/);
});
test('особое улучшение: ведущий меняет цену, талант применяется',async()=>{
  const a=actor();globalThis.__actor=a;globalThis.__promptAnswer=350;
  const msg={content:'<p class="kor-gm-only">x</p>',async update(d){this.done=d;}};
  await approveAdvanceRequest(msg,{kind:'special',type:'talent',talent:'Мнемоник',cost:200,what:'Мнемоник',actorUuid:a.uuid});
  assert.equal(a.system.experience.used,350);
  assert.ok(Object.values(a.flags.koronus.talents).some(t=>t.name==='Мнемоник'));
  assert.equal(a.flags.koronus.xpHistory.at(-1).via,'Особое улучшение (одобрено ведущим)');
});
test('0.136.0: таблица пропущенного ранга — элитные улучшения: открываются со следующего ранга, цена ×2, только с разрешения ведущего',async()=>{
  const a=actor('Эксплоратор');a.system.experience.used=7000;a._source.system.experience.used=7000;
  const arch=ALT_RANKS.find(x=>x.name==='Архиеретех');a.flags.koronus.altRanks=[{id:arch.id,rank:2}];
  let v=careerAdvanceView(a);assert.ok(v.ranks[1].base&&!v.ranks[1].base.open);assert.ok(v.ranks[1].base.rows.every(r=>!r.canBuy&&!r.needsGM));
  await assert.rejects(buyCareerAdvance(a,'b:1:0'),/ранга 3/);
  await assert.rejects(buyCareerAdvance(a,'c:1:0'),/элитные/);
  a.system.experience.used=10000;a._source.system.experience.used=10000;
  v=careerAdvanceView(a);assert.ok(v.ranks[1].base.open&&v.ranks[1].base.elite);assert.equal(v.ranks[1].rows.length,arch.rows.length);
  const plain=CAREER_TABLES['Эксплоратор'].ranks[1];
  const row=v.ranks[1].base.rows.find(r=>r.reqOk&&r.kind!=='manual'&&!r.choose&&r.cost<=2000&&!r.owned);
  assert.ok(row.canBuy&&!row.needsGM,'ведущий покупает сразу');
  globalThis.game.user.isGM=false;
  const pv=careerAdvanceView(a).ranks[1].base.rows.find(r=>r.idx===row.idx);assert.ok(pv.needsGM&&!pv.canBuy,'игроку — только запрос ведущему');
  const base=plain.find(x=>x[0]===row.name);assert.equal(row.cost,base[1]*2,'цена вдвое выше табличной');
  await assert.rejects(buyCareerAdvance(a,row.idx),/разрешение ведущего/);globalThis.game.user.isGM=true;
  await buyCareerAdvance(a,row.idx,{force:true});assert.equal(a.system.experience.used,10000+row.cost);
  assert.equal(a.flags.koronus.xpHistory.at(-1).rank,2);
});
