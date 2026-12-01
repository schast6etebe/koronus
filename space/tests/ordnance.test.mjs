import {test} from 'node:test';
import assert from 'node:assert/strict';
// --- минимальная имитация Foundry ---
const hooks={};globalThis.Hooks={on:(k,f)=>(hooks[k]??=[]).push(f),once:(k,f)=>(hooks[k]??=[]).push(f),callAll:()=>{}};
let rollQueue=[];
globalThis.Roll=class{constructor(f){this.formula=f;}async evaluate(){const v=rollQueue.length?rollQueue.shift():5;if(process.env.DBG)console.log("roll",this.formula,v);this.total=v;return this;}};
globalThis.CONST={GRID_TYPES:{SQUARE:1},TOKEN_DISPLAY_MODES:{HOVER:30}};
globalThis.foundry={utils:{escapeHTML:s=>s,deepClone:x=>structuredClone(x),randomID:()=>Math.random().toString(36).slice(2),getProperty:(o,k)=>k.split('.').reduce((a,b)=>a?.[b],o),setProperty:(o,k,v)=>{const p=k.split('.');const l=p.pop();let n=o;for(const x of p)n=n[x]??={};n[l]=v;}}};
const chat=[];globalThis.ChatMessage={create:async d=>{chat.push(d);return d;},getSpeaker:()=>({})};
globalThis.ui={notifications:{warn(){},error(m){throw new Error(m);},info(){}}};
const setFlag=function(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=structuredClone(v);return this;};
const getFlag=function(ns,k){return this.flags?.[ns]?.[k];};
const coll=arr=>Object.assign(arr,{get:id=>arr.find(x=>x.id===id),contents:arr});
let n=0;const id=()=>'id'+(++n);
const gm={id:'gm',isGM:true,active:true};
const actors=coll([]);
globalThis.Actor={create:async d=>{const a={id:id(),...d,flags:structuredClone(d.flags),getFlag,setFlag,isOwner:true,testUserPermission:()=>true,
  async update(ch){for(const [k,v] of Object.entries(ch)){const p=k.split('.');const l=p.pop();let o=this;for(const x of p)o=o[x]??={};o[l]=structuredClone(v);}return this;},
  async delete(){actors.splice(actors.indexOf(this),1);}};actors.push(a);return a;},
  deleteDocuments:async ids=>{for(const i of ids)actors.splice(actors.findIndex(a=>a.id===i),1);}};
const tokens=coll([]);
const scene={id:'sc',width:3000,height:2000,grid:{size:100,type:1},tokens,flags:{},getFlag,setFlag,async unsetFlag(ns,k){delete this.flags[ns][k];},
  drawings:coll([]),
  async createEmbeddedDocuments(type,rows){const out=[];for(const r of rows){
    if(type==='Drawing'){const d={id:id(),...r,async update(ch){Object.assign(this,ch);},async delete(){scene.drawings.splice(scene.drawings.indexOf(this),1);}};scene.drawings.push(d);out.push(d);continue;}
    const t={id:id(),...r,parent:scene,get actor(){return actors.get(this.actorId);},
    async update(ch){Object.assign(this,ch);return this;},async delete(){tokens.splice(tokens.indexOf(this),1);}};tokens.push(t);out.push(t);}return out;},
  async deleteEmbeddedDocuments(type,ids){for(const i of ids)tokens.splice(tokens.findIndex(t=>t.id===i),1);}};
globalThis.canvas={scene};
let combat=null;
globalThis.Combat={create:async()=>{combat={id:'c1',scene,started:false,round:0,turn:0,combatants:coll([]),
  async createEmbeddedDocuments(t,rows){for(const r of rows)this.combatants.push({id:id(),...r,get actor(){return actors.get(this.actorId);},async update(c){Object.assign(this,c);}});},
  async rollAll(){this.combatants.forEach((c,i)=>c.initiative=10-i);},async startCombat(){this.started=true;this.round=1;this.turn=0;},
  get combatant(){return this.combatants[this.turn];},async nextTurn(){this.turn=(this.turn+1)%this.combatants.length;},async delete(){combat=null;game.combat=null;}};game.combat=combat;return combat;}};
