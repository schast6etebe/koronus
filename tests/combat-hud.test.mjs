import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,queue,W,gm,player,docs,patch} from './helpers/equipment-world.mjs';
import {newWeapon} from '../character/scripts/combat.mjs';
import {turnState,reactionSlot} from '../combat/state.mjs';
import {readyCost,reloadUnits,reactionBonuses} from '../combat/traits.mjs';
import {combatAction,activeTalents,markCurrentTurn} from '../combat/actions.mjs';
import {requestInitiative,handleInitiativeRequest} from '../character/scripts/initiative.mjs';
import {quickAttack,quickDamage} from '../weapons/quick-attack.mjs';
let combat,w;
const list = rows => Object.assign(rows,{get(id){return this.find(c=>c.id===id);}});
function member(actor,id){return {id,actor,actorId:actor.id,name:actor.name,initiative:null,flags:{koronus:{}},getFlag(ns,k){return this.flags[ns]?.[k]},async setFlag(ns,k,v){this.flags[ns][k]=v},async unsetFlag(ns,k){delete this.flags[ns][k]},async update(p){patch(this,p)}};}
beforeEach(()=>{
 a.type='acolyte';b.type='npc';delete a.token;delete b.token;game.scenes=[];game.messages=[];
 combat={id:'combat',round:1,turn:0,started:true,combatants:list([member(a,'ca'),member(b,'cb')]),get turns(){return this.combatants},get combatant(){return this.turns[this.turn]},getFlag(){},async update(p){Object.assign(this,p)},async createEmbeddedDocuments(type,rows){assert.equal(type,'Combatant');const added=rows.map(data=>({...member(docs.get('Actor.'+data.actorId),'new'+this.combatants.length),...data}));this.combatants.push(...added);return added}};
 game.combat=combat;game.combats=new Map([[combat.id,combat]]);
 w={...newWeapon('gun','ranged'),name:'Лазган',equipped:true,weaponClass:'Основное',ammo:40,ammoMax:40,damage:'1d10+2'};a.flags.koronus.combatData.weapons=[w];
 Roll.prototype.toMessage=async()=>{};
});
const act=(operation,extra={},author=gm)=>combatAction(a,{combatId:combat.id,operation,...extra},'event',author);
const req=(id,author=player,actor=a)=>({id,author,user:author,flags:{koronus:{initiativeRequest:{type:'roll',combatId:combat.id,actorUuid:actor.uuid,choice:'agility',userId:gm.id}}},getFlag(ns,k){return this.flags[ns]?.[k]},async setFlag(ns,k,v){this.flags[ns][k]=v},async update(p){patch(this,p)}});
test('initiative joins actor without token once, even for concurrent requests, and preserves its result',async()=>{
 combat.started=false;combat.combatants=list([]);queue.push(11);
 const x=req('join1'),y=req('join2');await Promise.all([W.serial(()=>handleInitiativeRequest(x)),W.serial(()=>handleInitiativeRequest(y))]);
 assert.equal(combat.combatants.length,1);assert.equal(combat.combatants[0].actorId,a.id);assert.equal(combat.combatants[0].tokenId,undefined);assert.equal(combat.combatants[0].initiative,11);assert.equal(combat.combatants[0].getFlag('koronus','initiativeSource').bonus,4);assert.equal(queue.length,0);
 await handleInitiativeRequest(x);assert.equal(combat.combatants.length,1);
});
test('initiative authenticates the actual message author; forged GM userId never grants ownership',async()=>{
 combat.combatants=list([]);const intruder={id:'x',isGM:false};game.users.push(intruder);const get=game.users.get;game.users.get=id=>id==='x'?intruder:get(id);
 try{await assert.rejects(()=>handleInitiativeRequest(req('bad',intruder)),/Нет прав/);assert.equal(combat.combatants.length,0);}finally{game.users.get=get;game.users.splice(game.users.indexOf(intruder),1);}
});
test('initiative requires a current combat, not a token or selected scene',async()=>{
 game.combat=null;await assert.rejects(()=>requestInitiative(a),/создать текущий бой/);
});
test('two manual spends exhaust only that actor; undo refunds precisely one and is GM-only',async()=>{
 await act('spend');await act('spend');assert.equal(turnState(a,combat).spent,2);await assert.rejects(()=>act('spend'),/потрачены/);
 await assert.rejects(()=>act('undo',{},player),/ведущему/);await act('undo');assert.equal(turnState(a,combat).spent,1);assert.equal(turnState(b,combat).spent,0);
 await act('undo');assert.equal(turnState(a,combat).spent,0);await assert.rejects(()=>act('undo'),/нет списания/);
});
test('CHD reset at own turn, never early on global round boundary; old-turn undo unavailable',async()=>{
 combat.turn=1;await combatAction(b,{combatId:combat.id,operation:'spend'},'b',gm);assert.equal(turnState(b,combat).spent,1);
 combat.round=2;combat.turn=0;assert.equal(turnState(b,combat).spent,1);
 combat.turn=1;assert.equal(turnState(b,combat).spent,0);assert.equal(turnState(b,combat).history.length,0);
});
test('aim spends 1/2 CHD, applies once to the shared attack, damage does not spend again',async()=>{
 await act('aim',{weaponId:w.id,units:1});queue.push(30);await quickAttack(a,w,{},'attack');assert.equal(a.getFlag('koronus','weaponPendingDamage').target,50);assert.equal(turnState(a,combat).spent,2);assert.equal(a.getFlag('koronus','weaponAim'),null);
 queue.push(8);await quickDamage(a,W.record(a).weapons[0],'damage');assert.equal(turnState(a,combat).spent,2);
 await act('undo');assert.equal(turnState(a,combat).spent,1);assert.equal(W.record(a).weapons[0].ammo,39);assert.equal(a.getFlag('koronus','weaponPendingDamage').consumed,true);
});
test('full aim survives into own next turn; other action cancels it',async()=>{
 await act('aim',{weaponId:w.id,units:2});combat.round=2;queue.push(30);await quickAttack(a,w,{},'hit');assert.equal(a.getFlag('koronus','weaponPendingDamage').target,60);
 combat.round=3;await act('aim',{weaponId:w.id,units:1});await act('spend');assert.equal(a.getFlag('koronus','weaponAim'),null);
});
test('semi-auto is a full action and GM undo refunds both markers without refunding ammo',async()=>{
 w.modes.semi=true;w.shots.semi=3;queue.push(20);await quickAttack(a,w,{fireMode:'semi'},'burst');assert.equal(turnState(a,combat).spent,2);assert.equal(W.record(a).weapons[0].ammo,37);
 await act('undo');assert.equal(turnState(a,combat).spent,0);assert.equal(W.record(a).weapons[0].ammo,37);
});
test('dodge shares base reaction with parry; Step Aside and Wall of Steel grant type-specific extras',async()=>{
 combat.turn=1;a.flags.koronus.talents={step:{name:'Шаг в сторону'},wall:{name:'Стена стали'}};
 queue.push(20,20);await act('dodge');await act('dodge');assert.equal(turnState(a,combat).spent,0);await assert.rejects(()=>act('dodge'),/Реакция/);
 assert.equal(reactionSlot(turnState(a,combat),'parry',reactionBonuses(a)),'extraParry');
 const sword={...newWeapon('sword','melee'),equipped:true,weaponClass:'Одноручное'};a.flags.koronus.combatData.weapons.push(sword);queue.push(20);await act('parry',{weaponId:sword.id});assert.equal(reactionSlot(turnState(a,combat),'parry',reactionBonuses(a)),null);
 combat.round=2;assert.equal(turnState(a,combat).reaction,false);
});
test('movement and disengage charge correct costs but never move a token',async()=>{
 const r=await act('move',{mode:'half'});assert.ok(r.lines[0].includes('4 м'));assert.equal(turnState(a,combat).spent,1);assert.equal(a.token,undefined);
 await assert.rejects(()=>act('disengage'),/потрачены/);await act('undo');await act('disengage');assert.equal(turnState(a,combat).spent,2);
});
test('Quick Draw only changes drawing cost, stowing remains paid, two-handed melee excluded',async()=>{
 a.flags.koronus.talents={quick:{name:'Быстрое выхватывание'}};
 assert.equal(readyCost(a,w,'draw'),0);assert.equal(readyCost(a,w,'stowDraw'),1);assert.equal(readyCost(a,w,'stow'),1);
 assert.equal(readyCost(a,{...w,kind:'melee',weaponClass:'Двуручное'},'draw'),1);
 await act('ready',{weaponId:w.id,method:'stowDraw'});assert.equal(W.record(a).weapons[0].equipped,true);assert.equal(turnState(a,combat).spent,1);
});
test('Rapid Reload halves and rounds down, free reload and multi-turn progress use shared action ledger',async()=>{
 a.flags.koronus.combatData.ammunition=[{key:'rounds:Лазган',quantity:80,carried:true}];
 a.flags.koronus.talents={rapid:{name:'Rapid Reload'}};w.ammo=0;w.reload=1;assert.equal(reloadUnits(a,w),0);await W.execute(a,w,'reload',{},'free');assert.equal(turnState(a,combat).spent,0);assert.equal(W.record(a).weapons[0].ammo,40);assert.equal(W.record(a).ammunition[0].quantity,40);
 w.ammo=0;w.reload=6;await W.execute(a,w,'reload',{},'r1');await W.execute(a,W.record(a).weapons[0],'reload',{},'r2');assert.equal(W.record(a).weapons[0].reloadRemaining,1);assert.equal(turnState(a,combat).spent,2);
 combat.round=2;await W.execute(a,W.record(a).weapons[0],'reload',{},'r3');assert.equal(W.record(a).weapons[0].ammo,40);assert.equal(W.record(a).ammunition[0].quantity,0);
});
test('active talent buttons are actor-specific; passive talents do not spend actions or appear',async()=>{
 a.flags.koronus.talents={passive:{id:'passive',name:'Пассивный'},call:{id:'call',name:'Клич',activation:'half',notes:'Описание'}};
 assert.equal(activeTalents(a).length,1);assert.equal(activeTalents(b).length,0);await act('talent',{id:'call'});assert.equal(turnState(a,combat).spent,1);await assert.rejects(()=>act('talent',{id:'passive'}),/отсутствует/);
});
test('Feedback Screech tests nearby hearing targets and removes one half action on their next turn',async()=>{
 a.flags.koronus.talents={screech:{name:'Резонансный визг'}};
 const scene={id:'scene',grid:{size:100,distance:1,units:'м'},tokens:[]};
 const source={id:'sa',uuid:'Scene.scene.Token.sa',actor:a,x:0,y:0,width:1,height:1,parent:scene};
 const target={id:'sb',uuid:'Scene.scene.Token.sb',actor:b,x:100,y:0,width:1,height:1,parent:scene};
 scene.tokens=[source,target];a.token=source;b.token=target;game.scenes=[scene];
 queue.push(80);
 const {useTalent}=await import('../talents/runtime.mjs');
 const out=await useTalent(a,{id:'feedbackScreech'},'screech',gm);
 assert.ok(out.lines.some(line=>line.includes('теряет 1 ЧД')));
 combat.turn=1;
 assert.equal(turnState(b,combat).spent,1);
 assert.equal(turnState(a,combat).spent,0);
});
test('Rite of Fear requires two minutes before its 50 m area appears and can be ended',async()=>{
 a.flags.koronus.talents={rite:{name:'Ритуал страха'}};
 const templates=[];
 const scene={id:'rite-scene',grid:{size:100,distance:1,units:'м'},tokens:[],
   async createEmbeddedDocuments(_type,rows){const created=rows.map((row,index)=>({...row,id:'rite-'+index}));templates.push(...created);return created;},
   async deleteEmbeddedDocuments(_type,ids){for(const id of ids){const i=templates.findIndex(t=>t.id===id);if(i>=0)templates.splice(i,1);}}};
 const source={id:'sa',uuid:'Scene.rite-scene.Token.sa',actor:a,x:0,y:0,width:1,height:1,parent:scene};
 scene.tokens=[source];a.token=source;game.scenes=[scene];game.combat=null;game.time={worldTime:0};
 const {useTalent}=await import('../talents/runtime.mjs');
 await useTalent(a,{id:'riteFear'},'start',gm);
 assert.equal(templates.length,0);
 await assert.rejects(()=>useTalent(a,{id:'riteFear'},'early',gm),/120 секунд/);
 game.time.worldTime=120;await useTalent(a,{id:'riteFear'},'activate',gm);
 assert.equal(templates[0].distance,50);
 await useTalent(a,{id:'riteFear'},'end',gm);assert.equal(templates.length,0);
});
test('Rite of Awe gives a human NPC -10 to a skill check until its Willpower save succeeds',async()=>{
 const scene={id:'awe-scene',grid:{size:100,distance:1,units:'м'},tokens:[]};
 a.flags.koronus.talents={rite:{name:'Ритуал трепета'}};a.flags.koronus.riteAwe={active:true,sceneId:scene.id,startedAt:120};
 b.flags.koronus.ritualHuman=true;
 b.system.skills.awareness.advance=1;
 const source={id:'sa',actor:a,x:0,y:0,width:1,height:1,parent:scene},victim={id:'sb',actor:b,x:100,y:0,width:1,height:1,parent:scene};
 scene.tokens=[source,victim];game.scenes=[scene];
 const {featureCheck}=await import('../features/runtime.mjs');
 const makeLog=()=>({lines:[],rolls:[],async roll(formula){const roll=await new Roll(formula).evaluate();this.rolls.push(roll);return roll;}});
 queue.push(80,20);let log=makeLog();await featureCheck(b,{skill:'awareness'},log,{label:'Внимательность'});
 assert.ok(log.lines.some(line=>line.includes('провал; −10')));assert.equal(log.rolls.length,2);
 queue.push(10,20);log=makeLog();await featureCheck(b,{skill:'awareness'},log,{label:'Внимательность'});
 assert.ok(log.lines.some(line=>line.includes('воздействие снято')));
 queue.push(20);log=makeLog();await featureCheck(b,{skill:'awareness'},log,{label:'Внимательность'});
 assert.equal(log.rolls.length,1);
});

