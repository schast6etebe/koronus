import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {newWeapon,cleanWeapon,emptyCombat} from '../character/scripts/combat.mjs';
const callbacks=new Map(),docs=new Map(),fx=[],rollQueue=[],rolled=[];
globalThis.Hooks={once:(k,f)=>{callbacks.set(k,[...(callbacks.get(k)||[]),f]);},on:(k,f)=>{callbacks.set(k,[...(callbacks.get(k)||[]),f]);}};
globalThis.CONFIG={statusEffects:[]};
const gm={id:'gm',isGM:true,active:true};
globalThis.game={user:gm,users:{activeGM:gm,filter:()=>[gm],get:()=>gm},settings:{register(){},get:()=>true},socket:{emit:(channel,packet)=>fx.push(packet),on(){}},combat:null};
globalThis.canvas={ready:false};
globalThis.ui={notifications:{warn(){},info(){}}};
globalThis.foundry={utils:{escapeHTML:s=>String(s).replace(/</g,'&lt;')}};
globalThis.fromUuid=async uuid=>docs.get(uuid);
globalThis.ChatMessage={getSpeaker:({actor})=>({actor:actor?.id}),async create(data){return data;}};
globalThis.Roll=class{
 constructor(formula){this.formula=formula;}
 async evaluate(){
  const entry=rollQueue.shift();if(entry===undefined)throw new Error('Unexpected roll '+this.formula);
  this.total=typeof entry==='number'?entry:entry.total;this.dice=[{results:[{result:entry.die??(this.formula.includes('d10')?5:this.total)}]}];rolled.push(this.formula);return this;
 }
};
function patch(obj,change){for(const [key,value] of Object.entries(change)){const path=key.split('.'),last=path.pop();let node=obj;for(const k of path)node=node[k]??={};node[last]=structuredClone(value);}}
function actor(id){
 const a={id,uuid:'Actor.'+id,documentName:'Actor',name:id,items:[],flags:{koronus:{}},effects:[],system:{characteristics:Object.fromEntries(['strength','toughness','agility','weaponSkill','ballisticSkill','willpower'].map(k=>[k,{base:40,advance:0,modifier:0}])),wounds:{value:100,max:100},fatigue:{value:0},skills:{dodge:{characteristic:'Ag',advance:1,modifier:0}}},
 get statuses(){return new Set(this.effects.flatMap(e=>[...e.statuses]));},getFlag(ns,k){return this.flags[ns]?.[k];},async setFlag(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=structuredClone(v);},async update(v){patch(this,v);},testUserPermission(user){return user.id==='gm'||user.id===this.owner;},getActiveTokens(){return[];},
 async createEmbeddedDocuments(type,rows){for(const row of rows){const e={id:'e'+this.effects.length,...row,statuses:new Set(row.statuses),getFlag(ns,k){return this.flags?.[ns]?.[k];},async update(v){patch(this,v);}};this.effects.push(e);}return this.effects;},async deleteEmbeddedDocuments(type,ids){this.effects=this.effects.filter(e=>!ids.includes(e.id));}};
 docs.set(a.uuid,a);a.flags.koronus.combatData=emptyCombat();return a;
}
let scene,attacker,victim,w,token;
function equip(a,traits=[],kind='ranged',extra={}){
 const weapon=cleanWeapon({...newWeapon(a.id+'-w',kind),weaponClass:kind==='ranged'?'Основное':'Холодное',range:30,equipped:true,ammo:100,ammoMax:100,damage:'1d10+10',traits,...extra});a.flags.koronus.combatData.weapons=[weapon];return weapon;
}
function addToken(a,x,y=0){const t={id:a.id,uuid:`Scene.s.Token.${a.id}`,documentName:'Token',actor:a,x,y,width:1,height:1,parent:scene};a.token=t;scene.tokens.push(t);docs.set(t.uuid,t);return t;}
const runtime=await import('../weapons/runtime.mjs');
const {manualHit}=await import('../weapons/manual-hit.mjs');
const {observeCorruption,corruptionCheck,corruptionState}=await import('../corruption/runtime.mjs');
const {condition,hasCondition,canAct,blockMovement}=await import('../weapons/states.mjs');
for(const cb of callbacks.get('init')||[])cb();for(const cb of callbacks.get('ready')||[])cb();
beforeEach(()=>{
 docs.clear();fx.length=rollQueue.length=rolled.length=0;game.combat=null;game.user=gm;
 scene={id:'s',width:2000,height:2000,grid:{size:100,distance:1,units:'м'},tokens:[],templates:[],async createEmbeddedDocuments(type,rows){const result=rows.map(row=>({...row,id:'t'+this.templates.length,getFlag(ns,k){return this.flags?.[ns]?.[k];},async setFlag(ns,k,v){this.flags[ns][k]=v;}}));this.templates.push(...result);return result;},async deleteEmbeddedDocuments(type,ids){this.templates=this.templates.filter(t=>!ids.includes(t.id));}};
 game.scenes=Object.assign([scene],{get:id=>id==='s'?scene:null});attacker=actor('attacker');victim=actor('victim');addToken(attacker,0);token=addToken(victim,500);w=equip(attacker);
});
let attackSequence=0;const attack=(context={})=>runtime.execute(attacker,w,'attack',{target:token.uuid,defense:'none',...context},'event-'+(++attackSequence));
test('ordinary attack applies target wounds, consumes ammo; damage button never applies twice',async()=>{
 rollQueue.push(31,15);const out=await attack();assert.equal(victim.system.wounds.value,89);assert.equal(runtime.record(attacker).weapons[0].ammo,99);assert.ok(out.lines.some(l=>l.includes('потеря ран 11')));
 await runtime.execute(attacker,w,'damage',{},'repeat');assert.equal(victim.system.wounds.value,89);assert.equal(rollQueue.length,0);
});
test('token attack accepts a carried thrown weapon without equipping it',async()=>{
 w.weaponClass='Метательное';w.equipped=false;w.ammo=1;w.ammoMax=1;
 rollQueue.push(31,15);const out=await attack();
 assert.ok(out.lines.some(line=>line.includes('потеря ран')));
 assert.equal(runtime.record(attacker).weapons[0].ammo,0);
 assert.ok(victim.system.wounds.value<100);
});
test('narrative manual hit applies entered damage once to a selected zone with armour and toughness',async()=>{
 attacker.type='acolyte';victim.type='npc';
 victim.flags.koronus.combatData.armor.leftArm.rating=3;
 const out=await manualHit(victim,{sourceUuid:attacker.uuid,weaponId:w.id,zone:'leftArm',damage:12,penetration:1,damageType:'Энергетический',cover:0},'manual');
 assert.equal(victim.system.wounds.value,94);
 assert.equal(rolled.length,0);
 assert.ok(out.lines.some(line=>line.includes('Левая рука: урон 12')));
 assert.deepEqual(victim.getFlag('koronus','hitHistory').map(hit=>[hit.zone,hit.loss]),[['leftArm',6]]);
});
test('Crippling Shot adds only critical damage and True Grit halves that critical portion',async()=>{
  attacker.flags.koronus.talents={crippling:{name:'Калечащий выстрел'}};
  victim.flags.koronus.talents={grit:{name:'Каменная кожа'}};
  victim.system.wounds.value=3;
  rollQueue.push(31,15);
  const out=await attack();
  assert.equal(victim.system.wounds.value,-5);
  assert.ok(out.lines.some(l=>l.includes('Калечащий выстрел: +2')));
  assert.ok(out.lines.some(l=>l.includes('Каменная кожа: критический урон 10 → 5')));
});
test('Deadeye Shot and Sharpshooter use book penalties for a called token head shot',async()=>{
  attacker.flags.koronus.talents={eye:{name:'Орлиный глаз'}};
  rollQueue.push(22,15);
  const first=await attack({calledZone:'head'});
  assert.ok(first.lines.some(line=>line.includes('22/40')));
  assert.ok(first.lines.some(line=>line.includes('Голова: урон')));
  attacker.flags.koronus.talents={sniper:{name:'Снайпер'}};
  w=equip(attacker);
  rollQueue.push(31,15);
  const second=await attack({calledZone:'head'});
  assert.ok(second.lines.some(line=>line.includes('31/50')));
});
test('Precise Blow removes the melee called-shot penalty and applies the chosen body zone',async()=>{
  token.x=100;w=equip(attacker,[],'melee');
  attacker.flags.koronus.talents={precise:{name:'Точный удар'}};
  rollQueue.push(31,15);
  const out=await attack({calledZone:'rightLeg'});
  assert.ok(out.lines.some(line=>line.includes('31/40')));
  assert.ok(out.lines.some(line=>line.includes('Правая нога: урон')));
});
test('Sure Strike offers only the original or reversed-digits hit zone after a successful token melee attack',async()=>{
 token.x=100;w=equip(attacker,[],'melee');
 attacker.flags.koronus.talents={sure:{name:'Верный удар'}};
 await attacker.setFlag('koronus','sureStrikeEnabled',true);
 const choices=await import('../combat/talent-choice.mjs');
 const oldCreate=ChatMessage.create,oldId=foundry.utils.randomID;
 foundry.utils.randomID=()=> 'sure-choice';
 ChatMessage.create=async data=>{
   const offer=data.flags?.koronus?.talentChoiceOffer;
   if(offer){
     assert.deepEqual(offer.choices.map(c=>c.id),['normal','reverse']);
     queueMicrotask(()=>void choices.handleTalentChoice({author:gm,getFlag:(_ns,key)=>key==='talentChoiceReply'?{id:'sure-choice',actorUuid:attacker.uuid,choiceId:'reverse'}:null}));
     return {update:async()=>{}};
   }
   return oldCreate(data);
 };
 try{
   rollQueue.push(31,15);const out=await attack();
   assert.ok(out.lines.some(line=>line.includes('Верный удар: выбрана зона Корпус')));
   assert.equal(attacker.getFlag('koronus','sureStrikeEnabled'),false);
 }finally{ChatMessage.create=oldCreate;foundry.utils.randomID=oldId;}
});
test('Blademaster offers one optional reroll of a failed blade attack per combat round',async()=>{
 token.x=100;w=equip(attacker,[],'melee',{blade:true});
 attacker.flags.koronus.talents={master:{name:'Мастер клинка'}};
 game.combat={id:'fight',round:1,turn:0,started:true,combatant:{actor:attacker},combatants:[{actor:attacker},{actor:victim}]};
 const choices=await import('../combat/talent-choice.mjs');
 const oldCreate=ChatMessage.create,oldId=foundry.utils.randomID;
 foundry.utils.randomID=()=> 'blade-choice';
 ChatMessage.create=async data=>{
   if(data.flags?.koronus?.talentChoiceOffer){queueMicrotask(()=>void choices.handleTalentChoice({author:gm,getFlag:(_ns,key)=>key==='talentChoiceReply'?{id:'blade-choice',actorUuid:attacker.uuid,choiceId:'reroll'}:null}));return {update:async()=>{}};}
   return oldCreate(data);
 };
 try{
   rollQueue.push(80,31,15);const out=await attack();
   assert.ok(out.lines.some(line=>line.includes('исходный бросок 80 заменён')));
   assert.equal(victim.system.wounds.value,89);
   assert.equal(attacker.getFlag('koronus','blademasterUsed'),'fight:1');
 }finally{ChatMessage.create=oldCreate;foundry.utils.randomID=oldId;}
});
test('Disarm requires a nearby token, spends a full action and marks dropped weapon on defender',async()=>{
 token.x=100;attacker.flags.koronus.talents={disarm:{name:'Разоружение'}};
 const held=equip(victim,[],'melee');
 game.combat={id:'fight',round:1,turn:0,started:true,combatant:{actor:attacker},combatants:[{actor:attacker},{actor:victim}]};
 const {combatAction}=await import('../combat/actions.mjs');
 rollQueue.push(40,45);
 const source=scene.tokens.find(t=>t.actor===attacker);
 const out=await combatAction(attacker,{combatId:'fight',operation:'disarm',source:source.uuid,target:token.uuid,targetWeaponId:held.id},'disarm',gm);
 assert.ok(out.lines.some(line=>line.includes('выронил')));
 assert.equal(runtime.record(victim).weapons[0].carried,false);
 assert.equal(hasCondition(victim,'disarmed'),true);
 assert.equal(attacker.getFlag('koronus','weaponActions').spent,2);
});
test('Guardian swaps nearby allied tokens, receives the attack, and loses the next turn once per combat',async()=>{
 const guardian=actor('guardian'),guardToken=addToken(guardian,600);
 guardian.flags.koronus.talents={guard:{name:'Спаситель'}};
 token.disposition=guardToken.disposition=1;
 token.update=async values=>patch(token,values);guardToken.update=async values=>patch(guardToken,values);
 const rows=[{id:'a',actor:attacker},{id:'v',actor:victim},{id:'g',actor:guardian}];
 game.combat={id:'guard-fight',round:1,turn:0,started:true,combatant:rows[0],combatants:rows,turns:rows};
 const choices=await import('../combat/talent-choice.mjs');
 const oldCreate=ChatMessage.create,oldId=foundry.utils.randomID;
 foundry.utils.randomID=()=> 'guard-choice';
 ChatMessage.create=async data=>{
   if(data.flags?.koronus?.talentChoiceOffer){queueMicrotask(()=>void choices.handleTalentChoice({author:gm,getFlag:(_ns,key)=>key==='talentChoiceReply'?{id:'guard-choice',actorUuid:guardian.uuid,choiceId:'protect'}:null}));return {update:async()=>{}};}
   return oldCreate(data);
 };
 try{
   rollQueue.push(31,15);const out=await attack();
   assert.equal(victim.system.wounds.value,100);assert.equal(guardian.system.wounds.value,89);
   assert.equal(token.x,600);assert.equal(guardToken.x,500);
   assert.equal(guardian.getFlag('koronus','guardianUsedCombat'),'guard-fight');
   assert.equal(guardian.getFlag('koronus','guardianDebtTurn'),'guard-fight:1:g');
   assert.ok(out.lines.some(line=>line.includes('Спаситель: guardian')));
 }finally{ChatMessage.create=oldCreate;foundry.utils.randomID=oldId;}
});
test('Berserk Charge is armed before movement, checks the token route and pays one full action for the attack',async()=>{
 token.x=800;w=equip(attacker,[],'melee');attacker.flags.koronus.talents={charge:{name:'Яростный натиск'}};
 const member={id:'a',actor:attacker},foe={id:'v',actor:victim};
 game.combat={id:'charge-fight',round:1,turn:0,started:true,combatant:member,combatants:[member,foe],turns:[member,foe]};
 const {combatAction}=await import('../combat/actions.mjs');
 const source=scene.tokens.find(t=>t.actor===attacker);
 await combatAction(attacker,{combatId:'charge-fight',operation:'armManeuver',kind:'charge',weaponId:w.id,source:source.uuid},'arm',gm);
 for(const hook of callbacks.get('updateToken')||[])hook(source,{x:700});source.x=700;
 rollQueue.push(50,15);const out=await attack();
 assert.ok(out.lines.some(line=>line.includes('Яростный натиск: движение 7.0')));
 assert.ok(out.lines.some(line=>line.includes('Атака: 50/60')));
 assert.equal(attacker.getFlag('koronus','weaponActions').spent,2);
 assert.equal(attacker.getFlag('koronus','armedManeuver'),null);
});
test('Hip Shooting permits movement and one shot, but rejects a burst',async()=>{
 token.x=800;attacker.flags.koronus.talents={hip:{name:'Стрельба от бедра'}};
 const member={id:'a',actor:attacker},foe={id:'v',actor:victim};
 game.combat={id:'hip-fight',round:1,turn:0,started:true,combatant:member,combatants:[member,foe],turns:[member,foe]};
 const {combatAction}=await import('../combat/actions.mjs');
 const source=scene.tokens.find(t=>t.actor===attacker);
 await combatAction(attacker,{combatId:'hip-fight',operation:'armManeuver',kind:'hip',weaponId:w.id,source:source.uuid},'arm',gm);
 for(const hook of callbacks.get('updateToken')||[])hook(source,{x:300});source.x=300;
 await assert.rejects(()=>runtime.execute(attacker,{...w,mode:'semi'},'attack',{target:token.uuid},'burst'),/одиночный выстрел/);
 assert.equal(attacker.getFlag('koronus','weaponActions'),undefined);
 rollQueue.push(30,15);const out=await attack();
 assert.ok(out.lines.some(line=>line.includes('Стрельба от бедра: движение 3.0')));
 assert.equal(attacker.getFlag('koronus','weaponActions').spent,2);
});
test('Assassin Strike grants one Acrobatics-gated half move after melee attack and blocks overlong movement',async()=>{
 token.x=100;w=equip(attacker,[],'melee');attacker.flags.koronus.talents={strike:{name:'Удар и отскок'}};
 attacker.system.skills.acrobatics={characteristic:'Ag',advance:1,modifier:0};
 const member={id:'a',actor:attacker},foe={id:'v',actor:victim};
 game.combat={id:'strike-fight',round:1,turn:0,started:true,combatant:member,combatants:[member,foe],turns:[member,foe]};
 rollQueue.push(31,15);await attack();
 const {combatAction}=await import('../combat/actions.mjs');
 rollQueue.push(20);const out=await combatAction(attacker,{combatId:'strike-fight',operation:'assassinStrike'},'strike',gm);
 assert.ok(out.lines.some(line=>line.includes('свободное перемещение до 4 м')));
 const source=scene.tokens.find(t=>t.actor===attacker);
 const pre=callbacks.get('preUpdateToken')||[];
 assert.ok(pre.every(hook=>hook(source,{x:300})!==false));
 for(const hook of callbacks.get('updateToken')||[])hook(source,{x:300});source.x=300;
 await Promise.resolve();
 assert.ok(pre.some(hook=>hook(source,{x:600})===false));
 await assert.rejects(()=>combatAction(attacker,{combatId:'strike-fight',operation:'assassinStrike'},'again',gm),/Сначала проведите|уже использован/);
});
test('Unarmed Warrior removes the -20 penalty against an armed token and uses its improved damage without rewriting the weapon',async()=>{
 token.x=100;w=equip(attacker,[],'melee',{weaponClass:'Безоружное',damage:'1d5-3+СИЛ'});
 equip(victim,[],'melee');
 rollQueue.push(30);let out=await attack();
 assert.ok(out.lines.some(line=>line.includes('−20 к Ближнему')));
 assert.ok(out.lines.some(line=>line.includes('30/20')));
 attacker.flags.koronus.talents={fist:{name:'Кулачный боец'}};
 rollQueue.push(30,15);out=await attack();
 assert.ok(out.lines.some(line=>line.includes('30/40')));
 assert.ok(rolled.some(formula=>formula.includes('1d10-3')));
 assert.equal(runtime.record(attacker).weapons[0].damage,'1d5-3+СИЛ');
});
test('unarmed natural maximum triggers righteous fury, a natural ten counts as five, and wounds cause fatigue',async()=>{
 w=equip(attacker,[],'melee',{weaponClass:'Безоружное',damage:'1d10-3+СИЛ'});
 const log=runtime.createEventLog();
 rollQueue.push({total:10,die:10},30,4);
 const result=await runtime.rawDamage(w,{attackTarget:40,strengthBonus:4},log);
 assert.equal(result.damage,9);
 assert.ok(log.lines.some(line=>line.includes('Праведный гнев')));
 const hitLog=runtime.createEventLog();
 await runtime.applyWeaponHit(attacker,w,victim,'body',{fixedDamage:10},hitLog,'fists');
 assert.equal(victim.system.fatigue.value,1);
 assert.ok(hitLog.lines.some(line=>line.includes('1 уровень усталости')));
});
test('Blast hits friendly and enemy independently, saves template and separate zones/damage',async()=>{
 w=equip(attacker,['blast'],undefined,{propertyParameters:{radius:3}});const ally=actor('ally');addToken(ally,650);const outside=actor('outside');addToken(outside,950);
 rollQueue.push(31,24,15,60,17);await attack();assert.equal(victim.system.wounds.value,89);assert.equal(ally.system.wounds.value,87);assert.equal(outside.system.wounds.value,100);assert.equal(scene.templates[0].distance,3);assert.ok(fx.some(p=>p.property==='blast'));
});
test('Smoking creates rolled diameter/duration and imposes -20 through the cloud',async()=>{
 w=equip(attacker,['smoking']);rollQueue.push(31,18,12);await attack();assert.equal(victim.system.wounds.value,100);assert.equal(scene.templates[0].distance,9);assert.equal(scene.templates[0].getFlag('koronus','smoke').remaining,12);
 w=equip(attacker);rollQueue.push(31);const out=await attack();assert.ok(out.lines.some(l=>l.includes('31/30, промах')));assert.equal(victim.system.wounds.value,100);
});
test('Flame cone: no BS roll, cover ignored, independent evade/ignite; success causes no burn animation',async()=>{
 w=equip(attacker,['flame']);const evader=actor('evader');addToken(evader,600,50);const outside=actor('outside');addToken(outside,100,1000);
 rollQueue.push(80,15,80,10);await attack({cover:100});assert.equal(victim.system.wounds.value,89);assert.ok(hasCondition(victim,'burning'));assert.equal(evader.system.wounds.value,100);assert.ok(!hasCondition(evader,'burning'));assert.equal(outside.system.wounds.value,100);assert.equal(scene.templates[0].angle,30);assert.ok(!fx.some(p=>p.target==='evader'&&p.property==='burning'));
});
test('Flame natural 9 jams and blocks another shot; best quality prevents it',async()=>{
 w=equip(attacker,['flame']);rollQueue.push(80,{total:15,die:9},10);await attack();assert.equal(runtime.record(attacker).weapons[0].jammed,true);
 await assert.rejects(()=>runtime.execute(attacker,runtime.record(attacker).weapons[0],'attack',{target:token.uuid},'again'),/заклинило/);
 w=equip(attacker,['flame'],undefined,{quality:'best'});rollQueue.push(80,{total:15,die:9},10);await attack();assert.equal(runtime.record(attacker).weapons[0].jammed,false);
});
test('Snare applies on zero wounds, blocks actions and movement; full-action escape removes it',async()=>{
 w=equip(attacker,['snare']);victim.flags.koronus.combatData.armor.rightArm.rating=99;rollQueue.push(31,15,80);await attack();assert.ok(hasCondition(victim,'restrained'));assert.equal(victim.system.wounds.value,100);assert.throws(()=>canAct(victim),/опутан/);assert.equal(blockMovement(token,{x:800}),false);
 rollQueue.push(10);await runtime.execute(victim,{},'escape',{escape:'strength'},'escape');assert.ok(!hasCondition(victim,'restrained'));canAct(victim);
});
test('Toxic only after wounds: exact -5 per wound, bypass armor/TB for secondary damage',async()=>{
 w=equip(attacker,['toxic']);rollQueue.push(31,15,80,6);const log=await attack();assert.equal(victim.system.wounds.value,83);assert.ok(log.lines.some(l=>l.includes('80/-15')));assert.ok(fx.some(p=>p.property==='toxic'));
 victim.system.wounds.value=100;victim.flags.koronus.combatData.armor.rightArm.rating=99;rollQueue.push(31,15);await attack();assert.equal(victim.system.wounds.value,100);assert.equal(rollQueue.length,0);
});
test('Shocking uses original zone armour bonus, rounds up half damage; immunity prevents condition',async()=>{
 w=equip(attacker,['shocking']);victim.flags.koronus.combatData.armor.rightArm.rating=2;rollQueue.push(31,15,80);const log=await attack();assert.ok(log.lines.some(l=>l.includes('80/60')));assert.equal(victim.effects[0].duration.rounds,5);assert.throws(()=>canAct(victim),/оглушён/);
 victim.effects=[];await victim.setFlag('koronus','weaponImmunities',['stunned']);rollQueue.push(31,15,80);await attack();assert.ok(!hasCondition(victim,'stunned'));
});
test('Balanced + Power Field: reaction destroys weapon at 75 after success, never on failure; damage blocked',async()=>{
 token.x=100;w=equip(attacker,[],'melee');const dw=equip(victim,['balanced','power'],'melee');rollQueue.push(31,40,75);await attack({defense:'parry',defenderWeapon:dw.id});assert.equal(victim.system.wounds.value,100);assert.equal(runtime.record(attacker).weapons[0].destroyed,true);assert.ok(fx.some(p=>p.property==='power'));
});
test('Flexible prohibits the parry before dice/resources; Unwieldy cannot defend',async()=>{
 token.x=100;w=equip(attacker,['flexible'],'melee');let dw=equip(victim,[],'melee');await assert.rejects(()=>attack({defense:'parry',defenderWeapon:dw.id}),/Гибкое/);assert.equal(rolled.length,0);
 w=equip(attacker,[],'melee');dw=equip(victim,['unwieldy'],'melee');await assert.rejects(()=>attack({defense:'parry',defenderWeapon:dw.id}),/нельзя/);assert.equal(rolled.length,0);
});
test('Recharge blocks until two boundaries; state survives data round-trip',async()=>{
 w=equip(attacker,['recharge']);rollQueue.push(31,15);await attack();let stored=runtime.record(attacker).weapons[0];assert.equal(stored.cooldown,2);await assert.rejects(()=>runtime.execute(attacker,stored,'attack',{target:token.uuid},'x'),/заряжается/);
 const log={lines:[],roll:()=>{throw Error('no roll');}};await runtime.tickActor(attacker,log,'r1');assert.equal(runtime.record(attacker).weapons[0].cooldown,1);await runtime.tickActor(attacker,log,'r2');assert.equal(runtime.record(attacker).weapons[0].cooldown,0);
});
test('Reliable failure discards shot as miss; Overheat replaces jam, allows free drop',async()=>{
 w=equip(attacker,['reliable']);rollQueue.push(98,5);await attack();assert.equal(runtime.record(attacker).weapons[0].jammed,false);assert.equal(victim.system.wounds.value,100);
 w=equip(attacker,['overheat']);rollQueue.push(91);await attack({drop:true});const stored=runtime.record(attacker).weapons[0];assert.equal(stored.cooldown,2);assert.equal(stored.jammed,false);assert.equal(stored.carried,false);assert.equal(attacker.system.wounds.value,100);
});
test('Overheat damage hits random hand with penetration zero, armour/TB apply',async()=>{
 w=equip(attacker,['overheat'],undefined,{penetration:99});attacker.flags.koronus.combatData.armor.leftArm.rating=3;rollQueue.push(91,8,15);await attack();assert.equal(attacker.system.wounds.value,92);assert.equal(victim.system.wounds.value,100);
});
test('Reload, Customised and clear jam are actual resource-changing actions',async()=>{
 w=equip(attacker,['customised'],undefined,{reload:4,ammo:0});attacker.flags.koronus.combatData.ammunition=[{key:'rounds:Новое оружие',quantity:100,carried:true}];await runtime.execute(attacker,w,'reload',{},'load1');let stored=runtime.record(attacker).weapons[0];assert.equal(stored.reloadRemaining,1);assert.equal(stored.ammo,0);assert.equal(runtime.record(attacker).ammunition[0].quantity,100);await runtime.execute(attacker,stored,'reload',{},'load2');stored=runtime.record(attacker).weapons[0];assert.equal(stored.ammo,100);assert.equal(stored.reloadRemaining,0);assert.equal(runtime.record(attacker).ammunition[0].quantity,0);
 stored.jammed=true;rollQueue.push(10);await runtime.execute(attacker,stored,'clearJam',{},'unjam');stored=runtime.record(attacker).weapons[0];assert.equal(stored.jammed,false);assert.equal(stored.ammo,0);
});
test('launcher reload consumes only compatible carried grenades and changes the loaded profile after completion',async()=>{
 const {BOOK_WEAPONS,weaponFromBook}=await import('../weapons/catalog.mjs');
 const {profileKey}=await import('../weapons/stock.mjs');
 w=weaponFromBook(BOOK_WEAPONS.find(row=>row.name==='Гранатомёт «Мезоа»'),'launcher');w.equipped=true;
 attacker.flags.koronus.combatData.weapons=[w];
 attacker.flags.koronus.combatData.ammunition=[{key:profileKey('smokeGrenade'),quantity:2,carried:true}];
 await runtime.execute(attacker,w,'reload',{ammoProfile:'smokeGrenade'},'load');
 const data=runtime.record(attacker);assert.equal(data.weapons[0].ammo,1);assert.equal(data.weapons[0].ammoProfile,'smokeGrenade');assert.equal(data.ammunition[0].quantity,1);
 await assert.rejects(()=>runtime.execute(attacker,{...data.weapons[0],ammo:0},'reload',{ammoProfile:'fragGrenade'},'wrong'),/Нет подходящих/);
 assert.equal(runtime.record(attacker).ammunition[0].quantity,1);
});
test('Burning periodic damage bypasses armour but not toughness; fatigue, panic and extinguish work',async()=>{
 await condition(victim,'burning');victim.flags.koronus.combatData.armor.rightArm.rating=99;rollQueue.push(8,10);const log={lines:[],roll:async f=>new Roll(f).evaluate()};await runtime.tickActor(victim,log,'round');assert.equal(victim.system.wounds.value,96);assert.equal(victim.system.fatigue.value,1);assert.equal(victim.getFlag('koronus','firePanic'),false);
 rollQueue.push(5);await runtime.execute(victim,{},'extinguish',{},'out');assert.ok(!hasCondition(victim,'burning'));
});
test('Temporary stun expires, duplicate application uses one effect, immune target unchanged',async()=>{
 await condition(victim,'stunned',1);await condition(victim,'stunned',1);assert.equal(victim.effects.length,1);await runtime.tickActor(victim,{lines:[]},'tick');assert.ok(!hasCondition(victim,'stunned'));
 await victim.setFlag('koronus','weaponImmunities',['restrained']);assert.equal(await condition(victim,'restrained'),false);
});
test('Network GM consumes a persisted chat request only once, validates owner, stores actual rolls',async()=>{
 rollQueue.push(31,15);const message={id:'msg',author:gm,flags:{koronus:{weaponRequest:{actor:attacker.uuid,weapon:w.id,action:'attack',context:{target:token.uuid}}}},getFlag(ns,k){return this.flags[ns]?.[k];},async setFlag(ns,k,v){this.flags[ns][k]=v;},async update(p){patch(this,p);}};
 await runtime.processRequest(message);assert.equal(message.getFlag('koronus','weaponRequestState'),'done',message.content);assert.equal(message.rolls.length,1);assert.equal(victim.system.wounds.value,100);await runtime.processRequest(message);assert.equal(victim.system.wounds.value,100);assert.equal(runtime.record(attacker).weapons[0].ammo,99);
 const bad={...message,id:'bad',author:{id:'intruder'},flags:{koronus:{weaponRequest:message.flags.koronus.weaponRequest}}};await runtime.processRequest(bad);assert.equal(bad.getFlag('koronus','weaponRequestState'),undefined);
});
test('a persisted scene attack with both tokens applies scene damage; the separate damage request cannot repeat it',async()=>{
 rollQueue.push(31,15);
 const source=scene.tokens.find(t=>t.actor===attacker);
 const message={id:'scene-shot',author:gm,flags:{koronus:{weaponRequest:{actor:attacker.uuid,weapon:w.id,action:'attack',context:{source:source.uuid,target:token.uuid,fireMode:'single'}}}},getFlag(ns,k){return this.flags[ns]?.[k];},async setFlag(ns,k,v){this.flags[ns][k]=v;},async update(p){patch(this,p);}};
 await runtime.processRequest(message);
 assert.equal(message.getFlag('koronus','weaponRequestState'),'done');
 assert.equal(message.rolls.length,2);
 assert.equal(victim.system.wounds.value,89);
 assert.equal(runtime.record(attacker).weapons[0].ammo,99);
 const damage=await (await import('../weapons/quick-attack.mjs')).quickDamage(attacker,w,'again');
 assert.equal(damage.rolls.length,0);
 assert.equal(victim.system.wounds.value,89);
});
test('two pistol token attack resolves two tests, two damages and one round of ammunition per gun',async()=>{
 attacker.flags.koronus.talents={pair:{name:'Парное оружие (Стрельба)'},amb:{name:'Амбидекстрия'},guns:{name:'Акимбо'}};
 w=equip(attacker,[],'ranged',{weaponClass:'Пистолет',heldHand:'rightArm'});
 const offhand=cleanWeapon({...newWeapon('offhand','ranged'),name:'Левый пистолет',weaponClass:'Пистолет',heldHand:'leftArm',carried:true,equipped:true,ammo:100,ammoMax:100,range:30,damage:'1d10+10'});
 attacker.flags.koronus.combatData.weapons.push(offhand);
 const source=scene.tokens.find(t=>t.actor===attacker);
 const message={id:'scene-dual',author:gm,flags:{koronus:{weaponRequest:{actor:attacker.uuid,weapon:w.id,action:'attack',context:{source:source.uuid,target:token.uuid,attackStyle:'dual',offhandId:offhand.id,fireMode:'single'}}}},getFlag(ns,k){return this.flags[ns]?.[k];},async setFlag(ns,k,v){this.flags[ns][k]=v;},async update(p){patch(this,p);}};
 rollQueue.push(31,15,32,15);
 await runtime.processRequest(message);
 assert.equal(message.getFlag('koronus','weaponRequestState'),'done');
 assert.equal(message.rolls.length,4);
 assert.equal(victim.system.wounds.value,78);
 assert.deepEqual(runtime.record(attacker).weapons.map(g=>g.ammo),[99,99]);
});
test('token defender receives a reaction after a hit and GM can dodge for an absent player before damage',async()=>{
 const reactions=await import('../combat/reaction-prompt.mjs');
 foundry.utils.randomID=()=> 'reaction-test';
 game.combat={id:'fight',round:1,started:true,combatant:{actor:attacker},combatants:[{actor:attacker},{actor:victim}]};
 const oldCreate=ChatMessage.create;
 ChatMessage.create=async data=>{
   if(data.flags?.koronus?.reactionOffer){
     assert.equal(data.flags.koronus.reactionOffer.hits,1);
     assert.deepEqual(data.flags.koronus.reactionOffer.zones,['Правая рука']);
     queueMicrotask(()=>void reactions.handleReactionReply({author:gm,getFlag:(_ns,key)=>key==='reactionReply'?{id:'reaction-test',actorUuid:victim.uuid,kind:'dodge'}:null}));
     return {update:async()=>{}};
   }
   return oldCreate(data);
 };
 try{
   rollQueue.push(31,10);
   const source=scene.tokens.find(t=>t.actor===attacker);
   const message={id:'defended-shot',author:gm,flags:{koronus:{weaponRequest:{actor:attacker.uuid,weapon:w.id,action:'attack',context:{source:source.uuid,target:token.uuid,fireMode:'single'}}}},getFlag(ns,k){return this.flags[ns]?.[k];},async setFlag(ns,k,v){this.flags[ns][k]=v;},async update(p){patch(this,p);}};
   await runtime.processRequest(message);
   assert.equal(message.getFlag('koronus','weaponRequestState'),'done');
   assert.equal(victim.system.wounds.value,100);
   assert.equal(rollQueue.length,0);
 }finally{ChatMessage.create=oldCreate;}
});
test('Combat budgets enforce owner turn, 2 half actions, one reaction; no ammo consumed on invalid action',async()=>{
 game.combat={id:'fight',round:1,started:true,combatant:{actor:attacker},combatants:[{actor:attacker},{actor:victim}]};await runtime.spendAction(attacker,2);await assert.rejects(()=>attack(),/потрачены/);assert.equal(runtime.record(attacker).weapons[0].ammo,100);await runtime.spendAction(victim,0,true);await assert.rejects(()=>runtime.spendAction(victim,0,true),/Реакция/);await assert.rejects(()=>runtime.spendAction(victim,1),/Дождитесь/);
});
test('Named weapon training talent is resolved from actor, absent training penalizes by 20',async()=>{
 w=equip(attacker,[],undefined,{trainingTalent:'Владение лазерным'});rollQueue.push(31);const out=await attack();assert.ok(out.lines.some(l=>l.includes('31/30, промах')));
 attacker.items.push({name:'Владение лазерным'});rollQueue.push(31,15);await attack();assert.equal(victim.system.wounds.value,89);
});
test('A miss has no hit/status animation and does no damage; optional FX errors never affect mechanics',async()=>{
 w=equip(attacker,['toxic','shocking','snare']);rollQueue.push(90);await attack();assert.equal(victim.system.wounds.value,100);assert.equal(victim.effects.length,0);assert.deepEqual(fx.map(f=>f.property).filter(p=>p!=='shotMiss'),[]);
});
test('Full Aim is saved to the next turn, pays an action, consumed once; unrelated action and reaction cancel it',async()=>{
 game.combat={id:'fight',round:1,turn:0,started:true,combatant:{actor:attacker},combatants:[{actor:attacker},{actor:victim}]};w=equip(attacker,['accurate']);
 await runtime.execute(attacker,w,'aim',{target:token.uuid,aim:20},'aim');assert.equal(attacker.getFlag('koronus','weaponAim').bonus,20);assert.equal(attacker.getFlag('koronus','weaponActions').spent,2);
 await assert.rejects(()=>attack({useAim:true}),/потрачены/);
 game.combat.round=2;rollQueue.push(31,26);await attack({useAim:true});assert.equal(rolled.at(-1),'1d10+10+2d10');assert.equal(attacker.getFlag('koronus','weaponAim'),null);
 await assert.rejects(()=>attack(),/Атака/);
 game.combat.round=3;await runtime.execute(attacker,w,'aim',{target:token.uuid,aim:10},'aim2');game.combat.combatant={actor:victim};await runtime.spendAction(attacker,0,true);assert.equal(attacker.getFlag('koronus','weaponAim'),null);
});
test('Snare helpless target automatically hit in melee and two independent damage rolls are summed',async()=>{
 token.x=100;w=equip(attacker,[],'melee');await condition(victim,'restrained');rollQueue.push(99,30);const log=await attack();assert.equal(victim.system.wounds.value,74);assert.ok(log.lines.some(l=>l.includes('автоматическое')));assert.equal(rolled.at(-1),'(1d10+10)+(1d10+10)');
});
test('Area dodge physically leaves a small blast; a larger radius than Ag bonus fails without rolling',async()=>{
 token.update=async p=>patch(token,p);w=equip(attacker,['blast']);rollQueue.push(31,10);await attack({defense:'dodge'});assert.equal(victim.system.wounds.value,100);assert.ok(Math.hypot(token.x-500,token.y)>300);
 token.x=500;token.y=0;w=equip(attacker,['blast'],undefined,{propertyParameters:{radius:5}});rollQueue.push(31,24,15,60,15);const log=await attack({defense:'dodge'});assert.equal(victim.system.wounds.value,89);assert.ok(log.lines.some(l=>l.includes('автоматически провалено')));
});
test('Flame+Overheats replaces natural-9 jam with cooling AND self-damage; free drop prevents damage',async()=>{
 w=equip(attacker,['flame','overheat']);rollQueue.push(80,{total:15,die:9},10,6,15);await attack();assert.equal(attacker.system.wounds.value,89);assert.equal(runtime.record(attacker).weapons[0].cooldown,2);assert.equal(runtime.record(attacker).weapons[0].jammed,false);
 w=equip(attacker,['flame','overheat']);rollQueue.push(80,{total:15,die:9},10);await attack({drop:true});assert.equal(attacker.system.wounds.value,89);assert.equal(runtime.record(attacker).weapons[0].carried,false);
});
test('Smoke duration counts down, expires and provides an actual +10 concealment modifier',async()=>{
 w=equip(attacker,['smoking']);rollQueue.push(31,18,1);await attack();assert.equal(runtime.smokeSkillBonus(victim,'concealment'),10);assert.equal(runtime.smokeSkillBonus(victim,'dodge'),0);await runtime.tickSmoke(scene);assert.equal(scene.templates.length,0);assert.equal(runtime.smokeSkillBonus(victim,'concealment'),0);
});
test('Concurrent delivery of one persisted request is claimed only once',async()=>{
 rollQueue.push(31,15);const m={id:'concurrent',author:gm,flags:{koronus:{weaponRequest:{actor:attacker.uuid,weapon:w.id,action:'attack',context:{target:token.uuid}}}},getFlag(ns,k){return this.flags[ns]?.[k];},async setFlag(ns,k,v){this.flags[ns][k]=v;},async update(p){patch(this,p);}};
 await Promise.all([runtime.processRequest(m),runtime.processRequest(m)]);assert.equal(victim.system.wounds.value,100);assert.equal(rolled.length,1);
});
test('Stun ends at the original initiative, not early at round start; reapplication never shortens it',async()=>{
 game.combat={id:'fight',round:1,turn:1,started:true,turns:[{},{}]};await condition(victim,'stunned',2);await condition(victim,'stunned',1);assert.equal(victim.effects[0].duration.rounds,2);
 game.combat.round=3;game.combat.turn=0;await runtime.tickActor(victim,{lines:[]},'tick');assert.ok(hasCondition(victim,'stunned'));game.combat.turn=1;await runtime.tickActor(victim,{lines:[]},'tick2');assert.ok(!hasCondition(victim,'stunned'));
});
test('Toxic immunity prevents poison damage/check; successful shocking save applies no status or state FX',async()=>{
 w=equip(attacker,['toxic','shocking']);await victim.setFlag('koronus','weaponImmunities',['toxic']);rollQueue.push(31,15,10);await attack();assert.equal(victim.system.wounds.value,89);assert.equal(victim.effects.length,0);assert.ok(!fx.some(p=>['toxic','shocking'].includes(p.property)));
});
test('Every property can be switched off without deleting other fields or legacy non-book IDs',async()=>{
 const before=cleanWeapon({...w,traits:['explosive','old-custom'],customField:{value:7}});await runtime.saveWeapon(attacker,before);const after=runtime.record(attacker).weapons[0];assert.deepEqual(after.traits,before.traits);assert.deepEqual(after.customField,{value:7});
});
test('Shocking save with +100 armour bonus may succeed on 100: the ranged jam rule is not a universal save failure',async()=>{
 w=equip(attacker,['shocking']);victim.flags.koronus.combatData.armor.rightArm.rating=10;rollQueue.push(31,20,100);await attack();assert.equal(victim.system.wounds.value,94);assert.equal(victim.effects.length,0);
});

