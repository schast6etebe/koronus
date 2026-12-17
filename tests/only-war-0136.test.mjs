import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
let seq=0;globalThis.foundry={utils:{randomID:()=>String(++seq)}};globalThis.game={time:{worldTime:0},user:{name:'x',isGM:false,id:'p'},users:[]};globalThis.Hooks={once(){},on(){}};
const {applyOriginDerived}=await import('../origins/runtime.mjs');
const {xenosRolls,owScarRoll}=await import('../origins/xenos.mjs');
const {withOriginAssets,withoutOriginAssets}=await import('../origins/assets.mjs');
function actor(career,sel={},extra={}){const a={system:explorer(),flags:{koronus:{originSelections:{career:sel},originConfirmed:{career,...extra.confirmed},stormRolls:extra.rolls||{}}},items:[],getFlag(n,k){return this.flags[n]?.[k]}};
  a.system.bio.originPath.career.value=career;for(const [k,v] of Object.entries(extra.path||{}))a.system.bio.originPath[k]={value:v};a._source={system:structuredClone(a.system)};return a;}
const apply=a=>{a.system=structuredClone(a._source.system);applyOriginDerived(a);};
test('псайкер Only War: порча 1к5 бросается на листе и применяется после подтверждения',()=>{
  const a=actor('Санкционированный псайкер');const r=xenosRolls(a);
  assert.equal(r.length,1);assert.equal(r[0].formula,'1d5');assert.ok(!r[0].ready);
  a.flags.koronus.stormRolls={career:{owPsykerCorruption:{value:3,formula:'1d5'}}};assert.ok(xenosRolls(a)[0].ready);
  apply(a);assert.equal(a.system.corruption,3);
  a.flags.koronus.originConfirmed.career='';apply(a);assert.equal(a.system.corruption,0);
});
test('недостатки полка «Осквернённые» (1к10 порчи) и «Сломленные потерями» (1к10 безумия)',()=>{
  for(const [name,type,id] of [['Осквернённые','corruption','owCorruption'],['Сломленные потерями','insanity','owInsanity']]){
    const a=actor('Штурмовик',{},{path:{owDrawback:name},confirmed:{owDrawback:name}});
    const r=xenosRolls(a,'owDrawback');assert.equal(r[0].formula,'1d10');assert.ok(!r[0].ready);
    a.flags.koronus.stormRolls={owDrawback:{[id]:{value:7,formula:'1d10'}}};assert.ok(xenosRolls(a,'owDrawback')[0].ready);
    apply(a);assert.equal(a.system[type],7,name);
  }
  assert.equal(owScarRoll(actor('Штурмовик',{},{path:{owDrawback:'Культ рыцарства'}}),'owDrawback'),null);
});
test('техножрец-машиновед получает блок мыслеуправления хорошего качества и два выбранных импланта',()=>{
  const a=actor('Техножрец-машиновед',{implant1:'bionicHeart',implant2:'none'});
  const d=withOriginAssets(a,'career');const miu=d.cyber.find(i=>i.profileId==='miu');
  assert.ok(miu&&miu.quality==='good'&&miu.originRow==='career');
  a.flags.koronus.combatData=d;assert.equal(withoutOriginAssets(a,'career').cyber.length,0);
});
