import {test} from 'node:test';
import assert from 'node:assert/strict';
import {toIndex,distance} from '../hexgrid.mjs';
import {blankMap,growRegions,stepsThisTurn,planRoute} from '../map.mjs';
import {edgeKey} from '../hexgrid.mjs';
import {army,runTurn,intelFor} from '../turn.mjs';
import {armyMP} from '../terrain.mjs';
import {hero,canAct,degrees,armyMods,heroActions,ROLES,ACTIONS} from '../heroes.mjs';
import {poi,ringMeasure,clue,candidates,explorePoi,fits,EVENTS} from '../signal.mjs';
const unit=(kind,extra={})=>({kind,hp:10,maxHp:10,status:'active',...extra});
const seq=vals=>{let i=0;return ()=>vals[i++%vals.length];};

test('heroes: стили дают 3 навыка; общие действия у всех; лимиты раз в ход, раз в 3 хода, N раз за цикл',()=>{
  const h=hero({role:'tech',name:'Орк-инженер',hex:5});
  assert.deepEqual(heroActions(h),['repair','build','mines','surveyRegion','excavate','duel'],'«Изучить регион», «Раскопки», «Дуэль» — у всех');
  assert.equal(canAct(h,'mines',3,0),'');assert.match(canAct(h,'psystrike',3,0),/недоступно/);
  assert.match(canAct({...h,actedTurn:3},'mines',3,0),/уже действовал/);assert.match(canAct({...h,woundedUntil:5},'mines',3,0),/ранен/);
  assert.match(canAct({...h,lastUsed:{repair:2}},'repair',4,0),/раз в 3 хода/);assert.equal(canAct({...h,lastUsed:{repair:1}},'repair',4,0),'');
  assert.match(canAct({...h,arrestedUntil:6},'mines',3,0),/арестован/);
  const c=hero({role:'custom',customActions:['psystrike','scout','terror','sabotage'],customPassive:'vision',name:'Пиромант'});
  assert.deepEqual(heroActions(c),['psystrike','scout','terror','surveyRegion','excavate','duel']);
  assert.match(canAct({...hero({role:'diplomat'}),cycleUsed:{logistics:2}},'logistics',25,2),/раз за цикл/);
  const ch=hero({role:'tribalChief',cycleCount:{summonTribes:{cycle:2,n:3}}});assert.match(canAct(ch,'summonTribes',25,2),/3 раза за цикл/);
  assert.equal(degrees(25,40),2);assert.equal(degrees(60,40),-3);
  for(const r of Object.values(ROLES))for(const a of r.actions)assert.ok(ACTIONS[a],a);
  for(const r of Object.values(ROLES).filter(x=>x.style))assert.equal(r.actions.length+(r.passive?1:0),3,r.label);
});
test('пассивы героев: командирские — только у командира; одинаковые не складываются; Переправщик и Прорыв',()=>{
  const a=army({id:'a1',hex:0,units:[unit('infantry')],commanderActorId:'cmd'});
  const pilot=hero({role:'pilot',attached:'a1',actorId:'p1'}),cmd=hero({role:'pilot',attached:'a1',actorId:'cmd'}),nav=hero({role:'navigator',attached:'a1',actorId:'cmd'});
  a.mods=armyMods(a,[pilot],1);assert.equal(armyMP(a),3,'«Быстрые ноги» не у командира — не действуют');
  a.mods=armyMods(a,[pilot,cmd],1);assert.equal(armyMP(a),4,'у командира — +1, не складывается');
  a.mods=armyMods(a,[hero({role:'marksman',attached:'a1'}),hero({role:'scout',attached:'a1'})],1);assert.equal(a.mods.vision,1,'Зоркий глаз дважды не складывается');
  a.mods=armyMods(a,[nav],1);assert.ok(a.mods.ignoreRivers);
  a.mods=armyMods(a,[hero({role:'pilot',attached:'a1',actorId:'cmd',woundedUntil:5})],1);assert.equal(armyMP(a),3,'раненый герой не помогает');
  const map=blankMap({width:1200,height:600,cols:20}),g=map.grid,from=toIndex(g,2,2),mid=toIndex(g,3,2),far=toIndex(g,4,2);map.rivers=[edgeKey(from,mid)];
  const b=army({hex:from,units:[unit('infantry')],order:{path:[mid,far]}});
  assert.equal(stepsThisTurn(map,b).length,1,'река заканчивает ход');
  const setT=(i,c)=>{map.terrain=map.terrain.slice(0,i)+c+map.terrain.slice(i+1);};map.rivers=[];setT(mid,'m');setT(far,'m');
  const v=army({hex:from,units:[unit('mediumTank')],order:{path:[mid,far]}});assert.equal(stepsThisTurn(map,v).length,0,'технике горы непроходимы');
  v.mods={ignoreRivers:true};assert.equal(stepsThisTurn(map,v).length,1,'Переправщик: в горы можно, шаг — весь ход');
  setT(mid,'f');setT(far,'f');const w=army({hex:from,units:[unit('infantry')],order:{path:[mid,far]}});
  assert.equal(stepsThisTurn(map,w).length,1);w.breakUntil=map.turn;assert.equal(stepsThisTurn(map,w).length,2,'Прорыв: любая местность — 1 очко');
});
test('signal: ring always contains the tomb, narrows with awakening and success; clues are truthful; candidates shrink',()=>{
  let map=blankMap({width:1200,height:600,cols:20});const g=map.grid;map=growRegions(map,[toIndex(g,3,3),toIndex(g,15,8)],['Запад','Восток']);
  const tomb=toIndex(g,12,6);map.secret={tomb};
  for(let k=0;k<30;k++){const m=ringMeasure(map,toIndex(g,1,1),{rng:Math.random});assert.ok(fits(map,tomb,m));assert.ok(m.max-m.min<=8);}
  map.clocks={awakening:100};const exact=ringMeasure(map,toIndex(g,1,1),{dos:0,rng:Math.random});assert.equal(exact.min,exact.max);assert.equal(exact.min,distance(g,toIndex(g,1,1),tomb));
  for(const r of [0.1,0.5,0.9])for(let k=0;k<10;k++){const c=clue(map,{rng:seq([r,Math.random(),Math.random(),Math.random()])});assert.ok(fits(map,tomb,c),c.text);}
  map.clocks={awakening:0};
  const ms=[ringMeasure(map,toIndex(g,1,1),{rng:Math.random}),ringMeasure(map,toIndex(g,18,1),{rng:Math.random}),ringMeasure(map,toIndex(g,1,10),{rng:Math.random})];
  const zone=candidates(map,ms);assert.ok(zone.has(tomb));assert.ok(zone.size<g.cols*g.rows/2,'три замера сильно сужают поиск');
});
test('points of interest: first explorer takes one-off rewards, echo gives clue and key, each faction explores once',()=>{
  let map=blankMap({width:1200,height:600,cols:20});map=growRegions(map,[toIndex(map.grid,3,3),toIndex(map.grid,15,8)]);map.secret={tomb:30};
  const e=poi({hex:5,type:'echo',key:true});
  const r1=explorePoi(map,e,'x',{rng:Math.random});assert.ok(r1.key);assert.ok(r1.clue);
  const r2=explorePoi(map,e,'y',{rng:Math.random});assert.ok(!r2.key);assert.ok(r2.clue);
  assert.match(explorePoi(map,e,'x').lines[0],/уже исследована/);
  const pr=poi({hex:6,type:'promethium'});assert.equal(explorePoi(map,pr,'x').supply,50);assert.equal(explorePoi(map,pr,'y').supply,0);
  assert.equal(EVENTS.length,9);
});
test('intel: enemy heroes are visible in vision; scouted hexes extend vision; event modifier shrinks it',()=>{
  const map=blankMap({width:1200,height:600,cols:20}),g=map.grid;
  const mine=army({hex:toIndex(g,5,5),units:[unit('infantry')]});
  const forces=[{jid:'x',armies:[mine]},{jid:'y',armies:[]}];
  const extra={y:{heroes:[hero({name:'Убийца',hex:toIndex(g,6,5)})]},x:{scouted:[toIndex(g,15,9)]}};
  const intel=intelFor(map,'x',forces,{y:'Хаос'},{extra});
  assert.equal(intel.heroes[0].name,'Убийца');assert.ok(intel.hexes.includes(toIndex(g,15,9)));
  const blind=intelFor(map,'x',forces,{},{extra,mod:-2});assert.equal(blind.heroes.length,0,'при обзоре 0 виден только свой гекс');
  assert.ok(blind.hexes.length<intel.hexes.length);
});

