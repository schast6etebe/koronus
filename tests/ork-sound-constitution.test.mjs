import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
let seq=0;
globalThis.foundry={utils:{randomID:()=>'t'+(++seq),setProperty:(o,p,v)=>{const k=p.split('.');let x=o;while(k.length>1){const h=k.shift();x=x[h]??={};}x[k[0]]=v;}}};
globalThis.game={time:{worldTime:0},user:{name:'Игрок',isGM:false,id:'p'},users:[]};
globalThis.Hooks={once(){},on(){}};
const {careerAdvanceView,buyCareerAdvance}=await import('../origins/career-advances.mjs');
const {talentRequirement}=await import('../origins/requirements.mjs');
test('орксар-игрок покупает «Крепкое телосложение» на рангах 1–4 без требования имплантатов', async () => {
  const sys=explorer();sys.bio={originPath:{career:{value:'Орксар'}}};
  const a={uuid:'A',name:'O',system:sys,flags:{koronus:{talents:{},xpHistory:[]}},items:[],getFlag(n,k){return this.flags[n]?.[k];},async setFlag(n,k,v){this.flags[n][k]=v;},async update(d){for(const [p,v] of Object.entries(d))foundry.utils.setProperty(this,p,v);}};
  a.system.experience={total:30000,used:20000};a._source={system:{experience:{used:20000}}};
  for(let k=0;k<4;k++){const row=careerAdvanceView(a).ranks[k].rows.find(x=>/Крепкое/.test(x.name));await buyCareerAdvance(a,row.idx);}
  assert.equal(Object.values(a.flags.koronus.talents).filter(t=>t.name==='Крепкое телосложение').length,4);
  assert.equal(await talentRequirement('Крепкое телосложение'),'');
});
