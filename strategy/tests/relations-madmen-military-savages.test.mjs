import {test} from 'node:test';
import assert from 'node:assert/strict';
// --- минимальная имитация Foundry (как в relations-imperial) ---
const hooks={};globalThis.Hooks={on:(k,f)=>(hooks[k]??=[]).push(f),once:(k,f)=>(hooks[k]??=[]).push(f),callAll:()=>{}};
let rid=0;globalThis.foundry={utils:{escapeHTML:s=>s,deepClone:x=>structuredClone(x),randomID:()=>`id${++rid}`}};
const chat=[];globalThis.ChatMessage={create:async d=>{chat.push(d);return d;}};
globalThis.ui={notifications:{warn(){},info(){},error(m){throw new Error(m);}}};
const setFlag=async function(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=structuredClone(v);return this;};
const getFlag=function(ns,k){return this.flags?.[ns]?.[k];};
const coll=arr=>Object.assign(arr,{get:id=>arr.find(x=>x.id===id),contents:arr});
const gm={id:'gm',isGM:true,active:true},p1={id:'p1',isGM:false,active:true},p2={id:'p2',isGM:false,active:true};
const journals=coll([]),scenes=coll([]);
const scene={id:'sc',name:'Вулканис',width:2400,height:1200,flags:{},getFlag,setFlag,background:{src:''}};scenes.push(scene);
globalThis.canvas={scene};
globalThis.game={user:gm,users:Object.assign([gm,p1,p2],{activeGM:gm,get:i=>[gm,p1,p2].find(u=>u.id===i),filter:f=>[gm,p1,p2].filter(f)}),journal:journals,scenes,socket:{on(){},emit(){}},actors:coll([])};
const dyn=(id,name,userIds,extra={})=>{const j={id,name,flags:{koronus:{kind:'dynasty',data:{name,userIds,resources:{supplyPoints:50},factionType:'rogue-trader',...extra}}},getFlag,setFlag};journals.push(j);return j;};
const A=dyn('ja','Дом Ауреус',['p1']),B=dyn('jb','Орки',['p2'],{factionType:'orks'});
const R=await import('../runtime.mjs');
let rollTotal=10;globalThis.Roll=class{constructor(f){this.f=f;}async evaluate(){this.total=rollTotal;return this;}};
const run=async(op,payload,user=gm)=>{game.user=user;try{return await R.runStrategyRequest(op,{sceneId:'sc',...payload},user);}finally{game.user=gm;}};
const RE=await import('../relation-effects.mjs');
const OM=await import('../omens.mjs');
const GA=await import('../garrison.mjs');
const {runTurn,army,bleed}=await import('../turn.mjs');
const {stepCost,blankMap,region,REGION_FEATURES}=await import('../map.mjs');
const {toIndex,neighbors}=await import('../hexgrid.mjs');
const BO=await import('../../battle/scripts/omens.mjs');
const {RELATION_EFFECTS,RELATION_HEROES,heroLimit}=await import('../../factions/scripts/relations.mjs');
const rel=(j,key,level)=>{j.flags.koronus.data.relations={...(j.flags.koronus.data.relations||{}),[key]:{level}};};
const seq=vals=>{let i=0;return ()=>vals[i++%vals.length];};
const inf=(hp=10,extra={})=>({id:`u${++rid}`,kind:'infantry',hp,maxHp:10,status:'active',name:'Пехота',...extra});

test('relation texts, heroes and units exist for Madmen, Military, Savages',()=>{
  for(const k of ['madmen','military','savages'])for(const l of ['-3','-2','-1','1','2','3'])assert.ok(RELATION_EFFECTS[k][l]?.text,`${k} ${l}`);
  assert.equal(heroLimit({relations:{madmen:{level:2}}},'prophet'),1);assert.equal(heroLimit({relations:{madmen:{level:1}}},'prophet'),0);
  assert.equal(heroLimit({relations:{savages:{level:3}}},'tribalChief'),1);
  assert.ok(RELATION_HEROES.prophet&&RELATION_HEROES.tribalChief);
});

