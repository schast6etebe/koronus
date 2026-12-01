import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../scripts/ground.mjs';
import {groundView} from '../scripts/ground-view.mjs';

const trader=()=>({factionType:'rogue-trader',resources:{supplyPoints:100}});
test('designs come from roster templates: stats are automatic, no manual input',()=>{
  const data=trader(),t=G.templateChoices(data)[0];
  const d=G.createDesign(data,{templateId:t.id,author:'Игрок'});
  assert.equal(d.name,t.name);assert.equal(d.img,t.img);
  const s=G.designStats(data,d);assert.ok(s.chips.find(c=>c.label==='Хиты').value>0);assert.equal(s.chips.find(c=>c.label==='Оружие').value,t.weapon.name);
  assert.throws(()=>G.createDesign(data,{templateId:'ork-boyz'}),/нет в ростере/);
  G.updateDesign(data,d.id,{name:'Штурмовая рота'});assert.equal(d.name,'Штурмовая рота');
  const other=G.templateChoices(data)[1];G.updateDesign(data,d.id,{templateId:other.id});assert.equal(d.templateId,other.id);assert.equal(d.name,'Штурмовая рота','своё название сохраняется');
});
test('roster: free top-up by default, paid recruitment spends supply, locked fields, reserve and write-off',()=>{
  const data=trader(),t=G.templateChoices(data)[0],d=G.createDesign(data,{templateId:t.id}),e=G.addToRoster(data,d.id);
  assert.throws(()=>G.addToRoster(data,d.id),/уже в ростере/);
  G.addUnits(data,e.id,3);assert.equal(G.barracksOf(data).reserve.length,3);assert.equal(data.resources.supplyPoints,100);
  assert.throws(()=>G.setFree(data,e.id,false),/ведущий/);G.setFree(data,e.id,false,{isGM:true});
  const out=G.addUnits(data,e.id,2);assert.equal(out.cost,2*G.priceOf(data,t));assert.equal(data.resources.supplyPoints,100-out.cost);
  assert.throws(()=>G.addUnits(data,e.id,100),/Нужно/);
  assert.throws(()=>G.updateDesign(data,d.id,{name:'X'}),/ведущий/);G.updateDesign(data,d.id,{notes:'заметка'});
  assert.throws(()=>G.updateDesign(data,d.id,{templateId:G.templateChoices(data)[1].id},{isGM:true}),/новый проект/);
  G.removeReserve(data,e.id,1,{reason:'Потери'});assert.equal(G.barracksOf(data).reserve.length,4);
  const taken=G.takeFromReserve(data,d.id,2);assert.equal(taken.length,2);assert.equal(G.barracksOf(data).reserve.length,2);
  assert.throws(()=>G.deleteDesign(data,d.id,{isGM:true}),/резерве/);
  assert.equal(G.barracksOf(data).roster[0].log[0].reason,'Потери');
});
test('GM availability, prices and chaos tiers; deployed counts; restricted player changes',()=>{
  const data=trader(),t=G.templateChoices(data)[0];
  G.setAvailability(data,t.id,false,{isGM:true});assert.ok(!G.templateChoices(data).includes(t));assert.ok(G.templateChoices(data,{isGM:true}).includes(t));
  assert.throws(()=>G.createDesign(data,{templateId:t.id}),/закрыт/);
  G.setPrices(data,{[t.id]:7},{isGM:true});assert.equal(G.priceOf(data,t),7);
  const chaos={factionType:'chaos',chaosMechanics:{taintLevel:1500}};
  assert.ok(G.templateChoices(chaos).every(x=>(x.tier||1)<=1));
  assert.deepEqual(G.deployedCounts({s1:{armies:[{units:[{designId:'a',hp:5},{designId:'a',hp:0},{designId:'b',hp:3}]}]}}),{a:1,b:1});
  // Игрок не может открыть шаблон, поменять цену или набрать платно без оплаты.
  const prev=trader(),d=G.createDesign(prev,{templateId:G.templateChoices(prev)[1].id}),e=G.addToRoster(prev,d.id);e.free=false;
  const cheat=structuredClone(prev);G.barracksOf(cheat).reserve.push(G.unitFromDesign(cheat,d));
  assert.deepEqual(G.restrictedGroundChanges(prev,cheat),['barracks.reserve']);
  const honest=structuredClone(prev);G.addUnits(honest,e.id,1);assert.deepEqual(G.restrictedGroundChanges(prev,honest),[]);
  const prices=structuredClone(prev);G.barracksOf(prices).prices={x:1};assert.ok(G.restrictedGroundChanges(prev,prices).includes('barracks.prices'));
});
test('view: template picker groups, roster cards with reserve and field counts',()=>{
  const data=trader(),t=G.templateChoices(data)[0],d=G.createDesign(data,{templateId:t.id}),e=G.addToRoster(data,d.id);G.addUnits(data,e.id,2);
  const v=groundView(data,{isGM:true,canEdit:true,picking:true,deployed:{[d.id]:3}});
  assert.ok(v.groups.length>0);assert.equal(v.roster[0].reserve,2);assert.equal(v.roster[0].field,3);assert.equal(v.roster[0].total,5);
  assert.equal(v.totalField,3);assert.ok(v.availability.length>0);
});

