import {test} from 'node:test';
import assert from 'node:assert/strict';
// --- минимальная имитация Foundry ---
const hooks={};globalThis.Hooks={on:(k,f)=>(hooks[k]??=[]).push(f),once:(k,f)=>(hooks[k]??=[]).push(f),callAll:()=>{}};
globalThis.foundry={utils:{escapeHTML:s=>s,deepClone:x=>structuredClone(x),randomID:()=>Math.random().toString(36).slice(2,12)}};
let rolls=[];globalThis.Roll=class{constructor(f){this.formula=f;}async evaluate(){this.total=rolls.length?rolls.shift():50;return this;}};
const chat=[];globalThis.ChatMessage={create:async d=>{chat.push(d);return d;}};
globalThis.ui={notifications:{warn(){},info(){},error(m){throw new Error(m);}}};
const setFlag=async function(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=structuredClone(v);return this;};
const getFlag=function(ns,k){return this.flags?.[ns]?.[k];};
const coll=arr=>Object.assign(arr,{get:id=>arr.find(x=>x.id===id),contents:arr});
const gm={id:'gm',isGM:true,active:true},p1={id:'p1',isGM:false,active:true},p2={id:'p2',isGM:false,active:true};
const journals=coll([]),scenes=coll([]);
const scene={id:'sc',name:'Вулканис',width:2400,height:1200,flags:{},getFlag,setFlag,background:{src:''}};scenes.push(scene);
globalThis.canvas={scene};
const actor=(id,flags={})=>({id,name:id,img:'',flags:{koronus:flags},getFlag,setFlag,testUserPermission:()=>true,system:{}});
const actors=coll([actor('psy'),actor('spy'),actor('arb',{relationHero:{type:'arbitrator'}}),actor('foe'),actor('dig'),actor('shot'),actor('sab')]);
globalThis.game={user:gm,users:Object.assign([gm,p1,p2],{activeGM:gm,get:i=>[gm,p1,p2].find(u=>u.id===i),filter:f=>[gm,p1,p2].filter(f)}),journal:journals,scenes,actors,socket:{on(){},emit(){}}};
let jn=0;globalThis.JournalEntry={create:async d=>{const j={id:'jx'+(++jn),name:d.name,flags:structuredClone(d.flags),getFlag,setFlag};journals.push(j);return j;}};
const dyn=(id,name,userIds,extra={})=>{const j={id,name,flags:{koronus:{kind:'dynasty',data:{name,userIds,resources:{supplyPoints:10},factionType:'rogue-trader',...extra}}},getFlag,setFlag};journals.push(j);return j;};
const A=dyn('ja','Дом Ауреус',['p1']),B=dyn('jb','Дом Вейл',['p2']);
const R=await import('../runtime.mjs');
const {neighbors,distance}=await import('../hexgrid.mjs');
const run=async(op,payload,user=gm)=>{game.user=user;try{return await R.runStrategyRequest(op,{sceneId:'sc',...payload},user);}finally{game.user=gm;}};
const inf=(n='Отряд')=>({id:Math.random().toString(36).slice(2),name:n,kind:'infantry',hp:10,maxHp:10,quality:35,status:'active'});
const map=()=>R.mapOf(scene),force=j=>R.forceOf(j,'sc');
const setMap=async patch=>{const m=structuredClone(map());Object.assign(m,patch(m)||{});await scene.setFlag('koronus','strategy',m);};

