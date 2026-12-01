import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HULLS,COMPONENTS,COMPONENT_BY_ID,computeDesign,createDesign,addComponent,removeComponent,addToRoster,changeCount,setCount,setFree,setAvailability,setDesignLimits,updateDesignInfo,copyDesign,componentChoices,restrictedShipyardChanges,shipyardOf} from '../scripts/ships.mjs';
const fresh=()=>({resources:{supplyPoints:1000}});

test('catalogue: book and Into the Storm hulls, every component is wired to valid hulls',()=>{
 assert.equal(HULLS.filter(h=>!h.npc).length,36);assert.equal(HULLS.filter(h=>h.npc).length,25,'22 профиля книги + 2 заготовки ордена + крейсер Механикус');
 for(const c of COMPONENTS){assert.ok(c.hulls.length,c.id);assert.ok(Number.isFinite(c.power)&&Number.isFinite(c.space),c.id);}
});
test('a new design starts with one of every essential component and is valid on every hull',()=>{
 for(const hull of HULLS){
  const data=fresh(),d=createDesign(data,{hullId:hull.id});
  const calc=computeDesign(d,shipyardOf(data));
  assert.ok(calc.valid,`${hull.id}: ${calc.errors.join('; ')}`);
  assert.ok(calc.power.used<=calc.power.total&&calc.space.used<=calc.space.total);
 }
});
test('Sword frigate with two Sunsear batteries: dorsal slots, stats, abilities, cost',()=>{
 const data=fresh(),d=createDesign(data,{hullId:'sword',name:'Клинок'});
 addComponent(data,d.id,'sunsear');addComponent(data,d.id,'sunsear');
 const calc=computeDesign(d,shipyardOf(data));
 assert.ok(calc.valid,calc.errors.join('; '));
 assert.equal(calc.weapons.length,2);assert.ok(calc.weapons.every(w=>w.slot==='dorsal'));
 assert.equal(calc.abilities.filter(a=>a.weapon).length,2);
 assert.equal(calc.supplyCost,calc.shipPoints*5);
 assert.throws(()=>addComponent(data,d.id,'sunsear'),/Нет свободной/);
});
test('essentials replace each other; lances only in the prow of small hulls; broadside only on the sides',()=>{
 const data=fresh(),d=createDesign(data,{hullId:'hazeroth'});
 addComponent(data,d.id,'commandBridgeS');
 assert.equal(d.components.filter(r=>COMPONENT_BY_ID[r.componentId].category==='bridge').length,1);
 const lance=addComponent(data,d.id,'titanforge');assert.equal(lance.slot,'prow');
 const lunar=createDesign(data,{hullId:'lunar'});
 const side=addComponent(data,lunar.id,'marsBroadside');assert.ok(['port','starboard'].includes(side.slot));
});
test('space and power overflow are reported; GM limits fix them',()=>{
 const data=fresh(),d=createDesign(data,{hullId:'wayfarer'});
 for(let i=0;i<8;i++)d.components.push({uid:'b'+i,componentId:'barracks'});
 let calc=computeDesign(d,shipyardOf(data));
 assert.ok(calc.errors.some(e=>e.includes('пространства')));
 assert.throws(()=>setDesignLimits(data,d.id,{space:40},{isGM:false}),/ведущий/);
 setDesignLimits(data,d.id,{space:40,power:20},{isGM:true});
 calc=computeDesign(d,shipyardOf(data));
 assert.ok(!calc.errors.some(e=>e.includes('пространства')),calc.errors.join(';'));
});
test('Jericho carries its built-in main cargo hold: no space used, power required',()=>{
 const data=fresh(),d=createDesign(data,{hullId:'jericho'});
 const calc=computeDesign(d,shipyardOf(data));
 assert.ok(calc.features.some(f=>f.name==='Безопасное хранение'));
 assert.ok(calc.power.used>=2);
});
test('archeotech is hidden until the GM enables it',()=>{
 const data=fresh(),d=createDesign(data,{hullId:'lunar'});
 assert.ok(!componentChoices(d,shipyardOf(data)).some(c=>c.id==='teleportarium'));
 assert.throws(()=>addComponent(data,d.id,'teleportarium'),/ведущий/);
 setAvailability(data,'teleportarium',true,{isGM:true});
 addComponent(data,d.id,'teleportarium');
 setAvailability(data,'temple',false,{isGM:true});
 assert.throws(()=>addComponent(data,d.id,'temple'),/ведущий/);
});
test('roster: free by default, GM count, paid builds spend supply, losses logged, locked design',()=>{
 const data=fresh(),d=createDesign(data,{hullId:'sword'});
 const entry=addToRoster(data,d.id);
 assert.equal(entry.count,0);assert.ok(entry.free);
 assert.throws(()=>setCount(data,entry.id,100),/ведущий/);
 setCount(data,entry.id,100,{isGM:true});assert.equal(entry.count,100);
 changeCount(data,entry.id,2,{by:'Игрок'});assert.equal(data.resources.supplyPoints,1000,'бесплатно');
 setFree(data,entry.id,false,{isGM:true});
 const cost=computeDesign(d,shipyardOf(data)).supplyCost;
 changeCount(data,entry.id,1,{by:'Игрок'});
 assert.equal(data.resources.supplyPoints,1000-cost);assert.equal(entry.count,103);
 changeCount(data,entry.id,-5,{reason:'Бой у Тиранта',by:'Игрок'});assert.equal(entry.count,98);
 assert.equal(entry.log[0].reason,'Бой у Тиранта');
 assert.throws(()=>addComponent(data,d.id,'temple'),/закреплён/);
 assert.throws(()=>updateDesignInfo(data,d.id,{img:'x.webp'}),/ведущий/);
 updateDesignInfo(data,d.id,{img:'ships/sword.webp'},{isGM:true});assert.equal(d.img,'ships/sword.webp');
 const copy=copyDesign(data,d.id);addComponent(data,copy.id,'temple');
});
test('invalid design cannot enter the roster; non-GM edits of GM fields are detected',()=>{
 const data=fresh(),d=createDesign(data,{hullId:'sword'});
 removeComponent(data,d.id,d.components[0].uid);
 assert.throws(()=>addToRoster(data,d.id),/не готов/);
 const before=structuredClone(data);setAvailability(data,'teleportarium',true,{isGM:true});
 assert.deepEqual(restrictedShipyardChanges(before,data),['shipyard.availability']);
});
test('shipyard view: roster card, editor groups and GM availability list',async()=>{
 const {shipyardView}=await import('../scripts/shipyard-view.mjs');
 const data=fresh(),d=createDesign(data,{hullId:'lunar',name:'Гнев Трона'});addComponent(data,d.id,'titanforgeBattery');
 const e=addToRoster(data,d.id);setCount(data,e.id,12,{isGM:true});
 const v=shipyardView(data,{isGM:true,canEdit:true,designId:d.id});
 assert.equal(v.totalShips,12);assert.equal(v.roster[0].name,'Гнев Трона');
 assert.ok(v.roster[0].abilities.some(a=>a.weapon));
 assert.ok(v.editor.installed.some(p=>p.slots.length));
 assert.ok(v.editor.groups.some(g=>g.id==='macro'));
 assert.ok(v.availability.some(g=>g.items.some(i=>i.id==='teleportarium'&&!i.on)));
 const player=shipyardView(data,{isGM:false,canEdit:true,designId:d.id});
 assert.equal(player.editor.editable,false,'закреплён в ростере');assert.equal(player.availability.length,0);
});
test('Into the Storm hulls: Orion refuses armour, Secutor takes cruiser shields, Dragon Breath only in the prow',()=>{
 const data=fresh();const o=createDesign(data,{hullId:'orion'});
 assert.throws(()=>addComponent(data,o.id,'plating'),/не подходит|нельзя|не допускает/);
 assert.ok(computeDesign(o,shipyardOf(data)).features.some(f=>f.name==='Быстроходный корабль'));
 const sec=createDesign(data,{hullId:'secutor'});addComponent(data,sec.id,'voidShield2');
 assert.equal(computeDesign(sec,shipyardOf(data)).stats.shields,2);
 const ty=createDesign(data,{hullId:'tyrant'});const row=addComponent(data,ty.id,'dragonBreath');assert.equal(row.slot,'prow');
});
test('component numbers follow the ship-building reference',()=>{
 const C=Object.fromEntries(COMPONENTS.map(c=>[c.id,c]));
 assert.deepEqual([C.barracks.power,C.barracks.space,C.barracks.shipPoints],[2,4,2]);
 assert.deepEqual([C.masterBridge.power,C.masterBridge.space,C.masterBridge.shipPoints],[4,3,0]);
 assert.equal(C.starbreaker.weapon.damage,'1d10+2');
});