test('omens: tables, chance roll, per-unit effects, initiative',()=>{
  for(const [lvl,t] of Object.entries(OM.OMEN_TABLES)){assert.equal(t.length,10,lvl);for(const id of t)assert.ok(OM.OMEN_EFFECTS[id],id);}
  assert.deepEqual([RE.omenChance({relations:{madmen:{level:-1}}}),RE.omenChance({relations:{madmen:{level:-3}}}),RE.omenChance({relations:{madmen:{level:2}}}),RE.omenChance({})],[30,50,40,0]);
  // d100 = 30 ≤ 30 → попадание; d10 = 5 → «Безумный настрой» на −1.
  let r=OM.rollOmen(-1,30,seq([0.295,0.45]));assert.ok(r.hit);assert.equal(r.roll,5);assert.equal(r.id,'madMood');
  r=OM.rollOmen(-1,30,seq([0.31]));assert.equal(r.hit,false,'31 > 30');
  assert.equal(OM.rollOnTable(-1,()=>0.95).id,'inspire5');assert.equal(OM.rollOnTable(-2,()=>0.45).id,'skipFirst');
  assert.equal(OM.rollOnTable(-3,()=>0.55).id,'leave');assert.equal(OM.rollOnTable(1,()=>0.65).id,'mp1');
  assert.equal(OM.rollOnTable(2,()=>0.05).id,'morale5m');assert.equal(OM.rollOnTable(3,()=>0.85).id,'holy','+3 бросает по таблице +2');
  // На каждый отряд.
  assert.equal(OM.unitOmen({id:'skipFirst'},()=>0.4).omen.skip,true);assert.equal(OM.unitOmen({id:'skipFirst'},()=>0.6).omen,null);
  assert.equal(OM.unitOmen({id:'leave'},()=>0.1).leave,true);assert.equal(OM.unitOmen({id:'leave'},()=>0.3).leave,false);
  assert.equal(OM.unitOmen({id:'hpLoss'}).hpLoss,1);assert.equal(OM.unitOmen({id:'shift'}).omen.shift,true);
  assert.deepEqual(OM.unitOmen({id:'madMood'}).omen,{label:'Безумный настрой',dmgDie:'1d3'});
  assert.equal(OM.omenInitiative([{omen:{id:'initP10'}},{omen:{id:'initP10'}},{omen:{id:'initP10'}}]),20,'не больше +20');
  assert.equal(OM.omenInitiative([{omen:{id:'initM10'}},{}]),-10);
});

