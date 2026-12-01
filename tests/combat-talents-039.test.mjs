import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,queue,W} from './helpers/equipment-world.mjs';
import {newWeapon} from '../character/scripts/combat.mjs';
import {quickAttack,quickDamage,twinStrikeTalent} from '../weapons/quick-attack.mjs';
import {meleeModes} from '../talents/model.mjs';
import {outnumberBonus,manualOutnumber,sceneOutnumber,commandActive,commandWindow} from '../combat/outnumber.mjs';
import {armCounter,counterReady} from '../combat/counter.mjs';
let w;
beforeEach(()=>{game.combat=null;game.scenes=[];delete globalThis.canvas;
 w={...newWeapon('blade','melee'),name:'Меч',equipped:true,carried:true,weaponClass:'Холодное',trained:true,damage:'1d10+СИЛ',heldHand:'rightArm'};
 a.flags.koronus.combatData.weapons=[w];a.flags.koronus.talents={};b.flags.koronus.talents={};
 for(const k of ['counterReady','masterCommander','weaponPendingDamage','weaponLastResult'])a.flags.koronus[k]=null;});
const T=(...names)=>Object.fromEntries(names.map((name,i)=>['t'+i,{name}]));
const pending=()=>a.getFlag('koronus','weaponPendingDamage');

