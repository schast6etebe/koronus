import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
let part=true;
globalThis.foundry={utils:{randomID:()=>'1',setProperty(){}}};
globalThis.game={settings:{settings:new Map([['koronus.partOnlyWar',{}]]),get:(m,k)=>k==='partOnlyWar'?part:undefined}};
globalThis.Hooks={once(){},on(){}};
const {owAllowed,owPartOn}=await import('../origins/only-war-careers.mjs');
const {owStartXpDeltas,owStartXp}=await import('../origins/only-war-regiment.mjs');
const mk=(career,flag)=>{const sys=explorer();sys.bio.originPath={career:{value:career}};return {system:sys,getFlag:(n,k)=>k==='owEnabled'?flag:undefined};};
test('0.150.0: галочка Only War открывает специальности только отмеченным персонажам',()=>{
  part=true;assert.ok(owPartOn());
  assert.equal(owAllowed(mk('Вольный торговец',undefined)),false);
  assert.equal(owAllowed(mk('Вольный торговец',true)),true);
  assert.equal(owAllowed(mk('Стрелок',undefined)),true,'у старых персонажей со специальностью Only War включено само');
});
test('0.150.0: выключенная часть Only War закрывает галочку',()=>{
  part=false;assert.equal(owPartOn(),false);assert.equal(owAllowed(mk('Вольный торговец',true)),false);part=true;
});
test('0.150.0: стартовый опыт Only War — 2000 заложено + 600 (300) на траты',()=>{
  const g=owStartXpDeltas('Стрелок'),s=owStartXpDeltas('Комиссар');
  assert.equal(5000+g.total,2600);assert.equal(4500+g.used,2000);
  assert.equal(5000+s.total,2300);assert.equal(owStartXp('Комиссар'),300);
  assert.equal(5000+g.total-(4500+g.used),600);assert.equal(5000+s.total-(4500+s.used),300);
});
