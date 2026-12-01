import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RELATION_FACTIONS,relationOf,activeEffects,supplyPercent,applySupply,heroLimit,relationUnitOpen,reminders,levelLabel} from '../scripts/relations.mjs';
import {templateAvailable} from '../scripts/ground.mjs';
import {templateById} from '../scripts/ground.mjs';
test('42 factions without duplicates; seven levels',()=>{
  assert.equal(RELATION_FACTIONS.length,42);assert.equal(new Set(RELATION_FACTIONS.map(f=>f.name)).size,42);
  assert.equal(levelLabel(-3),'Ненависть');assert.equal(levelLabel(3),'Союз');
  assert.equal(relationOf({relations:{orks:{level:9}}},'orks').level,3,'ограничение −3…+3');
});
test('positive effects accumulate; negative show from −1 down',()=>{
  assert.deepEqual(activeEffects('kroot',2).map(e=>e.level),[1,2]);
  assert.deepEqual(activeEffects('orks',-3).map(e=>e.level),[-1,-2,-3]);
  assert.deepEqual(activeEffects('orks',0),[]);
});
test('Votann supply: own percent, grudge gives others +3%, rounding to whole',()=>{
  const me={relations:{votann:{level:-2}}},other={relations:{votann:{level:-3}}};
  assert.equal(supplyPercent(me,[]).pct,-5);assert.equal(supplyPercent({},[other]).pct,3);
  assert.equal(supplyPercent({relations:{votann:{level:3}}},[]).pct,10);
  assert.equal(applySupply(37,-5),35);assert.equal(applySupply(37,10),41);
  assert.equal(supplyPercent({relations:{votann:{level:1}}},[]).pct,0);
});
test('heroes and units unlock by level; hiring closes when relations drop',()=>{
  assert.equal(heroLimit({relations:{kroot:{level:1}}},'krootScout'),1);assert.equal(heroLimit({relations:{kroot:{level:2}}},'krootScout'),2);
  assert.equal(heroLimit({relations:{kroot:{level:0}}},'krootScout'),0);assert.equal(heroLimit({relations:{sslyth:{level:1}}},'sslythGuard'),Infinity);
  const t=templateById('rel-incubi');assert.ok(t);
  assert.equal(templateAvailable({relations:{drukhari:{level:2}}},t),true);assert.equal(templateAvailable({relations:{drukhari:{level:1}}},t),false);
  assert.ok(relationUnitOpen({},'rt-guard'));
});
test('reminders list modifiers and the Jokaero weapon slot',()=>{
  const r=reminders({relations:{tau:{level:-1},jokaero:{level:2}}});
  assert.ok(r.some(x=>/тау/.test(x)));assert.ok(r.some(x=>/до 5/.test(x)));
});
import {priceOf,basePriceOf,grantUnits,barracksOf,chaosPremium} from '../scripts/ground.mjs';
import {pendingGrants,chaosDiscount} from '../scripts/relations.mjs';
import {freshDynasty} from '../scripts/model.mjs';
test('chaos discounts stack per dynasty: Astartes 7%, daemon engines 7%, Helbrute both',()=>{
  const d1={relations:{traitorAstartes:{level:-3},darkMechanicum:{level:-3}}},d2={relations:{darkMechanicum:{level:-3}}};
  assert.equal(chaosDiscount('chaos-space-marine',[d1,d2]).pct,7);assert.equal(chaosDiscount('chaos-defiler',[d1,d2]).pct,14);assert.equal(chaosDiscount('chaos-helbrute',[d1,d2]).pct,21);
  const chaos={...freshDynasty('Хаос'),factionType:'chaos'};const t=templateById('chaos-defiler');
  assert.equal(priceOf(chaos,t,[d1,d2]),Math.round((basePriceOf(chaos,t)+5*t.tier+chaosPremium(t))*0.86));
  const rt=freshDynasty('Д');assert.equal(priceOf(rt,templateById('rt-guard')||t,[d1,d2]),basePriceOf(rt,templateById('rt-guard')||t));
});
test('reinforcements are granted once per level and stay',()=>{
  const dyn={relations:{traitorAstartes:{level:-2},darkMechanicum:{level:-2}}};
  const g=pendingGrants(dyn);assert.deepEqual(g.map(x=>[x.key,x.level,x.n]),[['traitorAstartes',-1,1],['traitorAstartes',-2,2],['darkMechanicum',-2,2]]);
  dyn.relations.traitorAstartes.granted={'-1':true,'-2':true};assert.equal(pendingGrants(dyn).length,1);
  const chaos={...freshDynasty('Хаос'),factionType:'chaos'};grantUnits(chaos,'chaos-space-marine',3);
  assert.equal(barracksOf(chaos).reserve.length,3);
});
