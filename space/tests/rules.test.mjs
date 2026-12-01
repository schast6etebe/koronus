import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDesign,addComponent,shipyardOf} from '../../factions/scripts/ships.mjs';
import {classifyManeuver,normalizeManeuver,battleShip,liveStats,arcTo,weaponArcs,plotMove,maneuverPlan,firingTarget,hitsFor,volleyDamage,applyHullDamage,applyCrit,thresholdEffects,armourFacing,headingVector} from '../rules.mjs';
const mk=(hullId,parts=[])=>{const data={};const d=createDesign(data,{hullId});for(const p of parts)addComponent(data,d.id,p);const y=shipyardOf(data);
 const ship={id:'s1',name:'Тест-1',hull:0,crew:100,morale:100,components:{}};const s=battleShip(d,y,{...ship,hull:battleShip(d,y,{...ship,hull:1}).base.maxHull},{crewRating:35});return s;};
const roller=(...values)=>async()=>({total:values.shift()});
test('arcs: prow ahead, sides, aft; dorsal covers prow and both sides; small-ship prow only ahead',()=>{
 assert.equal(arcTo({x:0,y:0},0,{x:0,y:-5}),'prow');assert.equal(arcTo({x:0,y:0},0,{x:5,y:0}),'starboard');
 assert.equal(arcTo({x:0,y:0},0,{x:-5,y:0}),'port');assert.equal(arcTo({x:0,y:0},0,{x:0,y:5}),'aft');
 assert.equal(arcTo({x:0,y:0},90,{x:5,y:0}),'prow');assert.equal(arcTo({x:0,y:0},0,{x:5,y:-5}),'starboard','граница — борт');
 assert.deepEqual(weaponArcs('dorsal','frigate'),['prow','port','starboard']);
 assert.deepEqual(weaponArcs('prow','frigate'),['prow']);assert.deepEqual(weaponArcs('prow','cruiser'),['prow','port','starboard']);
});
test('movement: straight on the heading, turn at the end; diagonals on a square grid',()=>{
 const m=plotMove({x:5,y:5},0,{dist:3,turns:[{at:3,delta:90}]});
 assert.deepEqual(m.position,{x:5,y:2});assert.equal(m.rotation,90);
 assert.deepEqual(headingVector(45),[1,-1]);
});
test('maneuvers: failed test falls back to the default; adjust speed; new heading penalises fire; small ships turn 90, cruisers 45',()=>{
 const f=mk('sword');
 assert.equal(maneuverPlan(f,{full:true,turn:1},null).turns[0].delta,90);
 assert.equal(maneuverPlan(f,{full:true,maneuver:'adjustSpeed',speedDelta:1},{success:true,degrees:1}).dist,10);
 assert.equal(maneuverPlan(f,{full:true,maneuver:'adjustSpeed',speedDelta:1},{success:false,degrees:0}).kind,'standard');
 assert.equal(maneuverPlan(f,{full:true,maneuver:'newHeading',turn:1,turn2:1},{success:true,degrees:0}).kind,'twoTurns','старый «новый курс» — два поворота');
 assert.equal(maneuverPlan(mk('lunar'),{full:true,turn:-1},null).turns[0].delta,-45);
});
test('macrobattery: hits = 1 + DoS up to strength; shields absorb first; armour subtracts once',()=>{
 const w={kind:'macro',strength:4,damage:'1d10+2',crit:4,range:9};
 assert.equal(hitsFor(w,2,false),3);assert.equal(hitsFor(w,9,false),4);assert.equal(hitsFor(w,9,true),2);
 const shield={left:1};const out=volleyDamage(w,3,[10,9,8],{armour:18,shield});
 assert.equal(out.blocked,1);assert.equal(out.damage,1);assert.equal(shield.left,0);
});
test('lance: one hit + one per 3 DoS, ignores armour',()=>{
 const w={kind:'lance',strength:2,damage:'1d10+4',crit:3,range:6};
 assert.equal(hitsFor(w,2,false),1);assert.equal(hitsFor(w,3,false),2);
 assert.equal(volleyDamage(w,1,[9],{armour:20,shield:{left:0}}).damage,9);
});
test('firing target: crew rating, range bands, beyond double range is impossible',()=>{
 const a=mk('sword',['sunsear']),b=mk('havoc');
 const w=a.components.find(c=>c.weapon).weapon;
 assert.equal(firingTarget(a,b,w,3).target,35+10);
 assert.equal(firingTarget(a,b,w,12).target,35-10);
 assert.equal(firingTarget(a,b,w,19),null);
});
test('hull damage costs crew and morale; reaching 0 cripples; further damage is a critical',()=>{
 const s=mk('havoc');s.hull=5;
 let r=applyHullDamage(s,3);assert.equal(s.crew,97);assert.equal(s.morale,96,'затхлый воздух Mk-1r: +1 к потере духа');assert.ok(!s.crippled);
 r=applyHullDamage(s,4);assert.ok(s.crippled);assert.equal(s.hull,0);assert.equal(r.crit,2);
 assert.ok(liveStats(s).crippled);assert.equal(liveStats(s).speed,Math.floor(s.base.speed/2));
 r=applyHullDamage(s,3);assert.equal(r.crit,3);
});
test('criticals: fire, sensors, catastrophic hulk or explosion',async()=>{
 const s=mk('lunar',['marsBroadside']);const first=l=>l[0];
 let c=await applyCrit(s,5,{roll:roller(2,3),pick:first});assert.equal(c.name,'Пожар!');assert.ok(s.components.some(x=>x.state==='fire'));
 c=await applyCrit(s,3,{roll:roller(),pick:first});assert.ok(liveStats(s).sensorsDown);
 c=await applyCrit(s,11,{roll:roller(3,...Array(40).fill(5)),pick:first});assert.equal(c.destroyed,'hulk');assert.ok(s.hulk);
 const t=mk('sword');c=await applyCrit(t,11,{roll:roller(8),pick:first});assert.equal(c.destroyed,'plasma');
});
test('thresholds: morale below 40 hurts manoeuvring and gunnery; crew below 20 cripples',()=>{
 const s=mk('sword');s.morale=35;const e=thresholdEffects(s);assert.equal(e.manoeuvrability,-10);assert.equal(e.gunnery,-10);
 s.crew=15;assert.ok(liveStats(s).crippled);
});
test('armoured prow protects only against shots from ahead',()=>{
 const s=mk('lunar',['armouredProw']);
 assert.equal(armourFacing(s,{x:0,y:0},0,{x:0,y:-4}),s.base.armour+4);
 assert.equal(armourFacing(s,{x:0,y:0},0,{x:4,y:0}),s.base.armour);
});
import {boardingTarget,hitRunTarget,extendedOutcome,loseCrewMorale as lose} from '../rules.mjs';
test('boarding command: crew and hull advantage, turrets, barracks, tenebro for the defender',()=>{
 const a=mk('lunar',['barracks']),d=mk('sword',['tenebro']);a.crew=100;d.crew=70;
 const ta=boardingTarget(a,d),td=boardingTarget(d,a,{defender:true});
 assert.ok(ta.mods.some(([n,v])=>n==='численность экипажа'&&v===30));assert.ok(ta.mods.some(([n,v])=>n==='казармы'&&v===30));
 assert.ok(td.mods.some(([n,v])=>n==='тенебро-лабиринт'&&v===10));assert.ok(td.mods.some(([n,v])=>n==='турели'&&v===20));
 assert.ok(hitRunTarget(a,d).mods.some(([n,v])=>n==='простой тест'&&v===10));
});
test('extended actions: aid the machine spirit, lock on, hold fast limited to last turn losses',()=>{
 const s=mk('sword',['sunsear']);const w=s.components.find(c=>c.weapon).uid;
 extendedOutcome(s,'aidSpirit',{success:true,degrees:2},{stat:'manoeuvrability'});
 assert.equal(liveStats(s).manoeuvrability,s.base.manoeuvrability+10);
 extendedOutcome(s,'lockOn',{success:true,degrees:3},{weapon:w});assert.equal(s.effects.lock.value,10);
 lose(s,0,8);s.lastLoss=s.lossLog;const before=s.morale;extendedOutcome(s,'holdFast',{success:true,degrees:10});assert.equal(s.morale,before+s.lastLoss.morale-1,'не больше потерь минус 1');
 const f=mk('sword');extendedOutcome(f,'flankSpeed',{success:true,degrees:1});
 assert.equal(maneuverPlan(f,{full:true},null).dist,f.base.speed+2);
});