test('Smoke can target an empty scene point, without a token target or phantom victim',async()=>{
 w=equip(attacker,['smoking']);rollQueue.push(31,18,12);await runtime.execute(attacker,w,'attack',{point:{x:800,y:500},scene:'s'},'empty');assert.equal(scene.templates[0].x,800);assert.equal(scene.templates[0].y,500);assert.equal(victim.system.wounds.value,100);assert.ok(fx.some(p=>p.point?.x===800));
});
test('Storm doubles ordinary hits; Twin-linked adds one actual final hit and all three damage rolls apply once',async()=>{
 w=equip(attacker,['storm','twinLinked']);rollQueue.push(50,15,15,15);
 const out=await attack();assert.ok(out.lines.some(l=>l.includes('попаданий 3')));
 assert.equal(victim.system.wounds.value,67);assert.equal(runtime.record(attacker).weapons[0].ammo,96);
 assert.deepEqual(rolled,['1d100','1d10+10','1d10+10','1d10+10']);
 assert.ok(fx.some(p=>p.property==='storm'));assert.ok(fx.some(p=>p.property==='twinLinked'));
 await runtime.execute(attacker,w,'damage',{},'repeat');assert.equal(victim.system.wounds.value,67);
});
test('Flame+Blast is a projectile with circular radius and ignition, never a cone or initial Agility dodge',async()=>{
 w=equip(attacker,['blast','flame'],undefined,{damageType:'Взрывной'});rollQueue.push(31,50,15,80);const out=await attack();assert.equal(victim.system.wounds.value,89);assert.ok(hasCondition(victim,'burning'));assert.equal(scene.templates.length,1);assert.equal(scene.templates[0].t,'circle');assert.deepEqual(rolled,['1d100','1d100','1d10+10','1d100']);assert.ok(out.lines.some(l=>l.includes('Атака:')));
});
test('Blast+Smoking applies both independent effects without a ruling',async()=>{
 w=equip(attacker,['blast','smoking']);rollQueue.push(31,18,12,50,15);await attack();assert.equal(scene.templates.length,2);assert.equal(scene.templates[0].distance,3);assert.equal(scene.templates[1].distance,9);assert.equal(victim.system.wounds.value,89);
});
test('Force field blocks at and below rating before any damage, Toxic, Flame or Snare save',async()=>{
 victim.flags.koronus.combatData.field={name:'Рефрактор',rating:50,active:true,source:'Реликвия'};w=equip(attacker,['toxic','snare','shocking']);rollQueue.push(31,50);const out=await attack();assert.equal(victim.system.wounds.value,100);assert.equal(victim.effects.length,0);assert.deepEqual(rolled,['1d100','1d100']);assert.ok(out.lines.some(l=>l.includes('заблокировано')));assert.ok(fx.some(p=>p.property==='gear:fieldBlock'));assert.equal(runtime.record(attacker).weapons[0].ammo,99);
 rollQueue.push(31,32);await attack();assert.equal(victim.system.wounds.value,100);assert.equal(rollQueue.length,0);
});
test('Force field roll above rating passes, inactive fields and misses never roll a field check',async()=>{
 victim.flags.koronus.combatData.field={rating:50,active:true};rollQueue.push(31,51,15);await attack();assert.equal(victim.system.wounds.value,89);assert.ok(fx.some(p=>p.property==='gear:fieldPass'));rollQueue.push(70);await attack();assert.equal(rollQueue.length,0);victim.flags.koronus.combatData.field.active=false;rollQueue.push(31,15);await attack();assert.equal(victim.system.wounds.value,78);
});
test('A burst resolves a separate field check per remaining hit and blocked hits do not roll damage',async()=>{
 victim.flags.koronus.combatData.field={rating:50,active:true};w=equip(attacker,[],undefined,{mode:'auto',modes:{single:true,auto:true},shots:{single:1,auto:3,semi:3}});rollQueue.push(20,50,51,10,15);await attack();assert.equal(victim.system.wounds.value,89);assert.equal(rolled.filter(f=>/d10(?!0)/.test(f)).length,1);assert.equal(rollQueue.length,0);
});
test('Primitive armour and additive modern cyber armour are multiplied separately before one penetration deduction',async()=>{
 const {cleanImplant}=await import('../cyber/model.mjs');victim.flags.koronus.combatData.cyber=[cleanImplant({id:'skin',profileId:'subskin',installed:true,status:'installed'})];victim.flags.koronus.combatData.armor.rightArm={name:'Кожаная',rating:2,primitive:true};w=equip(attacker,['primitive'],undefined,{penetration:1});rollQueue.push(31,15);await attack();assert.equal(victim.system.wounds.value,94); // 2 primitive + 2*2 modern - 1 Pen + 4 TB = 9 protection
});
test('Good armour protects the first attack of a round, all its burst hits, and resets on the next round',async()=>{victim.flags.koronus.combatData.armor.rightArm={rating:2,quality:'good'};game.combat={id:'fight',round:1,started:true,combatant:{actor:attacker},combatants:[{actor:attacker},{actor:victim}]};rollQueue.push(31,15);await attack();assert.equal(victim.system.wounds.value,92);game.combat.round=1;attacker.flags.koronus.weaponActions={stamp:'fight:1',spent:0};rollQueue.push(31,15);await attack();assert.equal(victim.system.wounds.value,83);game.combat.round=2;rollQueue.push(31,15);await attack();assert.equal(victim.system.wounds.value,75);});
test('A force field block still consumes the first attack allowance of good armour in that round',async()=>{victim.flags.koronus.combatData.armor.rightArm={rating:2,quality:'good'};victim.flags.koronus.combatData.field={rating:50,active:true};game.combat={id:'fight',round:1,started:true,combatant:{actor:attacker},combatants:[{actor:attacker},{actor:victim}]};rollQueue.push(31,11);await attack();assert.equal(victim.system.wounds.value,100);attacker.flags.koronus.weaponActions={stamp:'fight:1',spent:0};rollQueue.push(31,80,15);await attack();assert.equal(victim.system.wounds.value,91);});
test('Protective field overloads on its quality threshold and stops intercepting later hits',async()=>{victim.flags.koronus.combatData.field={rating:50,active:true,quality:'common'};rollQueue.push(31,10);await attack();assert.equal(victim.system.wounds.value,100);assert.equal(victim.flags.koronus.combatData.field.overloaded,true);assert.equal(victim.flags.koronus.combatData.field.active,false);rollQueue.push(31,15);await attack();assert.ok(victim.system.wounds.value<100);});
test('Mixed primitive and modern ordinary armour chooses the better protection against the actual weapon',async()=>{victim.flags.koronus.combatData.armor.rightArm={rating:5,primitive:true,stack:'max'};victim.flags.koronus.combatData.armorItems=[{id:'flak',profileId:'guardFlak',equipped:true,quality:'common'}];rollQueue.push(31,15);await attack();assert.equal(victim.system.wounds.value,93);});
test('0.117.1: ручной модификатор зоны складывается с надетой бронёй',async()=>{const {armorBreakdown}=await import('../features/model.mjs');victim.flags.koronus.combatData.armor.rightArm={name:'Машина',rating:2};victim.flags.koronus.combatData.armorItems=[{id:'flak',profileId:'guardFlak',equipped:true,quality:'common'}];const b=armorBreakdown(victim,'rightArm',2);assert.equal(b.value,6);assert.ok(b.sources.some(x=>x.name==='Машина'&&x.value===2));});
test('A field block occurs before the declared dodge and does not spend that reaction or roll a dodge',async()=>{victim.flags.koronus.combatData.field={rating:50,active:true};game.combat={id:'fight',round:1,started:true,combatant:{actor:attacker},combatants:[{actor:attacker},{actor:victim}]};rollQueue.push(31,20);await attack({defense:'dodge'});assert.equal(rolled.length,2);assert.equal(victim.flags.koronus.weaponActions,undefined);assert.equal(victim.system.wounds.value,100);});

