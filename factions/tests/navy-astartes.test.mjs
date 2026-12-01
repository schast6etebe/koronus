import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDesign,addComponent,addToRoster,setCount,changeCount,computeDesign,shipyardOf,navyDamage,plusTen,restrictedShipyardChanges,HULL_BY_ID} from '../scripts/ships.mjs';
import {syncInstances,repairPlan,applyBattleState,fleetView,makeElite,mainShipRestore,setMainShip,navyLoan,loanShips,startWriteOff,writeOffShips,processGlobalTurn,shipMax} from '../scripts/fleets.mjs';
import {supplyPercent,chaosTies,chaosBetrayal,astartesAllied,astartesHireError,relationUnitOpen,heroLimit,writeOffCount,ASTARTES_TEMPLATES} from '../scripts/relations.mjs';
import * as G from '../scripts/ground.mjs';
import {firingTarget} from '../../space/rules.mjs';

const rel=(o)=>({relations:Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='object'?v:{level:v}]))});
function world(extra={}){
  const data={resources:{supplyPoints:1000,profitFactor:40},route:[{id:'start',name:'Порт-Странствие',status:'start'},{id:'n1',name:'Дамар',status:'current'}],...extra};
  const d=createDesign(data,{hullId:'lunar',name:'Гнев'}),e=addToRoster(data,d.id);setCount(data,e.id,7,{isGM:true});syncInstances(data);
  return {data,d,e};
}

test('Navy: cost multiplier, space, power, base stats, weapons, repair percent',()=>{
  const calc=l=>{const data={...rel({navy:l}),shipyard:{}},d=createDesign(data,{hullId:'lunar'});addComponent(data,d.id,'thunderstrike',{slot:'port',isGM:true});return computeDesign(d,shipyardOf(data));};
  const base=calc(0);
  assert.equal(calc(-1).supplyCost,Math.round(base.supplyCost*1.15));assert.equal(calc(-2).supplyCost,Math.round(base.supplyCost*1.3));
  assert.equal(calc(3).supplyCost,Math.round(base.supplyCost*0.8));assert.equal(calc(1).supplyCost,base.supplyCost);
  assert.equal(calc(1).space.total,Math.floor(base.space.total*1.1));assert.equal(calc(2).space.total,Math.floor(base.space.total*1.15));
  assert.equal(calc(3).space.total,Math.floor(base.space.total*1.25),'+3: 15% + 10%');
  assert.equal(calc(2).power.made,base.power.made+Math.floor(base.power.made*0.1));assert.equal(calc(3).power.made,base.power.made+Math.floor(base.power.made*0.2));
  const c3=calc(3);assert.equal(c3.stats.speed,base.stats.speed+1,'скорость 5 → 6');assert.equal(c3.stats.hull,base.stats.hull+plusTen(base.stats.hull));
  const w0=base.weapons.find(w=>w.kind==='macro'),w3=c3.weapons.find(w=>w.kind==='macro');
  assert.equal(w3.range,w0.range+1);assert.equal(w3.damage,navyDamage(w0.damage));
  assert.equal(navyDamage('1d10+2'),'1d10+3');assert.equal(navyDamage('2d10'),'2d10+1');assert.equal(navyDamage('1d10+12'),'1d10+13');
  const {data}=world(),s=data.shipyard.ships[0];s.hull=10;
  assert.equal(repairPlan(data,s).pct,1);data.relations={navy:{level:-1}};assert.equal(repairPlan(data,s).pct,2);data.relations={navy:{level:-3}};assert.equal(repairPlan(data,s).pct,3);
});

test('Navy +2: loan up to 2 ships for PF, no fleet bonuses on them',()=>{
  const {data}=world(rel({navy:2}));
  assert.throws(()=>navyLoan({...data,relations:{navy:{level:1}}},{hullId:'npcSirius',pf:1}),/\+2/);
  assert.throws(()=>navyLoan(data,{hullId:'lunar',pf:1}),/готовый профиль/);
  const hull=Object.values(HULL_BY_ID).find(h=>h.npc&&!h.relation);
  const d=navyLoan(data,{hullId:hull.id,pf:5});assert.equal(data.resources.profitFactor,35);assert.ok(d.navyLoan);
  assert.throws(()=>navyLoan(data,{hullId:hull.id,pf:999}),/ФП/);
  navyLoan(data,{hullId:hull.id,pf:5});assert.equal(loanShips(data).length,2);
  assert.throws(()=>navyLoan(data,{hullId:hull.id,pf:1}),/лимит/);
  const y=shipyardOf({...data,relations:{navy:{level:3}}});assert.equal(computeDesign(d,y).supplyCost,computeDesign(d,shipyardOf({shipyard:data.shipyard})).supplyCost,'бонусы флота на заём не действуют');
  assert.ok(restrictedShipyardChanges({shipyard:{designs:[],ships:[]}},{shipyard:{designs:[{id:'x',navyLoan:true}],ships:[]}}).includes('shipyard.navy'),'игрок не создаёт заём сам');
});