test('sorting participants does not restore spent CHD; a skipped next turn still gets a fresh budget',async()=>{
 await markCurrentTurn(combat);await act('spend');
 combat.turn=1;await markCurrentTurn(combat);
 combat.combatants.reverse();combat.turn=0;assert.equal(turnState(a,combat).spent,1);
 combat.round=2;combat.turn=1;await markCurrentTurn(combat);assert.equal(turnState(a,combat).spent,0);
 combat.turn=0;assert.equal(turnState(a,combat).spent,0);
});
test('network duplicate manual spend charges once and player cannot forge the GM undo operation',async()=>{
 const message=(id,action,context)=>({id,author:player,flags:{koronus:{weaponRequest:{actor:a.uuid,action,context:{combatId:combat.id,...context}}}},getFlag(ns,k){return this.flags[ns]?.[k]},async setFlag(ns,k,v){this.flags[ns][k]=v},async update(p){patch(this,p)}});
 const m=message('spend-network','combat:action',{operation:'spend',units:999});
 await Promise.all([W.processRequest(m),W.processRequest(m)]);assert.equal(turnState(a,combat).spent,1);assert.equal(m.getFlag('koronus','weaponRequestState'),'done');
 const u=message('undo-network','combat:undo',{operation:'undo'});await W.processRequest(u);assert.equal(turnState(a,combat).spent,1);
});
