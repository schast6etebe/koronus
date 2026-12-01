import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fitGrid,center,hexAt,neighbors,neighborsDir,distance,toIndex,corners,EDGE_CORNERS,edgeKey} from '../hexgrid.mjs';
import {armyMP,armyMoveClass,classifyColor,pixelKind} from '../terrain.mjs';
import {blankMap,pickSeeds,growRegions,regionIndex,regionOfHex,exportMap,importMap,planRoute,stepsThisTurn,reachableThisTurn,encodeRegionMap,decodeRegionMap,regionNeighbors} from '../map.mjs';
import {army,resolveMovement,runTurn,captureRegions,intelFor,applyBattleResult,suppliedRegions,cycleIncome} from '../turn.mjs';

const unit=(kind,extra={})=>({kind,hp:10,maxHp:10,status:'active',...extra});
const setT=(map,i,c)=>{map.terrain=map.terrain.slice(0,i)+c+map.terrain.slice(i+1);};

test('hex grid: fit, centres round-trip, neighbours are adjacent and shared edges line up',()=>{
  const g=fitGrid(1280,640,40);
  assert.equal(g.cols,40);assert.ok(g.rows>=20);
  for(const i of [0,41,g.cols*5+7,g.cols*g.rows-1]){const c=center(g,i);assert.equal(hexAt(g,c.x,c.y),i);}
  const i=toIndex(g,10,7);
  for(const n of neighbors(g,i))assert.equal(distance(g,i,n),1);
  // Общая сторона: вершины EDGE_CORNERS у соседа совпадают с нашими (в обратном порядке).
  neighborsDir(g,i).forEach((n,d)=>{const a=corners(g,i),b=corners(g,n),[c1,c2]=EDGE_CORNERS[d],[o1,o2]=EDGE_CORNERS[(d+3)%6];
    const near=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)<1e-6;assert.ok(near(a[c1],b[o2])&&near(a[c2],b[o1]),`сторона ${d}`);});
  assert.equal(edgeKey(5,3),'3-5');
});

test('army speed comes from the slowest unit; class from the heaviest; air flies only alone',()=>{
  assert.equal(armyMP({units:[unit('infantry'),unit('lightVehicle')]}),3);
  assert.equal(armyMP({units:[unit('lightVehicle')]}),4);
  assert.equal(armyMP({units:[unit('lightVehicle'),unit('artillery')]}),2);
  assert.equal(armyMoveClass({units:[unit('infantry'),unit('mediumTank')]}),'vehicle');
  assert.equal(armyMoveClass({units:[unit('infantry'),unit('artillery')]}),'heavy');
  assert.equal(armyMoveClass({units:[unit('lightVehicle',{air:true})]}),'air');
  assert.equal(armyMoveClass({units:[unit('lightVehicle',{air:true}),unit('infantry')]}),'foot');
  assert.equal(armyMP({units:[unit('infantry')],order:{forced:true}}),4,'форсированный марш +1');
});

test('regions grow from seeds, mountains split them, import/export round-trips',()=>{
  const map=blankMap({width:1200,height:600,cols:24});
  const g=map.grid;
  // Вертикальный хребет посередине.
  for(let r=0;r<g.rows;r++)setT(map,toIndex(g,12,r),'m');
  const left=toIndex(g,4,5),right=toIndex(g,20,5);
  const m2=growRegions(map,[left,right],['Запад','Восток']);
  assert.equal(regionOfHex(m2,toIndex(g,2,2)).name,'Запад');
  assert.equal(regionOfHex(m2,toIndex(g,22,9)).name,'Восток');
  assert.deepEqual(decodeRegionMap(encodeRegionMap([0,-1,37]),3),[0,-1,37]);
  const nb=regionNeighbors(m2);assert.ok(nb.get(m2.regions[0].id).has(m2.regions[1].id));
  const back=importMap(exportMap(m2));
  assert.equal(back.terrain,m2.terrain);assert.equal(back.regionMap,m2.regionMap);assert.equal(back.regions[1].name,'Восток');
  assert.throws(()=>importMap('{"format":"x"}'),/не карта Коронуса/);
  assert.throws(()=>importMap(JSON.stringify({...JSON.parse(exportMap(m2)),terrain:'pp'})),/Местность не совпадает/);
  const seeds=pickSeeds(m2,6);assert.equal(seeds.length,6);assert.equal(new Set(seeds).size,6);
});

