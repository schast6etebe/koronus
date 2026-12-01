import {test as spec} from 'node:test';
import assert from 'node:assert/strict';
import {WEAPON_PROPERTIES,conflicts,requireRulings,toggleProperty} from '../weapons/registry.mjs';
import {newWeapon,cleanWeapon,readCombat} from '../character/scripts/combat.mjs';
import {properties,ammoCost,reloadCost,readiness,attackModifier,hitCount,damageFormula,damageAfterRoll,armorAgainst,parryModifier,destroysWeapon,distanceBand,inArea,failure} from '../weapons/rules.mjs';
const weapon=(traits=[],kind='ranged',extra={})=>cleanWeapon({...newWeapon('w',kind),weaponClass:kind==='melee'?'Холодное':'Основное',range:30,equipped:true,traits,...extra});
const ctx={distance:30,trained:true,braced:true},success={success:true,degrees:4};
for(const p of WEAPON_PROPERTIES)spec(`${p.name}: one-click data and reload round-trip, applicability and event metadata`,()=>{
 const kind=p.apply==='melee'?'melee':'ranged',original=weapon([],kind),enabled=cleanWeapon({...original,traits:[p.id]});
 const reloaded=readCombat(JSON.parse(JSON.stringify({weapons:[enabled]}))).weapons[0];
 assert.ok(properties(reloaded).has(p.id));assert.ok(p.events.length);assert.ok(p.animation);assert.ok(p.detail.length>15);
 assert.ok(!properties(cleanWeapon({...reloaded,traits:[]})).has(p.id));
 if(p.apply!=='both')assert.ok(!properties({...reloaded,kind:kind==='melee'?'ranged':'melee'}).has(p.id));
});
spec('Blast: exact circle boundary and 30-degree Flame cone',()=>{
 assert.ok(inArea({x:3,y:0},{x:0,y:0},{x:1,y:0},3));assert.ok(!inArea({x:3.1,y:0},{x:0,y:0},{x:1,y:0},3));
 assert.ok(inArea({x:8,y:1},{x:0,y:0},{x:10,y:0},10,true));assert.ok(!inArea({x:8,y:4},{x:0,y:0},{x:10,y:0},10,true));
});
spec('Unstable: halve rounding up / ordinary / double',()=>{const w=weapon(['unstable']);assert.equal(damageAfterRoll(w,11,1),6);assert.equal(damageAfterRoll(w,11,5),11);assert.equal(damageAfterRoll(w,11,10),22);});
spec('Scatter: point blank extra hits, long armour before Pen; no extra hits on failure',()=>{
 const w=weapon(['scatter']);assert.equal(hitCount(w,success,{distance:1}),3);assert.equal(hitCount(w,success,ctx),1);assert.equal(hitCount(w,{success:false,degrees:5},{distance:1}),0);
 assert.equal(armorAgainst({...w,penetration:3},6,false,{distance:70}),9);assert.equal(armorAgainst(w,6,false,ctx),6);
});
spec('Tearing changes only damage dice and preserves a strength token',()=>{const w=weapon(['tearing'],'melee',{damage:'2d10+СИЛ'});assert.equal(damageFormula(w,{strengthBonus:4}),'3d10kh2+4');assert.equal(attackModifier(w,ctx),0);});
spec('Twin-linked bonus, 2 degrees threshold, double ammo and reload',()=>{
 const w=weapon(['twinLinked']);assert.equal(attackModifier(w,ctx),20);assert.equal(hitCount(w,{success:true,degrees:1},ctx),1);assert.equal(hitCount(w,{success:true,degrees:2},ctx),2);assert.equal(ammoCost(w),2);assert.equal(reloadCost(w),4);
});
spec('Marksman removes only long-range penalty and Blind Fighting halves melee darkness penalty',()=>{
 const gun=weapon(),blade=weapon([],'melee');
 assert.equal(attackModifier(gun,{distance:120,trained:true}),-30);
 assert.equal(attackModifier(gun,{distance:120,trained:true,ignoreLongRange:true}),0);
 assert.equal(attackModifier(blade,{trained:true,darkness:true}),-20);
 assert.equal(attackModifier(blade,{trained:true,darkness:true,blindFighting:true}),-10);
});
spec('running target and Hard Target stack only against ranged attacks',()=>{
 const gun=weapon(),blade=weapon([],'melee');
 assert.equal(attackModifier(gun,{...ctx,targetRunning:true}),-20);
 assert.equal(attackModifier(gun,{...ctx,targetRunning:true,targetHard:true}),-40);
 assert.equal(attackModifier(blade,{...ctx,targetRunning:true,targetHard:true}),20);
});
spec('Accurate: aim only; Basic single-shot only, capped two independent dice',()=>{
 const w=weapon(['accurate']);assert.equal(attackModifier(w,{...ctx,aim:10}),20);assert.equal(attackModifier(w,ctx),0);
 assert.equal(damageFormula(w,{aim:10,degrees:9}),'1d10+5+2d10');assert.equal(damageFormula(w,{aim:0,degrees:9}),'1d10+5');
 for(const weaponClass of ['Пистолет','Лёгкое','Тяжёлое'])assert.equal(damageFormula({...w,weaponClass},{aim:10,degrees:9}),'1d10+5');
 assert.equal(damageFormula({...w,mode:'semi'},{aim:10,degrees:9}),'1d10+5');
 assert.equal(damageFormula(weapon(['accurate','tearing']),{aim:20,degrees:4}),'2d10kh1+5+2d10');
});
spec('Storm: single hits doubled; burst capped by rate; ammo doubled',()=>{
 const w=weapon(['storm']);assert.equal(hitCount(w,success,ctx),2);assert.equal(ammoCost(w),2);
 assert.equal(hitCount({...w,mode:'auto',shots:{auto:5}},success,ctx),5);
});
spec('Flexible, Unwieldy, Unbalanced, Defensive and Balanced apply at parry only',()=>{
 const sword=weapon([],'melee');assert.throws(()=>parryModifier(sword,weapon(['flexible'],'melee')),/нельзя/);assert.throws(()=>parryModifier(weapon(['unwieldy'],'melee'),sword),/нельзя/);
 assert.equal(parryModifier(weapon(['unbalanced'],'melee'),sword),-10);assert.equal(parryModifier(weapon(['defensive'],'melee'),sword),15);assert.equal(attackModifier(weapon(['defensive'],'melee'),ctx),-10);
 assert.equal(parryModifier(weapon(['balanced'],'melee'),sword),10);assert.equal(parryModifier(weapon(['balanced','defensive'],'melee'),sword,{modifier:60,fatigue:true}),60);assert.equal(attackModifier(weapon(['balanced'],'melee'),ctx),0);
});
spec('Power Field: 75%, exemptions, no extra damage or Pen; Balanced and Tearing combine',()=>{
 const w=weapon(['power','balanced','tearing'],'melee'),enemy=weapon([],'melee');assert.ok(destroysWeapon(w,enemy,75));assert.ok(!destroysWeapon(w,enemy,76));
 for(const e of [{...enemy,natural:true},{...enemy,warp:true},weapon(['power'],'melee')])assert.ok(!destroysWeapon(w,e,1));
 assert.equal(parryModifier(w,enemy),10);assert.equal(damageFormula(w,{strengthBonus:4}),'2d10kh1+5+4');assert.equal(w.penetration,0);
});
spec('Reliable, Unreliable and quality: separate roll, poor every miss, good cancellation, best never overheats',()=>{
 assert.equal(failure(weapon(['reliable']),98,false,9).jam,false);assert.equal(failure(weapon(['reliable']),98,false,10).jam,true);
 assert.equal(failure(weapon(['unreliable']),91,true).jam,true);
 assert.equal(failure(weapon(['unreliable'],'ranged',{quality:'poor'}),45,false).jam,true);
 const good=weapon(['unreliable'],'ranged',{quality:'good'});assert.equal(properties(good).has('reliable'),false);assert.equal(failure(good,91,false).jam,false);
 assert.equal(properties(weapon(['reliable'],'ranged',{quality:'good'})).size,1);
 assert.deepEqual(failure(weapon(['overheat'],'ranged',{quality:'best'}),100,false),{jam:false,overheat:false,potential:false});
});
spec('Recharge and overheat readiness really blocks; jam is replaced by overheat',()=>{
 for(const cooldownKind of ['recharge','overheat'])assert.throws(()=>readiness(weapon([],'ranged',{cooldown:1,cooldownKind}),ctx),/заряжается|перегрето/);
 assert.deepEqual(failure(weapon(['overheat']),91,true),{potential:true,overheat:true,jam:false});assert.throws(()=>readiness(weapon([],'ranged',{jammed:true}),ctx),/заклинило/);
});
spec('Customised: half reload; Twin-linked then half, minimum half action',()=>{assert.equal(reloadCost(weapon(['customised'],'ranged',{reload:5})),3);assert.equal(reloadCost(weapon(['customised','twinLinked'],'ranged',{reload:5})),5);assert.equal(reloadCost(weapon(['customised'],'ranged',{reload:1})),1);});
spec('Accurate and Inaccurate exclude each other, including old combined definitions',()=>{
 const w=weapon(['inaccurate']);assert.equal(attackModifier(w,{...ctx,aim:20}),0);
 const both=weapon(['accurate','inaccurate'],'ranged',{propertyRulings:{'accurate+inaccurate':'combine'}});assert.throws(()=>properties(both),/Взаимоисключающие/);const next=toggleProperty(weapon(['accurate']),'inaccurate');assert.deepEqual(next.traits,['inaccurate']);assert.equal(attackModifier(next,{...ctx,aim:20}),0);
});
spec('Primitive doubles modern armour before penetration; primitive armour exempt',()=>{const w=weapon(['primitive'],'ranged',{penetration:3});assert.equal(armorAgainst(w,5,false,ctx),7);assert.equal(armorAgainst(w,5,true,ctx),2);});
spec('Only true exclusions block imported contradictory definitions; old data is retained',()=>{
 const w=weapon(['balanced','unbalanced'],'melee');assert.throws(()=>properties(w),/Взаимоисключающие/);assert.equal(conflicts(w).length,1);
 assert.throws(()=>parryModifier({...w,propertyRulings:{'balanced+unbalanced':'first'}}),/Взаимоисключающие/);assert.equal(w.traits.length,2);
 const both=weapon(['storm','twinLinked']);assert.ok(properties(both).has('storm'));assert.ok(properties(both).has('twinLinked'));assert.equal(ammoCost(both),4);
 const poor=weapon(['reliable'],'ranged',{quality:'poor'});assert.ok(properties(poor).has('unreliable'));assert.ok(!properties(poor).has('reliable'));
 assert.ok(properties({...poor,propertyRulings:{'reliable+unreliable':'first'}}).has('unreliable'));
 const legacy=cleanWeapon({...w,traits:['overheat','explosive','balanced']});assert.deepEqual(legacy.traits,['overheat','explosive','balanced']);assert.ok(!requireRulings(legacy).has('overheat'));
});
spec('Range bands, training, heavy support, ammo, statuses are checked before attack',()=>{
 const w=weapon();assert.equal(distanceBand(w,2),'point');assert.equal(distanceBand(w,10),'short');assert.equal(distanceBand(w,70),'long');assert.equal(distanceBand(w,100),'extreme');
 assert.equal(attackModifier(w,{...ctx,trained:false}),-20);assert.throws(()=>readiness({...w,ammo:0},ctx),/боеприпасов/);assert.throws(()=>readiness(w,{...ctx,distance:121}),/дальности/);
 assert.throws(()=>readiness({...w,weaponClass:'Тяжёлое',mode:'auto',modes:{auto:true}},{...ctx,braced:false}),/опору/);
});
spec('Area dodge geometry respects reachable boundary and solid walls',async()=>{
 const {escapePoint}=await import('../weapons/areas.mjs');
 const area={origin:{x:0,y:0},aim:{x:-10,y:0},radius:3};assert.ok(escapePoint({x:0,y:0},area,4));assert.equal(escapePoint({x:0,y:0},area,2),null);
 assert.equal(escapePoint({x:0,y:0},area,4,[{move:20,c:[2,-5,2,5]}]),null);
 const cone={origin:{x:0,y:0},aim:{x:10,y:0},radius:10,cone:true};const point=escapePoint({x:5,y:0},cone,2);assert.ok(point);assert.ok(!inArea(point,cone.origin,cone.aim,cone.radius,true));
});
for(const [mode,degrees,rate,expected] of [
 ['single',0,1,2],['single',1,1,2],['single',2,1,3],
 ['semi',2,5,5],['auto',2,10,7],['auto',9,5,6]
])spec(`Storm + Twin-linked: ${mode}, ${degrees} degrees, rate ${rate} => ${expected} hits without a ruling`,()=>{
 const w=weapon(['storm','twinLinked'],'ranged',{mode,shots:{single:1,semi:rate,auto:rate},modes:{single:true,semi:true,auto:true}});
 assert.ok(!conflicts(w).includes('twinLinked+storm'));
 assert.equal(hitCount(w,{success:true,degrees},ctx),expected);
 assert.equal(hitCount(w,{success:false,degrees},ctx),0);
 assert.equal(ammoCost(w),rate*4);assert.equal(reloadCost(w),4);
 assert.equal(attackModifier({...w,mode:'single'},ctx),20);
});
spec('Pre-0.3.1 Twin-linked+Storm rulings remain in data but cannot override the fixed order',()=>{
 for(const old of ['first','second','combine']){
  const w=weapon(['twinLinked','storm'],'ranged',{propertyRulings:{'twinLinked+storm':old}});
  const restored=readCombat(JSON.parse(JSON.stringify({weapons:[w]}))).weapons[0];
  assert.equal(restored.propertyRulings['twinLinked+storm'],old);
  assert.equal(hitCount(restored,{success:true,degrees:2},ctx),3);
  assert.equal(ammoCost(restored),4);assert.equal(reloadCost(restored),4);
 }
});
spec('Approved exclusions replace the opposite property on selection, without erasing unrelated features',()=>{
 for(const [first,second,kind] of [['balanced','unbalanced','melee'],['accurate','inaccurate','ranged'],['reliable','unreliable','ranged']]){
  const old=weapon([first,'tearing'],kind),next=toggleProperty(old,second);assert.ok(next.traits.includes(second));assert.ok(!next.traits.includes(first));assert.ok(next.traits.includes('tearing'));assert.deepEqual(conflicts(next),[]);assert.ok(properties(next).has(second));
 }
});
spec('Balanced+Unwieldy remains selectable, but cannot parry; Primitive+Scatter multiplies modern armour by four',()=>{
 const w=weapon(['balanced','unwieldy'],'melee');assert.deepEqual(conflicts(w),[]);assert.throws(()=>parryModifier(w),/нельзя/);
 const p=weapon(['primitive','scatter'],'ranged',{penetration:3});assert.equal(armorAgainst(p,5,false,{distance:70}),17);assert.equal(armorAgainst(p,5,true,{distance:70}),7);
});
spec('Primitive armour halves protection against modern weapons before penetration',()=>{const w=weapon([],'ranged',{penetration:1});assert.equal(armorAgainst(w,5,true),2);});