test('tactical omens: morale shift, rout threshold, no rout, damage, walls, skill block',async()=>{
  const u={quality:35,maxHp:40,hp:40,moralePenalty:0};
  assert.equal(BO.moraleState({...u,omen:{moraleShift:0.1}}).current,37.5+3.75,'+10% от максимума');
  assert.equal(BO.moraleState({...u,omen:{moraleShift:-0.05}}).current,37.5-1.875);
  // Мораль при 4 HP: 28,5; порог 20% — 7,5.
  const weak={...u,hp:4,moralePenalty:21};assert.equal(BO.shouldRout(weak,4),true);assert.equal(BO.shouldRout({...weak,omen:{noRout:true}},4),false,'пророк / стойкость');
  assert.equal(BO.shouldRout({...weak,omen:{moraleShift:0.1}},4),false,'+10% морали удерживает');
  const mid={...u,hp:4,moralePenalty:18};assert.equal(BO.shouldRout(mid,4),false);assert.equal(BO.shouldRout({...mid,omen:{routFraction:0.3}},4),true,'паника: порог 30%');
  const roll=async f=>f==='1d3'?2:4;
  let d=await BO.omenDamage([{omen:{label:'Безумный настрой',dmgDie:'1d3'}}],{},roll);assert.equal(d.delta,-2);
  d=await BO.omenDamage([{omen:{label:'Вдохновение',firstStrike:1}},{omen:{label:'Вдохновение',firstStrike:1},firstAttackUsed:true}],{omen:{label:'Исступление',dmgTaken:1}},roll);
  assert.equal(d.delta,2);assert.deepEqual(d.firstUsed,[0],'вторая первая атака уже потрачена');
  assert.equal(BO.applyDelta(1,-3),0);
  // Стены: вниз; лёгкое +1 не растёт, среднее растёт на +60, тяжёлое уже на +40.
  const g=p=>({omen:{wallPct:p}}),z={fortWall:true};
  assert.deepEqual([1,2,3].map(v=>BO.wallCover(v,z,g(60))),[1,3,4]);
  assert.deepEqual([1,2,3].map(v=>BO.wallCover(v,z,g(40))),[1,2,4]);
  assert.deepEqual([1,2,3].map(v=>BO.wallCover(v,z,g(-50))),[0,1,1]);
  assert.deepEqual([1,2,3].map(v=>BO.wallCover(v,z,g(-25))),[0,1,2]);
  assert.equal(BO.wallCover(3,{},g(60)),3,'обычная зона не меняется');assert.equal(BO.wallCover(3,z,{}),3,'не гарнизон');
  assert.equal(BO.omenMove({omen:{mpRound1:-1}},1),-1);assert.equal(BO.omenMove({omen:{mpRound1:-1}},2),0);
  assert.equal(BO.blocksSkill({omen:{noSkill:true}}),true);
});

test('garrison: slots, Military percent, slot types, heal plan, owner change',()=>{
  assert.deepEqual(GA.garrisonSlots(1),{infantry:3});
  assert.deepEqual(GA.garrisonSlots(1,25),{infantry:4},'0,75 → вверх 1');
  assert.deepEqual(GA.garrisonSlots(1,-50),{infantry:1});
  assert.deepEqual(GA.garrisonSlots(5,60),{infantry:21,tank:8,artillery:4});
  assert.deepEqual(GA.garrisonSlots(4,-25),{infantry:7,lightVehicle:3});
  assert.equal(RE.militaryPercent({relations:{military:{level:-3}}}),-50);assert.equal(RE.militaryPercent({relations:{military:{level:2}}}),40);
  assert.equal(RE.fortReinforcements({relations:{military:{level:3}}},5),6);assert.equal(RE.fortReinforcements({relations:{military:{level:2}}},5),0);
  const r={id:'r1',owner:'ja',building:'fort',fortLevel:1,capital:0};
  GA.addToGarrison(r,'infantry',inf());GA.addToGarrison(r,'infantry',inf());GA.addToGarrison(r,'infantry',inf());
  assert.throws(()=>GA.addToGarrison(r,'infantry',inf()),/заняты/);
  assert.equal(GA.addToGarrison(r,'infantry',inf(),25).units.length,4,'+25% даёт 4-й слот');
  assert.throws(()=>GA.addToGarrison({...r,fortLevel:5},'artillery',inf()),/нельзя/);
  assert.equal(GA.activeGarrison(r,0).length,3,'лишний отряд сверх слотов не воюет');
  // Лечение за снабжение: 10% недостающего, 10% цены полного лечения.
  r.garrison.units[0].hp=5;r.garrison.units[1].hp=0;r.garrison.units[1].status='destroyed';
  const plan=GA.supplyHealPlan(r,()=>100);assert.deepEqual([plan.wounded,plan.missing,plan.fullCost,plan.cost,plan.rows[0].heal],[1,5,50,5,1]);
  GA.applyHealPlan(r,plan);assert.equal(r.garrison.units[0].hp,6);
  GA.healGarrison(r,0.05);assert.equal(r.garrison.units[0].hp,7);
  const r5={...r,fortLevel:4,garrison:{jid:'ja',units:[inf()]}};GA.onOwnerChange(r5);assert.equal(r5.fortLevel,1);assert.equal(r5.garrison,undefined);
  assert.equal(GA.garrisonOf({...r,owner:'jb'}).units.length,0,'гарнизон прежнего владельца не считается');
});