test('corruption thresholds queue malignancy and mutation separately and never repeat after a reduction',async()=>{
 attacker.type='acolyte';
 await observeCorruption(attacker,9,31);
 assert.deepEqual(corruptionState(attacker).pending.map(p=>p.id),['malignancy-10','malignancy-20','malignancy-30','mutation-30']);
 await observeCorruption(attacker,31,5);await observeCorruption(attacker,5,31);
 assert.equal(corruptionState(attacker).pending.length,4);
});
test('Dark Soul halves the malignancy penalty and a failed malignancy is not a mutation',async()=>{
 attacker.type='acolyte';attacker.flags.koronus.talents={dark:{name:'Тёмная душа'}};
 await observeCorruption(attacker,39,40);
 rollQueue.push(60,2,7);
 const log=await corruptionCheck(attacker,{id:'malignancy-40'},'corrupt',gm);
 assert.ok(log.lines.some(line=>line.includes('60/35')));
 assert.equal(attacker.system.characteristics.agility.modifier,-7);
 assert.equal(corruptionState(attacker).history[0].malignancy.name,'Дрожь');
 assert.equal(attacker.getFlag('koronus','extraMutations'),undefined);
 await assert.rejects(()=>corruptionCheck(attacker,{id:'malignancy-40'},'again',gm),/уже выполнена/);
});
test('mutation requires two unused different stats; one failure adds one mutation and reserves both stats',async()=>{
 attacker.type='acolyte';attacker.flags.koronus.talents={dark:{name:'Тёмная душа'}};
 await observeCorruption(attacker,29,30);
 await assert.rejects(()=>corruptionCheck(attacker,{id:'mutation-30',first:'s',second:'s'},'bad',gm),/две разные/);
 rollQueue.push(80,20,8);
 const log=await corruptionCheck(attacker,{id:'mutation-30',first:'s',second:'t'},'mutation',gm);
 assert.ok(log.lines.some(line=>line.includes('80/40')));
 assert.deepEqual(corruptionState(attacker).usedStats,['s','t']);
 assert.equal(attacker.getFlag('koronus','extraMutations').length,1);
 assert.equal(attacker.getFlag('koronus','extraMutations')[0].name,'Прочная шкура');
 await observeCorruption(attacker,30,60);
 await assert.rejects(()=>corruptionCheck(attacker,{id:'mutation-60',first:'s',second:'ag'},'reused',gm),/две разные/);
});

