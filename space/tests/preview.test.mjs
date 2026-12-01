import {test} from 'node:test';
import assert from 'node:assert/strict';
const S=await import('../../factions/scripts/ships.mjs');
const {battleShip}=await import('../rules.mjs');
const P=await import('../preview.mjs');
const Z=await import('../zones.mjs');
function ship(hullId,weapons=[]){
  const data={};const d=S.createDesign(data,{hullId});for(const w of weapons)S.addComponent(data,d.id,w);
  return battleShip(d,S.shipyardOf(data),{id:'x',name:'X',hull:70,components:{}},{crewRating:30});
}
test('maneuver options: free standard moves, turns, harder maneuvers, merged endpoints, hazards',()=>{
  const s=ship('lunar'),opts=P.maneuverOptions(s,{x:10,y:10},0,{cols:30,rows:30});
  const free=opts.filter(o=>o.mod==null);
  assert.ok(free.some(o=>o.end.x===10&&o.end.y===5&&o.rotation===0),'полный ход прямо — 5 ПЕ без теста');
  assert.ok(free.some(o=>o.end.y===8&&o.rotation===45),'половинный ход с поворотом в конце');
  assert.ok(opts.some(o=>o.kind==='hardTurn'&&o.mod===-10));
  assert.ok(opts.some(o=>o.kind==='earlyTurn'&&o.mod===10));
  // Главное: без теста корабль уходит вбок, а не только прямо по курсу.
  assert.ok(free.some(o=>o.end.x!==10),'бесплатный поворот смещает конечную клетку вбок');
  assert.ok(opts.filter(o=>o.input.speedDelta).every(o=>o.mod!=null),'смена скорости всегда с тестом');
  const keys=opts.map(o=>`${o.end.x}:${o.end.y}:${o.rotation}`);assert.equal(new Set(keys).size,keys.length,'одинаковые конечные клетки схлопнуты');
  const ast={id:'a',type:'asteroids',...Z.zoneBox({cx:10,cy:7,r:1})};
  const h=P.maneuverOptions(s,{x:10,y:10},0,{zones:[ast],cols:30,rows:30});
  const straight=h.find(o=>o.end.x===10&&o.end.y===5&&o.rotation===0);
  assert.equal(straight.mod,10,'обычный ход через астероиды — рутинный тест');assert.equal(straight.hazards[0],'a');
});
test('weapon coverage: broadside only to its side, prow arc, long band, torpedo line, nova minimum range',()=>{
  const s=ship('lunar',['marsBroadside','marsBroadside','torpMars']);
  const port=s.components.find(c=>c.slot==='port'),tube=s.components.find(c=>c.weapon?.kind==='torpedo');
  const cov=P.weaponCoverage(port.weapon,port.slot,s.hullClass,{x:20,y:20},0);
  assert.ok(cov.every(c=>c.x<20),'левый борт при курсе вверх — клетки слева');
  assert.ok(cov.some(c=>c.band==='long'));assert.ok(cov.every(c=>Math.max(Math.abs(c.x-20),Math.abs(c.y-20))<=12));
  const line=P.weaponCoverage(tube.weapon,tube.slot,s.hullClass,{x:5,y:20},90,{cols:40,rows:40});
  assert.equal(line.length,10);assert.ok(line.every(c=>c.y===20&&c.x>5));
  const mars=ship('marsBattlecruiser'),nova=mars.components.find(c=>c.weapon?.kind==='nova');
  const n=P.weaponCoverage(nova.weapon,nova.slot,mars.hullClass,{x:50,y:50},0,{cols:100,rows:100});
  assert.ok(n.every(c=>Math.max(Math.abs(c.x-50),Math.abs(c.y-50))>6));assert.ok(n.every(c=>c.y<50));
});