test('route: terrain costs, vehicles avoid jungle, mountains closed to tanks, at least one hex per turn, rivers end the turn',()=>{
  const map=blankMap({width:1200,height:600,cols:20});const g=map.grid;
  const a=army({hex:toIndex(g,2,4),units:[unit('infantry')]});
  const to=toIndex(g,8,4);
  const r=planRoute(map,a,a.hex,to);assert.equal(r.at(-1).hex,to);assert.equal(r.length,6);assert.equal(r.at(-1).turn,1,'6 гексов при 3 очках — два хода');
  // Сплошной хребет: танкам не пройти, пехоте можно.
  for(let row=0;row<g.rows;row++)setT(map,toIndex(g,5,row),'m');
  assert.equal(planRoute(map,army({hex:a.hex,units:[unit('mediumTank')]}),a.hex,to),null);
  assert.ok(planRoute(map,a,a.hex,to));
  // Минимум один гекс: тяжёлая пехота (2 очка) входит в горы (3) за один ход.
  const heavy=army({hex:toIndex(g,4,4),units:[unit('heavyInfantry')],order:{path:[toIndex(g,5,4)]}});
  assert.deepEqual(stepsThisTurn(map,heavy).map(s=>s.hex),[toIndex(g,5,4)]);
  // Река между соседями: после перехода ход заканчивается.
  const m2=blankMap({width:1200,height:600,cols:20}),from=toIndex(g,2,2),mid=toIndex(g,3,2),far=toIndex(g,4,2);
  m2.rivers=[edgeKey(from,mid)];
  const steps=stepsThisTurn(m2,army({hex:from,units:[unit('infantry')],order:{path:[mid,far]}}));
  assert.deepEqual(steps.map(s=>s.hex),[mid]);
  const reach=reachableThisTurn(map,a);assert.ok(reach.has(toIndex(g,4,4)));assert.ok(!reach.has(toIndex(g,6,4)));
});

test('simultaneous movement: meeting in a hex, head-on swap, passing behind is not a battle',()=>{
  const map=blankMap({width:1200,height:600,cols:20});const g=map.grid,h=c=>toIndex(g,c,4);
  // Навстречу: A с 2 на 8, B с 8 на 2 — встреча посередине.
  const A=army({hex:h(2),units:[unit('infantry')],order:{type:'move',path:[h(3),h(4),h(5)]}});
  const B=army({hex:h(8),units:[unit('infantry')],order:{type:'move',path:[h(7),h(6),h(5)]}});
  const {moves,battles}=resolveMovement(map,[{jid:'x',armies:[A]},{jid:'y',armies:[B]}]);
  assert.equal(battles.length,1);assert.equal(moves.get(A.id).hex,moves.get(B.id).hex);
  // Обмен местами соседей.
  const C=army({hex:h(2),units:[unit('infantry')],order:{path:[h(3)]}}),D=army({hex:h(3),units:[unit('infantry')],order:{path:[h(2)]}});
  const r2=resolveMovement(map,[{jid:'x',armies:[C]},{jid:'y',armies:[D]}]);
  assert.equal(r2.battles.length,1);
  // Союзники не сражаются.
  const r3=resolveMovement(map,[{jid:'x',armies:[army({hex:h(2),units:[unit('infantry')],order:{path:[h(3)]}}),army({hex:h(3),units:[unit('infantry')]})]}]);
  assert.equal(r3.battles.length,0);
  // Враг ушёл из гекса раньше, чем мы вошли: боя нет.
  const E=army({hex:h(5),units:[unit('lightVehicle')],order:{path:[toIndex(g,5,5),toIndex(g,5,6)]}});
  const F=army({hex:h(2),units:[unit('infantry')],order:{path:[h(3),h(4),h(5)]}});
  const r4=resolveMovement(map,[{jid:'x',armies:[E]},{jid:'y',armies:[F]}]);
  assert.equal(r4.battles.length,0);assert.equal(r4.moves.get(F.id).hex,h(5));
});