test('Savages helpers: terrain, survey turns, hunters, attrition; Military skill',()=>{
  const s=l=>({relations:{savages:{level:l}}});
  assert.deepEqual([RE.terrainDelta(s(-1)),RE.terrainDelta(s(2)),RE.terrainDelta(s(0))],[1,-1,0]);
  assert.deepEqual([RE.surveyTurns(s(-2)),RE.surveyTurns(s(0)),RE.surveyTurns(s(1))],[5,4,3]);
  assert.deepEqual([RE.savagesAgainst(s(-2),1),RE.savagesAgainst(s(-2),4),RE.savagesAgainst(s(-3),12),RE.savagesAgainst(s(-1),4)],[1,4,5,0]);
  assert.equal(RE.savageAttrition(s(-3),{owner:'',jid:'ja'}),0.10);assert.equal(RE.savageAttrition(s(-3),{owner:'ja',jid:'ja',surveyed:false}),0.05);
  assert.equal(RE.savageAttrition(s(-3),{owner:'ja',jid:'ja',surveyed:true}),0);assert.equal(RE.savageAttrition(s(-2),{owner:''}),0);
  assert.equal(RE.buildPlan(s(-3),'depot').turns,3);assert.equal(RE.buildPlan(s(-3),'depot',{quick:true}).turns,1);
  const m=l=>({relations:{military:{level:l}}});
  assert.deepEqual([RE.militarySkill(m(-3)).value,RE.militarySkill(m(2)).value,RE.militarySkill(m(3),{retraining:true}).value,RE.militarySkill(m(3)).value],[-5,5,10,5]);
  // Сложная местность: +1 / −1 (минимум 1); авиация не меняется.
  const map=blankMap({width:1200,height:600,cols:20}),g=map.grid,a=toIndex(g,2,2),b=toIndex(g,3,2);map.terrain=map.terrain.split('').map((c,i)=>i===b?'f':c).join('');
  assert.equal(stepCost(map,a,b,'foot',{mods:{terrainDelta:1}}).cost,3);assert.equal(stepCost(map,a,b,'foot',{mods:{terrainDelta:-1}}).cost,1);
  assert.equal(stepCost(map,a,b,'foot',{}).cost,2);assert.equal(stepCost(map,b,a,'foot',{mods:{terrainDelta:1}}).cost,1,'равнина не сложная');
  assert.equal(stepCost(map,a,b,'air',{mods:{terrainDelta:1}}).cost,1);
  assert.ok(REGION_FEATURES.wild&&REGION_FEATURES.guaranteedLoss);
  assert.deepEqual(region({features:['wild','bogus'],fortLevel:3,surveyed:['ja']}).features,['wild']);
  assert.equal(region({fortLevel:3,surveyed:['ja']}).fortLevel,3,'правка ведущим не теряет уровень укрепления');
});

