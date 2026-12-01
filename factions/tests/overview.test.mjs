import test from 'node:test';
import assert from 'node:assert/strict';
import {overviewView,moodOf,crestSvg} from '../scripts/overview.mjs';
import {shipName} from '../scripts/ship-names.mjs';
import {updateRouteNode,removeRouteNode,moveRouteNode} from '../scripts/model.mjs';

test('витрина: тема по типу, настроение по делам, плитки', ()=>{
  const data={factionType:'orks',resources:{teeth:30,supplyPoints:5},orkMechanics:{waaaghLevel:4},route:[{id:'start',name:'A',status:'start'},{id:'b',name:'B',status:'current'}],relations:{tau:{level:2},chaos:{level:-3}}};
  const v=overviewView({data,name:'Вааагх Гарзога',armies:[{name:'Орда',hpPct:80,moralePct:70,size:5,engaged:'b1',region:'Пустошь'}],fleets:[]});
  assert.equal(v.theme.accent,'#8fd14f');assert.equal(v.mood.key,'war');assert.equal(v.special.value,4);
  assert.equal(v.tiles[0].label,'Зубы');assert.equal(v.allies[0].name,'Тау');assert.equal(v.enemies[0].lv,'-3');
  assert.ok(v.crest.startsWith('<svg'));
  assert.equal(moodOf({type:'rogue-trader',engaged:0,supply:2}).key,'need');
  assert.equal(moodOf({type:'rogue-trader',engaged:0,supply:50,armyHp:30}).key,'wounds');
  assert.equal(moodOf({type:'rogue-trader',engaged:0,supply:50,worlds:3}).key,'glory');
  assert.ok(crestSvg('chaos','Чёрный Легион').includes('>ЧЛ<'));
});

test('имена кораблей без повторов', ()=>{
  const t=new Set();for(let i=0;i<50;i++){const n=shipName(t);assert.ok(!t.has(n));t.add(n);}
  assert.match(shipName(new Set(),()=>0),/^«Гнев Терры»$/);
});

test('путь: переименовать, сдвинуть, удалить систему', ()=>{
  const data={route:[{id:'start',name:'S',status:'start'},{id:'a',name:'A',status:'supply'},{id:'b',name:'B',status:'current'}],shipyard:{fleets:[{id:'f',location:'b'}]}};
  updateRouteNode(data,'start',{name:'Порт-Странствие'});assert.equal(data.route[0].name,'Порт-Странствие');
  moveRouteNode(data,'b',-1);assert.deepEqual(data.route.map(n=>n.id),['start','b','a']);assert.throws(()=>moveRouteNode(data,'b',-1));
  removeRouteNode(data,'b');assert.equal(data.shipyard.fleets[0].location,'start');
  assert.throws(()=>removeRouteNode(data,'start'),/Стартовую/);
});
