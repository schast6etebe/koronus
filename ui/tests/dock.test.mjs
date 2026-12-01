import test from 'node:test';
import assert from 'node:assert/strict';
import {battleKind,battleRows,concernsUser,battleOwnership,dockState} from '../dock-model.mjs';
import {S,inScene,inSceneSync,sceneCombat,_resetSceneContext} from '../../core/scene-context.mjs';

const gm={id:'gm',isGM:true},p1={id:'p1',isGM:false},p2={id:'p2',isGM:false};
const scene=(id,flags,extra={})=>({id,name:id,flags:{koronus:flags},ownership:{default:0},tokens:[],...extra});
const journals=new Map([['j1',{ownership:{p1:3}}],['j2',{ownership:{p2:3}}]]);

test('dock: battle kinds and who sees what',()=>{
  const map=scene('Карта',{strategy:{turn:4}}),
    tac=scene('Бой',{battleSetup:{sides:{a:{userId:'p1'},b:{userId:'p2'}}},battleActive:true}),
    space=scene('Космос',{spaceBattle:{state:'setup',sides:{a:{journalId:'j1'},b:{journalId:'j2'}}}}),
    other=scene('Город',{}),
    foreign=scene('Чужой бой',{battleSetup:{sides:{a:{userId:'x'},b:{userId:'y'}}}});
  assert.equal(battleKind(map),'strategy');assert.equal(battleKind(tac),'tactical');assert.equal(battleKind(space),'space');assert.equal(battleKind(other),null);
  const all=battleRows([tac,other,space,map,foreign],gm,{journals,viewedId:'Бой'});
  assert.deepEqual(all.map(r=>r.id),['Карта','Бой','Космос','Чужой бой']);
  assert.ok(all.find(r=>r.id==='Бой').viewed&&all.find(r=>r.id==='Бой').live);
  assert.equal(all.find(r=>r.id==='Карта').status,'ход 4');
  const mine=battleRows([tac,space,map,foreign],p1,{journals});
  assert.deepEqual(mine.map(r=>r.id),['Бой','Космос'],'игрок видит только бои своей фракции');
  assert.ok(concernsUser(scene('Карта2',{strategy:{}},{ownership:{default:0,p1:2}}),p1),'наблюдатель сцены видит её');
  const tok=scene('Т',{battleSetup:{sides:{}}},{tokens:[{actor:{ownership:{p2:3}}}]});
  assert.ok(concernsUser(tok,p2)&&!concernsUser(tok,p1),'владелец отряда на сцене видит бой');
});

test('dock: ownership for battle sides and stored window state',()=>{
  assert.deepEqual(battleOwnership({default:0,p1:3},['p1','p2',null]),{default:0,p1:3,p2:2});
  assert.deepEqual(dockState('{"collapsed":true,"left":-5,"bottom":40,"closed":["gm",3]}'),{collapsed:true,left:0,bottom:40,closed:['gm']});
  assert.deepEqual(dockState('not json'),{collapsed:false,left:8,bottom:8,closed:[]});
});

test('scene context: jobs on other scenes run one by one, the viewed scene stays the default',async()=>{
  _resetSceneContext();
  const viewed={id:'v'},a={id:'a'},b={id:'b'};
  globalThis.canvas={scene:viewed};
  globalThis.game={combats:{contents:[{id:'c1',scene:a},{id:'c2',scene:b}]},combat:{id:'cv',scene:viewed}};
  assert.equal(S(),viewed);
  const log=[];
  const job=(sc,name)=>inScene(sc,async()=>{log.push(`${name}:${S().id}`);await new Promise(r=>setTimeout(r,5));log.push(`${name}:${S().id}:${sceneCombat().id}`);});
  await Promise.all([job(a,'1'),job(b,'2'),job(a,'3')]);
  assert.deepEqual(log,['1:a','1:a:c1','2:b','2:b:c2','3:a','3:a:c1']);
  assert.equal(S(),viewed);assert.equal(sceneCombat().id,'cv');
  assert.equal(inSceneSync(b,()=>S().id),'b');assert.equal(S(),viewed);
  await assert.rejects(inScene(a,async()=>{throw new Error('x');}));
  assert.equal(await inScene(b,()=>S().id),'b','очередь не ломается после ошибки');
  delete globalThis.canvas;delete globalThis.game;_resetSceneContext();
});
