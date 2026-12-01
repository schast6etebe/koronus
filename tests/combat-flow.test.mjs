import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
globalThis.Hooks??={once(){},on(){}};
import {a,b,ta,tb,queue,W,gm,player,cards,fx,docs,makeActor,makeToken,scene} from './helpers/equipment-world.mjs';
import {newWeapon} from '../character/scripts/combat.mjs';
const S=v=>String(v||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,900);
const list = rows => Object.assign(rows,{get(id){return this.find(c=>c.id===id);}});
function member(actor,id,tok){return {id,actor,actorId:actor.id,tokenId:tok?.id,token:tok,name:actor.name,initiative:10,flags:{koronus:{}},getFlag(ns,k){return this.flags[ns]?.[k]},async setFlag(ns,k,v){this.flags[ns][k]=v},async unsetFlag(ns,k){delete this.flags[ns][k]},async update(p){Object.assign(this,p)}};}
function msg(id,req,author=player){return {id,author,user:author,content:'',rolls:[],flags:{koronus:{weaponRequest:req}},getFlag(ns,k){return this.flags?.[ns]?.[k]},async setFlag(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=v},async update(p){for(const [k,v] of Object.entries(p)){if(k.startsWith('flags.')){const [,ns,f]=k.split('.');this.flags[ns][f]=v}else this[k]=v}}};}
let w,combat;
let alive=0;const answer=async(kind='none',me=alive)=>{const {handleReactionReply}=await import('../combat/reaction-prompt.mjs');for(let i=0;i<50&&me===alive;i++){await new Promise(r=>setTimeout(r,5));if(me!==alive)break;const off=cards.filter(c=>c.flags?.koronus?.reactionOffer).at(-1)?.flags.koronus.reactionOffer;if(off&&!off._done){off._done=1;return handleReactionReply({author:gm,getFlag:(ns,k)=>k==='reactionReply'?{id:off.id,actorUuid:off.actorUuid,kind}:undefined});}}return 'no-offer';};
async function run(m,kind){const me=++alive;const p=W.processRequest(m);const r=await Promise.race([p.then(()=>'done'),answer(kind,me).then(x=>'answered:'+x)]);await p;alive++;return r;}
beforeEach(()=>{a.type='acolyte';b.type='npc';game.messages=[];Roll.prototype.toMessage=async()=>{};
  combat={id:'combat',round:1,turn:0,started:true,combatants:list([member(a,'ca',ta),member(b,'cb',tb)]),get turns(){return this.combatants},get combatant(){return this.turns[this.turn]},getFlag(){},async update(p){Object.assign(this,p)}};
  game.combat=combat;game.combats=new Map([[combat.id,combat]]);
  w={...newWeapon('gun','ranged'),name:'Автоган',equipped:true,weaponClass:'Основное',trained:true,range:30,ammo:40,ammoMax:40,damage:'1d10+3',modes:{single:true,semi:true,auto:true},shots:{single:1,semi:3,auto:10}};
  a.flags.koronus.combatData.weapons=[w];
});
test('S1 очередь: зоны по каждому попаданию',async()=>{
  queue.push(10,...Array(30).fill(6));
  const m=msg('s1',{actor:a.uuid,weapon:w.id,action:'attack',context:{source:ta.uuid,target:tb.uuid,fireMode:'auto'}});
  await run(m,'none');assert.equal(m.flags.koronus.weaponRequestState,'done');assert.equal(b.system.wounds.value,86);assert.match(S(m.content),/Правая рука.*Корпус.*Левая рука/);assert.ok(fx.some(f=>f.property==='shot'));
});
test('S2 ход чужой: стрельба не в свой ход',async()=>{
  combat.turn=1;queue.push(10,6,6,6);
  const m=msg('s2',{actor:a.uuid,weapon:w.id,action:'attack',context:{source:ta.uuid,target:tb.uuid,fireMode:'single'}});
  await run(m,'none');assert.match(S(m.content),/Дождитесь хода/);
});
test('S3 ближний бой с 5 м',async()=>{
  const k={...newWeapon('knife','melee'),name:'Нож',equipped:true,weaponClass:'Холодное',trained:true,damage:'1d5+3'};a.flags.koronus.combatData.weapons=[k];queue.push(10,6,6,6);
  const m=msg('s3',{actor:a.uuid,weapon:k.id,action:'attack',context:{source:ta.uuid,target:tb.uuid}});
  await run(m,'none');assert.match(S(m.content),/вне досягаемости/);
});
test('S4 ближний бой вплотную',async()=>{
  tb.x=100;const k={...newWeapon('knife','melee'),name:'Нож',equipped:true,weaponClass:'Холодное',trained:true,damage:'1d5+3'};a.flags.koronus.combatData.weapons=[k];queue.push(10,6,6,6,6);
  const m=msg('s4',{actor:a.uuid,weapon:k.id,action:'attack',context:{source:ta.uuid,target:tb.uuid}});
  await run(m,'none');assert.equal(b.system.wounds.value,98);assert.ok(fx.some(f=>f.property==='swing'));
});
test('S5 НПС стреляет в игрока: реакция уходит игроку',async()=>{
  combat.turn=1;b.owner='gm';const g={...w,id:'npcgun'};b.flags.koronus.combatData.weapons=[g];queue.push(10,6,6,6,6);
  const m=msg('s5',{actor:b.uuid,weapon:g.id,action:'attack',context:{source:tb.uuid,target:ta.uuid,fireMode:'single'}},gm);
  await run(m,'dodge');assert.match(S(m.content),/заявлено уклонение/);assert.deepEqual(cards.find(c=>c.flags?.koronus?.reactionOffer).flags.koronus.reactionOffer.zones,['Голова']);
});
test('S6 быстрый путь: цель на T без своего токена',async()=>{
  queue.push(10,6,6,6);
  const m=msg('s6',{actor:a.uuid,weapon:w.id,action:'attack',context:{targetOnly:tb.uuid,fireMode:'single',rangeBand:'point'}});
  await run(m);assert.match(S(m.content),/В упор.*\+30/);assert.match(S(m.content),/1-я — Голова/);
  const d=msg('s6d',{actor:a.uuid,weapon:w.id,action:'damage',context:{}});
  await run(d);assert.equal(b.system.wounds.value,98);assert.match(S(d.content),/Попадание 1 \(Голова\)/);
});
test('S7 несвязанный токен: лист из списка актёров',async()=>{
  const copy=makeActor('a-copy');copy.flags.koronus.combatData.weapons=[{...w}];copy.isToken=true;
  const t=makeToken(copy,'tok2',200);t.actorId='a';delete a.token;copy.token=t;
  scene.tokens.splice(scene.tokens.indexOf(ta),1);
  const {selectedAttackTokens}=await import('../weapons/scene-context.mjs');
  const pair=selectedAttackTokens(a,new Set([{document:tb}]));assert.equal(pair.source,t.uuid);
  queue.push(10,6,6,6);
  const m=msg('s7',{actor:a.uuid,weapon:w.id,action:'attack',context:{...pair,fireMode:'single'}});
  await run(m,'none');assert.equal(copy.flags.koronus.combatData.weapons[0].ammo,39);assert.equal(a.flags.koronus.combatData.weapons[0].ammo,40);
});
test('S8 бой создан, но не начат',async()=>{
  combat.started=false;combat.round=0;queue.push(10,6,6,6);
  const m=msg('s8',{actor:a.uuid,weapon:w.id,action:'attack',context:{source:ta.uuid,target:tb.uuid,fireMode:'single'}});
  await run(m,'none');assert.equal(b.system.wounds.value,98);
});
test('S9 в инициативе несвязанный токен, атака из листа актёра без токена',async()=>{
  const copy=makeActor('a-copy');copy.flags.koronus.combatData.weapons=[{...w}];copy.isToken=true;
  const t=makeToken(copy,'tok2',200);t.actorId='a';delete a.token;copy.token=t;scene.tokens.splice(scene.tokens.indexOf(ta),1);
  combat.combatants[0]=member(copy,'ca',t);queue.push(10,6,6,6);
  const m=msg('s9',{actor:a.uuid,weapon:w.id,action:'attack',context:{targetOnly:tb.uuid,fireMode:'single'}});
  await run(m,'none');assert.equal(m.flags.koronus.weaponRequestState,'done');
});

