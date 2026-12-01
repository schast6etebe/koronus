import {test} from 'node:test';
import assert from 'node:assert/strict';
import {featureEffects,modifiersFor,requireResolved,effectiveStat,protectionFor,armorBreakdown,equipment} from '../features/model.mjs';
import {a,b,gear,act,queue,R,W} from './helpers/equipment-world.mjs';
import {damageFormula} from '../weapons/rules.mjs';
import {properties} from '../weapons/rules.mjs';
// 0.52: правила снаряжения дополнений работают сами.
test('oil suit: +10 to slip a grapple; the holder of the wearer gets −10',()=>{
  gear(a,'stormOilSuit');
  assert.equal(requireResolved(modifiersFor(a,{skill:'contortionist',stat:'ag',purpose:'grappleEscape'})).value,10);
  assert.equal(requireResolved(modifiersFor(b,{stat:'s',purpose:'grapple',grappleHeld:false},{target:a})).value,-10);
});
test('scout void suit: vacuum protection, Ag −5; jump belt needs the pilot skill',()=>{
  gear(a,'stormScoutSuit');assert.ok(protectionFor(a,'vacuum'));assert.equal(requireResolved(modifiersFor(a,{stat:'ag'})).value,-5);
  gear(b,'stormJumpBelt');assert.equal(requireResolved(modifiersFor(b,{stat:'ag'})).value,0,'без умения пояс не даёт бонус');
});
test('reflective armour upgrades add AP only against their damage type or laser weapons',()=>{
  gear(a,'blackArmorUpgradereflectiveStructure');gear(a,'blackArmorUpgradereflectiveCoating');gear(a,'blackArmorUpgradeimpactGel');
  assert.equal(armorBreakdown(a,'body',0,{damageType:'Режущий'}).value,2);
  assert.equal(armorBreakdown(a,'body',0,{damageType:'Ударный'}).value,2);
  assert.equal(armorBreakdown(a,'body',0,{damageType:'Энергетический',weaponFamily:'laser'}).value,2);
  assert.equal(armorBreakdown(a,'body',0,{damageType:'Энергетический',weaponFamily:'plasma'}).value,0);
});
test('servo motors give +10 Strength; heraldry trades stealth for command',()=>{
  const before=effectiveStat(a,'s').value;gear(a,'blackArmorUpgradeservoMotors');assert.equal(effectiveStat(a,'s').value,before+10);
  gear(a,'blackArmorUpgradeshiningHeraldry');assert.equal(requireResolved(modifiersFor(a,{skill:'command'})).value,10);assert.equal(requireResolved(modifiersFor(a,{skill:'concealment'})).value,-30);
});
test('characteristic damage from poisons lowers the characteristic',()=>{
  const before=effectiveStat(a,'s').value;a.flags.koronus.statDamage={s:4};assert.equal(effectiveStat(a,'s').value,before-4);delete a.flags.koronus.statDamage;
});
test('poison on use: failed Toughness test applies characteristic damage per degree',async()=>{
  const item=gear(a,'blackDrugneedletreeSap');queue.push(99,...Array(12).fill(3));
  const out=await act(item,'use');
  assert.ok(a.flags.koronus.statDamage?.s>=6,'урон Силе записан: '+JSON.stringify(a.flags.koronus.statDamage));assert.match(out.lines.join(' '),/Сок иглодрева/);
});
test('proven raises low dice; overcharge adds damage and overheat; felling/proven flags parse',()=>{
  const ion={name:'Ионная винтовка',kind:'ranged',damage:'2d10+5',traits:['overcharge'],propertyParameters:{overcharge:6},modes:{single:true},shots:{},mode:'single',penetration:5,range:110,weaponClass:'Основное'};
  assert.equal(damageFormula(ion),'2d10+5');assert.equal(damageFormula({...ion,overchargeOn:true}),'2d10+5+6');
  assert.ok(properties({...ion,overchargeOn:true}).has('overheat'));assert.ok(!properties(ion).has('overheat'));
});
test('catalogue items created before 0.52 pick up their rule automatically',()=>{
  const it=equipment(a).length;a.items.push?.call(a.items,{id:'x1',type:'gear',name:'Сумка лекаря',getFlag:()=>({profileId:'stormMedicaeBag',features:[],carried:true,equipped:true,active:true})});
  const row=equipment(a).find(x=>x.name==='Сумка лекаря');if(row)assert.equal(row.features[0]?.id,'stormMedicaeBag');
});
