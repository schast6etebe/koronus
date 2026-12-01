import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,queue,W} from './helpers/equipment-world.mjs';
import {newWeapon} from '../character/scripts/combat.mjs';
import {quickAttack,quickDamage,dualPistols} from '../weapons/quick-attack.mjs';
import {LUMINEN_WEAPON_ID} from '../weapons/runtime.mjs';
import {criticalText} from '../weapons/critical-tables.mjs';
import {weaponFromBook,BOOK_WEAPONS} from '../weapons/catalog.mjs';
let w;
beforeEach(()=>{game.combat=null;w={...newWeapon('quick','ranged'),equipped:true,weaponClass:'Основное',trained:true,range:30,ammo:50,ammoMax:50,damage:'1d10+2'};a.flags.koronus.combatData.weapons=[w];});
const saved=()=>W.record(a).weapons[0];
test('tokenless attack only rolls hit; damage is a separate request and never applies wounds',async()=>{
 game.scenes=[];delete globalThis.canvas;queue.push(30);const attack=await quickAttack(a,w,{},'no-target');
 assert.equal(attack.rolls.length,1);assert.equal(saved().ammo,49);assert.equal(a.getFlag('koronus','weaponPendingDamage').hits,1);
 queue.push(8);const damage=await quickDamage(a,saved(),'damage');assert.equal(damage.rolls.length,1);assert.equal(b.system.wounds.value,100);
 const twice=await quickDamage(a,saved(),'again');assert.equal(twice.rolls.length,0);assert.equal(saved().ammo,49);
});
test('carried grenade can be thrown without occupying a hand and consumes its own charge',async()=>{
 const grenade=weaponFromBook(BOOK_WEAPONS.find(x=>x.grenade&&x.damage!=='0'),'carried-grenade');
 assert.equal(grenade.equipped,false);assert.equal(grenade.ammo,1);
 a.flags.koronus.combatData.weapons=[grenade];queue.push(20);
 const result=await quickAttack(a,grenade,{},'throw');
 assert.equal(result.rolls.length,1);assert.equal(W.record(a).weapons[0].ammo,0);
 assert.equal(a.getFlag('koronus','weaponPendingDamage').weaponId,grenade.id);
});
test('throwing is blocked if the weapon is not carried',async()=>{
 w.weaponClass='Метательное';w.equipped=false;w.carried=false;queue.push(20);
 const result=await quickAttack(a,w,{},'not-carried');
 assert.equal(result.rolls.length,0);assert.equal(saved().ammo,50);
 queue.shift();
});
test('chosen automatic mode stores all hits and rolls one damage per hit on Damage',async()=>{
 w.modes.auto=true;w.shots.auto=4;queue.push(30);await quickAttack(a,w,{fireMode:'auto'},'burst');assert.equal(saved().ammo,46);assert.equal(a.getFlag('koronus','weaponPendingDamage').hits,4);
 queue.push(8,7,6,5);const r=await quickDamage(a,saved(),'damage');assert.equal(r.rolls.length,4);assert.equal(r.lines.filter(x=>/^Попадание \d+( \([^)]+\))?:/.test(x)).length,4);
});
test('Furious Fusillade changes the actual degree count of an aimed burst',async()=>{
 w.modes.auto=true;w.shots.auto=5;a.flags.koronus.talents={fusillade:{name:'Шквальный огонь'}};
 await a.setFlag('koronus','weaponAim',{weapon:w.id,bonus:10});queue.push(40);
 const result=await quickAttack(a,w,{fireMode:'auto'},'tau-burst');
 const pending=a.getFlag('koronus','weaponPendingDamage');
 assert.equal(pending.degrees,Math.floor((pending.target-40)/10)+1);
 assert.equal(pending.hits,Math.min(5,1+pending.degrees));
 assert.ok(result.lines.some(line=>line.includes('Шквальный огонь: +1')));
 await a.setFlag('koronus','weaponAim',null);
});
test('miss consumes ammunition, Damage does not roll',async()=>{queue.push(70);await quickAttack(a,w,{},'miss');assert.equal(saved().ammo,49);assert.equal((await quickDamage(a,saved(),'damage')).rolls.length,0);});
test('jam uses selected mode, does not silently mutate a stale weapon object',async()=>{w.modes.semi=true;w.shots.semi=5;queue.push(94);await quickAttack(a,w,{fireMode:'semi'},'jam');assert.equal(saved().jammed,true);assert.equal(saved().ammo,45);});
test('unavailable burst mode is rejected instead of silently firing a single shot',async()=>{await assert.rejects(()=>quickAttack(a,w,{fireMode:'auto'},'invalid'),/режим стрельбы недоступен/);assert.equal(saved().ammo,50);});
test('Righteous Fury confirms during the separate damage step and continues exploding tens',async()=>{queue.push(30);await quickAttack(a,w,{},'hit');queue.push(10,20,10,4);const r=await quickDamage(a,saved(),'fury');assert.equal(r.rolls.length,4);assert.ok(r.lines.some(x=>x.includes('= 24')));assert.equal(queue.length,0);});
test('jammed weapon performs no attack and spends no ammunition',async()=>{w.jammed=true;const r=await quickAttack(a,w,{},'jam');assert.equal(r.rolls.length,0);assert.equal(saved().ammo,50);});
test('Storm plus Twin-linked remains usable with sufficient ammo and adds the extra hit after doubling',async()=>{w.traits=['storm','twinLinked'];queue.push(20);await quickAttack(a,w,{},'pair');assert.equal(saved().ammo,46);assert.equal(a.getFlag('koronus','weaponPendingDamage').hits,3);});
test('two equipped pistols take one full action and keep two separate hit and damage results',async()=>{
 w.weaponClass='Пистолет';w.heldHand='rightArm';
 const other={...newWeapon('offhand','ranged'),name:'Второй пистолет',weaponClass:'Пистолет',heldHand:'leftArm',equipped:true,ammo:50,ammoMax:50,damage:'1d10+2'};
 a.flags.koronus.combatData.weapons=[w,other];
 a.flags.koronus.talents={pair:{name:'Парное оружие (Стрельба)'},amb:{name:'Амбидекстрия'},guns:{name:'Акимбо'}};
 assert.equal(dualPistols(a,w,other).penalty,0);
 queue.push(20,20);const attack=await quickAttack(a,w,{attackStyle:'dual',offhandId:other.id,fireMode:'single'},'dual');
 const pending=a.getFlag('koronus','weaponPendingDamage');
 assert.equal(attack.rolls.length,2);assert.equal(pending.attacks.length,2);assert.equal(pending.hits,2);
 assert.deepEqual(W.record(a).weapons.map(g=>g.ammo),[49,49]);
 queue.push(8,7);const damage=await quickDamage(a,W.record(a).weapons[0],'dual-damage');
 assert.equal(damage.rolls.length,2);assert.equal(a.getFlag('koronus','weaponPendingDamage').consumed,true);
});
test('Luminen Blast appears only with its talent, uses Willpower bonus, and costs fatigue after a failed Toughness test',async()=>{
 a.flags.koronus.talents={light:{name:'Светоносный взрыв'}};
 const light=W.record(a).weapons.find(g=>g.id===LUMINEN_WEAPON_ID);
 assert.ok(light);assert.equal(light.range,10);assert.match(light.damage,/^1d10\+\d+$/);
 const before=a.system.fatigue.value;
 queue.push(90,20);const attack=await quickAttack(a,light,{},'light');
 assert.equal(attack.rolls.length,2);assert.equal(a.system.fatigue.value,before+1);
 assert.equal(W.record(a).weapons.find(g=>g.id===LUMINEN_WEAPON_ID).ammo,9999);
 queue.push(7);const damage=await quickDamage(a,light,'light-damage');
 assert.equal(damage.rolls.length,1);
 a.flags.koronus.talents={};assert.equal(W.record(a).weapons.some(g=>g.id===LUMINEN_WEAPON_ID),false);
});
test('melee uses Weapon Skill, no ammo and strength in the separate damage formula',async()=>{w.kind='melee';w.weaponClass='Одноручное';w.damage='1d10+СИЛ';a.system.characteristics.weaponSkill.base=55;a.system.characteristics.ballisticSkill.base=10;queue.push(40);await quickAttack(a,w,{},'sword');const p=a.getFlag('koronus','weaponPendingDamage');assert.equal(p.target,55);assert.equal(p.strengthBonus,4);assert.equal(saved().ammo,50);queue.push(7);const d=await quickDamage(a,saved(),'sword-damage');assert.ok(d.rolls[0].formula.includes('4'));});
test('all 160 critical table entries have text and cap at severity ten',()=>{for(const type of ['Энергетический','Взрывной','Ударный','Режущий'])for(const zone of ['head','body','leftArm','rightLeg'])for(let n=1;n<=10;n++)assert.ok(criticalText(type,zone,n).length>30);assert.equal(criticalText('Ударный','head',11),criticalText('Ударный','head',10));});