test('пеленг в 3 этапа: регионы отсекаются до одного, склеп всегда внутри; допрос даёт +1 ступень',async()=>{
  await run('initMap',{cols:30,regions:18,objectives:false});let m=map();
  await run('region',{regionId:m.regions[0].id,patch:{owner:'ja',building:'base'}});
  m=map();const tombRegion=m.regions[9];await run('secret',{tomb:tombRegion.capital,events:false});
  await setMap(x=>({signalDos:1}));
  await run('heroAdd',{jid:'ja',actorId:'psy',role:'psyker'});const h=force('ja').heroes[0];
  const sizes=[];
  for(let i=0;i<3;i++){rolls=[1];await run('heroAction',{jid:'ja',heroId:h.id,action:'signal',testTarget:5});
    const st=force('ja').ops.signal;sizes.push(st.pool.length);assert.ok(st.pool.includes(tombRegion.id),'склеп в пуле');for(let k=0;k<10;k++)await run('resolveTurn',{});} // пеленг — раз в 10 ходов
  assert.deepEqual(sizes,[10,4,1],'17 кандидатов → 10 → 4 → 1');
  assert.ok(force('ja').signal.some(s=>s.kind==='regions'),'замер записан');
});

test('порядок и скверна: цикл, вера, город с укреплением 3+, Хаос; мятеж при −100%',async()=>{
  await run('initMap',{cols:24,regions:6});let m=map();const r=m.regions[1];
  const C=dyn('jc','Культ',[],{factionType:'chaos',chaosMechanics:{taintLevel:0}});
  await run('region',{regionId:r.id,patch:{owner:'ja',building:'temple'}});
  await setMap(x=>{const q=x.regions.find(y=>y.id===r.id);q.taint=30;q.order=0;q.fortLevel=3;});
  A.flags.koronus.data.church={faith:30};
  await run('resolveTurn',{});assert.equal(C.flags.koronus.data.chaosMechanics.taintLevel,30,'Хаос +1 за каждый 1% скверны');
  for(let i=0;i<9;i++)await run('resolveTurn',{});
  let q=map().regions.find(y=>y.id===r.id);
  assert.equal(q.order,-3+9,'−3 от скверны 30%, +9 от 30 веры');assert.equal(q.taint,29,'город с укреплением 3 очищается на 1%');
  assert.equal(C.flags.koronus.data.chaosMechanics.taintLevel,29,'Хаос теряет скверну вместе с регионами');
  // Мятеж.
  await setMap(x=>{const y=x.regions.find(z=>z.id===r.id);y.order=-100;y.taint=0;y.garrison={units:[{...inf('Гвардия'),slot:'infantry'},{...inf('Гвардия 2'),slot:'infantry'}]};});
  A.flags.koronus.data.church={faith:0};
  for(let i=0;i<10;i++)await run('resolveTurn',{});
  q=map().regions.find(y=>y.id===r.id);assert.ok(q.rebellion,'мятеж начался');
  const rebels=journals.find(j=>j.flags.koronus.data?.rebels);assert.ok(rebels,'фракция мятежников');
  assert.equal(R.forceOf(rebels.id,'sc').armies[0].units.length,4);
});

test('шпионская сеть: видит состав цели; раскрыт — бежит; «Арест» — состязание и находит шпиона',async()=>{
  await run('initMap',{cols:24,regions:6});let m=map();const home=m.regions[0],foeR=m.regions[3];
  await run('region',{regionId:home.id,patch:{owner:'ja',building:'base'}});await run('region',{regionId:foeR.id,patch:{owner:'jb',building:'base'}});
  m=map();
  await run('heroAdd',{jid:'jb',actorId:'spy',role:'schemer',hex:foeR.capital});const spy=force('jb').heroes[0];
  const near=neighbors(m.grid,foeR.capital)[0];await run('placeArmy',{jid:'ja',hex:near,name:'Цель'});const tgt=force('ja').armies[0];
  await run('editArmy',{jid:'ja',armyId:tgt.id,units:[inf(),inf()]});
  rolls=[5];await run('heroAction',{jid:'jb',heroId:spy.id,action:'spyNet',target:{hex:near},testTarget:60});
  assert.equal(force('jb').heroes[0].spy.armyId,tgt.id);await run('refreshIntel',{});
  const seen=force('jb').intel.armies.find(x=>x.id===tgt.id);assert.ok(seen?.spied&&seen.units.length===2,'шпион видит состав');
  assert.ok(!force('ja').intel?.heroes?.some(x=>x.id===spy.id),'шпиона не видно');
  // Ход: шпион проваливает тест (99), бегство удачно (99 > навыка 35).
  rolls=[99,99];await run('resolveTurn',{});
  const after=force('jb').heroes[0];assert.ok(!after.spy,'раскрыт');assert.ok(!after.woundedUntil||after.woundedUntil<=map().turn,'бежал невредимым');
  // Арест: арбитр (Арбитрес +2) против видимого героя рядом; арестующий выигрывает все этапы.
  A.flags.koronus.data.relations={arbites:{level:2}};
  await run('heroAdd',{jid:'ja',actorId:'arb',hex:after.hex});const arb=force('ja').heroes.find(x=>x.actorId==='arb');
  await setMap(x=>{});await run('refreshIntel',{});
  rolls=[1,99,1,99,1,99];await run('heroAction',{jid:'ja',heroId:arb.id,action:'arrest',target:{jid:'jb',heroId:after.id}});
  const caught=force('jb').heroes[0];assert.ok(caught.arrestedUntil>map().turn,'арестован');assert.ok(caught.arrestedUntil-map().turn<=5);
  A.flags.koronus.data.relations={};
});