test('turn: summed attrition, current-hp loss, wild warriors immune, regen on own land; garrison battle blocks capture',()=>{
  const a=army({id:'a1',hex:0,units:[inf(10),inf(10,{noAttrition:true})]});
  bleed(a,0.1,{current:true,attrition:true});assert.deepEqual(a.units.map(u=>u.hp),[9,10]);
  const map={turn:0,cycle:{length:10},regions:[],income:{},battles:[],grid:{cols:2,rows:2},terrain:'pppp',regionMap:'........'};
  const f=[{jid:'ja',armies:[army({id:'a2',hex:0,units:[inf(8)]})]}];
  const rep=runTurn(map,f,{attrition:()=>[{share:0.5,current:true,why:'тест'}],regenShare:(jid,x,{lost})=>lost?0:0.05});const unit=f[0].armies[0].units[0];
  assert.equal(rep.attrition.length,2,'вне снабжения + дикари');assert.equal(unit.hp,3,'8 −1 (10% максимума) −4 (50% текущих 7)');
  assert.equal(rep.regen.length,0,'с потерями — без восстановления');
  // Гарнизон: враг в столице — бой, захвата нет.
  const g={...blankMap({width:600,height:400,cols:8})};const cap=toIndex(g.grid,2,2);
  g.regions=[{id:'r1',name:'Крепость',owner:'ja',capital:cap,building:'fort',fortLevel:1,garrison:{jid:'ja',units:[inf()]}}];
  g.regionMap=g.regionMap.split('').map((c,i)=>Math.floor(i/2)===cap?'0':c).join('');
  const foe=army({id:'o1',hex:cap,units:[inf()]});
  const rep2=runTurn(g,[{jid:'jb',armies:[foe]}],{});
  assert.equal(rep2.battles.length,1);assert.equal(rep2.battles[0].garrison,'r1');assert.deepEqual(rep2.battles[0].sides.map(s=>s.jid).sort(),['ja','jb']);
  assert.equal(g.regions[0].owner,'ja','столица не взята, пока жив гарнизон');
});

test('runtime: hero region survey takes 4 turns, blocks other actions, reveals the resource',async()=>{
  await run('initMap',{cols:24,regions:6});
  let map=R.mapOf(scene);const r=map.regions[0];
  await run('region',{regionId:r.id,patch:{owner:'ja',building:'base',resource:'Прометий'}});
  game.actors.push({id:'act1',name:'Сенешаль',img:'',flags:{},getFlag,testUserPermission:()=>true,system:{},items:[]});
  await run('heroAdd',{jid:'ja',actorId:'act1',role:'diplomat'},p1);
  let h=R.forceOf('ja','sc').heroes[0];
  await run('heroAction',{jid:'ja',heroId:h.id,action:'surveyRegion'},p1);
  h=R.forceOf('ja','sc').heroes[0];assert.equal(h.survey.ready-map.turn,4);
  await assert.rejects(()=>run('heroAction',{jid:'ja',heroId:h.id,action:'logistics'},p1),/изучает регион/);
  for(let i=0;i<3;i++)await run('resolveTurn',{});
  assert.ok(R.forceOf('ja','sc').heroes[0].survey,'ещё не готово');
  await run('resolveTurn',{});
  map=R.mapOf(scene);assert.deepEqual(map.regions[0].surveyed,['ja']);assert.equal(R.forceOf('ja','sc').heroes[0].survey,undefined);
  assert.ok(chat.some(c=>/изучен.*Прометий/.test(c.content)));
  await assert.rejects(()=>run('heroAction',{jid:'ja',heroId:h.id,action:'surveyRegion'},p1),/уже изучен/);
});

test('runtime: garrison slots, supply heal once per turn, mutiny once per cycle',async()=>{
  let map=R.mapOf(scene);const r=map.regions[0];
  await run('region',{regionId:r.id,patch:{building:'fort',fortLevel:2}});
  const data=A.flags.koronus.data;data.barracks={designs:[{id:'d1',name:'Гвардейцы',templateId:'rt-guard'}],roster:[],reserve:[],availability:{},prices:{'rt-guard':10}};
  for(let i=0;i<5;i++)await run('garrisonAdd',{jid:'ja',regionId:r.id,slot:'infantry',designId:'d1'},p1);
  await assert.rejects(()=>run('garrisonAdd',{jid:'ja',regionId:r.id,slot:'infantry',designId:'d1'},p1),/заняты/);
  rel(A,'military',1);await run('garrisonAdd',{jid:'ja',regionId:r.id,slot:'infantry',designId:'d1'},p1);
  map=R.mapOf(scene);assert.equal(map.regions[0].garrison.units.length,7-1,'5 + 25% (ceil 1,25 = 2) → 7 слотов; занято 6');
  // Ранить и лечить.
  map.regions[0].garrison.units[0].hp=Math.floor(map.regions[0].garrison.units[0].maxHp/2);await scene.setFlag('koronus','strategy',map);
  const before=A.flags.koronus.data.resources.supplyPoints;
  await run('garrisonHeal',{jid:'ja',regionId:r.id},p1);
  assert.ok(A.flags.koronus.data.resources.supplyPoints<before);
  await assert.rejects(()=>run('garrisonHeal',{jid:'ja',regionId:r.id},p1),/раз за ход/);
  // Мятеж.
  await assert.rejects(()=>run('mutiny',{regionId:r.id,mode:'neutral'}),/−3/);
  rel(A,'military',-3);await run('mutiny',{regionId:r.id,mode:'neutral'});
  map=R.mapOf(scene);assert.equal(map.regions[0].owner,'');assert.equal(map.regions[0].fortLevel,1);assert.equal(map.regions[0].garrison,undefined);
  await run('region',{regionId:r.id,patch:{owner:'ja'}});
  await assert.rejects(()=>run('mutiny',{regionId:r.id,mode:'building'}),/уже был/);
  rel(A,'military',0);
});

