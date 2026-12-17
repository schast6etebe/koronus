import test from 'node:test';
import assert from 'node:assert/strict';
import {SHIP_ROLES,DYNASTY_ROLES,addNpc,removeNpc,saveRoles,rolesView,addCustomRole,removeCustomRole} from '../scripts/roles.mjs';
import {normalizeWorld,worldSvg,upsertWorld,deleteWorld,toggleWorldLock,worldsView,WORLD_PARAMS} from '../scripts/worlds.mjs';

test('должности: персонаж из списка или имя, НПС освобождает должность при удалении', ()=>{
  const data={};const npc=addNpc(data,{name:'Магос Векс'});
  saveRoles(data,{'ship:enginseer':`n:${npc.id}`,'shipn:helmsman':'Рулевой Корр','dyn:heir':'a:act1'});
  const v=rolesView(data,{members:[{id:'act1',name:'Леди Илона'}],crew:[]});
  assert.equal(v.ship.find(r=>r.key==='enginseer').shown,'Магос Векс');
  assert.equal(v.ship.find(r=>r.key==='helmsman').shown,'Рулевой Корр');
  assert.equal(v.dynasty.find(r=>r.key==='heir').shown,'Леди Илона');
  assert.equal(v.filledShip,2);
  removeNpc(data,npc.id);assert.equal(data.shipRoles.enginseer.holder,'');
  assert.ok(SHIP_ROLES.length>=20&&DYNASTY_ROLES.length>=10);
});

test('свои должности и замок ведущего', ()=>{
  const data={};const r=addCustomRole(data,'Хранитель зверинца');
  saveRoles(data,{[`cusn:${r.id}`]:'Гарт'});assert.equal(rolesView(data).custom[0].shown,'Гарт');
  data.teamLocked=true;
  assert.throws(()=>addNpc(data,{name:'X'}),/закрыт/);assert.throws(()=>saveRoles(data,{}),/закрыт/);
  addNpc(data,{name:'X'},{isGM:true});removeCustomRole(data,r.id,{isGM:true});assert.equal(data.customRoles.length,0);
});

test('мир: значения по умолчанию, картинка зависит от параметров, замок', ()=>{
  const old=normalizeWorld({id:'x',name:'Старый',description:'d'});assert.equal(old.cls,'civilised');assert.equal(old.danger,'2');
  const hive=worldSvg({id:'h',name:'Улей',cls:'hive',rings:'3',moons:'2'}),plain=worldSvg({id:'h',name:'Улей',cls:'agri',rings:'0',moons:'0'});
  assert.ok(hive.startsWith('<svg')&&hive!==plain);
  assert.equal(worldSvg({id:'h',name:'Улей'}),worldSvg({id:'h',name:'Улей'}),'одна и та же картинка при каждом показе');
  assert.ok((hive.match(/<circle[^>]*fill="#cfefff"/g)||[]).length===2,'два спутника');
  const data={};const w=upsertWorld(data,{name:'Дамар',cls:'forge',danger:'9'});assert.equal(w.danger,'2','неверное значение — по умолчанию');
  toggleWorldLock(data,w.id,{isGM:true});
  assert.throws(()=>upsertWorld(data,{id:w.id,name:'Другое'}),/закрыт/);assert.throws(()=>deleteWorld(data,w.id),/закрыт/);
  assert.throws(()=>toggleWorldLock(data,w.id),/ведущий/);
  upsertWorld(data,{id:w.id,name:'Другое'},{isGM:true});assert.equal(data.worlds[0].locked,true);
  const v=worldsView(data,{canEdit:true});assert.equal(v[0].editable,false);assert.equal(v[0].chips.length,Object.keys(WORLD_PARAMS).length-4,'без опасности и пустых особенностей');
  assert.equal(worldsView(data,{canEdit:true,isGM:true})[0].editable,true);
});

test('корабельные должности: у каждой есть преимущество из книги, ранг и описание', async ()=>{
  const {SHIP_ROLES,rolesView}=await import('../scripts/roles.mjs');
  assert.equal(SHIP_ROLES.length,22);
  assert.ok(SHIP_ROLES.every(r=>r.benefit&&r.desc&&r.rank>=1&&r.rank<=4));
  assert.match(SHIP_ROLES.find(r=>r.key==='captain').benefit,/Ни шагу назад/);
  const v=rolesView({});assert.equal(v.ship.find(r=>r.key==='navigator').title,'Проводник по Варпу');assert.equal(v.ship[0].rank,'Первый ранг');
});

test('мир 0.123.2: до трёх особенностей, всё на поверхности крутится вместе с ней', ()=>{
  const svg=worldSvg({id:'s',name:'Шрам',cls:'war',feature:'scar',feature2:'ruins',feature3:'shield',population:'dense'});
  assert.ok(svg.includes('stroke="#ff6a2b"'),'шрам');assert.ok(svg.includes('stroke="#7fff9e"'),'руины');assert.ok(svg.includes('stroke-dasharray="7 3 2 3"'),'щит');
  const surface=svg.split('class="gwd-holo-surface"');
  assert.ok(surface.length>=3,'огни городов — в своём вращающемся слое');
  assert.ok(surface[1].includes('#ff6a2b')&&surface[1].includes('#ff5a3c'),'шрам и пожары внутри вращающейся поверхности');
  assert.ok(svg.includes('night'),'огни только на ночной стороне');
});
