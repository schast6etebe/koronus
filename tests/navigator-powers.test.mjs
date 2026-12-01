import {test} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,scene,ta,tb,queue,gm,W,makeActor,makeToken} from './helpers/equipment-world.mjs';
import {NAVIGATOR_POWERS,NAVIGATOR_BY_ID,powerModifier,powerCost,gazeDamage,huskDamage,secretBonus,tidesMultiplier,immolateWeapon,targetRange,stupefyFatigue} from '../navigator/catalog.mjs';
const N=await import('../navigator/runtime.mjs');
const {hasCondition}=await import('../weapons/states.mjs');
const learn=(actor,powers)=>{actor.flags.koronus.talents={nav:{name:'Сила навигатора'}};actor.flags.koronus.navigatorPowers=Object.fromEntries(Object.entries(powers).map(([id,rank])=>[id,{id,rank}]));};
const run=(c)=>N.navigatorPowerAction(a,c,'ev'+Math.random(),gm);

test('navigator: 18 powers of the core book and Into the Storm, 10 of the Navis Primer and 3 ship actions',()=>{
  assert.equal(NAVIGATOR_POWERS.length,31);
  const core=['tides','abyss','voidWatcher','cloud','lidless','course','foreshadow','tracks','gaze'],storm=['disrupt','wake','corrupt','redTide','refresh','deck','husk','stupefy','immolate'];
  const navis=['inward','evilEye','watcher','vigil','pass','visions','oblivion','seekPath','doldrums','ebb'],ship=['interference','scanAether','emergencyJump'];
  assert.deepEqual(NAVIGATOR_POWERS.map(p=>p.id).sort(),[...core,...storm,...navis,...ship].sort());
  assert.ok(ship.every(id=>NAVIGATOR_BY_ID[id].ship));
  for(const p of NAVIGATOR_POWERS)assert.ok(['area','cone','target','self','move','space','info'].includes(p.mode),p.id);
  assert.equal(powerModifier('course',1),-10);assert.equal(powerModifier('course',2),10);assert.equal(powerModifier('refresh',3),0);assert.equal(powerModifier('deck',2),-10);
  assert.equal(powerCost('lidless',1),2);assert.equal(powerCost('course',3),0);assert.equal(powerCost('tides',1),0);
  assert.equal(gazeDamage('lidless',2,4),'2d10+4');assert.equal(gazeDamage('redTide',2,4,2),'1d10+8+2d10');
  assert.equal(huskDamage(3,2),'2d10+2');assert.equal(targetRange('gaze',2,4),80);assert.equal(targetRange('gaze',3,4),Infinity);
  assert.equal(secretBonus(1,1),10);assert.equal(secretBonus(3,1,[3,7]),-10);assert.equal(secretBonus(3,2,[8,8]),30);
  assert.equal(tidesMultiplier(3),4);assert.equal(stupefyFatigue(8,3),5);
  assert.deepEqual(immolateWeapon(3),{range:30,damage:'2d10+4',penetration:4,ignite:true,corruptionBonus:4});
});

test('lidless stare: zone template, opposed Willpower, energy damage past armour, stun, navigator fatigue',async()=>{
  learn(a,{lidless:1});const before=b.system.wounds.value,fat=Number(a.system.fatigue?.value)||0;
  queue.push(10,90,7);   // навигатор успех, цель провал, урон 7
  const log=await run({id:'lidless',source:ta.uuid});
  assert.equal(scene.templates.length,1);assert.equal(scene.templates[0].t,'circle');assert.equal(scene.templates[0].distance,15);
  assert.ok(b.system.wounds.value<before,'урон нанесён');assert.ok(hasCondition(b,'stunned'),'оглушён');
  assert.equal(a.system.fatigue.value,fat+1);assert.ok(log.lines.some(l=>/зона|смотрит|скручен/.test(l)));
});

test('gaze transfixes a marked target; another power releases it; course moves the token within range',async()=>{
  learn(a,{gaze:1,course:2,cloud:1});
  queue.push(10,90);await run({id:'gaze',source:ta.uuid,target:tb.uuid});
  assert.ok(hasCondition(b,'transfixed'));assert.ok(a.getFlag('koronus','navigatorGaze'));
  await assert.rejects(()=>run({id:'course',source:ta.uuid,point:{x:5000,y:50}}),/дальше/);
  queue.push(10);await run({id:'course',source:ta.uuid,point:{x:450,y:350}});
  assert.equal(hasCondition(b,'transfixed'),false,'другая сила освобождает цель');
  assert.equal(ta.x,400);assert.equal(ta.y,300);
  queue.push(10);await run({id:'cloud',source:ta.uuid});
  await assert.rejects(()=>run({id:'gaze',source:ta.uuid,target:tb.uuid}),/Мгла/);
});