test('runtime: omens roll at cycle start, banner +3 with one reroll, cleared after battle',async()=>{
  let map=R.mapOf(scene);const r=map.regions[0];
  await run('placeArmy',{jid:'ja',hex:r.capital,name:'Первая'});
  let f=R.forceOf('ja','sc');const a=f.armies[0];
  await run('editArmy',{jid:'ja',armyId:a.id,units:[inf()]});
  rel(A,'madmen',-2);
  await run('secret',{events:false});
  const rnd=Math.random;Math.random=()=>0.35;// d100 = 36 ≤ 40, d10 = 4 → «Безумный настрой»
  try{map=R.mapOf(scene);const left=10-(map.turn%10);for(let i=0;i<left;i++)await run('resolveTurn',{});}finally{Math.random=rnd;}
  map=R.mapOf(scene);let x=R.forceOf('ja','sc').armies[0];
  assert.equal(map.turn%10,0);assert.equal(x.omen?.id,'madMood');assert.equal(x.omen.until,map.turn+9);
  // Знамя на +3: только армии без знамения.
  rel(A,'madmen',3);
  await assert.rejects(()=>run('omenBanner',{jid:'ja',armyId:x.id},p1),/уже есть/);
  await run('omenClear',{jid:'ja',armyId:x.id});
  await run('omenBanner',{jid:'ja',armyId:x.id},p1);
  x=R.forceOf('ja','sc').armies[0];assert.ok(x.omen.reroll);
  await run('omenReroll',{jid:'ja',armyId:x.id},p1);
  x=R.forceOf('ja','sc').armies[0];assert.ok(!x.omen.reroll);
  await assert.rejects(()=>run('omenReroll',{jid:'ja',armyId:x.id},p1),/недоступен/);
  await run('omenClear',{jid:'ja',armyId:x.id});
  await assert.rejects(()=>run('omenBanner',{jid:'ja',armyId:x.id},p1),/в этом цикле/);
  // Intel: другая фракция видит лишь факт знамения.
  const {intelFor,applyBattleResult}=await import('../turn.mjs');
  const withOmen=army({...x,omen:{id:'holy',until:999}});
  const intel=intelFor({...map,turn:map.turn},'jb',[{jid:'ja',armies:[withOmen]},{jid:'jb',armies:[army({id:'b1',hex:x.hex,units:[inf()]})]}]);
  assert.equal(intel.armies[0].omen,true);assert.equal(intel.armies[0].text,undefined);
  const forces=[{jid:'ja',armies:[withOmen]}];applyBattleResult(map,forces,{sides:[{jid:'ja',armies:[withOmen.id]}]},{});
  assert.equal(forces[0].armies[0].omen,undefined,'знамение исчезает после битвы');
  rel(A,'madmen',0);
});