const journals=coll([]);
globalThis.game={user:gm,users:Object.assign([gm],{activeGM:gm,get:i=>i==='gm'?gm:null,filter:f=>[gm].filter(f)}),actors,journal:journals,combat:null,socket:{on(){},emit(){}},time:{worldTime:0}};
// --- данные фракций ---
const {createDesign,addComponent,addToRoster,setCount}=await import('../../factions/scripts/ships.mjs');
const {syncInstances,createFleet,transferShips,pickShips}=await import('../../factions/scripts/fleets.mjs');
function faction(name,hullId,weapons,count){
  const data={userIds:[],resources:{supplyPoints:0},route:[{id:'start',name:'Старт',status:'start'}]};
  const d=createDesign(data,{hullId,name});for(const w of weapons)addComponent(data,d.id,w);
  const e=addToRoster(data,d.id);setCount(data,e.id,count,{isGM:true});syncInstances(data);
  const f=createFleet(data,{name:'Флотилия 1',location:'start'});transferShips(data,pickShips(data,{designId:d.id,count}),f.id);
  const j={id:id(),name,flags:{koronus:{kind:'dynasty',data}},getFlag,setFlag};journals.push(j);return {j,f};
}
const R=await import('../runtime.mjs');
const O=await import('../ordnance-runtime.mjs');
const P=await import('../ordnance.mjs');
const {computeDesign,shipyardOf,setQuality,setBayCraft,qualityMods,installedRows,COMPONENT_BY_ID}=await import('../../factions/scripts/ships.mjs');

async function battle(a,b){
  await R.spaceRequest('setup',{sides:{a:{journalId:a.j.id,fleetIds:[a.f.id]},b:{journalId:b.j.id,fleetIds:[b.f.id]}}});
  await R.spaceRequest('spawn',{});await R.spaceRequest('start',{});
  const me=tokens.find(t=>R.shipState(t.actor)?.side==='a'),foe=tokens.find(t=>R.shipState(t.actor)?.side==='b');
  return {me,foe};
}
const turnOf=tok=>{combat.turn=combat.combatants.findIndex(c=>c.tokenId===tok.id);};
const patch=async(tok,f)=>{const s=R.shipState(tok.actor);f(s);await tok.actor.update({'flags.koronus.spaceShip':s});};

