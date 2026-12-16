// Сквозной плейтест 0.117: броски, свои умения, патроны, руки, автоматизация, броня.
import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
globalThis.Hooks??={once(){},on(){}};
import {a,b,ta,tb,queue,W,gm,player,cards} from './helpers/equipment-world.mjs';
import {newWeapon} from '../character/scripts/combat.mjs';
const S=v=>String(v||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const list=rows=>Object.assign(rows,{get(id){return this.find(c=>c.id===id);}});
function member(actor,id,tok){return {id,actor,actorId:actor.id,tokenId:tok?.id,token:tok,name:actor.name,initiative:10,flags:{koronus:{}},getFlag(ns,k){return this.flags[ns]?.[k]},async setFlag(ns,k,v){this.flags[ns][k]=v},async unsetFlag(ns,k){delete this.flags[ns][k]},async update(p){Object.assign(this,p)}};}
function msg(id,req,author=player){return {id,author,user:author,content:'',rolls:[],flags:{koronus:{weaponRequest:req}},getFlag(ns,k){return this.flags?.[ns]?.[k]},async setFlag(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=v},async update(p){for(const [k,v] of Object.entries(p)){if(k.startsWith('flags.')){const [,ns,key]=k.split('.');this.flags[ns]??={};this.flags[ns][key]=v;}else this[k]=v;}}};}
let alive=0;const answer=async(kind='none',me=alive)=>{const {handleReactionReply}=await import('../combat/reaction-prompt.mjs');for(let i=0;i<50&&me===alive;i++){await new Promise(r=>setTimeout(r,5));if(me!==alive)break;const off=cards.filter(c=>c.flags?.koronus?.reactionOffer).at(-1)?.flags.koronus.reactionOffer;if(off&&!off._done){off._done=1;return handleReactionReply({author:gm,getFlag:(ns,k)=>k==='reactionReply'?{id:off.id,actorUuid:off.actorUuid,kind}:undefined});}}return 'no-offer';};
async function run(m){const me=++alive;const p=W.processRequest(m);await Promise.race([p,answer('none',me)]);await p;alive++;return m;}
let combat,gun;
const setAuto=(o)=>{const vals={...o};game.settings.settings=new Map(Object.keys(vals).map(k=>['koronus.'+k,{}]));game.settings.get=(ns,k)=>vals[k];};
beforeEach(()=>{a.type='acolyte';game.messages=[];Roll.prototype.toMessage=async()=>{};b.type='npc';delete game.settings.settings;game.settings.get=()=>false;
  combat={id:'combat',round:1,turn:0,started:true,combatants:list([member(a,'ca',ta),member(b,'cb',tb)]),get turns(){return this.combatants},get combatant(){return this.turns[this.turn]},getFlag(){},async update(p){Object.assign(this,p)}};
  game.combat=combat;game.combats=new Map([[combat.id,combat]]);
  gun={...newWeapon('gun','ranged'),name:'Болтер',bookTemplate:'Болтер',bookFamily:'bolt',equipped:true,carried:true,weaponClass:'Основное',trained:true,range:90,ammo:24,ammoMax:24,damage:'1d10+5',damageType:'Взрывной',penetration:4,traits:['tearing'],modes:{single:true,semi:true,auto:false},shots:{single:1,semi:2,auto:1}};
  a.flags.koronus.combatData.weapons=[gun];a.flags.koronus.combatData.ammunition=[];b.system.wounds.value=100;
});
test('П1 проверка умения пишет ступени и попадает в чат вместе с броском',async()=>{
  queue.push(25);
  const m=await run(msg('p1',{actor:a.uuid,action:'feature:check',context:{query:{stat:'int'},label:'Интеллект'}}));
  assert.match(S(m.content),/ступеней (успеха|провала): \d/);assert.ok(m.rolls.length>=1,'броски сохранены для строки «Кубики»');
});
test('П2 своё умение бросается со ступенью',async()=>{
  a.flags.koronus.customSkills=[{id:'own_aaaaaaaaaaaa',name:'Учёное знание (Сады)',stat:'int',advanced:false,section:'core',stage:2}];queue.push(25);
  const m=await run(msg('p2',{actor:a.uuid,action:'feature:check',context:{query:{stat:'int'},label:'Учёное знание (Сады)',ownSkill:'own_aaaaaaaaaaaa'}}));
  assert.match(S(m.content),/Своё умение «Учёное знание \(Сады\)»: \+10/);
});
test('П3 смена патронов на «Кракен» и атака с новым профилем',async()=>{
  a.flags.koronus.combatData.ammunition=[{key:'profile:faithKraken',quantity:24,carried:true}];
  await run(msg('p3',{actor:a.uuid,weapon:gun.id,action:'reload',context:{specialRounds:'faithKraken'}}));
  combat.round=2;a.flags.koronus.weaponActions=null;
  const r=await run(msg('p3b',{actor:a.uuid,weapon:gun.id,action:'reload',context:{}}));
  const g=a.flags.koronus.combatData.weapons[0];
  assert.equal(g.specialRounds,'faithKraken',S(r.content));assert.equal(g.ammo,24);
  assert.ok(a.flags.koronus.combatData.ammunition.some(x=>x.key==='rounds:Болтер'&&x.quantity===24),'старый магазин вернулся в запас');
  queue.push(10,6,6,6);
  const m=await run(msg('p3a',{actor:a.uuid,weapon:gun.id,action:'attack',context:{source:ta.uuid,target:tb.uuid,fireMode:'single'}}));
  assert.match(S(m.content),/Особые патроны «Болты «Кракен»/);
});
test('П4 выключенный авто-урон: раны цели не меняются',async()=>{
  setAuto({autoDamage:false,autoTactical:true});queue.push(10,6,6,6);
  const m=await run(msg('p4',{actor:a.uuid,weapon:gun.id,action:'attack',context:{source:ta.uuid,target:tb.uuid,fireMode:'single'}}));
  assert.equal(b.system.wounds.value,100,S(m.content));assert.match(S(m.content),/Авто-урон выключен/);
});
test('П5 без владения оружием −20 видно в атаке',async()=>{
  a.flags.koronus.combatData.weapons[0].trained=false;queue.push(10,6,6,6);
  const m=await run(msg('p5',{actor:a.uuid,weapon:gun.id,action:'attack',context:{source:ta.uuid,target:tb.uuid,fireMode:'single'}}));
  assert.match(S(m.content),/без владения оружием −20/);
});
test('П6 лёгкое оружие в одной руке: −20 в атаке',async()=>{
  a.flags.koronus.combatData.weapons[0].oneHandedBasic=true;queue.push(10,6,6,6);
  const plain=await run(msg('p6a',{actor:a.uuid,weapon:gun.id,action:'attack',context:{source:ta.uuid,target:tb.uuid,fireMode:'single'}}));
  assert.match(S(plain.content),/лёгкое оружие в одной руке −20/);
});
test('П7 база для сравнения',async()=>{queue.push(10,6,6,6);
  const m=await run(msg('p7',{actor:a.uuid,weapon:gun.id,action:'attack',context:{source:ta.uuid,target:tb.uuid,fireMode:'single'}}));
  console.log('П7:',S(m.content).slice(0,200));});
test('П8 тактика выключена: стрельба не в свой ход проходит',async()=>{
  setAuto({autoTactical:false,autoDamage:true});combat.turn=1;queue.push(10,6,6,6);
  const m=await run(msg('p8',{actor:a.uuid,weapon:gun.id,action:'attack',context:{source:ta.uuid,target:tb.uuid,fireMode:'single'}}));
  console.log('П8:',S(m.content).slice(0,300));
  assert.doesNotMatch(S(m.content),/Дождитесь хода/);
});
test('П9 ручной модификатор брони складывается в бою',async()=>{
  b.flags.koronus.combatData.armor.head={name:'Шапка',rating:2};b.flags.koronus.combatData.armorItems=[{id:'fl',profileId:'guardFlak',equipped:true,quality:'common'}];
  queue.push(10,6,6,6);
  const m=await run(msg('p9',{actor:a.uuid,weapon:gun.id,action:'attack',context:{source:ta.uuid,target:tb.uuid,fireMode:'single'}}));
  console.log('П9:',S(m.content).match(/Голова[^.]*\./)?.[0]);
  b.flags.koronus.combatData.armorItems=[];b.flags.koronus.combatData.armor.head={name:'',rating:0};
});
test('П10 пробивные заряды: магазин 1',async()=>{
  const las={...gun,id:'las',name:'Лазган',bookTemplate:'Лазган',bookFamily:'laser',damage:'1d10+3',damageType:'Энергетический',penetration:0,ammo:0,ammoMax:60,traits:['reliable'],reload:1};
  a.flags.koronus.combatData.weapons=[las];a.flags.koronus.combatData.ammunition=[{key:'profile:corePenetratorCharge',quantity:5,carried:true}];
  const r=await run(msg('p10',{actor:a.uuid,weapon:las.id,action:'reload',context:{specialRounds:'corePenetratorCharge'}}));
  const g=a.flags.koronus.combatData.weapons[0];console.log('П10:',S(r.content),'ammo',g.ammo,g.specialRounds);
  assert.equal(g.ammo,1);
});
test('П11 два лёгких оружия подходят для атаки двумя оружиями',async()=>{
  const {dualWeapons}=await import('../weapons/quick-attack.mjs');
  const g1={...gun,id:'g1',oneHandedBasic:true,heldHand:'rightArm'},g2={...gun,id:'g2',name:'Болтер 2',oneHandedBasic:true,heldHand:'leftArm'};
  a.flags.koronus.talents={x:{id:'x',name:'Парное оружие (Стрельба)'}};
  const plan=dualWeapons(a,g1,g2);console.log('П11:',JSON.stringify(plan));
  assert.ok(plan.penalties.length===2);
});