test('turn: capture by standing in the capital, supply from the base, attrition, income every cycle, intel hides composition',()=>{
  let map=blankMap({width:1200,height:600,cols:20});const g=map.grid;
  map=growRegions(map,[toIndex(g,3,5),toIndex(g,16,5)],['Дом','Чужой']);
  map.regions[0].owner='x';map.regions[0].building='base';map.regions[0].supply=2;map.income={x:5};map.cycle={length:2};
  const cap=map.regions[1].capital;
  const A=army({hex:cap,units:[unit('infantry'),unit('infantry')]});
  const forces=[{jid:'x',armies:[A]}];
  const rep=runTurn(map,forces);
  assert.equal(map.regions[1].owner,'x','армия в столице забрала регион');
  assert.ok(rep.attrition.length,'армия вне снабжения теряет численность');assert.equal(A.units[0].hp,9);
  assert.ok(suppliedRegions(map,'x').has(map.regions[1].id),'захваченный соседний регион снабжается от базы');
  const rep2=runTurn(map,forces);assert.equal(rep2.attrition.length,0);
  assert.deepEqual(rep2.income,[{jid:'x',amount:5}],'каждый 2-й ход по настройке цикла; регионы снабжения не дают');
  assert.equal(cycleIncome(map,'x'),5);
  const enemy=army({hex:toIndex(g,15,5),units:[unit('infantry'),unit('infantry'),unit('infantry'),unit('infantry'),unit('infantry')]});
  const intel=intelFor(map,'x',[...forces,{jid:'y',armies:[enemy]}],{y:'Орки'});
  assert.equal(intel.armies.length,1);assert.equal(intel.armies[0].size,'средне (4–8)');assert.equal(intel.armies[0].units,undefined);
  const far=army({hex:toIndex(g,0,0),units:[unit('infantry')]});
  assert.equal(captureRegions(map,[{jid:'y',armies:[far]}],null).length,0);
});

test('battle result: losses by share, loser retreats to a free neighbour, encircled army surrenders',()=>{
  const map=blankMap({width:1200,height:600,cols:20});const g=map.grid,h=toIndex(g,6,6);
  const A=army({hex:h,units:[unit('infantry',{hp:10,maxHp:10})]}),B=army({hex:h,units:[unit('infantry',{hp:10,maxHp:10}),unit('infantry',{hp:2,maxHp:10})]});
  const forces=[{jid:'x',armies:[A]},{jid:'y',armies:[B]}];
  const battle={id:'b1',hex:h,sides:[{jid:'x',armies:[A.id]},{jid:'y',armies:[B.id]}],status:'pending'};
  const out=applyBattleResult(map,forces,battle,{winner:'x',losses:{x:0.2,y:0.5}});
  assert.equal(A.units[0].hp,8);assert.equal(B.units.length,2);assert.equal(B.units[1].hp,1);
  assert.equal(out.retreated.length,1);assert.notEqual(B.hex,h);assert.equal(battle.status,'resolved');
  // Окружение: все соседи непроходимы.
  const m2=blankMap({width:1200,height:600,cols:20});for(const n of neighbors(g,h))setT(m2,n,'a');
  const C=army({hex:h,units:[unit('infantry')]}),D=army({hex:h,units:[unit('infantry')]});
  const f2=[{jid:'x',armies:[C]},{jid:'y',armies:[D]}];
  const o2=applyBattleResult(m2,f2,{id:'b2',hex:h,sides:[{jid:'x',armies:[C.id]},{jid:'y',armies:[D.id]}]},{winner:'x',losses:{}});
  assert.equal(o2.destroyed.length,1);assert.equal(f2[1].armies.length,0);
});

test('colour classifier: lava, acid, flora, mountains, plains',()=>{
  assert.equal(pixelKind(230,90,20),'orange');assert.equal(pixelKind(220,210,40),'yellow');assert.equal(pixelKind(60,120,40),'green');assert.equal(pixelKind(110,100,40),'green','оливковая флора');assert.equal(pixelKind(20,18,16),'dark');
  assert.equal(classifyColor({orange:0.5}),'l');assert.equal(classifyColor({yellow:0.5}),'a');assert.equal(classifyColor({green:0.4}),'f');
  assert.equal(classifyColor({dark:0.7}),'h');assert.equal(classifyColor({}),'p');
});

test('bundled Vulcanis map imports cleanly: 26 named regions, walkable capitals, crater and acid are impassable',async()=>{
  const {readFileSync}=await import('node:fs');
  const text=readFileSync(new URL('../maps/vulcanis.json',import.meta.url),'utf8');
  const map=importMap(text);
  const {enterCost}=await import('../terrain.mjs');
  assert.equal(map.regions.length,26);
  assert.ok(map.regions.some(r=>r.name==='Зев Вулкана'));
  for(const r of map.regions){assert.ok(r.capital>=0,r.name);assert.notEqual(enterCost(map,r.capital,'foot'),null,`столица «${r.name}» проходима пешком`);}
  for(const k of ['l','a','m','x'])assert.ok(map.terrain.includes(k),`есть местность ${k}`);
  assert.ok(map.terrain.includes('k'),'есть перевалы');
  // Каждый регион достижим пехотой из Форта (все столицы связаны).
  const fort=map.regions.find(r=>r.name.startsWith('Форт'));
  for(const r of map.regions){const route=planRoute(map,army({hex:fort.capital,units:[unit('infantry')]}),fort.capital,r.capital,{maxTurns:200});assert.ok(route,`до «${r.name}» есть дорога`);}
});
