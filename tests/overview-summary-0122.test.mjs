import test from 'node:test';
import assert from 'node:assert/strict';
import {overviewView,wealthOf,warrantOf} from '../factions/scripts/overview.mjs';
test('сводка: зажиточность, патент, миры с десятиной', () => {
  const v=overviewView({data:{resources:{profitFactor:55,supplyPoints:3},warrant:{status:'contested',age:'ancient',notes:'Спор с Администратумом'},
    worlds:[{name:'Дамар',cls:'hive',tithe:'exactis-prima'},{name:'Кольцо',cls:'mining'}]},name:'Тест'});
  const by=Object.fromEntries(v.summary.map(r=>[r.id,r]));
  assert.match(by.wealth.value,/Богатая · ФП 55/);
  assert.equal(by.warrant.value,'Оспаривается'); assert.equal(by.warrant.tone,'warn');
  assert.ok(by.warrant.lines.includes('Спор с Администратумом'));
  assert.equal(by.worlds.worlds[0].tithe,'Экзактис Прима'); assert.equal(by.worlds.worlds[1].tithe,'Не обложен');
  assert.match(by.worlds.value,/2 · десятина у 1/);
});
test('сводка: армии скрыты при выключенном наземном бое; орки без патента', () => {
  const v=overviewView({data:{factionType:'orks',resources:{teeth:12}},name:'Орки',showArmies:false});
  const ids=v.summary.map(r=>r.id);
  assert.ok(!ids.includes('army')); assert.ok(!ids.includes('warrant'));
  assert.equal(wealthOf(0),'Нищая'); assert.equal(wealthOf(95),'Легендарная');
  assert.equal(warrantOf({}).status,'valid');
});