test('malignancy uses the corruption band reached by a gain crossing 30, and Navigator uses its own mutation table',async()=>{
 attacker.type='acolyte';attacker.flags.koronus.talents={nav:{name:'Сила навигатора'}};
 await observeCorruption(attacker,29,31);
 rollQueue.push(25);
 const log=await corruptionCheck(attacker,{id:'malignancy-30'},'band',gm);
 assert.ok(log.lines.some(line=>line.includes('25/30')));
 rollQueue.push(80,80,8);
 await corruptionCheck(attacker,{id:'mutation-30',first:'s',second:'t'},'navigator',gm);
 assert.equal(attacker.getFlag('koronus','navigatorMutations')[0].name,'Многосуставчатые конечности');
 assert.equal(attacker.getFlag('koronus','extraMutations'),undefined);
});
function grappleCombat(current=attacker){
 const members=[attacker,victim].map((actor,index)=>({id:'g'+index,actor}));
 game.combat={id:'grapple-fight',started:true,round:1,turn:current===attacker?0:1,combatants:members,turns:members,combatant:members.find(m=>m.actor===current)};
 token.x=100;return game.combat;
}
test('grapple starts with an unarmed attack without damage, blocks reactions and movement, then releases freely',async()=>{
 grappleCombat();attacker.flags.koronus.combatData.weapons=[];
 const {turnState}=await import('../combat/state.mjs');await victim.setFlag('koronus','weaponActions',{...turnState(victim,game.combat),reaction:true});
 const {grappleAction}=await import('../combat/grapple.mjs');
 rollQueue.push(20);
 const result=await grappleAction(attacker,{operation:'start',source:attacker.token.uuid,target:token.uuid},'grab');
 assert.ok(result.lines.some(line=>line.includes('захватил')));
 assert.equal(victim.system.wounds.value,100);
 assert.equal(victim.getFlag('koronus','grapple').controller,attacker.uuid);
 assert.throws(()=>canAct(victim),/в захвате/);
 assert.equal(blockMovement(token,{x:200},{}),false);
 await grappleAction(attacker,{operation:'release'},'release');
 assert.equal(victim.getFlag('koronus','grapple'),null);
 canAct(victim);
});
test('grapple damage uses opposed Strength, torso armour, one fatigue, and a full action',async()=>{
 const combat=grappleCombat();const {beginGrapple,grappleAction}=await import('../combat/grapple.mjs');
 await beginGrapple(attacker,victim,attacker.token,token,'pair');
 rollQueue.push(20,80,{total:10,die:5});
 const log=await grappleAction(attacker,{operation:'damage'},'grip-damage');
 assert.equal(victim.system.wounds.value,94);
 assert.equal(victim.system.fatigue.value,1);
 assert.equal(attacker.getFlag('koronus','weaponActions').spent,2);
 assert.ok(log.lines.some(line=>line.includes('Туловище')||line.includes('Корпус')));
});
test('victim can take control and immediately perform one controller action with the remaining half action',async()=>{
 grappleCombat(victim);const {beginGrapple,grappleAction}=await import('../combat/grapple.mjs');
 await beginGrapple(attacker,victim,attacker.token,token,'pair');
 rollQueue.push(20,80);
 await grappleAction(victim,{operation:'takeover'},'take');
 assert.equal(victim.getFlag('koronus','grapple').controller,victim.uuid);
 await grappleAction(victim,{operation:'hold'},'hold');
 assert.equal(victim.getFlag('koronus','weaponActions').spent,2);
});
test('mixed pair validates both Two Weapon specialisations and each weapon mode independently',async()=>{
 const {dualPlan}=await import('../weapons/quick-attack.mjs');
 const pistol=equip(attacker,[],'ranged',{weaponClass:'Пистолет',heldHand:'rightArm',shots:{single:1,semi:3,auto:0},modes:{single:true,semi:true,auto:false}});
 const blade=cleanWeapon({...newWeapon('blade','melee'),name:'Клинок',carried:true,equipped:true,heldHand:'leftArm'});
 attacker.flags.koronus.talents={shoot:{name:'Парное оружие (Стрельба)'},ambi:{name:'Амбидекстрия'},guns:{name:'Акимбо'}};
 assert.throws(()=>dualPlan(attacker,pistol,blade,{fireMode:'semi'}),/Рукопашная/);
 attacker.flags.koronus.talents.melee={name:'Парное оружие (Рукопашная)'};
 const plan=dualPlan(attacker,pistol,blade,{fireMode:'semi'});
 assert.deepEqual(plan.map(part=>part.mode),['semi','single']);
 assert.deepEqual(plan.map(part=>part.penalty),[-10,-10]);
});
test('combat fear paralysis blocks actions, adds insanity and allows Willpower recovery with the aftermath penalty',async()=>{
 const combat=grappleCombat();game.time={worldTime:0};
 const {fearTest,fearAction}=await import('../combat/fear.mjs');
 // WP fails by 2 degrees, then shock 50+20=70: paralysis, 3 insanity.
 rollQueue.push(65,50,3);
 await fearTest(attacker,{level:1,sourceKey:'rite-test',sourceToken:token.uuid});
 assert.equal(attacker.system.insanity,3);
 assert.throws(()=>canAct(attacker),/Шок/);
 combat.round=2;rollQueue.push(20);
 await fearAction(attacker,{id:'rite-test'},'recover',gm);
 canAct(attacker);
 const {modifiersFor}=await import('../features/model.mjs');
 assert.equal(modifiersFor(attacker,{stat:'bs'}).value,-10);
});
test('mild shock limits exactly the next turn to one half action and expires its action limit afterwards',async()=>{
 const combat=grappleCombat();game.time={worldTime:0};
 const {fearTest}=await import('../combat/fear.mjs');
 rollQueue.push(45,5);
 await fearTest(attacker,{level:1,sourceKey:'startle'});
 combat.round=2;
 await runtime.spendAction(attacker,1);
 await assert.rejects(()=>runtime.spendAction(attacker,1),/потрачены/);
 combat.round=3;await runtime.spendAction(attacker,2);
});
test('Fearless prevents a fear roll and the active rite blocks communicating skill checks',async()=>{
 const {fearTest}=await import('../combat/fear.mjs');
 attacker.flags.koronus.talents={fearless:{name:'Бесстрашие'}};
 await fearTest(attacker,{level:4});assert.equal(rolled.length,0);
 await attacker.setFlag('koronus','riteAwe',{active:true});
 const {featureCheck}=await import('../features/runtime.mjs');
 await assert.rejects(()=>featureCheck(attacker,{skill:'command',stat:'fel'},runtime.createEventLog()),/не позволяет.*общаться/);
});
test('mutation parameter rolls happen once, penalties disappear on removal, and natural weapons follow ownership',async()=>{
 const {prepareMutations}=await import('../mutations/runtime.mjs');
 const {effectiveStat}=await import('../features/model.mjs');
 await attacker.setFlag('koronus','extraMutations',[{id:'a',name:'Калека'},{id:'b',name:'Когти и клыки'}]);
 rollQueue.push(12);
 await prepareMutations(attacker);
 assert.equal(effectiveStat(attacker,'ag').value,28);
 assert.ok(runtime.record(attacker).weapons.some(w=>w.id==='mutation-natural'));
 await prepareMutations(attacker);assert.equal(rollQueue.length,0);
 await attacker.setFlag('koronus','extraMutations',[]);
 assert.equal(effectiveStat(attacker,'ag').value,40);
 assert.equal(runtime.record(attacker).weapons.some(w=>w.id==='mutation-natural'),false);
});
test('mutation duplicates are rerolled and Navigator incompatible body mutations are excluded',async()=>{
 const {rollMutation}=await import('../mutations/runtime.mjs');
 await attacker.setFlag('koronus','extraMutations',[{id:'a',name:'Прочная шкура'}]);
 rollQueue.push(8,23);
 const normal=await rollMutation(attacker,false,runtime.createEventLog());assert.equal(normal.name,'Громила');
 await attacker.setFlag('koronus','navigatorMutations',[{name:'Раздутое тело'}]);
 rollQueue.push(20,57,69);
 const nav=await rollMutation(attacker,true,runtime.createEventLog());assert.equal(nav.name,'Перепонки');
});
test('malignancy bright-light and stranger penalties require checked context; skin disease is unconditional for Charm',async()=>{
 const {corruptionEffects}=await import('../corruption/effects.mjs');
 await attacker.setFlag('koronus','corruptionChecks',{history:['Глаза ночи','Недоверчивость','Кожный недуг'].map(name=>({malignancy:{name}}))});
 assert.equal(corruptionEffects(attacker,{stat:'fel'}).length,0);
 assert.equal(corruptionEffects(attacker,{stat:'fel',malignancyBright:true,malignancyStranger:true}).reduce((n,e)=>n+e.value,0),-20);
 assert.equal(corruptionEffects(attacker,{skill:'charm'}).reduce((n,e)=>n+e.value,0),-20);
});
test('ordinary actors never acquire mutation Fear just because there is no current combat',async()=>{
 attacker.type='acolyte';victim.type='acolyte';game.combat=null;
 const {refreshMutationFear}=await import('../combat/fear.mjs');
 await refreshMutationFear(scene);assert.equal(rollQueue.length,0);assert.equal(rolled.length,0);
});
test('a phased mutation blocks ordinary physical damage while Warp damage still applies',async()=>{
 await victim.setFlag('koronus','extraMutations',[{id:'phase',name:'Порождение тьмы'}]);
 await victim.setFlag('koronus','phased',true);
 const log=runtime.createEventLog();
 const blocked=await runtime.applyWeaponHit(attacker,w,victim,'body',{fixedDamage:12},log,'physical');
 assert.equal(blocked.blocked,true);assert.equal(victim.system.wounds.value,100);
 await runtime.applyWeaponHit(attacker,{...w,warp:true},victim,'body',{fixedDamage:12},log,'warp');
 assert.ok(victim.system.wounds.value<100);
});
test('ordinary fists do not make an untrained unarmed defender count as armed',async()=>{
 token.x=100;w=equip(attacker,[],'melee',{weaponClass:'Безоружное',damage:'1d5-3+СИЛ'});
 equip(victim,[],'melee',{weaponClass:'Безоружное',damage:'1d5-3+СИЛ'});
 rollQueue.push(30,6);
 const log=await attack();
 assert.ok(log.lines.some(line=>line.includes('30/40')));
 assert.ok(!log.lines.some(line=>line.includes('−20 к Ближнему')));
});
test('mixed token pair performs two different characteristic tests, applies both damages and spends only one full action',async()=>{
 grappleCombat();
 const {turnState}=await import('../combat/state.mjs');await victim.setFlag('koronus','weaponActions',{...turnState(victim,game.combat),reaction:true});
 const pistol=equip(attacker,[],'ranged',{weaponClass:'Пистолет',heldHand:'rightArm'});
 const blade=cleanWeapon({...newWeapon('pair-blade','melee'),name:'Меч',damage:'1d10+10',carried:true,equipped:true,heldHand:'leftArm'});
 attacker.flags.koronus.combatData.weapons.push(blade);
 attacker.flags.koronus.talents={r:{name:'Парное оружие (Рукопашная)'},s:{name:'Парное оружие (Стрельба)'},a:{name:'Амбидекстрия'}};
 rollQueue.push(20,15,20,15);
 const message={id:'mixed-pair-final',author:gm,flags:{koronus:{weaponRequest:{actor:attacker.uuid,weapon:pistol.id,action:'attack',context:{source:attacker.token.uuid,target:token.uuid,attackStyle:'dual',offhandId:blade.id,fireMode:'single',offhandMode:'single'}}}},getFlag(ns,k){return this.flags[ns]?.[k];},async setFlag(ns,k,v){this.flags[ns][k]=v;},async update(p){patch(this,p);}};
 await runtime.processRequest(message);
 assert.equal(message.getFlag('koronus','weaponRequestState'),'done',message.content);
 assert.equal(victim.system.wounds.value,78);
 assert.equal(runtime.record(attacker).weapons.find(w=>w.id===pistol.id).ammo,99);
 assert.equal(rolled.filter(f=>f==='1d100').length,2);
 assert.equal(attacker.getFlag('koronus','weaponActions').spent,2);
});
test('a real paid action outside combat interrupts ritual preparation, while preflight leaves it untouched',async()=>{
 await attacker.setFlag('koronus','riteFear',{startedAt:0});
 await runtime.spendAction(attacker,1,false,false,true);
 assert.deepEqual(attacker.getFlag('koronus','riteFear'),{startedAt:0});
 await runtime.spendAction(attacker,1);
 assert.equal(attacker.getFlag('koronus','riteFear'),null);
});
test('undoing origin corruption removes its scars and returns only their stat loss, retaining purchased bonuses',async()=>{
 const {undoOriginCorruption}=await import('../corruption/runtime.mjs');attacker.type='acolyte';
 const source='legacy:Проклятая семья:Таимая скверна';
 await observeCorruption(attacker,0,20,source);attacker.system.corruption=20;
 rollQueue.push(80,2,5);await corruptionCheck(attacker,{id:'malignancy-10'},'origin-scar',gm);
 assert.equal(attacker.system.characteristics.agility.modifier,-5);
 attacker.system.characteristics.agility.modifier+=3;
 await attacker.setFlag('koronus','extraMutations',[{id:'keep',name:'Громила'}]);
 attacker.system.corruption=0;await undoOriginCorruption(attacker,source);
 assert.equal(attacker.system.characteristics.agility.modifier,3);
 assert.equal(corruptionState(attacker).history.length,0);assert.equal(corruptionState(attacker).pending.length,0);
 assert.equal(attacker.getFlag('koronus','extraMutations')[0].name,'Громила');
});
test('removing either of two corruption origins rebuilds only the remaining origin thresholds',async()=>{
 const {undoOriginCorruption}=await import('../corruption/runtime.mjs');attacker.type='acolyte';
 const a='birthright:Выродок:Осквернённый Варпом',b='legacy:Проклятая семья:Таимая скверна';
 attacker.system.bio={originPath:{birthright:{value:'Выродок'},legacy:{value:'Проклятая семья'}}};
 await attacker.setFlag('koronus','originConfirmed',{birthright:'Выродок',legacy:'Проклятая семья'});
 await attacker.setFlag('koronus','originSelections',{birthright:{stormPath:'Осквернённый Варпом'},legacy:{stormPath:'Таимая скверна'}});
 await observeCorruption(attacker,0,20,a);await observeCorruption(attacker,20,40,b);
 attacker.system.corruption=20;attacker.flags.koronus.originConfirmed.birthright='';await undoOriginCorruption(attacker,a);
 assert.deepEqual(corruptionState(attacker).pending.map(row=>row.id).sort(),['malignancy-10','malignancy-20']);
 assert.ok(corruptionState(attacker).pending.every(row=>row.originSource===b));
 attacker.system.corruption=0;attacker.flags.koronus.originConfirmed.legacy='';await undoOriginCorruption(attacker,b);
 assert.equal(corruptionState(attacker).highest,0);assert.equal(corruptionState(attacker).pending.length,0);
});