test('раскопки, меткий выстрел, разведка раскрывает засаду, диверсии дорожают',async()=>{
  await run('initMap',{cols:24,regions:6});let m=map();const home=m.regions[0];
  await run('region',{regionId:home.id,patch:{owner:'ja',building:'base'}});m=map();
  await run('secret',{tomb:home.capital,events:false});
  await run('heroAdd',{jid:'ja',actorId:'dig',role:'explorer'});const d=force('ja').heroes.find(x=>x.actorId==='dig');
  // 0.113.0: раскопок больше нет — склеп взламывает армия, знающая гекс (3-й этап пеленга).
  await assert.rejects(()=>run('heroAction',{jid:'ja',heroId:d.id,action:'excavate'}));
  await run('placeArmy',{jid:'ja',hex:home.capital,name:'Взломщики'});const ba=force('ja').armies.find(x=>x.name==='Взломщики');
  await run('editArmy',{jid:'ja',armyId:ba.id,units:[inf(),inf()]});
  {const jr=game.journal.get('ja'),fl=structuredClone(jr.getFlag('koronus','strategy'));fl.sc.ops={...(fl.sc.ops||{}),signal:{stage:3,dos:0,pool:[home.id]}};await jr.setFlag('koronus','strategy',fl);}
  for(let i=0;i<9;i++)await run('resolveTurn',{});
  assert.ok(map().finale?.inside?.jid==='ja','герои вошли в склеп после 8 ходов взлома: '+JSON.stringify(map().finale));
  await run('resolveTurn',{});await run('resolveTurn',{});
  assert.equal(map().finale?.artifact?.carrier?.jid,'ja','держали точку 2 хода — артефакт у армии');
  // Меткий выстрел: 2 ступени — лёгкое ранение; 4+ — тяжёлое.
  await run('heroAdd',{jid:'ja',actorId:'shot',role:'marksman'});const s=force('ja').heroes.find(x=>x.actorId==='shot');
  await run('heroAdd',{jid:'jb',actorId:'foe',role:'commander',hex:neighbors(m.grid,home.capital)[0]});const foe=force('jb').heroes.find(x=>x.actorId==='foe');
  await run('refreshIntel',{});
  rolls=[30];await run('heroAction',{jid:'ja',heroId:s.id,action:'marksman',target:{jid:'jb',heroId:foe.id},testTarget:60});
  let f2=force('jb').heroes.find(x=>x.id===foe.id);assert.ok(f2.lightUntil>map().turn&&!(f2.woundedUntil>map().turn),'лёгкое ранение');
  await run('resolveTurn',{});rolls=[1];await run('heroAction',{jid:'ja',heroId:s.id,action:'marksman',target:{jid:'jb',heroId:foe.id},testTarget:99});
  f2=force('jb').heroes.find(x=>x.id===foe.id);assert.ok(f2.woundedUntil>map().turn,'тяжело ранен');
  // Засада врага рядом и «Разведка».
  const eh=neighbors(m.grid,home.capital)[1];await run('placeArmy',{jid:'jb',hex:eh,name:'Засадники'});const amb=force('jb').armies.find(a=>a.name==='Засадники');
  await run('editArmy',{jid:'jb',armyId:amb.id,units:[inf()]});
  {const all=structuredClone(B.flags.koronus.strategy);all.sc.armies.find(a=>a.id===amb.id).ambush=true;B.flags.koronus.strategy=all;}
  await run('refreshIntel',{});assert.ok(!force('ja').intel.armies.some(x=>x.id===amb.id),'засада невидима');
  await run('resolveTurn',{});rolls=[1];await run('heroAction',{jid:'ja',heroId:s.id,action:'scout',testTarget:90});
  await run('refreshIntel',{});assert.ok(force('ja').intel.armies.some(x=>x.id===amb.id&&x.ambush),'разведка раскрыла засаду '+JSON.stringify({sh:force('ja').heroes.find(x=>x.id===s.id).hex,cap:home.capital,parts:R.participants(map(),'sc'),rev:force('ja').revealed,amb:force('jb').armies.find(a=>a.id===amb.id),turn:map().turn,last:chat.at(-1)?.content?.slice(0,300)}));
  // Диверсии: вторая в цикле −15.
  await run('heroAdd',{jid:'ja',actorId:'sab',role:'scout'});const sab=force('ja').heroes.find(x=>x.actorId==='sab');
  await run('resolveTurn',{});
  await setMap(()=>{});const amb2=force('jb').armies.find(a=>a.id===amb.id);
  {const all=structuredClone(A.flags.koronus.strategy);all.sc.heroes.find(x=>x.id===sab.id).hex=eh;A.flags.koronus.strategy=all;}
  rolls=[1];await run('heroAction',{jid:'ja',heroId:sab.id,action:'sabotage',target:{jid:'jb',armyId:amb2.id},testTarget:50});
  await run('resolveTurn',{});rolls=[1];await run('heroAction',{jid:'ja',heroId:sab.id,action:'sabotage',target:{jid:'jb',armyId:amb2.id},testTarget:50});
  assert.ok(chat.some(c=>/диверсий в цикле 1: −15/.test(c.content)),'вторая диверсия −15');
});