test('засада (0.108.0): без броска на обнаружение не видна даже вплотную',()=>{
  const map=blankMap({width:1200,height:600,cols:20}),g=map.grid;
  const me=army({hex:toIndex(g,5,5),units:[unit('infantry')]});
  const cmd=army({hex:toIndex(g,6,5),units:[unit('infantry')],ambush:'army'}),hero_=army({hex:toIndex(g,5,6),units:[unit('infantry')],ambush:true});
  const far=army({hex:toIndex(g,8,5),units:[unit('infantry')],ambush:'army'});
  const intel=intelFor(map,'x',[{jid:'x',armies:[me]},{jid:'y',armies:[cmd,hero_,far]}],{y:'Враг'});
  const ids=intel.armies.map(a=>a.id);
  assert.ok(!ids.includes(cmd.id),'засада командира вплотную без броска не видна');
  assert.ok(!ids.includes(hero_.id),'геройская засада не видна');
  assert.ok(!ids.includes(far.id),'засада командира вдали не видна');
});

test('истощение династий 3%/ход; логистика орков: 4 минус гексы от своих земель',async()=>{
  const TU=await import('../turn.mjs');const M=await import('../map.mjs');
  const base=blankMap({width:1200,height:600,cols:20}),g=base.grid;const map=M.growRegions(base,[toIndex(g,2,2),toIndex(g,17,8)]);
  const own=toIndex(g,2,2);const k=M.regionIndex(map)[own];map.regions[k]={...map.regions[k],owner:'ork'};
  const ownSet=new Set(M.regionIndex(map).map((v,i)=>v===k?i:-1).filter(i=>i>=0));
  const far=[...Array(TU.armySize?1:1)].length&&(()=>{let best=-1,bd=-1;for(let i=0;i<M.regionIndex(map).length;i++){let d=Infinity;for(const h of ownSet)d=Math.min(d,distance(g,i,h));if(d===7){return i;}}return best;})();
  assert.equal(TU.logisticsAt(map,'ork',own),4);
  assert.equal(TU.logisticsAt(map,'ork',far),4-6);
  assert.equal(TU.logisticsAt(map,'nobody',own),0);
  assert.equal(TU.RULES.attrition,0.03);
  // ход: армия орков далеко — минус 10%, без регионов у династии — снабжения нет → 3%
  const orc=army({hex:far,units:[unit('infantry',{hp:100,maxHp:100})]}),dyn=army({hex:far,units:[unit('infantry',{hp:100,maxHp:100})]});
  TU.runTurn(map,[{jid:'ork',armies:[orc]},{jid:'dyn',armies:[dyn]}],{hostile:()=>false,logistics:j=>j==='ork'});
  assert.equal(orc.logistics,-2);assert.equal(orc.units[0].hp,90);assert.equal(dyn.units[0].hp,97);
});
