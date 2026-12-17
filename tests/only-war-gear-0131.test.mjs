import test from 'node:test';
import assert from 'node:assert/strict';
import {WEAPON_UPGRADES,effectiveWeapon,toggleUpgrade,upgradeIssue,upgradeAttackBonus} from '../weapons/upgrades.mjs';
import {specialRoundChoices} from '../weapons/ammunition.mjs';
import {applyRounds} from '../weapons/round-effects.mjs';
import {IMPLANTS} from '../cyber/catalog.mjs';
const autogun=(upgrades=[])=>({name:'Автоган',bookTemplate:'Автоган',kind:'ranged',weaponClass:'Основное',bookFamily:'stub',range:90,ammoMax:30,reload:2,weight:5,damage:'1d10+3',penetration:0,traits:[],modes:{single:true,semi:true,auto:true},upgrades});
test('улучшения Only War добавлены без дублей с Rogue Trader',()=>{
  const n=WEAPON_UPGRADES.map(u=>u.name);assert.equal(new Set(n).size,n.length);
  assert.equal(WEAPON_UPGRADES.filter(u=>u.id.startsWith('ow')).length,28);
});
test('подгонка: не больше четырёх; обрез, магазин, перезарядка, рукоять считаются',()=>{
  const e=effectiveWeapon(autogun(['owSawnOff','owExtendedMag','owFastReload','owCustomGrip']));
  assert.equal(e.range,68);assert.equal(e.ammoMax,45);assert.equal(e.reload,1);
  assert.equal(upgradeAttackBonus(autogun(['owCustomGrip'])),5);
  assert.throws(()=>toggleUpgrade(autogun(['owSawnOff','owFastReload','owCustomGrip','owHomeParts']),'owLightened'),/четырёх/);
  const m=effectiveWeapon(autogun(['owManualLoad']));assert.equal(m.rate,'1/-/-');assert.ok(m.traits.includes('reliable'));assert.equal(m.modes.auto,false);
  assert.match(upgradeIssue({...autogun(),weaponClass:'Основное'},'owCarbine'),/пистолет/);
});
test('усиленная батарея и интегрированное силовое оружие',()=>{
  const las={name:'Лазган',kind:'ranged',weaponClass:'Основное',bookFamily:'laser',range:100,ammoMax:60,reload:2,weight:4,damage:'1d10+3',penetration:0,traits:[],upgrades:['owOverchargePack']};
  const e=effectiveWeapon(las);assert.equal(e.ammoMax,30);assert.match(e.damage,/\+1$/);
  const sw=effectiveWeapon({name:'Силовой меч',kind:'melee',weaponClass:'Холодное',bookFamily:'power',range:1,damage:'1d10+5',penetration:6,traits:['power'],upgrades:['owIntegrated']});
  assert.equal(sw.penetration,8);assert.match(sw.damage,/\+2$/);
});
test('отравленные стрелы и аугментика',()=>{
  const bow={kind:'ranged',name:'Лук',bookFamily:'primitive',damage:'1d10',traits:[]};
  assert.ok(specialRoundChoices(bow).some(a=>a.id==='owPoisonArrows'));
  assert.ok(applyRounds({...bow,specialRounds:'owPoisonArrows'}).traits.includes('toxic'));
  assert.equal(IMPLANTS.filter(i=>i.id.startsWith('ow')).length,10);
});
