import test from 'node:test';import assert from 'node:assert/strict';
import {breachStep,holderOf,heroesKilled,BREACH_TURNS,cryptPost} from './breach.mjs';
const mk=()=>({turn:1,grid:{cols:10,rows:10},terrain:Array(100).fill('p'),regions:[],secret:{tomb:5},finale:{}});
const army=(id,hex,n=1)=>({id,name:id,hex,units:Array.from({length:n},()=>({hp:10,status:'active'}))});
const kit=()=>({templates:[{id:'g',kind:'infantry'}],priceOf:()=>1,makeUnit:t=>({templateId:t.id,kind:'infantry',hp:10,maxHp:10})});
test('взлом: старт, пауза при споре, подсказка раз в 3 хода, выход через 2 хода',()=>{
  const map=mk(),all=[];const say=(j,t)=>all.push([j,t]);
  let forces=[{jid:'A',armies:[army('a1',5)]},{jid:'B',armies:[army('b1',9)]}];
  breachStep(map,forces,{located:j=>j==='A',makeKit:kit,say,sayAll:t=>all.push(['*',t])});
  assert.equal(map.finale.breach.holder,'A');assert.equal(cryptPost(map).garrison.units.length,3);
  for(let i=0;i<BREACH_TURNS;i++){map.turn++;breachStep(map,forces,{located:()=>true,makeKit:kit,say,sayAll:t=>all.push(['*',t])});}
  assert.ok(map.finale.inside);assert.equal(all.filter(x=>x[0]==='*'&&/что-то происходит/.test(x[1])).length,2);
  breachStep(map,forces,{say,sayAll:()=>{}});assert.ok(map.finale.inside);
  breachStep(map,forces,{say,sayAll:()=>{}});assert.equal(map.finale.artifact.carrier.jid,'A');});
test('герои заперты, свои вернули точку — выходят сразу; убили — выходит победитель',()=>{
  const map=mk();map.finale={breach:{holder:'A',progress:8,post:null},inside:{jid:'A',held:1,trapped:false},opened:true};
  let forces=[{jid:'B',armies:[army('b1',5)]}];
  breachStep(map,forces,{});assert.equal(map.finale.inside.trapped,true);
  forces=[{jid:'A',armies:[army('a2',5)]}];breachStep(map,forces,{});assert.equal(map.finale.artifact.carrier.id,'a2');
  const m2=mk();m2.finale={breach:{holder:'A',progress:8},inside:{jid:'A',held:0,trapped:true},opened:true};heroesKilled(m2,'B');
  assert.equal(m2.finale.inside.jid,'B');assert.equal(holderOf(m2,[{jid:'B',armies:[army('b',5)]},{jid:'C',armies:[army('c',5)]}]),null);});