test('outnumbering: 2:1 gives +10, 3:1 gives +20; Combat Master cancels it',()=>{
 assert.equal(outnumberBonus(a,manualOutnumber({outnumber:'us2'})).bonus,10);
 assert.equal(outnumberBonus(a,manualOutnumber({outnumber:'us3'})).bonus,20);
 assert.equal(outnumberBonus(a,manualOutnumber({outnumber:'us3',targetCombatMaster:true})).bonus,0);
 assert.equal(outnumberBonus(a,manualOutnumber({outnumber:'them2'})).bonus,0);
});
test('Double Team adds +10, or +20 alongside an ally with the talent; All on One works when outnumbered',()=>{
 a.flags.koronus.talents=T('Плечом к плечу');
 assert.equal(outnumberBonus(a,manualOutnumber({outnumber:'us2'})).bonus,20);
 assert.equal(outnumberBonus(a,manualOutnumber({outnumber:'us2',allyDoubleTeam:true})).bonus,30);
 a.flags.koronus.talents=T('Все на одного');
 assert.equal(outnumberBonus(a,manualOutnumber({outnumber:'them3'})).bonus,20);
});
test('scene count: two allies on one target, a third far away',()=>{
 const scene={id:'s',grid:{size:100,distance:1},tokens:[]};
 const tok=(id,actor,x,d)=>{const t={id,actor,x,y:0,width:1,height:1,disposition:d,parent:scene};scene.tokens.push(t);return t;};
 const ally={uuid:'Actor.ally',flags:{koronus:{talents:T('Плечом к плечу')}},getFlag(ns,k){return this.flags[ns]?.[k];},system:{}};
 const far={uuid:'Actor.far',flags:{koronus:{}},getFlag(){return null;},system:{}};
 const src=tok('a',a,0,1),tgt=tok('b',b,100,-1);tok('ally',ally,200,1);tok('far',far,900,1);
 const state=sceneOutnumber(src,tgt);
 assert.equal(state.us,2);assert.equal(state.them,1);assert.ok(state.allyDoubleTeam);
 assert.equal(outnumberBonus(a,state).bonus,10);
});
test('Master and Commander shields allies until the commander next turn',()=>{
 const combat={id:'c',started:true,round:2,turn:1};
 a.flags.koronus.masterCommander=commandWindow(combat);
 assert.ok(commandActive(a,combat));
 assert.ok(commandActive(a,{...combat,round:3,turn:0}));
 assert.ok(!commandActive(a,{...combat,round:3,turn:1}));
});
test('tokenless outnumbering raises the melee target and is logged',async()=>{
 queue.push(20);await quickAttack(a,w,{},'plain');const base=pending().target;
 queue.push(20);const log=await quickAttack(a,w,{outnumber:'us2'},'crowd');
 assert.equal(pending().target-base,10);
 assert.ok(log.lines.some(l=>l.includes('Численное превосходство')));
});
test('Counter Attack: armed only by a successful parry in combat, then a free −20 attack with the same weapon',async()=>{
 const foe={uuid:'Actor.foe',name:'Пират'};
 assert.equal(await armCounter(a,w,foe,null,{id:'c',started:true,round:1,turn:0}),false,'без таланта нет');
 a.flags.koronus.talents=T('Контратака');
 const combat={id:'c',started:true,round:1,turn:0,combatant:{actor:foe},combatants:[]};game.combat=combat;
 assert.ok(await armCounter(a,w,foe,null,combat));
 assert.equal(counterReady(a).targetName,'Пират');
 queue.push(20);await quickAttack(a,w,{},'plain-c');game.combat=combat;const base=pending().target;
 queue.push(20);const log=await quickAttack(a,W.record(a).weapons[0],{attackStyle:'counter'},'counter');
 assert.equal(base-pending().target,20);assert.ok(log.lines[0].includes('Контратака'));
 assert.equal(counterReady(a),null);
 await assert.rejects(()=>quickAttack(a,W.record(a).weapons[0],{attackStyle:'counter'},'counter-2'),/сразу после успешного парирования/);
 game.combat=null;
});
test('Stun is available to everyone at −20; Takedown removes the penalty and adds its own mode',async()=>{
 assert.ok(meleeModes(a).some(([id])=>id==='stun'));assert.ok(!meleeModes(a).some(([id])=>id==='takedown'));
 queue.push(20);await quickAttack(a,w,{},'p');const base=pending().target;
 queue.push(20);await quickAttack(a,w,{attackStyle:'stun'},'stun');assert.equal(base-pending().target,20);
 a.flags.koronus.talents=T('Нокдаун');
 queue.push(20);await quickAttack(a,w,{attackStyle:'stun'},'stun-2');assert.equal(pending().target,base);
 assert.ok(meleeModes(a).some(([id])=>id==='takedown'));
});
test('Dual Strike: one roll, no −20, both blades queued for damage',async()=>{
 const left={...newWeapon('dagger','melee'),name:'Кинжал',equipped:true,carried:true,weaponClass:'Холодное',trained:true,damage:'1d5+СИЛ',heldHand:'leftArm'};
 a.flags.koronus.combatData.weapons=[w,left];
 a.flags.koronus.talents=T('Парное оружие (Рукопашная)','Двойной удар');
 assert.equal(twinStrikeTalent(a,w,left),'Двойной удар');
 queue.push(20);await quickAttack(a,w,{},'base');const base=pending().target;
 queue.push(20);const log=await quickAttack(a,w,{attackStyle:'dual',twinStrike:true,offhandId:left.id},'twin');
 assert.equal(pending().target,base);assert.equal(pending().hits,2);
 assert.ok(log.lines[0].includes('Двойной удар'));
 queue.push(5,3);const dmg=await quickDamage(a,W.record(a).weapons[0],'twin-d');
 assert.ok(dmg.lines.some(l=>l.includes('Кинжал')));
});
import {talentEffects} from '../talents/model.mjs';
import {originCheckOptions} from '../origins/checks.mjs';
const sum=(actor,q)=>talentEffects(actor,q).filter(e=>e.type==='modifier').reduce((n,e)=>n+e.value,0);
const has=(actor,q,type)=>talentEffects(actor,q).some(e=>e.type===type);
test('simple check talents: environment, greed, ethereal blessing, betrayal, void tactician, supply lines',()=>{
 a.flags.koronus.talents=T('Что не убивает, то не убивает');
 assert.equal(sum(a,{stat:'t',purpose:'poisonResistance'}),20);
 assert.ok(originCheckOptions(a,{stat:'t'}).some(o=>o.id==='environmentHazard'));
 assert.equal(sum(a,{stat:'t',environmentHazard:true}),20);assert.equal(sum(a,{stat:'t'}),0);
 a.flags.koronus.talents=T('Жадность – это хорошо');
 assert.ok(has(a,{stat:'wp',purpose:'fear'},'reroll'));assert.ok(!has(a,{stat:'wp',purpose:'psychic'},'reroll'));
 a.flags.koronus.talents=T('Благословление эфирных');const old=a.system.wounds.value;
 a.system.wounds.value=-2;assert.ok(has(a,{},'protection'));a.system.wounds.value=old;
 a.flags.koronus.talents=T('В ожидании предательства');
 assert.ok(talentEffects(a,{}).some(e=>e.type==='protection'&&e.hazards.includes('surprised')));
 a.flags.koronus.talents=T('Пустотный тактик');assert.equal(sum(a,{stat:'bs',shipShooting:true}),10);
 a.flags.koronus.talents=T('Превосходные линии снабжения');assert.equal(sum(a,{stat:'fel',tauGear:true}),20);
});
test('Iron Discipline lets NPC followers reroll fear; Into the Jaws of Hell makes them immune',()=>{
 const scene={tokens:[]};
 const npc={uuid:'Actor.npc',type:'npc',flags:{koronus:{}},getFlag(){return null;},system:{},statuses:new Set()};
 npc.token={parent:scene,disposition:1};scene.tokens.push({actor:npc,disposition:1});
 const leader={uuid:'Actor.lead',type:'character',name:'Капитан',flags:{koronus:{talents:T('Железная дисциплина')}},getFlag(ns,k){return this.flags[ns]?.[k];},system:{}};
 scene.tokens.push({actor:leader,disposition:1});
 assert.ok(has(npc,{stat:'wp',purpose:'fear'},'reroll'));
 leader.flags.koronus.talents=T('К демону в пасть');
 assert.ok(talentEffects(npc,{stat:'wp',purpose:'pinning'}).some(e=>e.type==='protection'));
 scene.tokens[1].disposition=-1;assert.ok(!has(npc,{stat:'wp',purpose:'fear'},'protection'));
});
import {squigState,squigFocusBonus,eatSquigs,waaaghChoices,ZOG} from '../psychic/ork-talents.mjs';
import {HEADBANG} from '../psychic/waaagh-tables.mjs';
test('Glowing Squigs: +20 to the next focus test this round, then a 2d5-day regrowth',async()=>{
 a.flags.koronus.talents=T('Сверкающие сквиги');a.flags.koronus.glowSquigs=null;game.time={worldTime:0};
 const log=W.createEventLog();queue.push(6);
 await eatSquigs(a,log,f=>log.roll(f));
 assert.equal(squigFocusBonus(a),20);assert.equal(squigState(a).ready,false);
 await assert.rejects(()=>eatSquigs(a,log,f=>log.roll(f)),/не вырос/);
 game.time.worldTime=6*86400+1;assert.equal(squigState(a).ready,true);
});
test('Warphead widens headbang choices by insanity; Zog! adds a fate option',()=>{
 a.flags.koronus.talents=T('Варпоголовый');a.system.insanity=0;
 assert.equal(waaaghChoices(a,HEADBANG,40).choice,false);
 a.system.insanity=15;
 const wide=waaaghChoices(a,HEADBANG,40);
 assert.ok(wide.choice);assert.ok(wide.candidates.every(v=>Math.abs(v-40)<=15));
 a.flags.koronus.talents=T('Зог!','Мелюзга');a.system.fate={value:1,max:2};
 assert.ok(waaaghChoices(a,HEADBANG,40,{zog:true}).candidates.includes(ZOG));
 a.system.fate={value:0,max:2};assert.ok(!waaaghChoices(a,HEADBANG,40,{zog:true}).choice);
});