spec('стаки свойств: Спаренное ×N, Разрывающее, Точное, Взрыв, Шквальное', async () => {
  const Rg = await import('../weapons/registry.mjs');
  const Ru = await import('../weapons/rules.mjs');
  const { cleanWeapon } = await import('../character/scripts/combat.mjs');
  const base = cleanWeapon({ id: 'w', name: 'Тест', kind: 'ranged', weaponClass: 'Основное', damage: '1d10+3', reload: 2, mode: 'single', traits: ['twinLinked'] });
  let w = Rg.setPropertyStacks(base, 'twinLinked', 3);
  w = cleanWeapon(w);
  assert.equal(Rg.stacksOf(w, 'twinLinked'), 3);
  assert.ok(Rg.isStackedWeapon(w));
  assert.equal(Ru.attackModifier(w) - Ru.attackModifier(base), 40); // +60 вместо +20 (предел +60)
  assert.equal(Ru.ammoCost(w), 4);     // 4 ствола
  assert.equal(Ru.reloadCost(w), 8);   // 2 × 4
  assert.equal(Ru.hitCount(w, { success: true, degrees: 2 }), 4); // 1 + 3
  assert.equal(Ru.attackModifier(cleanWeapon(Rg.setPropertyStacks(base, 'twinLinked', 4))) - Ru.attackModifier(base), 40);
  assert.throws(() => Rg.setPropertyStacks(base, 'flexible', 2));
  const t = cleanWeapon({ ...base, traits: ['tearing'], propertyStacks: { tearing: 2 } });
  assert.equal(Ru.damageFormula(t), '3d10kh1+3');
  const b = cleanWeapon({ ...base, traits: ['blast'], propertyParameters: { radius: 3 }, propertyStacks: { blast: 2 } });
  assert.equal(Rg.blastRadius(b), 6);
  const s = cleanWeapon({ ...base, traits: ['storm'], propertyStacks: { storm: 2 } });
  assert.equal(Ru.hitCount(s, { success: true, degrees: 0 }), 4);
  assert.equal(Ru.ammoCost(s), 4);
  // без свойства стаки не сохраняются; больше 4 — обрезаются
  assert.deepEqual(cleanWeapon({ ...base, traits: [], propertyStacks: { twinLinked: 3 } }).propertyStacks, {});
  assert.equal(cleanWeapon({ ...base, propertyStacks: { twinLinked: 9 } }).propertyStacks.twinLinked, 4);
});
spec('спаренный огнемёт: каждый стак усиливает прежние эффекты', async () => {
  const Rg = await import('../weapons/registry.mjs');
  const Ru = await import('../weapons/rules.mjs');
  const { cleanWeapon } = await import('../character/scripts/combat.mjs');
  const f = n => cleanWeapon({ id: 'f', name: 'Огнемёт', kind: 'ranged', weaponClass: 'Основное', damage: '1d10+4', range: 20, traits: ['flame', 'twinLinked'], propertyStacks: n > 1 ? { twinLinked: n } : {} });
  assert.equal(Rg.twinFlame(cleanWeapon({ ...f(1), traits: ['flame'] })).dodge, 0);
  const t = [1, 2, 3, 4].map(n => Rg.twinFlame(f(n)));
  assert.deepEqual(t.map(x => x.dodge), [-10, -20, -30, -40]);
  assert.deepEqual(t.map(x => x.damage), [0, 2, 4, 6]);
  assert.deepEqual([1, 2, 3, 4].map(n => Rg.flameReach(f(n))), [20, 20, 25, 30]);
  assert.deepEqual([1, 2, 3, 4].map(n => Rg.flameAngle(f(n))), [30, 30, 30, 45]);
  assert.equal(Ru.damageFormula(f(4)), '1d10+4+6');
});
