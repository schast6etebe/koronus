import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
let seq=0,free=false;
globalThis.foundry={utils:{randomID:()=>String(++seq),setProperty:(o,p,v)=>{const k=p.split('.');let x=o;while(k.length>1){const h=k.shift();x=x[h]??={};}x[k[0]]=v;}}};
globalThis.game={time:{worldTime:0},user:{name:'Игрок',isGM:false,id:'p'},users:[],
  settings:{settings:new Map([['koronus.freeXp',{}]]),get:(m,k)=>k==='freeXp'?free:undefined}};
globalThis.Hooks={once(){},on(){}};
const {careerAdvanceView,buyCareerAdvance,freeSources,CAREER_TABLES,ALT_RANKS}=await import('../origins/career-advances.mjs');
function actor(used=0){const sys=explorer();sys.bio=sys.bio||{};sys.bio.originPath={career:{value:'Сенешаль'}};
  const a={uuid:'Actor.x',name:'Тест',system:sys,flags:{koronus:{talents:{},xpHistory:[]}},items:[],getFlag(n,k){return this.flags[n]?.[k];},async setFlag(n,k,v){this.flags[n][k]=v;},
    async update(d){for(const [p,v] of Object.entries(d)){foundry.utils.setProperty(this,p,v);if(p==='system.experience.used')this._source.system.experience.used=v;}}};
  a.system.experience={total:30000,used};a._source={system:{experience:{used}}};return a;}
test('выключено — только своя таблица, чужие строки не купить',async()=>{
  free=false;const a=actor(),v=careerAdvanceView(a,'k0');
  assert.equal(v.src,'own');assert.equal(v.sources,null);
  await assert.rejects(buyCareerAdvance(a,'k0:0:0'),/выключена/);
});
test('включено — любая карьера и любой альтранг, ранг открывается опытом',async()=>{
  free=true;const a=actor(17000);
  const s=freeSources(a);assert.equal(s.careers.length,Object.keys(CAREER_TABLES).length-1);assert.equal(s.alts.length,ALT_RANKS.length);
  const v=careerAdvanceView(a,s.careers[0].src);assert.ok(v.viewName);assert.equal(v.rank,5);
  assert.ok(v.ranks[4].open&&!v.ranks[5].open);
  assert.ok(v.ranks[5].rows.every(r=>!r.canBuy),'ранг 6 закрыт');
  const row=v.ranks.flatMap(r=>r.rows).find(r=>r.canBuy&&r.kind!=='manual'&&!r.choose);
  const before=a.system.experience.used;await buyCareerAdvance(a,row.idx);
  assert.equal(a.system.experience.used,before+row.cost);
  assert.equal(a.flags.koronus.xpHistory.at(-1).via,'Свободная трата опыта');
  const alt=s.alts.find(x=>x.minRank<=5),av=careerAdvanceView(a,alt.src);
  assert.equal(av.ranks.length,1);assert.equal(av.ranks[0].rank,alt.minRank);
  const high=s.alts.find(x=>x.minRank>5);if(high)assert.ok(careerAdvanceView(a,high.src).ranks[0].rows.every(r=>!r.canBuy));
  assert.deepEqual(a.flags.koronus.altRanks??[],[],'альтранг не взят и ранг не заменён');
});
