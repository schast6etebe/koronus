import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,queue,W} from './helpers/equipment-world.mjs';
import {newWeapon} from '../character/scripts/combat.mjs';
import {quickAttack,quickDamage} from '../weapons/quick-attack.mjs';
import {meleeModes,talentEffects} from '../talents/model.mjs';
import {chargeBonus,brutalChargeBonus,furiousReady,allOutBlocks,assaultPlan} from '../combat/assault.mjs';
import {originCheckOptions,originCheckEffects} from '../origins/checks.mjs';
import {originEffects} from '../origins/catalog.mjs';
import {originProfitBonus} from '../origins/profit.mjs';
import {xenosRolls,mobRuleCount,xenosCheckEffects} from '../origins/xenos.mjs';
let w;
beforeEach(()=>{game.combat=null;game.scenes=[];delete globalThis.canvas;
 w={...newWeapon('blade','melee'),name:'Меч',equipped:true,carried:true,weaponClass:'Холодное',trained:true,damage:'1d10+СИЛ'};
 a.flags.koronus.combatData.weapons=[w];a.flags.koronus.talents={};});
const pending=()=>a.getFlag('koronus','weaponPendingDamage');
test('every character can charge (+10) and all-out attack (+20); Berserk Charge raises charge to +20',()=>{
 const ids=meleeModes(a).map(([id])=>id);
 assert.ok(ids.includes('allOut')&&ids.includes('charge'));
 assert.ok(!meleeModes(a,{tokens:true}).some(([id])=>id==='charge'),'по токенам натиск — кнопка с перемещением');
 assert.equal(chargeBonus(a),10);
 a.flags.koronus.talents={berserk:{name:'Яростный натиск'}};
 assert.equal(chargeBonus(a),20);assert.equal(assaultPlan(a,'allOut').bonus,20);
});
test('tokenless all-out attack adds +20 to the hit roll',async()=>{
 queue.push(20);await quickAttack(a,w,{attackStyle:'allOut'},'allout');
 const base=pending().target;queue.push(20);await quickAttack(a,w,{},'plain');
 assert.equal(base-pending().target,20);
});
test('Furious Assault: a hit with an all-out attack offers one reaction attack with the same bonus',async()=>{
 a.flags.koronus.talents={fa:{name:'Неистовый натиск'}};
 queue.push(20);const first=await quickAttack(a,w,{attackStyle:'allOut'},'fa-1');
 assert.ok(first.lines.some(l=>l.includes('Неистовый натиск')));
 assert.equal(furiousReady(a).bonus,20);
 queue.push(25);const extra=await quickAttack(a,W.record(a).weapons[0],{attackStyle:'furious'},'fa-2');
 assert.ok(extra.lines[0].includes('дополнительная атака'));
 assert.equal(furiousReady(a),null);
 await assert.rejects(()=>quickAttack(a,W.record(a).weapons[0],{attackStyle:'furious'},'fa-3'),/сразу после попадания/);
});
test('a miss does not open Furious Assault',async()=>{
 a.flags.koronus.talents={fa:{name:'Неистовый натиск'}};
 queue.push(99);await quickAttack(a,w,{attackStyle:'allOut'},'fa-miss');
 assert.equal(furiousReady(a),null);
});
test('WAAAGH! follows a charge hit; Brutal Charge adds +3 damage in that turn',async()=>{
 a.flags.koronus.talents={w:{name:'ВОЙНА!'},b:{name:'Свирепый натиск'}};
 assert.equal(brutalChargeBonus(a),0);
 queue.push(20);await quickAttack(a,w,{attackStyle:'charge'},'charge');
 assert.equal(furiousReady(a).talent,'ВОЙНА!');
 assert.equal(brutalChargeBonus(a),3);
 queue.push(5);const dmg=await quickDamage(a,W.record(a).weapons[0],'charge-damage');
 assert.ok(dmg.lines.some(l=>l.includes('+3')));
});
test('all-out attack blocks dodging and parrying only during a started combat until the next turn',async()=>{
 const combatant={id:'ca',actor:a,getFlag:()=>null};
 game.combat={id:'c1',started:true,round:1,turn:0,combatant,combatants:[combatant],turns:[combatant]};
 await a.setFlag('koronus','weaponActions',null);
 queue.push(20);await quickAttack(a,w,{attackStyle:'allOut'},'blocked');
 assert.ok(allOutBlocks(a));
 game.combat.round=2;
 assert.ok(!allOutBlocks(a));
});
test('Sturdy gives +20 when resisting a grapple but not when grappling',()=>{
 a.flags.koronus.talents={s:{name:'Коренастое'}};
 const value=q=>talentEffects(a,q).filter(e=>e.type==='modifier').reduce((n,e)=>n+e.value,0);
 assert.equal(value({stat:'s',purpose:'grapple',grappleRole:'resist'}),20);
 assert.equal(value({stat:'s',purpose:'grapple',grappleRole:'active'}),0);
 assert.equal(value({stat:'ag',skill:'contortionist',purpose:'grappleEscape'}),20);
});
test('Mechanicus Implants respirator gives +20 against gas',()=>{
 a.flags.koronus.talents={m:{name:'Имплантаты Механикус'}};
 assert.equal(talentEffects(a,{stat:'t',hazard:'gas'}).find(e=>e.type==='modifier').value,20);
});
function career(name,selection){a.system.bio.originPath.career.value=name;a.flags.koronus.originConfirmed={career:name};a.flags.koronus.originSelections={career:selection};}
test('void master abilities have Russian names and reroll the declared ship test',()=>{
 career('Пустотный волк',{master:'pilot'});
 assert.ok(originEffects(a).talents.some(t=>t.name==='Мастер-пилот'&&t.notes.includes('Переброс')));
 assert.ok(originCheckOptions(a,{skill:'pilot',stat:'ag'}).some(o=>o.id==='smallCraft'));
 assert.ok(originCheckEffects(a,{skill:'pilot',stat:'ag',smallCraft:true}).some(e=>e.type==='reroll'));
 assert.ok(!originCheckEffects(a,{skill:'pilot',stat:'ag'}).some(e=>e.type==='reroll'));
});
test('navigator houses grant their book benefits',()=>{
 career('Навигатор',{house:'nomad'});
 const names=originEffects(a).talents.map(t=>t.name);
 assert.ok(names.includes('Родословная навигатора (Странствующий дом)'));assert.ok(names.includes('Одарённый (Навигация (Варп))'));
 assert.equal(originCheckEffects(a,{skill:'charm',stat:'fel',planetLocals:true})[0].value,-10);
 career('Навигатор',{house:'shrouded'});
 assert.equal(originCheckEffects(a,{skill:'barter',stat:'fel'})[0].value,10);
 assert.equal(originProfitBonus(a),-1);
 career('Навигатор',{house:'renegade'});
 assert.equal(xenosRolls(a)[0].id,'renegadeCorruption');
 assert.equal(originCheckEffects(a,{skill:'charm',stat:'fel',imperialAgency:true})[0].value,-10);
});
test('Mob Rule counts friendly ork tokens within 10 m',()=>{
 career('Орксар',{clan:'Гоффы'});
 b.system.bio.originPath.career.value='Орксар';b.flags.koronus.originConfirmed={career:'Орксар'};
 const scene={id:'mob',grid:{size:100,distance:1,units:'м'},tokens:[]};
 const tok=(actor,x)=>({actor,x,y:0,width:1,height:1,disposition:1,parent:scene});
 const tokens=[tok(a,0),tok(b,500)];scene.tokens=tokens;game.scenes=[scene];
 assert.equal(mobRuleCount(a),1);
 assert.equal(xenosCheckEffects(a,{stat:'wp',purpose:'fear'}).find(e=>e.type==='modifier').value,10);
 tokens[1].x=2000;assert.equal(mobRuleCount(a),0);
});