test('husk, corrupt and stupefy act on targets; immune creatures are skipped; secrets give +10 to the next test',async()=>{
  learn(a,{husk:2,corrupt:1,stupefy:1,foreshadow:1});
  const w0=b.system.wounds.value;queue.push(10,90,6);await run({id:'husk',source:ta.uuid,target:tb.uuid});
  assert.ok(b.system.wounds.value<w0);assert.ok(hasCondition(b,'prone'));
  queue.push(10,90,4);await run({id:'corrupt',source:ta.uuid,target:tb.uuid});assert.equal(Number(b.system.corruption),4);
  const c=makeActor('c');c.items.push({name:'Демон (особенность)'});makeToken(c,'c',300);
  assert.equal(N.warpImmune(c),true);assert.deepEqual(N.gazeTargets(ta,15).map(t=>t.id),['b']);
  const f0=Number(b.system.fatigue?.value)||0;queue.push(10,90,9);await run({id:'stupefy',source:ta.uuid});assert.equal(Number(b.system.fatigue.value),f0+5,'1к5+4 минус БВ 4');
  queue.push(10);await run({id:'foreshadow'});assert.equal(a.getFlag('koronus','navigatorSecrets').count,3);
  await N.navigatorPowerAction(a,{operation:'secrets',count:1},'s1',gm);
  assert.equal(a.getFlag('koronus','navigatorSecrets').count,2);
  const {featureEffects}=await import('../features/model.mjs');
  assert.ok(featureEffects(a,{stat:'per'}).effects.some(e=>e.definitionId==='navigator:secrets'&&e.value===10));
});

test('Immolate the Soul is a built-in cone weapon with rank profile and corruption bonus',()=>{
  learn(a,{immolate:2});const w=W.record(a).weapons.find(x=>x.id==='navigator-immolate');
  assert.ok(w);assert.equal(w.range,20);assert.deepEqual(w.traits,['flame']);assert.equal(w.corruptionBonus,2);assert.equal(w.noIgnite,false);
  learn(a,{immolate:1});assert.equal(W.record(a).weapons.find(x=>x.id==='navigator-immolate').noIgnite,true);
  learn(a,{});assert.equal(W.record(a).weapons.some(x=>x.id==='navigator-immolate'),false);
});

test('Navis Primer: evil eye curse, seek the path, oblivion bonus, ebb blocks reactions, pass reduces corruption',async()=>{
  learn(a,{evilEye:2,seekPath:3,ebb:1,pass:2,watcher:3,inward:1});
  const V=await import('../navigator/view.mjs');
  tb.x=300;queue.push(10,90,3);await run({id:'evilEye',source:ta.uuid,target:tb.uuid});
  assert.ok(V.curseActive(b.getFlag('koronus','navigatorCurse')),'проклятие наложено');
  const {featureEffects}=await import('../features/model.mjs');
  const eff=featureEffects(b,{skill:'charm'}).effects.filter(e=>String(e.definitionId).startsWith('navigator:curse'));
  assert.equal(eff.reduce((n,e)=>n+e.value,0),-20,'адепт: −20 к социальным');
  const {failure}=await import('../weapons/rules.mjs');
  assert.equal(failure({kind:'ranged',mode:'single',traits:[],quality:'common'},92,true,10,{cursed:true}).potential,true,'оружие проклятого ненадёжно');
  queue.push(10);await run({id:'seekPath',source:ta.uuid});assert.ok(V.seekPathActive(a));
  assert.equal(V.navigatorDefense(b,a),-20,'мастер: −20 к защите от атак навигатора');
  queue.push(10,90);await run({id:'ebb',source:ta.uuid,target:tb.uuid});assert.ok(V.ebbHeld(b));assert.equal(V.navigatorDefense(a,b),10);
  queue.push(10);await run({id:'pass',source:ta.uuid,target:tb.uuid,targets:[tb.uuid]});
  const w=b.getFlag('koronus','navigatorPass');assert.equal(w.reduce,2);assert.equal(w.min,0);
  queue.push(10);const log=await run({id:'watcher',source:ta.uuid,target:tb.uuid});assert.ok(log.lines.some(l=>/броня/.test(l)&&/пси-рейтинг/.test(l)));
  a.system.fatigue.value=2;queue.push(10);await run({id:'inward'});assert.equal(a.system.fatigue.value,1);
  await assert.rejects(()=>run({id:'inward'}),/24 часа/);
});

test('warded armour stops navigator warp damage only where the wards are',async()=>{
  learn(a,{husk:1});b.flags.koronus.combatData.armor.body={name:'Панцирь',rating:6,warded:false};
  const w0=b.system.wounds.value;queue.push(10,90,10);await run({id:'husk',source:ta.uuid,target:tb.uuid});
  const lostBare=w0-b.system.wounds.value;
  b.flags.koronus.combatData.armor.body={name:'Панцирь',rating:6,warded:true};
  const w1=b.system.wounds.value;queue.push(10,90,10);await run({id:'husk',source:ta.uuid,target:tb.uuid});
  const lostWarded=w1-b.system.wounds.value;
  assert.ok(lostWarded<lostBare,`обереги поглощают урон (${lostBare} → ${lostWarded})`);
});
