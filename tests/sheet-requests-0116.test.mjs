import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.foundry={utils:{randomID:()=>'x'}};globalThis.game={};
const {outcome}=await import('../core/rules.mjs');
const OS=await import('../character/scripts/custom-skills.mjs');
const {changeWeaponHands,handsRequired,newWeapon}=await import('../character/scripts/combat.mjs');
const {specialRoundChoices}=await import('../weapons/ammunition.mjs');
const {diceStrip}=await import('../ui/chat-look.mjs');
test('степени успеха и провала в тексте проверки',()=>{
  assert.equal(outcome({success:true,degrees:2}),'успех, ступеней успеха: 2');
  assert.equal(outcome({success:false,degrees:0}),'провал, ступеней провала: 0');
});
test('строка «Кубики» показывает каждый выпавший куб',()=>{
  const html=diceStrip([{formula:'1d100',total:42,dice:[{faces:100,results:[{result:42,active:true}]}]},{formula:'2d10+3',total:12,dice:[{faces:10,results:[{result:4},{result:5}]}]}]);
  assert.match(html,/1d100/);assert.match(html,/>42</);assert.match(html,/>4<.*>5</s);assert.match(html,/= 12/);
});
test('свои умения: добавление, ступени, модификатор броска',()=>{
  let list=OS.addOwnSkill([],{name:'Учёное знание (Сады)',stat:'int',advanced:false,section:'extra'},'own_abcdef123456');
  assert.equal(list[0].section,'extra');
  assert.equal(OS.ownSkillModifier(list[0],41),-21,'без обучения — половина характеристики');
  list=OS.setOwnStage(list,'own_abcdef123456',3);assert.equal(OS.ownSkillModifier(list[0],41),20);
  list=OS.setOwnStage(list,'own_abcdef123456',3);assert.equal(list[0].stage,2,'повторный щелчок снимает ступень');
  const adv=OS.addOwnSkill([],{name:'Тайный обряд',stat:'wp',advanced:true},'own_bbbbbbbbbbbb')[0];
  assert.equal(OS.ownSkillModifier(adv,40),null,'продвинутое без обучения бросать нельзя');
  assert.throws(()=>OS.addOwnSkill(list,{name:'учёное знание (сады)',stat:'int'},'own_cccccccccccc'),/уже есть/);
});
test('два лёгких оружия: каждое одной рукой (−20), освобождение руки возвращает хват двумя',()=>{
  const a={...newWeapon('a'),id:'a',weaponClass:'Основное',carried:true},b={...newWeapon('b'),id:'b',weaponClass:'Основное',carried:true};
  let l=changeWeaponHands(changeWeaponHands([a,b],'a'),'b');
  assert.ok(l.every(w=>w.equipped&&w.oneHandedBasic&&handsRequired(w)===1));
  l=changeWeaponHands(l,'b');assert.equal(l.find(w=>w.id==='a').oneHandedBasic,false);
});
test('особые патроны подбираются по оружию',()=>{
  const ids=w=>specialRoundChoices(w).map(a=>a.id);
  const bolter={kind:'ranged',bookFamily:'bolt',name:'Болтер'};
  assert.ok(ids(bolter).includes('faithKraken')&&ids(bolter).includes('coreStormBolts'));
  assert.ok(!ids({kind:'ranged',bookFamily:'launcher',name:'Ракетница'}).length,'у пусковых — своя система снарядов');
});
test('0.116.2: числовые эффекты особых патронов применяются к профилю',async()=>{
  const {effectiveWeapon,upgradeAttackBonus}=await import('../weapons/upgrades.mjs');
  const bolter={...newWeapon('b'),name:'Болтер',bookFamily:'bolt',weaponClass:'Основное',damage:'1d10+5',penetration:4,traits:['tearing'],range:90};
  const k=effectiveWeapon({...bolter,specialRounds:'faithKraken'});assert.equal(k.damage,'1d10+4');assert.equal(k.penetration,8);
  const st=effectiveWeapon({...bolter,specialRounds:'coreStormBolts'});assert.equal(st.damageType,'Энергетический');assert.ok(st.traits.includes('shocking'));
  const df=effectiveWeapon({...bolter,specialRounds:'faithDragonfire'});assert.ok(df.traits.includes('blast'));assert.equal(df.propertyParameters.radius,2);
  const stub={...newWeapon('s'),name:'Автоган',bookFamily:'stub',weaponClass:'Основное',damage:'1d10+3',penetration:0,traits:[],range:90};
  assert.equal(effectiveWeapon({...stub,specialRounds:'blackFuzeline'}).damage,'1d10+4');
  assert.equal(upgradeAttackBonus({...stub,specialRounds:'stormTracer',mode:'auto'}),5);
  assert.equal(effectiveWeapon({...stub}).damage,'1d10+3','без особых патронов профиль прежний');
});
test('0.117.0: выбор руки, пистолетная рукоять, тяжёлое только двумя руками',async()=>{
  const {setWeaponHand,weaponHandOptions}=await import('../character/scripts/combat.mjs');
  const gun={...newWeapon('g'),id:'g',weaponClass:'Основное',carried:true,equipped:true};
  assert.deepEqual(weaponHandOptions(gun),['both','rightArm','leftArm']);
  let l=setWeaponHand([gun],'g','leftArm');assert.ok(l[0].oneHandedBasic);assert.equal(l[0].heldHand,'leftArm');
  l=setWeaponHand(l,'g','both');assert.equal(l[0].oneHandedBasic,false);
  const grip={...gun,id:'p',upgrades:['blackPistolGrip']};assert.equal(handsRequired(grip),1);assert.deepEqual(weaponHandOptions(grip),['rightArm','leftArm']);
  assert.ok(!setWeaponHand([grip],'p','leftArm')[0].oneHandedBasic,'с рукоятью штрафа нет');
  const heavy={...gun,id:'h',weaponClass:'Тяжёлое'};assert.deepEqual(weaponHandOptions(heavy),[]);
  assert.throws(()=>setWeaponHand([heavy],'h','leftArm'),/двумя руками/);
});
test('0.117.0: в окне фракции у героя все девять характеристик',async()=>{
  const {topStats}=await import('../factions/scripts/heroes-tab.mjs');
  const sys={characteristics:Object.fromEntries(['weaponSkill','ballisticSkill','strength','toughness','agility','intelligence','perception','willpower','fellowship'].map((k,i)=>[k,{value:30+i}]))};
  const st=topStats(sys);assert.equal(st.length,9);assert.equal(st.filter(s=>s.top).length,3);assert.equal(st[0].short,'НББ');
});
