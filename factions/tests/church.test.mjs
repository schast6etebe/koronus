import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../scripts/church.mjs';

const rel=(o)=>({relations:Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='object'?v:{level:v}]))});

test('лимит веры: храмы и уровни, максимум 30',()=>{
  assert.equal(C.faithLimit(rel({ecclesiarchy:0}),0),0);
  assert.equal(C.faithLimit(rel({ecclesiarchy:2}),1),15);
  assert.equal(C.faithLimit(rel({ecclesiarchy:3}),9),30);
  assert.equal(C.faithLimit(rel({ecclesiarchy:-2}),2),10);
});
test('вера: не выше лимита, поступок на −1 вдвое меньше, отлучение обнуляет',()=>{
  const d=rel({ecclesiarchy:1});C.addFaith(d,9,{temples:0});assert.equal(C.faithOf(d),5);
  C.addFaith(d,-2);assert.equal(C.faithOf(d),3);C.addFaith(d,-10);assert.equal(C.faithOf(d),0);
  const m=rel({ecclesiarchy:-1});C.addFaith(m,3,{temples:2,deed:true});assert.equal(C.faithOf(m),1);
  const x=rel({ecclesiarchy:-3});C.addFaith(x,5,{temples:4});assert.equal(C.faithOf(x),0);
});
test('доход за цикл: +1 за храм',()=>{const d=rel({ecclesiarchy:1});assert.equal(C.cycleFaith(d,2),2);assert.equal(C.faithOf(d),2);});
test('чудеса: уровень и цена',()=>{
  const d=rel({ecclesiarchy:1});d.church={faith:4};
  assert.equal(C.miracleBlock(d,'bless'),'');
  assert.match(C.miracleBlock(d,'act'),/5 веры/);
  assert.match(C.miracleBlock(d,'martyrs'),/\+2/);
  C.spendFaith(d,'bless');assert.equal(C.faithOf(d),1);
});
test('мораль −1 при вере < 10',()=>{const d=rel({ecclesiarchy:-1});assert.equal(C.ecclMoralePct(d),-5);d.church={faith:12};assert.equal(C.ecclMoralePct(d),0);});
test('сила Инквизиции С',()=>{
  const d=rel({inquisition:2});d.inquisition={suspicion:-6};assert.equal(C.strengthOf(d),6);
  d.inquisition.suspicion=3;assert.equal(C.strengthOf(d),0);
  const e=rel({inquisition:-2});e.inquisition={suspicion:5};assert.equal(C.strengthOf(e),5);assert.equal(C.inqInitiative(e),-5);
  assert.equal(C.factionMoralePct(rel({inquisition:1,ecclesiarchy:-1})),-5);
});
test('подозрение: +4 → −1, +10 → −3, отметка связи',()=>{
  const d=rel({inquisition:1});d.inquisition={suspicion:3};
  const l=C.changeSuspicion(d,1,'тест').lines;assert.equal(d.relations.inquisition.level,-1);assert.ok(d.inquisition.marked);assert.ok(l.length>=2);
  C.changeSuspicion(d,20);assert.equal(C.suspicionOf(d),10);assert.equal(d.relations.inquisition.level,-3);
});
test('выключено не у Вольных торговцев',()=>{const d={factionType:'orks',...rel({inquisition:-2})};d.inquisition={suspicion:5};assert.equal(C.strengthOf(d),0);assert.equal(C.changeSuspicion(d,3).lines.length,0);});
test('триггеры смены отношений: Хаос +2, ксеносы +1 один раз, отлучение',()=>{
  const before=rel({chaos:0,eldar:1,ecclesiarchy:-2}),after=rel({chaos:{level:0,link:true},eldar:2,ecclesiarchy:-3});after.church={faith:7};
  C.relationChangeEffects(before,after);
  assert.equal(C.suspicionOf(after),3);assert.equal(C.faithOf(after),0);assert.equal(after.relations.inquisition.level,-1);
  C.relationChangeEffects(after,structuredClone(after));assert.equal(C.suspicionOf(after),3);
});
test('защищённая фракция при Инквизиции +3',()=>{
  const d=rel({inquisition:3,arbites:-2});d.inquisition={suspicion:-8,protected:'arbites'};
  C.relationChangeEffects(d,d);assert.equal(d.relations.arbites.level,1);
});
test('конфискация и пожертвование',()=>{
  const d=rel({inquisition:-3});d.inquisition={suspicion:10};assert.equal(C.inqConfiscationPct(d),-15);
  d.resources={supplyPoints:60};C.donate(d,2);assert.equal(d.resources.supplyPoints,10);assert.equal(C.suspicionOf(d),9);
  assert.throws(()=>C.donate(d,2),/уже/);
});
test('вид карточек',()=>{const v=C.churchView(rel({ecclesiarchy:2}),{temples:1});assert.equal(v.limit,15);assert.equal(v.miracles.filter(m=>m.open).length,6);assert.ok(v.inq.enabled);});
