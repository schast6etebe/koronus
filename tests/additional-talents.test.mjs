import {test} from 'node:test';
import assert from 'node:assert/strict';
import {a} from './helpers/equipment-world.mjs';
import {talents,npcTalents,library} from '../core/talents.mjs';
import {TAU_TALENTS} from '../talents/additional-catalog.mjs';
import {coverageFor} from '../talents/coverage.mjs';
import {furiousFusillade,trainedWith} from '../talents/model.mjs';
import {hitCount} from '../weapons/rules.mjs';

test('all Tau talents and the NPC fate talent appear once in the appropriate catalogs',()=>{
  assert.equal(TAU_TALENTS.length,25);
  assert.equal(new Set(talents.map(t=>t.id)).size,talents.length);
  for(const row of TAU_TALENTS){
    assert.equal(talents.filter(t=>t.name===row.name).length,1,row.name);
    assert.ok(coverageFor(row.name).status);
  }
  assert.equal(npcTalents.length,1);
  assert.equal(npcTalents[0].name,'Печать судьбы');
  assert.equal(library({type:'acolyte',items:[],getFlag:()=>null}).some(t=>t.name==='Печать судьбы'),false);
  assert.equal(library({type:'npc',items:[],getFlag:()=>null}).filter(t=>t.name==='Печать судьбы').length,1);
});

test('Tau weapon training applies to marked weapons only',()=>{
  a.flags.koronus.talents={tau:{name:'Владение оружием касты Огня'}};
  assert.equal(trainedWith(a,{bookFamily:'tau',trainingTalent:'Владение экзотическим оружием (Тау)'}),true);
  assert.equal(trainedWith(a,{trainingTalent:'Владение экзотическим оружием (Тау)'}),true);
  assert.equal(trainedWith(a,{trainingTalent:'Владение экзотическим оружием (Эльдары)'}),false);
  a.flags.koronus.talents={};
  assert.equal(trainedWith(a,{bookFamily:'tau',trainingTalent:'Владение экзотическим оружием (Тау)'}),false);
});

test('Furious Fusillade adds one success degree only to a successful aimed burst',()=>{
  a.flags.koronus.talents={burst:{name:'Шквальный огонь'}};
  const weapon={kind:'ranged',mode:'auto',shots:{auto:10},traits:[]};
  const result={success:true,degrees:0};
  assert.equal(furiousFusillade(a,weapon,10,result),true);
  assert.equal(result.degrees,1);
  assert.equal(hitCount(weapon,result),2);
  for(const [mode,aim,success] of [['single',10,true],['semi',0,true],['auto',10,false]]){
    const r={success,degrees:0};
    assert.equal(furiousFusillade(a,{...weapon,mode},aim,r),false);
    assert.equal(r.degrees,0);
  }
  a.flags.koronus.talents={};
  assert.equal(furiousFusillade(a,weapon,10,{success:true,degrees:0}),false);
});
