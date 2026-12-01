import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {RT_ROSTER,templatesForFaction,templateToUnit} from '../scripts/roster.mjs';
import {makeUnit} from '../scripts/rules.mjs';
import {openTalents,assigned,modifier} from '../../core/talents.mjs';
import {fireStyle} from '../scripts/combat-fx.mjs';

test('all 19 trader profiles have separate art and usable statistics in each dynasty',()=>{
 assert.equal(new Set(RT_ROSTER.map(p=>p.img)).size,19);
 for(const faction of ['rt1','rt2','rt3']){
  assert.equal(templatesForFaction(faction).filter(t=>!t.relation&&!t.dynasty).length,19);
  assert.equal(templatesForFaction(faction).filter(t=>t.dynasty===faction).length,3);
  for(const t of RT_ROSTER){
   assert.ok(fs.existsSync(new URL(t.img.replace('systems/koronus/battle/','../'),import.meta.url)));
   const u=makeUnit(templateToUnit(t,faction));assert.ok(u.hp>0&&u.weapon.range>0&&u.movement>0);
  }
 }
 assert.notEqual(fireStyle('Мельтаганы').color,fireStyle('Орудие Бейнблейда').color);
});

test('V14 single drag uses the same obstructed route for preview, ruler and native waypoints; cancellation clears preview',async()=>{
 const init=[],on=new Map();
 class Base {
  _getDragWaypointPosition(current,change){return {...current,...change};}
  _prepareDragLeftDropUpdates(e){return Object.values(e.interactionData.contexts)[0].foundPath.slice(1);}
  _finalizeDragLeft(){}
 }
 globalThis.CONFIG={Token:{objectClass:Base}};
 globalThis.foundry={applications:{api:{ApplicationV2:class{},HandlebarsApplicationMixin:x=>x,DialogV2:{}}}};
 globalThis.Hooks={on:(k,f)=>on.set(k,f),once:(k,f)=>{if(k==='init')init.push(f);}};
 globalThis.game={koronus:{battle:{}},user:{isGM:true},settings:{register(){}},keybindings:{register(){}}};
 const unit=makeUnit({movement:4,hp:50});const actor={id:'a',getFlag:(_s,k)=>k==='unit'?unit:null};
 const doc={id:'a',actorId:'a',actor,x:0,y:0,width:1,height:1,movementAction:'walk',getFlag:()=>null};
 const obstacle={id:'b',actorId:'b',x:100,y:0,width:1,height:1};
 globalThis.canvas={ready:false,grid:{isHexagonal:true,size:100,sizeX:100,sizeY:100,pointToCube:({x,y})=>{const q=Math.round((x-50)/100),r=Math.round((y-50)/100);return {q,r,s:-q-r};},cubeToOffset:({q,r})=>({i:q,j:r}),getTopLeftPoint:({i,j})=>({x:i*100,y:j*100})},scene:{tokens:[doc,obstacle],regions:[],getFlag:(_s,k)=>({battleActive:true,round:1})[k]}};
 await import('../scripts/main.mjs');for(const cb of init)cb();
 const t=new CONFIG.Token.objectClass();Object.assign(t,{document:doc,actor});
 const lines=[];
 class Graphics{
  clear(){return this;} destroy(){this.destroyed=true;}
  poly(){return this;} circle(){return this;} fill(){return this;}
  moveTo(x,y){this.start={x,y};return this;} lineTo(x,y){this.end={x,y};return this;}
  stroke(style){lines.push({start:this.start,end:this.end,...style});return this;}
 }
 globalThis.PIXI={Graphics};canvas.ready=true;canvas.interface={addChild(){}};
 canvas.grid.getVertices=()=>[{x:0,y:0},{x:1,y:0},{x:1,y:1}];
 const enemy={id:'enemy',isVisible:true,actor:{getFlag:()=>({...unit,faction:'orks'})},document:{x:700,y:0,width:1,height:1},center:{x:750,y:50}};
 canvas.tokens={controlled:[],placeables:[enemy]};
 const destination=t._getDragWaypointPosition(doc,{x:300,y:0});
 assert.deepEqual([destination.x,destination.y],[300,0]);
 const route=t.findMovementPath([doc,destination],{}).result;
 assert.ok(lines.some(l=>l.color===0x58e1ff&&l.end.x===350&&l.end.y===50),'route ends at the preview position');
 assert.ok(lines.some(l=>l.color===0x54f297),'enemy reachable only from proposed cell is outlined');
 doc.object={checkCollision:(_p,config)=>config.type==='sight'};
 t._getDragWaypointPosition(doc,{x:200,y:100});assert.ok(lines.some(l=>l.color===0xee635c),'blocked line of fire');
 t._getDragWaypointPosition(doc,{x:300,y:0});
 assert.equal(route.length,5);assert.ok(!route.some(p=>p.x===100&&p.y===0));
 const ctx={token:t,origin:{x:0,y:0},destination,foundPath:[],searchId:0};
 const e={interactionData:{contexts:{a:ctx}}};
 assert.deepEqual(t._prepareDragLeftDropUpdates(e).map(p=>[p.x,p.y]),route.slice(1).map(p=>[p.x,p.y]));
 t._finalizeDragLeft(e);assert.equal(t._korDrag,undefined);
});

test('talent gear assigns and removes a world effect for both actor and tactical unit',async()=>{
 let form;
 globalThis.foundry={utils:{escapeHTML:x=>x},applications:{api:{DialogV2:{wait:f=>{form=f;}}}}};
 globalThis.game={user:{},items:[{id:'demo',name:'Дополнительная броня',type:'talent',testUserPermission:()=>true,system:{effect:'armor',value:3,notes:'Броня'}}]};
 for(const unit of [null,{}]){
  const values={};if(unit)unit.talents=values;
  const actor={isOwner:true,getFlag:(_s,k)=>k==='unit'?unit:values,update:async patch=>{
   const [path,v]=Object.entries(patch)[0];assert.ok(path.startsWith(unit?'flags.koronus.unit.talents.':'flags.koronus.talents.'));
   const key=path.split('.').at(-1);if(key.startsWith('-='))delete values[key.slice(2)];else values[key]=v;
  }};
  openTalents(actor);assert.match(form.content,/Дополнительная броня/);
  let click,pressed;
  const b={dataset:{talent:'worlddemo'},addEventListener:(_,fn)=>click=fn,setAttribute:(_,v)=>pressed=v};
  form.render(null,{element:{querySelectorAll:()=>[b]}});
  await click();assert.equal(modifier(assigned(actor),'armor'),3);assert.equal(pressed,'true');
  await click();assert.equal(modifier(assigned(actor),'armor'),0);assert.equal(pressed,'false');
 }
});

