import assert from 'node:assert/strict';
import {cubeDistance,roundCube,partialHexPath} from '../scripts/hex.mjs';
import {computeArmor,makeUnit} from '../scripts/rules.mjs';
assert.equal(cubeDistance({q:0,r:0,s:0},{q:5,r:-2,s:-3}),5);
assert.deepEqual(partialHexPath({q:0,r:0,s:0},{q:5,r:0,s:-5},3),{q:3,r:0,s:-3});
assert.deepEqual(partialHexPath({q:0,r:0,s:0},{q:5,r:0,s:-5},20),{q:5,r:0,s:-5});
assert.deepEqual(partialHexPath({q:0,r:0,s:0},{q:5,r:0,s:-5},0),{q:0,r:0,s:0});
assert.equal(computeArmor(4),4);assert.equal(makeUnit({basePower:4}).armor,0,'пехота без снаряжения — броня 0');assert.equal(makeUnit({basePower:4,kind:'mediumTank'}).armor,4);

// End-to-end movement hook with a minimal hex-grid implementation.
const hooks=new Map(),MOD='koronus';
const unit=makeUnit({faction:'rt1',movement:3,maxHp:50,hp:50});
const turn={round:1,ap:2,moves:0,attacked:false};
const actor={id:'a',getFlag:(ns,key)=>ns===MOD&&key==='unit'?unit:null};
const doc={x:0,y:0,width:1,height:1,elevation:0,actor,getFlag:(ns,key)=>key==='turn'?turn:null};
const sceneFlags={battleActive:true,round:1};
const grid={isHexagonal:true,size:100,sizeX:100,sizeY:100,
  pointToCube:({x,y})=>{const q=Math.round((x-50)/100),r=Math.round((y-50)/100);return {q,r,s:-q-r};},
  cubeToOffset:c=>({i:c.q,j:c.r}),getTopLeftPoint:({i,j})=>({x:i*100,y:j*100})};
globalThis.canvas={ready:true,grid,scene:{getFlag:(ns,key)=>sceneFlags[key],regions:[]}};
globalThis.game={koronus:{battle:{}},user:{isGM:true},actors:{contents:[]},modules:new Map([[MOD,{}]])};
globalThis.foundry={utils:{setProperty:(obj,path,value)=>{const parts=path.split('.');let t=obj;for(const p of parts.slice(0,-1))t=t[p]??={};t[parts.at(-1)]=value}},applications:{api:{ApplicationV2:class{},HandlebarsApplicationMixin:x=>x,DialogV2:{}}}};
globalThis.CONST={};globalThis.ui={notifications:{warn:()=>{},info:()=>{}}};globalThis.Hooks={on:(k,f)=>hooks.set(k,f),once:()=>{}};
await import('../scripts/main.mjs');
const pre=hooks.get('preUpdateToken');assert.equal(typeof pre,'function');
const far={x:500,y:0};pre(doc,far,{},'gm');
assert.equal(far.x,300,'distance 5 must clamp to 3 hexes');
assert.equal(far.flags[MOD].turn.ap,1);
assert.equal(far.flags[MOD].turn.moves,1);
Object.assign(doc,{x:far.x,y:far.y});Object.assign(turn,far.flags[MOD].turn);
const second={x:500,y:0};pre(doc,second,{},'gm');
assert.equal(second.x,400,'second movement is half (floor 3/2 = 1)');
assert.equal(second.flags[MOD].turn.ap,0);
assert.equal(second.flags[MOD].turn.moves,2);
console.log('Hex 5→3, second 2→1, AP consumption and armor 4: passed');

