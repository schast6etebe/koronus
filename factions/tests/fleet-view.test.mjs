import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDesign,addToRoster,setCount} from '../scripts/ships.mjs';
import {syncInstances,createFleet,transferShips,pickShips,processGlobalTurn,shipMax} from '../scripts/fleets.mjs';
import {fleetCards,fleetTransferView,fleetReserveView} from '../scripts/fleet-view.mjs';
import * as G from '../scripts/ground.mjs';
import {templatesForFaction} from '../../battle/scripts/roster.mjs';

function world(){
  const data={resources:{supplyPoints:1000},route:[{id:'start',name:'Порт-Странствие',status:'start'},{id:'n1',name:'Дамар',status:'current'}]};
  const cr=createDesign(data,{hullId:'lunar',name:'Гнев'}),rd=createDesign(data,{hullId:'havoc',name:'Клык'});
  setCount(data,addToRoster(data,cr.id).id,2,{isGM:true});setCount(data,addToRoster(data,rd.id).id,3,{isGM:true});syncInstances(data);
  const home=createFleet(data,{name:'Домашний',location:'start'}),far=createFleet(data,{name:'Дальний',location:'n1'});
  transferShips(data,pickShips(data,{designId:cr.id,count:2}),home.id);transferShips(data,pickShips(data,{designId:rd.id,count:2}),home.id);
  return {data,cr,rd,home,far};
}

test('карточка флота: система из «Пути», проценты, классы корпусов, командир', ()=>{
  const {data,home}=world();
  data.shipyard.ships.find(s=>s.fleetId===home.id).hull=1;
  const [c]=fleetCards(data,{actorInfo:()=>null});
  assert.equal(c.locationName,'Порт-Странствие');assert.equal(c.station,true);
  assert.ok(c.hullPct<100&&c.hullPct>0);assert.equal(c.crewPct,100);
  assert.deepEqual(c.classes.map(x=>x.count).reduce((a,b)=>a+b,0),4);
  assert.equal(c.commander.hero,false);assert.ok(c.commander.name);
  home.commanderActorId='act';
  assert.equal(fleetCards(data,{actorInfo:()=>({name:'Капитан',img:'',canCommand:true})})[0].commander.name,'Капитан');
});

test('переброска: в своей системе сразу, в другую — через резерв за один ход', ()=>{
  const {data,home,far}=world();
  const ids=data.shipyard.ships.filter(s=>s.fleetId===home.id).slice(0,2).map(s=>s.id);
  const out=transferShips(data,ids,far.id,{turns:1});assert.deepEqual(out,{instant:0,warp:2});
  const r=fleetReserveView(data);assert.equal(r.reserve.filter(s=>s.transit).length,2);
  processGlobalTurn(data);assert.equal(data.shipyard.ships.filter(s=>s.fleetId===far.id).length,2);
  const v=fleetTransferView(data);assert.equal(v.length,2);assert.ok(v.find(g=>g.location==='start').warpTargets.some(t=>t.id===far.id));
});

test('резерв флота: из флота — отдых до хода; лечение 1% бесплатно', ()=>{
  const {data,home}=world();const s=data.shipyard.ships.find(x=>x.fleetId===home.id);
  transferShips(data,[s.id],null);assert.equal(s.resting,true);
  assert.throws(()=>transferShips(data,[s.id],home.id),/отдыхает/);
  s.hull=10;s.crew=50;const before=data.resources.supplyPoints;
  processGlobalTurn(data);
  assert.ok(!s.resting);assert.equal(s.hull,10+Math.max(1,Math.ceil(shipMax(data,s)*0.01)));assert.equal(s.crew,51);assert.equal(data.resources.supplyPoints,before);
  transferShips(data,[s.id],home.id);assert.equal(s.fleetId,home.id);
  const fresh=data.shipyard.ships.find(x=>!x.fleetId&&!x.resting);assert.ok(fleetReserveView(data).reserve.find(r=>r.id===fresh.id).ready);
});

test('резерв армии: отряды из армии отдыхают, +5% за ход, свежие высаживаются сразу', ()=>{
  const data={name:'Дом',barracks:{}};const t=templatesForFaction('rt1').find(x=>!x.relation);
  const d=G.createDesign(data,{templateId:t.id,isGM:true});const e=G.addToRoster(data,d.id);
  G.addUnits(data,e.id,1,{isGM:true});assert.equal(G.takeFromReserve(data,d.id,1).length,1,'свежий — сразу');
  const u={...G.unitFromDesign(data,d),hp:1,moralePenalty:10};G.returnToReserve(data,[u],{rest:true});
  assert.throws(()=>G.takeFromReserve(data,d.id,1),/отдыхают/);
  G.reserveTurn(data);const r=G.barracksOf(data).reserve[0];
  assert.ok(!r.resting);assert.equal(r.hp,1+Math.max(1,Math.ceil(r.maxHp*0.05)));assert.ok(r.moralePenalty<10);
  assert.equal(G.takeFromReserve(data,d.id,1).length,1);
});

test('отряды по отношениям появляются в шаблонах (ростере)', ()=>{
  const data={barracks:{},relations:{tau:{level:3}}};const rel=templatesForFaction('rt1').find(x=>x.relation&&x.relation.faction==='tau');
  G.grantUnits(data,rel.id,2);const b=G.barracksOf(data);
  assert.equal(b.reserve.length,2);assert.ok(b.roster.some(r=>b.designs.find(x=>x.id===r.designId)?.templateId===rel.id));
});
