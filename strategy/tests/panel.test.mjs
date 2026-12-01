import {test} from 'node:test';
import assert from 'node:assert/strict';
// Дымовой тест панели: все вкладки рисуются без ошибок у ведущего и у игрока.
const hooks={};globalThis.Hooks={on:(k,f)=>(hooks[k]??=[]).push(f),once:(k,f)=>(hooks[k]??=[]).push(f),callAll:()=>{}};
class App{render(){return this;}minimize(){}}
globalThis.foundry={utils:{escapeHTML:s=>String(s).replace(/</g,'&lt;'),deepClone:x=>structuredClone(x),mergeObject:(a,b)=>({...a,...b})},applications:{api:{ApplicationV2:App,DialogV2:{}}}};
globalThis.document={createElement:()=>({innerHTML:'',className:''})};
globalThis.ChatMessage={create:async d=>d};globalThis.Roll=class{async evaluate(){this.total=50;return this;}};
globalThis.ui={notifications:{warn(){},info(){},error(m){throw new Error(m);}}};
const setFlag=async function(ns,k,v){this.flags[ns]??={};this.flags[ns][k]=structuredClone(v);return this;};
const getFlag=function(ns,k){return this.flags?.[ns]?.[k];};
const coll=arr=>Object.assign(arr,{get:id=>arr.find(x=>x.id===id),contents:arr});
const gm={id:'gm',isGM:true,active:true},p1={id:'p1',isGM:false,active:true};
const journals=coll([]),scenes=coll([]);
const scene={id:'sc',name:'Карта',width:2400,height:1200,flags:{},getFlag,setFlag,background:{src:''}};scenes.push(scene);
globalThis.canvas={scene};
const actors=[{id:'act1',name:'Герой',img:'h.webp',type:'acolyte',isOwner:true,testUserPermission:()=>true,system:{},getFlag(){}}];
globalThis.game={user:gm,users:Object.assign([gm,p1],{activeGM:gm,get:i=>[gm,p1].find(u=>u.id===i),filter:f=>[gm,p1].filter(f)}),journal:journals,scenes,socket:{on(){},emit(){}},
  actors:Object.assign(actors,{get:i=>actors.find(a=>a.id===i)})};
const j={id:'ja',name:'Дом',flags:{koronus:{kind:'dynasty',data:{name:'Дом',userIds:['p1'],resources:{supplyPoints:5},factionType:'rogue-trader'}}},getFlag,setFlag};journals.push(j);
const R=await import('../runtime.mjs');
const run=(op,p,u=gm)=>{game.user=u;return R.runStrategyRequest(op,{sceneId:'sc',...p},u).finally(()=>game.user=gm);};
const {openStrategyPanel}=await import('../panel.mjs');

test('panel renders every tab for GM and player',async()=>{
  await run('initMap',{cols:20,regions:4});
  const map=R.mapOf(scene);await run('region',{regionId:map.regions[0].id,patch:{owner:'ja',building:'base'}});
  await run('placeArmy',{jid:'ja',hex:map.regions[0].capital,name:'Первая'});
  await run('heroAdd',{jid:'ja',actorId:'act1',role:'psyker'},p1);
  await run('poi',{add:{hex:map.regions[1].capital,type:'ruins',name:'Руины'}});
  await run('secret',{tomb:map.regions[2].capital});
  await run('secret',{tomb:map.regions[2].capital});await run('finale',{opened:true});
  const sc=R.mapOf(scene);sc.orbit={sectors:{[map.regions[0].id]:'ja'},fleets:{f1:{jid:'ja',name:'Флот',ships:3,region:map.regions[0].id,order:'',stance:'defend',scanTurn:-99,engaged:''}},battles:[{id:'b1',region:map.regions[1].id,status:'pending',sides:[{jid:'ja',fleets:['f1']}]}],links:{},scanCooldown:4,scanDuration:2,chain:true};
  await scene.setFlag('koronus','strategy',sc);
  const p=await openStrategyPanel();p.ui.fleetSel='f1';
  for(const user of [gm,p1]){game.user=user;
    for(const tab of ['armies','heroes','orbit','search','region','gm']){
      p.ui.tab=tab;p.ui.jid=user.isGM?'ja':null;
      const f=R.forceOf('ja','sc');p.ui.sel={jid:'ja',id:f.armies[0].id};p.ui.heroSel={jid:'ja',id:f.heroes[0].id};p.ui.pickedHex=0;
      const el=await p._renderHTML();assert.ok(el.innerHTML.length>200,`${user.id}/${tab}`);
      if(tab==='armies')assert.match(el.innerHTML,/Перебросить/);
      if(tab==='heroes')assert.match(el.innerHTML,/Действия/);
      if(tab==='gm'&&user.isGM)assert.match(el.innerHTML,/склеп в/);
      if(tab==='orbit')assert.match(el.innerHTML,/Скан с орбиты/);
      assert.match(el.innerHTML,/Склеп вскрыт/);
    }
    p.ui.jid='';const el=await p._renderHTML();assert.doesNotMatch(el.innerHTML,/undefined/);
  }
  game.user=gm;p.draw();
});