test('pure rules: torpedo salvo, depth reroll, turrets, dogfight bonus, bomber cap, nova scatter, squadron losses',async()=>{
  const s=P.torpedoSalvo({launchBonus:2},{count:6,warhead:'melta',guidance:'seeking',spread:true});
  assert.equal(s.guidanceBonus,30);assert.equal(s.reach,2);assert.equal(s.maxHits,3);
  assert.equal(P.torpedoTarget(s,40).target,40+30-20);
  assert.equal(P.torpedoHits(s,5),3);
  const q=[2,7,9];const dmg=await P.torpedoDamage('plasma',20,async()=>q.shift());
  assert.deepEqual(dmg.dice,[7,9]);assert.equal(dmg.total,30);assert.equal(dmg.damage,10);assert.equal(dmg.crit,false);
  const v=await P.torpedoDamage('vortex',20,async()=>6);assert.equal(v.damage,17);assert.ok(v.crit);
  assert.equal(P.turretHits(5),3);
  assert.equal(P.dogfightBonus({fighters:3,others:3}),5*2+5*1);
  assert.deepEqual(P.bomberStrike({success:true,degrees:6},2),{hits:4,crit:true});
  assert.deepEqual(P.novaScatter({x:0,y:0},{x:10,y:0},2),{x:12,y:0});
  assert.deepEqual(P.novaScatter({x:0,y:0},{x:10,y:0},3),{x:7,y:0});
  assert.equal(P.squadronLoss(5,30,'fury').lost,1,'Надёжное: −1');
  assert.ok(P.squadronLoss(10,0,'eagle').destroyed);
  assert.equal(P.mineTarget(75),70);
});
test('shipyard: battlecruisers and grand cruisers take cruiser nodes, built-in carriers and nova, quality, hold bay, galleon',()=>{
  const data={resources:{supplyPoints:0}};
  const mars=createDesign(data,{hullId:'marsBattlecruiser'}),calc=computeDesign(mars,shipyardOf(data));
  assert.ok(calc.valid,calc.errors.join(';'));
  assert.deepEqual(calc.weapons.map(w=>w.kind).sort(),['bay','bay','nova']);
  assert.equal(calc.stats.armourProw,24);
  addComponent(data,mars.id,'marsMacro',{slot:'prow'});assert.ok(computeDesign(mars,shipyardOf(data)).errors.some(e=>/Нос|Бронированный нос/.test(e)));
  const gc=createDesign(data,{hullId:'avenger'});addComponent(data,gc.id,'voidShield2');addComponent(data,gc.id,'voidscourge',{slot:'dorsal'});
  assert.equal(computeDesign(gc,shipyardOf(data)).weapons[0].slot,'dorsal','гранд-крейсер: «Бич» надпалубный');
  assert.throws(()=>addComponent(data,gc.id,'plasmaScoopL'),/не подходит/);
  const lunar=createDesign(data,{hullId:'lunar'});const vs=addComponent(data,lunar.id,'voidscourge');assert.equal(vs.slot,'prow');
  const fr=createDesign(data,{hullId:'sword'});assert.equal(addComponent(data,fr.id,'burners').slot,'dorsal','сжигатели — малое орудие');
  const row=addComponent(data,lunar.id,'marsMacro');
  setQuality(data,lunar.id,row.uid,{level:'best',pick:['strength','range']},{rng:()=>0.99});
  const w=computeDesign(lunar,shipyardOf(data)).weapons.find(x=>x.uid===row.uid);assert.equal(w.strength,4);assert.equal(w.range,7);
  assert.equal(qualityMods(COMPONENT_BY_ID.marsMacro,lunar.components.find(r=>r.uid===row.uid).quality).morale,5);
  assert.throws(()=>setQuality(data,lunar.id,row.uid,{level:'good',pick:[]}),/Выберите/);
  const car=createDesign(data,{hullId:'carrack'});const hb=addComponent(data,car.id,'holdBay');
  const cc=computeDesign(car,shipyardOf(data));assert.ok(cc.valid,cc.errors.join(';'));assert.ok(!installedRows(car).some(r=>r.componentId==='mainCargoHold'),'трюм занят палубой');
  assert.equal(cc.stats.hull,40);
  setBayCraft(data,car.id,hb.uid,'starhawk');assert.equal(car.bayCraft[hb.uid],'starhawk');
  const gal=createDesign(data,{hullId:'conquest'});addComponent(data,gal.id,'mainCargoHold');addComponent(data,gal.id,'voidShield2');
  assert.ok(computeDesign(gal,shipyardOf(data)).valid);
});
test('torpedoes: launch, straight flight, turrets, hits ignore shields, reload takes a turn, ammo written back',async()=>{
  rollQueue=[];
  const A=faction('Торпедисты','endeavour',[],1),B=faction('Цель','lunar',[],1);
  const {me,foe}=await battle(A,B);
  me.x=500;me.y=1500;me.rotation=0;foe.x=500;foe.y=500;   // цель в 10 ПЕ прямо по курсу
  turnOf(me);
  await R.spaceRequest('maneuver',{actorId:me.actorId,input:{full:false,maneuver:'standard',turn:0}}); // 3 ПЕ → дистанция 7
  const tube=R.shipState(me.actor).components.find(c=>c.weapon?.kind==='torpedo');
  assert.equal(tube.loaded,2);assert.equal(tube.stock,12);
  // Турели цели: 50 (провал); наведение 30+20=50: бросок 5 → 0 ст., 1 попадание; кости 8,8 → 30 − броня 20 = 10.
  rollQueue=[95, 45, 8,8];
  await R.spaceRequest('torpedo',{actorId:me.actorId,uid:tube.uid,count:2,warhead:'plasma',guidance:'standard'});
  const t=R.shipState(foe.actor);assert.equal(t.hull,t.base.maxHull-10,chat.at(-1).content);
  assert.match(chat.at(-1).content,/Наведение/);
  const g=O.groupsOf()[0];assert.equal(g.count,1,'одна торпеда летит дальше');
  assert.equal(R.shipState(me.actor).components.find(c=>c.uid===tube.uid).loaded,0);
  await assert.rejects(()=>R.spaceRequest('torpedo',{actorId:me.actorId,uid:tube.uid,count:1}),/уже стрелял|пусты/);
  // Ход врага, затем следующий раунд: торпеда летит дальше, аппарат ещё перезаряжается.
  combat.round=2;turnOf(me);for(const h of hooks.updateCombat)await h(combat,{turn:combat.turn});
  assert.equal(R.shipState(me.actor).components.find(c=>c.uid===tube.uid).loaded,0,'перезарядка — полный ход');
  combat.round=3;for(const h of hooks.updateCombat)await h(combat,{turn:combat.turn});
  const reloaded=R.shipState(me.actor).components.find(c=>c.uid===tube.uid);assert.equal(reloaded.loaded,2);assert.equal(reloaded.stock,10);
  await R.spaceRequest('finish',{});
  const ship=A.j.flags.koronus.data.shipyard.ships[0];assert.equal(ship.ammo[tube.uid],10);assert.equal(ship.loaded[tube.uid],2);
  assert.equal(O.groupsOf().length,0);
});
test('nova cannon: prow point beyond 6 VU, −20, blast hits ships within 1 VU, every other turn',async()=>{
  rollQueue=[];
  const A=faction('Нова','marsBattlecruiser',[],1),B=faction('Мишень','lunar',[],1);
  const {me,foe}=await battle(A,B);
  me.x=500;me.y=1500;me.rotation=0;foe.x=500;foe.y=500;
  turnOf(me);
  await R.spaceRequest('maneuver',{actorId:me.actorId,input:{full:false,maneuver:'standard',turn:0}});
  const nova=R.shipState(me.actor).components.find(c=>c.weapon?.kind==='nova');
  // Экипаж 30 −20 = 10 (дистанция 7 < половины 40 → +10): бросок 5 — точно; 1к5 = 3 попадания; щиты 1 поглощают одно; урон 2×(2к5+4).
  rollQueue=[5, 3, 9,9];
  await R.spaceRequest('nova',{actorId:me.actorId,uid:nova.uid,targetTokenId:foe.id});
  const t=R.shipState(foe.actor);assert.equal(t.hull,t.base.maxHull-18,chat.at(-1).content);
  assert.equal(R.shipState(me.actor).components.find(c=>c.uid===nova.uid).stock,19);
  combat.round=2;
  await assert.rejects(()=>R.spaceRequest('nova',{actorId:me.actorId,uid:nova.uid,targetTokenId:foe.id}),/через ход|Сначала манёвр/);
  await R.spaceRequest('finish',{});
});
test('carrier: prepared bombers launch, fly, strike past turrets ignoring shields, then land; fighters shoot torpedoes',async()=>{
  rollQueue=[];
  const A=faction('Авианосцы','dictator',[],1),B=faction('Жертва','lunar',['torpMars'],1);
  const data=A.j.flags.koronus.data,d=data.shipyard.designs[0];
  for(const r of installedRows(d).filter(r=>r.componentId==='jovianBay'))setBayCraft(data,d.id,r.uid,'starhawk',{isGM:true});
  const {me,foe}=await battle(A,B);
  me.x=500;me.y=1500;me.rotation=0;foe.x=500;foe.y=700;
  turnOf(me);
  await R.spaceRequest('maneuver',{actorId:me.actorId,input:{full:false,maneuver:'standard',turn:0}});
  assert.equal(O.readyFor(R.shipState(me.actor),'bomber'),4);
  await R.spaceRequest('extended',{actorId:me.actorId,action:'launchSquadrons',param:{role:'bomber',count:2}});
  const g=O.groupsOf()[0];assert.equal(g.role,'bomber');assert.equal(g.turnsLeft,6);
  const gt=tokens.find(t=>t.id===g.tokenId);gt.x=500;gt.y=800;     // в 1 ПЕ от цели
  // Турели 30+10=40: 95 мимо; удар: 30 + 0 + 5 = 35, бросок 4 → 3 ст.: 4 попадания? нет — предел 3+1 = 4; урон 4×(1к10+4).
  rollQueue=[95, 4, 10,10,10,10];
  await R.spaceRequest('wing',{groupId:g.id,action:'attack',targetTokenId:foe.id});
  const t=R.shipState(foe.actor);assert.equal(t.hull,t.base.maxHull-(40-20),chat.at(-1).content);
  assert.equal(O.groupsOf().length,0,'отбомбились и вернулись');
  assert.equal(R.shipState(me.actor).components.filter(c=>c.weapon?.kind==='bay').reduce((n,c)=>n+(c.out||0),0),0);
  await R.spaceRequest('finish',{});
});