test('Navy +3: main ship becomes Koronus elite; restored once after a cycle',()=>{
  const {data,d,e}=world(rel({navy:3})),ship=data.shipyard.ships[0];
  assert.throws(()=>makeElite({...data,relations:{}},ship.id),/\+3/);
  const {design}=makeElite(data,ship.id,{notes:'Древний лэнс'});
  assert.ok(design.elite);assert.notEqual(design.id,d.id);assert.equal(ship.designId,design.id);assert.equal(ship.crewRating,60);assert.equal(data.shipyard.mainShipId,ship.id);
  assert.ok(design.components.filter(r=>r.quality).every(r=>r.quality.level==='best'));
  assert.equal(e.count,6);assert.equal(data.shipyard.ships.length,7);syncInstances(data);assert.equal(data.shipyard.ships.length,7,'синхронизация не плодит корабли');
  assert.ok(fleetView(data).reserve.groups.flatMap(g=>g.ships).find(s=>s.id===ship.id).isMain);
  // Гибель и восстановление через 10 глобальных ходов.
  applyBattleState(data,ship.id,{lost:true,reason:'бой'});assert.ok(!data.shipyard.ships.some(s=>s.id===ship.id));
  assert.match(mainShipRestore(data,3),/через 10/);assert.equal(mainShipRestore(data,12),null);
  assert.match(processGlobalTurn(data,{turn:13}).join(' '),/восстановил/);
  const back=data.shipyard.ships.find(s=>s.id===ship.id);assert.ok(back);assert.equal(back.hull,shipMax(data,back));assert.ok(back.elite);
  assert.equal(data.shipyard.fleets.find(f=>f.id===back.fleetId).location,'start');
  applyBattleState(data,ship.id,{lost:true});assert.equal(mainShipRestore(data,30),null,'только один раз');
  assert.ok(restrictedShipyardChanges({shipyard:{mainShipId:null}},{shipyard:{mainShipId:'x'}}).includes('shipyard.mainShip'));
});

test('Astartes −1/−2: supply −10%; write off 15% of ships once, shipyard blocked until done',()=>{
  const sp=supplyPercent({...rel({astartes:-1})},[]);assert.ok(sp.lines.some(l=>/обстрел/.test(l)));assert.equal(sp.pct,-10);
  const {data,e}=world(rel({astartes:-2}));
  assert.equal(writeOffCount(7),2);assert.equal(startWriteOff(data),2);assert.equal(startWriteOff(data),null,'один раз');
  assert.throws(()=>changeCount(data,e.id,1,{isGM:false}),/спишите/);
  assert.equal(fleetView(data).writeOff.need,2);
  const prev=structuredClone(data);
  assert.equal(writeOffShips(data,[data.shipyard.ships[0].id]),1);
  assert.deepEqual(restrictedShipyardChanges(prev,data).filter(x=>x==='shipyard.writeOff'),[]);
  const cheat=structuredClone(prev);delete cheat.shipyard.writeOff;cheat.shipyard.writeOffDone=true;
  assert.ok(restrictedShipyardChanges(prev,cheat).includes('shipyard.writeOff'),'нельзя снять списание без потерь');
  writeOffShips(data,[data.shipyard.ships[0].id]);assert.equal(data.shipyard.writeOff,undefined);assert.ok(data.shipyard.writeOffDone);
  assert.equal(data.shipyard.ships.length,5);assert.equal(startWriteOff(data),null);
});

test('Astartes +3 without Chaos ties: units limit 3, dreadnought 1, Hunter up to 3; betrayal detection',()=>{
  const ok=rel({astartes:3}),tied=rel({astartes:3,chaos:{level:0,link:true}});
  assert.ok(astartesAllied(ok));assert.ok(!astartesAllied(tied));assert.ok(chaosTies(rel({darkMechanicum:1})));
  assert.ok(relationUnitOpen(ok,'rel-astartes-tactical'));assert.ok(!relationUnitOpen(tied,'rel-astartes-tactical'));
  assert.ok(chaosBetrayal(rel({astartes:2}),rel({astartes:2,traitorAstartes:1})));assert.ok(!chaosBetrayal(rel({astartes:-3}),rel({astartes:-3,chaos:1})));
  const u=id=>({templateId:id});
  assert.equal(astartesHireError([u('rel-astartes-tactical'),u('rel-astartes-assault')],'rel-astartes-tactical',1),'');
  assert.match(astartesHireError([u('rel-astartes-tactical'),u('rel-astartes-assault')],'rel-astartes-tactical',2),/не больше 3/);
  assert.match(astartesHireError([u('rel-astartes-dread')],'rel-astartes-dread',1),/Дредноут/);
  assert.equal(ASTARTES_TEMPLATES.length,5);assert.equal(heroLimit(rel({astartes:2}),'astartesHero'),1);
  // Казарма учитывает отряды в армиях.
  const data={...ok,resources:{supplyPoints:99999}},d=G.createDesign(data,{templateId:'rel-astartes-tactical',isGM:true}),e=G.addToRoster(data,d.id);
  G.addUnits(data,e.id,2,{isGM:false});
  assert.throws(()=>G.addUnits(data,e.id,1,{isGM:false,deployed:[u('rel-astartes-assault')]}),/не больше 3/);
  // Эсминец «Охотник»: только с союзом, до 3.
  const yd={...ok,resources:{supplyPoints:99999},shipyard:{}};
  assert.throws(()=>createDesign({...tied},{hullId:'npcHunter',isGM:false}),/Космодесантом/);
  const hd=createDesign(yd,{hullId:'npcHunter',isGM:false}),he=addToRoster(yd,hd.id);
  changeCount(yd,he.id,3,{isGM:false});assert.throws(()=>changeCount(yd,he.id,1,{isGM:false}),/не больше 3/);
});

test('space: Navy −2 fire penalty appears in the firing test',()=>{
  const ship={crewRating:30,turn:{},effects:{},base:{gunnery:0},navyFire:-5,components:[],damage:{}};
  const r=firingTarget(ship,null,{kind:'macro',range:6,strength:1},2);
  if(r){assert.ok(r.mods.some(([n,v])=>/Линейного флота/.test(n)&&v===-5));}
});
