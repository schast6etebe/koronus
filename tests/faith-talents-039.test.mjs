import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,queue,W} from './helpers/equipment-world.mjs';
import {newWeapon} from '../character/scripts/combat.mjs';
import {fateUses,useFateTalent,faithWard,faithEffects,wardAttackPenalty,maxOfFormula,wrathReady} from '../talents/faith.mjs';
import {payFate} from '../combat/fate.mjs';
import {protectionFor} from '../features/model.mjs';
import {quickAttack,quickDamage} from '../weapons/quick-attack.mjs';
const T=(...names)=>Object.fromEntries(names.map((name,i)=>['t'+i,{name}]));
const ctx=()=>{const log=W.createEventLog();return {log,spendFate:(x,o)=>payFate(x,{...o,log}),roll:f=>log.roll(f),targets:[b]};};
beforeEach(()=>{game.combat=null;game.scenes=Object.assign([],{viewed:{id:'s1'}});
 for(const x of [a,b]){x.flags.koronus.talents={};x.flags.koronus.faithWard=null;x.flags.koronus.wrathReady=null;x.system.fate={value:2,max:3};}});

test('fate uses appear only with the talent and are disabled without points',()=>{
 assert.deepEqual(fateUses(a),[]);
 a.flags.koronus.talents=T('Чистая вера','Гнев праведника');
 assert.deepEqual(fateUses(a).map(u=>u.id),['pureFaith','pureFaithBurn','wrath','wrathBurn']);
 a.system.fate.value=0;assert.ok(fateUses(a).find(u=>u.id==='wrath').disabled);
 assert.ok(!fateUses(a).find(u=>u.id==='wrathBurn').disabled,'сжигать можно при нуле текущих');
});
test('The Emperor Protects: fear and pinning immunity plus −10 to attacks for self and up to WPB allies',async()=>{
 a.flags.koronus.talents=T('Император защищает');
 const c=ctx();await useFateTalent(a,'emperorProtects',c);
 assert.equal(a.system.fate.value,1);
 for(const x of [a,b]){assert.ok(protectionFor(x,'fear'));assert.ok(protectionFor(x,'pinning'));assert.equal(wardAttackPenalty(x),-10);}
 game.scenes.viewed={id:'other'};
 assert.equal(faithWard(a),null,'действует до конца сцены');
});
test('Pure Faith: no fear for the scene, burn variant reduces maximum',async()=>{
 a.flags.koronus.talents=T('Чистая вера');
 await useFateTalent(a,'pureFaith',{...ctx(),targets:[]});
 assert.ok(protectionFor(a,'fear'));assert.ok(faithWard(a).corruption);
 await useFateTalent(a,'pureFaithBurn',{...ctx(),targets:[]});
 assert.equal(a.system.fate.max,2);
});
test('Wrath of the Righteous: +1d5 on the next tokenless damage, then cleared',async()=>{
 a.flags.koronus.talents=T('Гнев праведника');
 const w={...newWeapon('blade','melee'),name:'Меч',equipped:true,carried:true,weaponClass:'Холодное',trained:true,damage:'1d10'};
 a.flags.koronus.combatData.weapons=[w];
 await useFateTalent(a,'wrath',{...ctx(),targets:[]});
 assert.equal(wrathReady(a).mode,'spend');
 queue.push(20);await quickAttack(a,w,{},'wr-a');
 queue.push(4,3);const dmg=await quickDamage(a,W.record(a).weapons[0],'wr-d');
 assert.ok(dmg.lines.some(l=>l.includes('Гнев праведника: +3')));
 assert.equal(wrathReady(a),null);
});
test('max of a damage formula',()=>{assert.equal(maxOfFormula('1d10+4'),14);assert.equal(maxOfFormula('2d10-1'),19);assert.equal(maxOfFormula('1d5'),5);});
test('Blessed Radiance lends one fate point to a single ally',async()=>{
 a.flags.koronus.talents=T('Благословенная отвага');
 await useFateTalent(a,'lendFate',ctx());
 assert.equal(a.system.fate.value,1);assert.equal(b.system.fate.value,3);
 await assert.rejects(()=>useFateTalent(a,'lendFate',{...ctx(),targets:[]}),/ровно одного/);
});
