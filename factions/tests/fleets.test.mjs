import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDesign,addComponent,addToRoster,setCount,computeDesign,shipyardOf} from '../scripts/ships.mjs';
import {syncInstances,createFleet,transferShips,pickShips,moveFleet,setRepairing,processGlobalTurn,repairPlan,applyBattleState,fleetView,crewRating,shipMax} from '../scripts/fleets.mjs';
function world(){
 const data={resources:{supplyPoints:1000},route:[{id:'start',name:'Порт-Странствие',status:'start'},{id:'n1',name:'Дамар',status:'current'}]};
 const cruiser=createDesign(data,{hullId:'lunar',name:'Гнев'}),raider=createDesign(data,{hullId:'havoc',name:'Клык'});
 const a=addToRoster(data,cruiser.id),b=addToRoster(data,raider.id);
 setCount(data,a.id,10,{isGM:true});setCount(data,b.id,20,{isGM:true});
 syncInstances(data);return {data,cruiser,raider,a,b};
}
test('roster counts become individual ships in reserve with their own hull',()=>{
 const {data,cruiser}=world();
 assert.equal(data.shipyard.ships.length,30);
 const s=data.shipyard.ships.find(x=>x.designId===cruiser.id);
 assert.equal(s.hull,shipMax(data,s));assert.match(s.name,/^«.+»$/);assert.equal(new Set(data.shipyard.ships.map(x=>x.name)).size,30);
});
test('fleets: 10 cruisers and 20 raiders, transfer by count, keep damaged state',()=>{
 const {data,cruiser,raider}=world();
 const f1=createFleet(data,{name:'Флотилия 1',location:'start'}),f2=createFleet(data,{name:'Флотилия 2',location:'start'});
 transferShips(data,pickShips(data,{designId:cruiser.id,count:10}),f1.id);
 transferShips(data,pickShips(data,{designId:raider.id,count:20}),f1.id);
 const v=fleetView(data);assert.equal(v.fleets[0].count,30);assert.equal(v.reserve.count,0);
 data.shipyard.ships.find(s=>s.fleetId===f1.id).hull=5;
 const moved=pickShips(data,{fromFleetId:f1.id,designId:raider.id,count:5});
 assert.deepEqual(transferShips(data,moved,f2.id),{instant:5,warp:0});
 assert.equal(fleetView(data).fleets[1].count,5);
});
test('transfer between systems takes a warp transit; fleets jump between systems',()=>{
 const {data,raider}=world();
 const home=createFleet(data,{name:'Дом',location:'start'}),far=createFleet(data,{name:'Дальняя',location:'n1'});
 transferShips(data,pickShips(data,{designId:raider.id,count:3}),home.id);
 const out=transferShips(data,pickShips(data,{fromFleetId:home.id,count:3}),far.id,{turns:2});
 assert.equal(out.warp,3);
 processGlobalTurn(data);assert.equal(fleetView(data).fleets[1].count,0);
 const lines=processGlobalTurn(data);assert.equal(fleetView(data).fleets[1].count,3);assert.ok(lines.some(l=>l.includes('Дальняя')));
 moveFleet(data,home.id,'n1');processGlobalTurn(data);assert.equal(home.location,'n1');
});
test('repair: 10% per global turn, 1% of supply cost, capped at 75% outside a station',()=>{
 const {data,cruiser}=world();
 const deep=createFleet(data,{name:'Рейд',location:'n1'});
 const ship=data.shipyard.ships.find(s=>s.designId===cruiser.id);transferShips(data,[ship.id],deep.id);
 const max=shipMax(data,ship);ship.hull=1;
 setRepairing(data,[ship.id],true);
 const plan=repairPlan(data,ship),cost=Math.ceil(computeDesign(cruiser,shipyardOf(data)).supplyCost/100);
 assert.equal(plan.cap,Math.floor(max*0.75));assert.equal(plan.cost,cost);
 const before=data.resources.supplyPoints;
 for(let i=0;i<20;i++)processGlobalTurn(data);
 assert.equal(ship.hull,Math.floor(max*0.75));assert.equal(ship.repairing,false);
 assert.equal(before-data.resources.supplyPoints,cost*Math.ceil((Math.floor(max*0.75)-1)/Math.ceil(max/10)));
 deep.location='start';setRepairing(data,[ship.id],true);for(let i=0;i<5;i++)processGlobalTurn(data);
 assert.equal(ship.hull,max,'на станции снабжения — до 100%');
});
test('battle results: damage persists, an exploded ship leaves the roster with a log line',()=>{
 const {data,raider,b}=world();const s=data.shipyard.ships.find(x=>x.designId===raider.id);
 applyBattleState(data,s.id,{hull:3,crew:80,morale:70,components:{x:'damaged'}});
 assert.equal(s.hull,3);assert.equal(s.components.x,'damaged');
 applyBattleState(data,s.id,{lost:true,reason:'взрыв плазменных двигателей'});
 assert.equal(b.count,19);assert.equal(data.shipyard.ships.length,29);assert.match(b.log[0].reason,/взрыв/);
});
test('crew rating comes from the faction unless the GM sets a ship value',()=>{
 const {data}=world();data.shipyard.fleetSettings={crewRating:35};
 const s=data.shipyard.ships[0];assert.equal(crewRating(data,s),35);s.crewRating=50;assert.equal(crewRating(data,s),50);
});