test('эвакуация раненых: элитный командир с пассивом уводит половину уничтоженных в резерв',async()=>{
  await run('initMap',{cols:24,regions:6});
  actors.push(actor('elite',{eliteCommander:true,canCommand:true}));
  await run('placeArmy',{jid:'ja',hex:map().regions[0].capital,name:'Гвардия'});const a=force('ja').armies[0];
  const dead=[1,2,3,4].map(i=>({...inf('Павшие '+i),hp:0,status:'destroyed',templateId:'rt-guard'}));
  await run('editArmy',{jid:'ja',armyId:a.id,units:[inf(),...dead]});
  await run('heroAdd',{jid:'ja',actorId:'elite',role:'custom',customActions:['inspire'],customPassive:'evacuate',hex:a.hex});
  const h=force('ja').heroes.find(x=>x.actorId==='elite');await run('heroAttach',{jid:'ja',heroId:h.id,armyId:a.id});await run('rename',{jid:'ja',armyId:a.id,commanderActorId:'elite'});
  const forces=[{jid:'ja',armies:force('ja').armies}];forces[0].armies[0].units.push(...dead);const b={sides:[{jid:'ja',armies:[a.id]},{jid:'jb',armies:[]}]};
  const lines=await R.battleAftermath(scene,map(),b,forces,'jb');
  assert.match(lines.join(' '),/эвакуация раненых — 2 отр/);
  assert.equal(A.flags.koronus.data.barracks.reserve.filter(u=>u.resting).length,2);
});