test('Ork weapon traits depend on the wielder and are not baked into the saved inventory',async()=>{
 attacker.system.bio={originPath:{career:{value:'Орксар'}}};attacker.flags.koronus.originConfirmed={career:'Орксар'};
 w=equip(attacker,['unreliable'],undefined,{bookFamily:'ork',damage:'1d10+10'});rollQueue.push(91);await attack();
 let stored=runtime.record(attacker).weapons[0];assert.equal(stored.jammed,false);assert.ok(stored.traits.includes('unreliable'));assert.equal(stored.actorProfile,undefined);assert.equal(stored.ammo,99);
 attacker.flags.koronus.originConfirmed.career='';w=stored;rollQueue.push(91);await attack();stored=runtime.record(attacker).weapons[0];assert.equal(stored.jammed,true);assert.equal(stored.ammo,98);
});
test('a disposable launcher cannot be reloaded or spend any action on a reload',async()=>{
 w=equip(attacker,[],undefined,{disposable:true,ammo:0});await assert.rejects(()=>runtime.execute(attacker,w,'reload',{},'disposable'),/нельзя перезарядить/);assert.equal(runtime.record(attacker).weapons[0].ammo,0);
});
test('0.39: Toughness bonus is subtracted once across a twin-strike pool',async()=>{
 const pool={};
 for(const k of ['a','b'])await runtime.applyWeaponHit(attacker,{...w,kind:'melee'},victim,'body',{fixedDamage:6,tbPool:pool},runtime.createEventLog(),'twin-'+k);
 assert.equal(victim.system.wounds.value,100-(12-4),'6+6 урона, БВ 4 один раз');
 assert.equal(pool.left,0);
});
test('0.39: Takedown cancels wounds and stuns on a failed Toughness test',async()=>{
 const log=runtime.createEventLog();
 rollQueue.push(90);
 await runtime.applyWeaponHit(attacker,{...w,kind:'melee'},victim,'body',{fixedDamage:10,takedown:true},log,'takedown');
 assert.equal(victim.system.wounds.value,100);
 assert.ok(hasCondition(victim,'stunned'));
 assert.ok(log.lines.some(l=>l.includes('Нокдаун: урон 6 не засчитывается')));
});
test('0.39: Takedown that does not penetrate has no effect',async()=>{
 const log=runtime.createEventLog();
 await runtime.applyWeaponHit(attacker,{...w,kind:'melee'},victim,'body',{fixedDamage:3,takedown:true},log,'takedown-soft');
 assert.ok(!hasCondition(victim,'stunned'));assert.equal(rollQueue.length,0);
});
test('0.39: Stun action compares 1d10+SB with 1d10+TB+head armour, then fatigue',async()=>{
 victim.flags.koronus.combatData.armor.head.rating=2;
 const log=runtime.createEventLog();
 rollQueue.push(9,1);
 await runtime.applyWeaponHit(attacker,{...w,kind:'melee'},victim,'body',{stunAttempt:true},log,'stun');
 // 9+4=13 против 1+4+2=7 → 6 раундов
 assert.ok(hasCondition(victim,'stunned'));assert.equal(victim.system.fatigue.value,1);assert.equal(victim.system.wounds.value,100);
 assert.ok(log.lines.some(l=>l.includes('оглушён на 6')));
});
test('0.39: force weapon in a psyker hand gains PR to damage and penetration, energy damage, and arms a channel',async()=>{
 const {actorWeaponProfile}=await import('../weapons/actor-profile.mjs');
 const {forceReady}=await import('../weapons/force.mjs');
 const sword={...w,kind:'melee',bookFamily:'force',damage:'1d10+1',penetration:2,damageType:'Ударный'};
 assert.equal(actorWeaponProfile(attacker,sword).forceActive,undefined,'не псайкер');
 assert.equal(actorWeaponProfile(attacker,sword).quality,'best');
 attacker.system.psy={rating:3};
 const p=actorWeaponProfile(attacker,sword);
 assert.equal(p.damage,'1d10+1+3');assert.equal(p.penetration,5);assert.equal(p.damageType,'Энергетический');
 await runtime.applyWeaponHit(attacker,sword,victim,'body',{fixedDamage:10},runtime.createEventLog(),'force-hit');
 assert.equal(forceReady(attacker).targetUuid,victim.uuid);
 attacker.flags.koronus.talents={nav:{name:'Навигатор'}};
 assert.equal(actorWeaponProfile(attacker,sword).forceActive,undefined,'навигатор не пользуется психосиловым оружием');
 attacker.flags.koronus.talents={};attacker.system.psy={rating:0};
});
test('0.39: Glowing Stick turns any melee weapon of a psyker into a force weapon; power fields cannot destroy it',async()=>{
 const {actorWeaponProfile}=await import('../weapons/actor-profile.mjs');
 const {destroysWeapon}=await import('../weapons/rules.mjs');
 attacker.system.psy={rating:2};attacker.flags.koronus.talents={g:{name:'Светящаяся палка'}};
 const stick=actorWeaponProfile(attacker,{...w,kind:'melee',damage:'1d10',penetration:0});
 assert.ok(stick.forceActive);assert.equal(stick.penetration,2);
 assert.equal(destroysWeapon({traits:['power']},stick,1),false);
 attacker.flags.koronus.talents={};attacker.system.psy={rating:0};
});