import {DYNASTY_ROSTER} from '../../battle/scripts/roster.mjs';
import * as GX from '../scripts/ground.mjs';
test('уникальные отряды династий: каждой свои три, проект создаётся и даёт отряд',()=>{
  assert.equal(DYNASTY_ROSTER.length,9);
  for(const [slot,n] of [['rt1','Стальной'],['rt2','Золотые'],['rt3','Гематитовый']]){
    const ch=GX.templateChoices({factionType:'rogue-trader',dynastySlot:slot},{isGM:true}).filter(t=>t.dynasty);
    assert.equal(ch.length,3);assert.ok(ch.every(t=>t.dynasty===slot));assert.ok(ch.some(t=>t.name.includes(n)));
  }
  const data={factionType:'rogue-trader',dynastySlot:'rt2',resources:{supplyPoints:999}};
  const d=GX.createDesign(data,{templateId:'manibeg-howling-wolves',author:'gm',isGM:true});
  assert.equal(d.templateId,'manibeg-howling-wolves');
  assert.throws(()=>GX.createDesign({factionType:'rogue-trader',dynastySlot:'rt1'},{templateId:'manibeg-howling-wolves',author:'gm',isGM:true}));
});
test('Хаос: проект — только благословение; призыв за кровь, дары скверны в журнале',()=>{
  const data={factionType:'chaos',resources:{sacrifices:1000,chaosMetal:1000},chaosMechanics:{taintLevel:10000,godFavors:{khorne:2}}};
  const t=G.templateChoices(data).find(x=>x.id==='chaos-cultist'),d=G.createDesign(data,{templateId:t.id});
  assert.throws(()=>G.updateDesign(data,d.id,{gear:'Флак-броня'}),/по скверне/);
  G.updateDesign(data,d.id,{blessing:'khorne'});
  const e=G.addToRoster(data,d.id);G.setFree(data,e.id,false,{isGM:true});
  const out=G.addUnits(data,e.id,5);
  assert.equal(data.resources.sacrifices,1000-out.cost);assert.equal(data.resources.chaosMetal,1000);
  assert.ok(out.units.every(u=>u.chaosBlessing?.god==='khorne'&&u.chaosBlessing.level===2&&u.chaosRoll));
  assert.match(e.log[0].reason,/дары скверны: ступень 9/);
});
test('доктрина «Закалка» добавляет HP отряду из проекта',()=>{
  const data=trader(),t=G.templateChoices(data).find(x=>x.kind==='infantry'),d=G.createDesign(data,{templateId:t.id});
  G.updateDesign(data,d.id,{improvements:'Закалка'});
  const u=G.unitFromDesign(data,G.barracksOf(data).designs.find(x=>x.id===d.id));
  const base=G.unitFromDesign(data,{...G.barracksOf(data).designs.find(x=>x.id===d.id),improvements:[]});
  assert.equal(u.maxHp-base.maxHp,10);
});
test('техника: второстепенное оружие выбирается в проекте, слоты не повторяются',()=>{
  const data=trader(),t=G.templateChoices(data).find(x=>x.id==='rt-russ');if(!t)return;
  const d=G.createDesign(data,{templateId:t.id});
  assert.throws(()=>G.updateDesign(data,d.id,{secondary:['Тяжёлый болтер','Тяжёлый болтер']}),/одинаковыми/);
  G.updateDesign(data,d.id,{secondary:['Лаз-пушка','Мульти-мельта']});
  const u=G.unitFromDesign(data,G.barracksOf(data).designs.find(x=>x.id===d.id));
  assert.deepEqual(u.secondary,['Лаз-пушка','Мульти-мельта']);
  const plain=G.unitFromDesign(data,{templateId:t.id,id:'x',name:'x'});assert.deepEqual(plain.secondary,['Тяжёлый болтер','Плазменная пушка']);
});
test('модель Лемана Русса — только ведущий; меняет главное орудие',()=>{
  const data=trader(),t=G.templateChoices(data).find(x=>x.id==='rt-russ');if(!t)return;
  const d=G.createDesign(data,{templateId:t.id});
  assert.throws(()=>G.updateDesign(data,d.id,{model:'annihilator'}),/ведущий/);
  G.updateDesign(data,d.id,{model:'annihilator'},{isGM:true});
  const u=G.unitFromDesign(data,G.barracksOf(data).designs.find(x=>x.id===d.id));
  assert.equal(u.weapon.name,'Спаренные лазпушки');
});
test('элитный проект — только ведущий; снимает лимит снаряжения машины',()=>{
  const data=trader(),t=G.templateChoices(data).find(x=>x.id==='rt-russ');if(!t)return;
  const d=G.createDesign(data,{templateId:t.id});
  const five=['Дымовые пусковые','Бульдозерный отвал','Прожектор','Маскировочная сеть','Гусеничные щитки'];
  assert.throws(()=>G.updateDesign(data,d.id,{gear:five.join('\n')},{isGM:true}),/не больше 4/);
  assert.throws(()=>G.updateDesign(data,d.id,{elite:'1'}),/ведущий/);
  G.updateDesign(data,d.id,{elite:'1'},{isGM:true});
  G.updateDesign(data,d.id,{gear:five.join('\n')},{isGM:true});
  assert.throws(()=>G.updateDesign(data,d.id,{elite:'0'},{isGM:true}),/не больше 4/);
  const u=G.unitFromDesign(data,G.barracksOf(data).designs.find(x=>x.id===d.id));assert.equal(u.elite,true);
});
test('выбор шаблона династии показывает технику (Бронетехника, Артиллерия, Авиация)',async()=>{
  const V=await import('../scripts/ground-view.mjs');const data=trader();
  const v=V.groundView(data,{isGM:true,canEdit:true,picking:true});
  const ids=v.groups.flatMap(g=>g.items.map(i=>i.id||i.templateId));const labels=v.groups.map(g=>g.label);
  assert.ok(labels.includes('Бронетехника'),labels.join());assert.ok(v.groups.some(g=>g.items.length&&g.label==='Бронетехника'));
});
test('карточка проекта показывает оружие модели Русса',()=>{
  const data=trader(),d=G.createDesign(data,{templateId:'rt-russ'});G.updateDesign(data,d.id,{model:'annihilator'},{isGM:true});
  const st=G.designStats(data,G.barracksOf(data).designs.find(x=>x.id===d.id));
  assert.equal(st.chips.find(c=>c.label==='Оружие').value,'Спаренные лазпушки');
});
