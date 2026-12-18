import test from 'node:test';import assert from 'node:assert/strict';
import {computeHit,protectionAgainst,HIT_PROPS,DAMAGE_TYPES} from '../combat/zone-hit.mjs';
const arm=(v,p=false)=>({ordinary:[{value:v,primitive:p}],adds:[]});
test('броня, ББ и БВ: урон 12, броня 5, ББ 2, БВ 3 → 6 ран',()=>{
  const r=computeHit({damage:12,penetration:2,armor:arm(5),toughness:3,wounds:10});
  assert.equal(r.protection,3);assert.equal(r.loss,6);assert.equal(r.remaining,4);assert.equal(r.critical,false);
});
test('ББ больше брони не уходит ниже нуля',()=>assert.equal(protectionAgainst(arm(3),{penetration:9}),0));
test('части брони: лучшая обычная плюс добавки',()=>assert.equal(protectionAgainst({ordinary:[{value:4},{value:6}],adds:[{value:2}]},{}),8));
test('примитивное и разброс удваивают броню, примитивная броня делится',()=>{
  assert.equal(protectionAgainst(arm(4),{primitive:true}),8);assert.equal(protectionAgainst(arm(4),{scatterFar:true}),8);
  assert.equal(protectionAgainst(arm(5,true),{}),3);assert.equal(protectionAgainst(arm(5,true),{primitive:true}),5);
});
test('игнор брони и БВ',()=>{
  const r=computeHit({damage:10,penetration:0,armor:arm(8),toughness:4,wounds:20,flags:{ignoreArmor:true,ignoreToughness:true}});
  assert.equal(r.loss,10);
});
test('критический урон: раны уходят ниже нуля, тяжесть = на сколько',()=>{
  const r=computeHit({damage:12,penetration:0,armor:arm(0),toughness:2,wounds:4});
  assert.equal(r.loss,10);assert.equal(r.normalLoss,4);assert.equal(r.criticalLoss,6);assert.equal(r.remaining,-6);assert.equal(r.severity,6);assert.equal(r.critical,true);assert.equal(r.dead,false);
});
test('Каменная кожа вдвое режет только критическую часть',()=>{
  const r=computeHit({damage:12,armor:arm(0),toughness:2,wounds:4,stoneSkin:true});
  assert.equal(r.criticalLoss,3);assert.equal(r.remaining,-3);
});
test('тяжесть выше 10 — гибель; у НПС раны не уходят ниже нуля и это гибель',()=>{
  assert.equal(computeHit({damage:30,armor:arm(0),toughness:0,wounds:2}).dead,true);
  const n=computeHit({damage:30,armor:arm(0),toughness:0,wounds:5,npc:true});
  assert.equal(n.remaining,0);assert.equal(n.dead,true);assert.equal(n.severity,0);
  assert.equal(computeHit({damage:2,armor:arm(5),toughness:3,wounds:5,npc:true}).dead,false);
});
test('справочники',()=>{assert.equal(DAMAGE_TYPES.length,4);assert.ok(HIT_PROPS.some(p=>p.id==='toxic'&&!p.calc));});
test('фигурка «Бастион» — просто модель: кнопки зон есть, чисел брони и меток ран нет',async()=>{
  const {renderFigure,DEFAULT_FIGURE_STYLE}=await import('../defenses/figure-styles.mjs');const {figureModel}=await import('../defenses/figure-model.mjs');
  const ids=['head','body','rightArm','leftArm','rightLeg','leftLeg'];
  const svg=renderFigure(DEFAULT_FIGURE_STYLE,figureModel({zones:ids.map(id=>({id,name:id,rating:3})),toughnessBonus:3,wounds:{value:5,max:14},history:[{zone:'body',loss:3}]}));
  assert.equal(DEFAULT_FIGURE_STYLE,'bastion');assert.equal((svg.match(/data-fig-zone=/g)||[]).length,6);
  assert.equal(svg.includes('<text'),false);assert.ok(svg.includes('kor-wound'));
});