test('fighters on intercept shoot down torpedoes; patrol, ammo and wing are written back after the battle',async()=>{
  rollQueue=[];
  const A=faction('Щит','defiant',[],1),B=faction('Торпедоносцы','lunar',['torpMars'],1);
  const {me,foe}=await battle(A,B);
  foe.x=500;foe.y=100;foe.rotation=180;me.x=500;me.y=1800;me.rotation=0;
  turnOf(foe);await R.spaceRequest('maneuver',{actorId:foe.actorId,input:{full:false,maneuver:'standard',turn:0}});
  const tube=R.shipState(foe.actor).components.find(c=>c.weapon?.kind==='torpedo');
  await R.spaceRequest('torpedo',{actorId:foe.actorId,uid:tube.uid,count:6,warhead:'plasma'});
  const salvo=O.groupsOf().find(g=>g.kind==='torpedo');assert.equal(salvo.count,6);
  const st=tokens.find(t=>t.id===salvo.tokenId);assert.equal(st.y,1300);
  turnOf(me);await R.spaceRequest('maneuver',{actorId:me.actorId,input:{full:false,maneuver:'standard',turn:0}});
  await R.spaceRequest('extended',{actorId:me.actorId,action:'launchSquadrons',param:{role:'fighter',mission:'intercept',count:1}});
  const wing=O.groupsOf().find(g=>g.kind==='wing');const wt=tokens.find(t=>t.id===wing.tokenId);wt.y=1400;
  rollQueue=[5];
  await R.spaceRequest('wing',{groupId:wing.id,action:'attack',targetTokenId:salvo.tokenId});
  assert.equal(O.groupsOf().find(g=>g.id===salvo.id).count,3,chat.at(-1).content);
  await assert.rejects(()=>R.spaceRequest('wing',{groupId:wing.id,action:'attack',targetTokenId:salvo.tokenId}),/уже атаковало/);
  await R.spaceRequest('finish',{});
  const shipB=B.j.flags.koronus.data.shipyard.ships[0];assert.equal(shipB.loaded[tube.uid],0);assert.equal(shipB.ammo[tube.uid],42);
  const shipA=A.j.flags.koronus.data.shipyard.ships[0];assert.ok(Object.values(shipA.wing).every(w=>w.squadrons===1));
});
test('regression: shipyard edits keep armies and ship instances',()=>{
  const {j}=faction('Сохранность','sword',[],2);const data=j.flags.koronus.data;
  const before=data.shipyard.ships.length;assert.equal(before,2);
  const d=createDesign(data,{hullId:'cobra'});addComponent(data,d.id,'marsMacro');
  assert.equal(data.shipyard.ships.length,2);assert.equal(data.shipyard.fleets.length,1);
});
test('enemy profiles: eldar holofield −40 to lances, pulsar rerolls, ork rolled strength, aft armour, straight-line dash',async()=>{
  rollQueue=[];
  const A=faction('Флот','lunar',['titanforge'],1),B=faction('Корсары','npcAurora',[],1);
  const {me,foe}=await battle(A,B);
  const eld=R.shipState(foe.actor);assert.equal(eld.crewRating,40,'искусность из профиля');assert.ok(R.liveStats(eld).shields===0);
  me.x=500;me.y=1500;me.rotation=0;foe.x=500;foe.y=1100;
  turnOf(me);await R.spaceRequest('maneuver',{actorId:me.actorId,input:{full:false,maneuver:'standard',turn:0}});
  const lance=R.shipState(me.actor).components.find(c=>c.id==='titanforge');lance.slot='prow';await patch(me,s=>{s.components.find(c=>c.uid===lance.uid).slot='prow';});
  rollQueue=[1, 5];
  await R.spaceRequest('fire',{actorId:me.actorId,weapons:[lance.uid],targetTokenId:foe.id});
  assert.match(chat.at(-1).content,/голополе цели/);
  // Эльдарский ход: пульсар бьёт до трёх раз.
  turnOf(foe);combat.round=2;await R.spaceRequest('maneuver',{actorId:foe.actorId,input:{full:false,maneuver:'standard',turn:0}});
  foe.x=500;foe.y=1200;foe.rotation=180;
  const pul=R.shipState(foe.actor).components.find(c=>c.weapon?.pulsar);
  rollQueue=[5, 5,5, 6,6,6];
  await R.spaceRequest('fire',{actorId:foe.actorId,weapons:[pul.uid],targetTokenId:me.id});
  assert.match(chat.at(-1).content,/Пульсар: ещё 2/);
  await R.spaceRequest('finish',{});
  // Орки: бортовая броня и корма, рывок без поворота, сила 1к5+2.
  rollQueue=[];
  const C=faction('Имперцы','lunar',[],1),D=faction('Орки','npcOrkKroozer',[],1);
  const b2=await battle(C,D);
  const ork=R.shipState(b2.foe.actor);assert.equal(ork.base.aftArmour,16);assert.equal(ork.base.prowArmour,23);
  b2.foe.x=1500;b2.foe.y=1500;b2.foe.rotation=0;b2.me.x=1500;b2.me.y=600;
  turnOf(b2.foe);rollQueue=[4];await R.spaceRequest('maneuver',{actorId:b2.foe.actorId,input:{full:false,maneuver:'standard',turn:0}});
  assert.equal(b2.foe.y,1500-(2+4)*100,'полскорости 2 + 1к5 орочьего напора');
  await R.spaceRequest('finish',{});
});