test('runtime: prophet blesses own army within 2 hexes and curses enemy; chief summons tribes and ambushes only in wild lands',async()=>{
  let map=R.mapOf(scene);const r=map.regions[0],hex=r.capital;
  rel(A,'madmen',2);rel(A,'savages',2);
  await run('region',{regionId:r.id,patch:{owner:'ja',building:'base'}});
  game.actors.push({id:'pro',name:'Пророк',img:'',flags:{koronus:{relationHero:{type:'prophet'}}},getFlag,testUserPermission:()=>true,system:{},items:[]});
  game.actors.push({id:'chief',name:'Вождь',img:'',flags:{koronus:{relationHero:{type:'tribalChief'}}},getFlag,testUserPermission:()=>true,system:{},items:[]});
  await run('heroAdd',{jid:'ja',actorId:'pro'},p1);await run('heroAdd',{jid:'ja',actorId:'chief'},p1);
  const heroes=R.forceOf('ja','sc').heroes,pro=heroes.find(h=>h.actorId==='pro'),chief=heroes.find(h=>h.actorId==='chief');
  assert.equal(pro.role,'prophet');assert.equal(chief.role,'tribalChief');
  const own=R.forceOf('ja','sc').armies[0];
  await run('placeArmy',{jid:'jb',hex:neighbors(map.grid,hex)[0],name:'Враг'});const foe=R.forceOf('jb','sc').armies[0];
  await run('editArmy',{jid:'jb',armyId:foe.id,units:[inf()]});
  rollTotal=10;
  await run('heroAction',{jid:'ja',heroId:pro.id,action:'blessMad',target:{armyId:own.id}},p1);
  assert.ok(R.forceOf('ja','sc').armies[0].omen?.source==='prophet','благословение');
  await run('resolveTurn',{});
  await run('heroAction',{jid:'ja',heroId:pro.id,action:'curseMad',target:{jid:'jb',armyId:foe.id}},p1);
  const cursed=R.forceOf('jb','sc').armies[0].omen;assert.equal(cursed.source,'curse');assert.equal(cursed.level,-1);
  // Вождь: призыв в свою армию; засада — только в Диких землях.
  const before=R.forceOf('ja','sc').armies[0].units.length;
  await run('heroAction',{jid:'ja',heroId:chief.id,action:'summonTribes',target:{armyId:own.id}},p1);
  const units=R.forceOf('ja','sc').armies[0].units;assert.equal(units.length,before+1);assert.ok(units.at(-1).noAttrition);
  await run('resolveTurn',{});
  // Засада: в Диких землях и только командир армии; армия невидима и стоит на месте.
  await assert.rejects(()=>run('heroAction',{jid:'ja',heroId:chief.id,action:'ambush',target:{armyId:own.id}},p1),/Диких землях|только командир/);
  await run('region',{regionId:r.id,patch:{features:['wild']}});
  await assert.rejects(()=>run('heroAction',{jid:'ja',heroId:chief.id,action:'ambush',target:{armyId:own.id}},p1),/только командир/);
  await run('heroAttach',{jid:'ja',heroId:chief.id,armyId:own.id},p1);await run('rename',{jid:'ja',armyId:own.id,commanderActorId:'chief'},p1);
  await run('heroAction',{jid:'ja',heroId:chief.id,action:'ambush',target:{armyId:own.id}},p1);
  assert.ok(R.forceOf('ja','sc').armies[0].ambush,'армия в засаде');
  await assert.rejects(()=>run('order',{jid:'ja',armyId:own.id,path:[neighbors(map.grid,hex)[1]]},p1),/засаде/);
  await run('refreshIntel',{});assert.ok(!R.forceOf('jb','sc').intel.armies.some(x=>x.id===own.id),'враг не видит засаду');
  await run('ambushOff',{jid:'ja',armyId:own.id},p1);assert.ok(!R.forceOf('ja','sc').armies[0].ambush);
  rel(A,'madmen',0);rel(A,'savages',0);
});