test('0.46 maneuvers: free turn after half the path, ladder by sharpness, failure keeps the base turn',()=>{
 const c=mk('lunar'),sp=liveStats(c).speed,half=Math.ceil(sp/2);
 const kind=input=>maneuverPlan(c,input,null).kind;
 assert.equal(kind({full:true,turns:[{at:half,delta:45}]}),'standard','базовый поворот после половины — без теста');
 assert.equal(kind({full:true,turns:[{at:1,delta:-45}]}),'earlyTurn');
 assert.equal(kind({full:true,turns:[{at:1,delta:45},{at:sp,delta:45}]}),'twoTurns');
 assert.equal(kind({full:true,turns:[{at:half,delta:90}]}),'hardTurn');
 assert.equal(kind({full:true,turns:[{at:half,delta:135}]}),'sharpTurn');
 assert.equal(kind({full:true,turns:[],speedDelta:1}),'adjustSpeed','смена скорости всегда с тестом');
 assert.equal(kind({full:true,turns:[{at:half,delta:45}],speedDelta:-1}),'adjustSpeed');
 assert.equal(kind({full:true,turns:[{at:1,delta:45}],speedDelta:1}),'adjustBoth');
 assert.equal(kind({full:true,turns:[{at:1,delta:90}]}),'invalid','крутой поворот раньше половины не разрешён');
 assert.equal(maneuverPlan(c,{full:true,turns:[{at:half,delta:135}]},{success:true,degrees:0}).firePenalty,-20);
 // Провал: базовый поворот в ту же сторону после половины пути, без смены скорости.
 const fail=maneuverPlan(c,{full:true,turns:[{at:1,delta:-90}],speedDelta:0},{success:false});
 assert.ok(fail.kind==='invalid'||fail.turns[0]?.delta===-45);
 const f2=maneuverPlan(c,{full:true,turns:[{at:1,delta:45},{at:2,delta:45}],speedDelta:1},{success:false});
 assert.equal(f2.kind,'standard');assert.equal(f2.dist,sp);assert.deepEqual(f2.turns,[{at:half,delta:45}]);
 // Лишние ступени разгона сдвигают повороты вместе с концом пути.
 const acc=maneuverPlan(c,{full:true,turns:[{at:sp,delta:45}],speedDelta:1},{success:true,degrees:2});
 assert.equal(acc.dist,sp+3);assert.equal(acc.turns[0].at,sp+2);
 // Без манёвровых двигателей — только прямо.
 c.effects.thrusters='gone';assert.equal(kind({full:true,turns:[{at:half,delta:45}]}),'invalid');assert.equal(kind({full:true,turns:[]}),'standard');
});
test('navigator «Stacking the Deck»: speed and armour +Int bonus while the boost lasts',()=>{
 const s=mk('sword');const base=liveStats(s);
 s.effects.navBoost={speed:3,armour:3,untilRound:2,by:'Навигатор'};const boosted=liveStats(s);
 assert.equal(boosted.speed,base.speed+3);assert.equal(boosted.armour,base.armour+3);
});