test('реакция НПС: настройка «авто» уклоняется, «без реакции» сразу, игрок-владелец всегда спрашивается',async()=>{
  const {autoReaction}=await import('../combat/reaction-prompt.mjs');
  const npc={testUserPermission:u=>u.isGM},ch=[{kind:'parry',weaponId:'x'},{kind:'dodge'}];
  assert.deepEqual(autoReaction(npc,ch,'auto'),{kind:'dodge',weaponId:''});
  assert.deepEqual(autoReaction(npc,ch,'none'),{kind:'none'});
  assert.equal(autoReaction(npc,ch,'ask'),null);
  assert.equal(autoReaction(a,ch,'auto'),null);
});
test('ожидание реакции снимается ведущим: атака продолжается «без реакции»',async()=>{
  const {expireAllReactions}=await import('../combat/reaction-prompt.mjs');queue.push(10,6,6,6);
  const m=msg('exp',{actor:a.uuid,weapon:w.id,action:'attack',context:{source:ta.uuid,target:tb.uuid,fireMode:'single'}});
  game.messages=Object.assign([m],{get:id=>id===m.id?m:null});const p=W.processRequest(m);for(let i=0;i<20&&!cards.some(c=>c.flags?.koronus?.reactionOffer);i++)await new Promise(r=>setTimeout(r,5));
  assert.match(S(m.content),/Ждём реакцию цели/);await expireAllReactions();await p;
  assert.equal(m.flags.koronus.weaponRequestState,'done');assert.equal(b.system.wounds.value,98);
});
test('гибель по таблице критов отмечает токен и инициативу',async()=>{
  let st=null;b.toggleStatusEffect=async(id,o)=>{st=[id,o.active];};
  await W.markDead(b);assert.deepEqual(st,['dead',true]);assert.equal(combat.combatants[1].defeated,true);
});
test('НПС: раны не уходят ниже 0, на 0 — гибель, критов нет; игрок получает критический урон 0/10',async()=>{
  let dead=0;b.toggleStatusEffect=async()=>{dead++;};b.system.wounds.value=3;queue.push(10,9);
  const m=msg('npc0',{actor:a.uuid,weapon:w.id,action:'attack',context:{source:ta.uuid,target:tb.uuid,fireMode:'single'}});
  await run(m,'none');assert.equal(b.system.wounds.value,0);assert.equal(dead,1);assert.match(S(m.content),/НПС\) погибает/);assert.doesNotMatch(S(m.content),/Критический урон/);
  combat.turn=1;const g={...w,id:'g2'};b.flags.koronus.combatData.weapons=[g];a.system.wounds.value=3;queue.push(10,9);
  const p=msg('pc',{actor:b.uuid,weapon:g.id,action:'attack',context:{source:tb.uuid,target:ta.uuid,fireMode:'single'}},gm);
  await run(p,'none');assert.equal(a.system.wounds.value,-2);assert.match(S(p.content),/Критический урон 2 \/ 10/);assert.equal(a.flags.koronus.lastCritical.severity,2);
});
