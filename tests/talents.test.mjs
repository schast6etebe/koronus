import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {a,b,W,R,queue,gm,patch} from './helpers/equipment-world.mjs';
import {talentEntries,talentRank,damageTalentBonus,trainedWith,basicTalentAccess,availableActions} from '../talents/model.mjs';
import {modifiersFor,effectiveStat,protectionFor,movement} from '../features/model.mjs';
import {personalInitiative} from '../talents/initiative.mjs';
import {useTalent} from '../talents/runtime.mjs';
import {condition,hasCondition} from '../weapons/states.mjs';
import {newWeapon} from '../character/scripts/combat.mjs';
import {quickAttack,quickDamage} from '../weapons/quick-attack.mjs';
import {combatAction} from '../combat/actions.mjs';
import {turnState} from '../combat/state.mjs';
import {fear} from '../core/expanded.mjs';
const give=(...names)=>{a.flags.koronus.talents=Object.fromEntries(names.map((name,i)=>['t'+i,{id:'t'+i,name}]));};
const bonus=q=>modifiersFor(a,q).value;
let w,combat;
beforeEach(()=>{
 a.type='acolyte';a.system.fatigue.value=0;
 w={...newWeapon('sword','melee'),name:'Меч',weaponClass:'Одноручное',equipped:true,damage:'1d10+СИЛ'};a.flags.koronus.combatData.weapons=[w];
 combat={id:'c',round:1,turn:0,started:true,combatants:[{id:'ca',actor:a,getFlag:()=>null},{id:'cb',actor:b,getFlag:()=>null}],get combatant(){return this.combatants[this.turn]},get turns(){return this.combatants},getFlag(){}};
});
test('same named talent in selector and Item grants damage bonus once; aliases remain compatible',()=>{
 give('Сокрушительный выстрел');a.flags.koronus.talents.t0.effect='ranged';a.flags.koronus.talents.t0.value=2;
 a.items.push({type:'talent',name:'Могучий выстрел',system:{effect:'ranged',value:2}});
 assert.equal(talentEntries(a).length,1);assert.equal(damageTalentBonus(a,'ranged'),2);assert.equal(damageTalentBonus(a,'melee'),0);
});
test('repeatable ranks use highest entry and support old numeric suffix without mutating source',()=>{
 give('Крепкое телосложение (3)');a.items.push({type:'talent',name:'Крепкое телосложение',system:{rank:2}});
 assert.equal(talentRank(a,'Крепкое телосложение'),3);assert.equal(a.system.wounds.max,100);
});
test('Prosanguine heals after Tech Use and natural 96 disables it for a week',async()=>{
  give('Просангвинация');a.system.skills.techUse.advance=1;a.system.wounds.value=80;
  queue.push(30,4);
  const success=await useTalent(a,{id:'prosanguine'},'heal',gm);
  assert.equal(a.system.wounds.value,84);
  assert.ok(success.lines.some(line=>line.includes('восстановлено 4 ран')));
  queue.push(96);
  await useTalent(a,{id:'prosanguine'},'overload',gm);
  await assert.rejects(()=>useTalent(a,{id:'prosanguine'},'blocked',gm),/перегружена/);
  await game.time.advance(7*24*60*60);
  queue.push(30,1);
  await useTalent(a,{id:'prosanguine'},'recovered',gm);
  assert.equal(a.system.wounds.value,85);
});
test('narrative called shot records chosen zone and costs a full action in combat',async()=>{
  give('Снайпер');
  const gun={...newWeapon('gun','ranged'),name:'Лазган',weaponClass:'Лёгкое',equipped:true,carried:true,ammo:10,ammoMax:10,damage:'1d10+3'};
  a.flags.koronus.combatData.weapons=[gun];game.combat=combat;
  queue.push(20);
  const result=await quickAttack(a,gun,{calledZone:'head'},'called');
  assert.ok(result.lines.some(line=>line.includes('точечная атака +0')));
  assert.equal(a.getFlag('koronus','weaponPendingDamage').calledZone,'head');
  assert.equal(turnState(a,combat).spent,2);
});
test('Autosanguine restores two wounds once per game day and respects overload',async()=>{
  give('Автосангвинация');a.system.wounds.value=80;
  await useTalent(a,{id:'autosanguine'},'day1',gm);
  assert.equal(a.system.wounds.value,82);
  await assert.rejects(()=>useTalent(a,{id:'autosanguine'},'repeat',gm),/уже учтено/);
  await game.time.advance(86400);
  await useTalent(a,{id:'autosanguine'},'day2',gm);
  assert.equal(a.system.wounds.value,84);
  await a.setFlag('koronus','prosanguineDisabledUntil',game.time.worldTime+604800);
  await game.time.advance(86400);
  await assert.rejects(()=>useTalent(a,{id:'autosanguine'},'overloaded',gm),/перегружена/);
});
test('specialized bonuses require matching context, can stack different talents, disappear on removal',()=>{
 give('Связи (Инквизиция)','Хорошая репутация (Инквизиция)','Соперник (Военные)');
 assert.equal(bonus({stat:'fel'}),0);assert.equal(bonus({stat:'fel',organization:'Инквизиция'}),20);assert.equal(bonus({stat:'fel',organization:'Военные'}),-10);
 give();assert.equal(bonus({stat:'fel',organization:'Инквизиция'}),0);
});
test('Talented, Heightened Senses and Resistance use actual skill/sense/hazard queries',()=>{
 give('Одарённый (Медика)','Обострённые чувства (Зрение)','Сопротивляемость (Газы)');
 assert.equal(bonus({stat:'int',skill:'medicae'}),10);assert.equal(bonus({stat:'bs'}),0);assert.equal(bonus({stat:'per',sense:'visual'}),10);assert.equal(bonus({stat:'t',hazard:'gas'}),10);
});
test('Talented specialization passed through sheet check changes actual target',async()=>{
 give('Одарённый (Медика)');a.system.skills.medicae.advance=1;queue.push(49);const r=await R.featureCheck(a,{skill:'medicae',sheetContext:true},W.createEventLog());assert.equal(r.target,50);assert.equal(r.success,true);
});
test('Infused Knowledge, Hotshot and Polyglot expose base access without granting training',()=>{
 give('Вложенные знания','Ас','Полиглот');const flags=basicTalentAccess(a);
 for(const key of ['commonLore','scholasticLore','pilot','speakLanguage'])assert.equal(flags.skillBasicAccess[key],true);
 assert.notEqual(a.flags.koronus.skillBasicAccess?.pilot,true);assert.equal(modifiersFor(a,{skill:'pilot'}).basic,true);
});
test('training All excludes Primitive and exotic, honors case and old untyped imported records',()=>{
 give('Владение лёгким оружием (Все)');assert.equal(trainedWith(a,{trainingTalent:'Владение лёгким оружием (Лазерное)'}),true);
 assert.equal(trainedWith(a,{trainingTalent:'Владение лёгким оружием (Примитивное)'}),false);
 assert.equal(trainedWith(a,{trainingTalent:'Владение экзотическим оружием (Все)'}),false);
 a.items.push({name:'Владение лазерным'});assert.equal(trainedWith(a,{trainingTalent:'владение лазерным'}),true);
});
test('Machinator adds derived attributes; removing talent restores original values',()=>{
 give('Машинное облачение');assert.equal(effectiveStat(a,'s').value,50);assert.equal(effectiveStat(a,'t').bonus,5);assert.equal(effectiveStat(a,'ag').value,35);assert.equal(effectiveStat(a,'fel').value,35);
 assert.equal(a.system.characteristics.strength.base,40);give();assert.equal(effectiveStat(a,'s').value,40);
});
test('Lightning Reflexes raises unnatural Ag multiplier by one, Paranoia stacks once',()=>{
 give('Молниеносные рефлексы','Паранойя');a.flags.koronus.featureState={sessions:[{id:'x',effects:[{type:'bonusMultiplier',stat:'ag',value:2}]}]};
 assert.equal(effectiveStat(a,'ag').bonus,8);assert.equal(personalInitiative(a),14);
});
test('Combat Sense can substitute Perception without granting doubled Perception from Reflexes',()=>{
 give('Боевое чутьё','Молниеносные рефлексы','Паранойя');a.system.characteristics.perception.base=70;
 assert.equal(personalInitiative(a,'per'),9);assert.equal(personalInitiative(a,'ag'),10);
});
test('fear immunity and Unshakable Faith connect to legacy fear button, not just generic checks',async()=>{
 give('Непоколебимая вера');foundry.applications={api:{DialogV2:{input:async()=>({grade:0,mod:0})}}};queue.push(80,20);
 const msg=await fear(a);assert.equal(msg.rolls.length,2);assert.match(msg.content,/Переброс/);assert.equal(queue.length,0);
 give('Бесстрашие');assert.equal(protectionFor(a,'fear'),true);assert.equal((await fear(a)).rolls.length,0);
});
test('Strong Minded rerolls psychic WP opposition, Bastion adds twice psy-rating',async()=>{
 give('Бастион железой воли','Могучий разум');a.system.psy.rating=4;queue.push(80,47);
 const r=await R.featureCheck(a,{stat:'wp',purpose:'psychicOpposed'},W.createEventLog());assert.equal(r.target,48);assert.equal(r.success,true);assert.equal(queue.length,0);
});
test('Swift/Lightning attacks are separate hit tests, exactly one full action, damage only for hits',async()=>{
 give('Молниеносная атака','Сокрушительный удар');game.combat=combat;queue.push(30,80,20);
 const result=await quickAttack(a,w,{attackStyle:'lightning'},'multi');const pending=a.getFlag('koronus','weaponPendingDamage');
 assert.equal(result.rolls.length,3);assert.equal(pending.hits,2);assert.deepEqual(pending.attacks.map(x=>x.success),[true,false,true]);assert.equal(turnState(a,combat).spent,2);assert.equal(turnState(a,combat).history.length,1);
 queue.push(7,8);const damage=await quickDamage(a,W.record(a).weapons[0],'damage');assert.equal(damage.rolls.length,2);assert.equal(turnState(a,combat).spent,2);assert.ok(damage.rolls.every(r=>r.formula.includes('2')));
 assert.equal((await quickDamage(a,w,'twice')).rolls.length,0);
});
test('series attack requires talent, melee weapon and enough CHD before any roll or damage overwrite',async()=>{
 await assert.rejects(()=>quickAttack(a,w,{attackStyle:'lightning'},'bad'),/отсутствует/);
 give('Молниеносная атака');await assert.rejects(()=>quickAttack(a,{...w,kind:'ranged'},{attackStyle:'lightning'},'bad'),/холодного/);
 game.combat=combat;await W.spendAction(a,1);await assert.rejects(()=>quickAttack(a,w,{attackStyle:'lightning'},'bad'),/потрачены/);assert.equal(a.getFlag('koronus','weaponPendingDamage'),undefined);
});
test('Unarmed Master changes attack snapshot, never permanently rewrites weapon damage/traits',async()=>{
 give('Мастер кулачного боя');w.weaponClass='Безоружное';w.damage='1d5-3+СИЛ';w.traits=['primitive'];queue.push(20);await quickAttack(a,w,{},'fist');
 const pending=a.getFlag('koronus','weaponPendingDamage');assert.equal(pending.weapon.damage,'1d10+СИЛ');assert.equal(pending.weapon.traits.includes('primitive'),false);
 assert.equal(W.record(a).weapons[0].damage,'1d5-3+СИЛ');assert.deepEqual(W.record(a).weapons[0].traits,['primitive']);
});
test('Iron Jaw can roll while stunned, failed test cannot be repeated for same condition',async()=>{
 give('Железная челюсть');await condition(a,'stunned',2);queue.push(90);await useTalent(a,{id:'ironJaw'},'jaw',gm);assert.equal(hasCondition(a,'stunned'),true);
 await assert.rejects(()=>useTalent(a,{id:'ironJaw'},'again',gm),/уже выполнена/);
});
test('Iron Jaw success removes stun; unavailable talent action is rejected',async()=>{
 await assert.rejects(()=>useTalent(a,{id:'ironJaw'},'bad',gm),/нет этой способности/);
 give('Железная челюсть');await condition(a,'stunned',2);queue.push(20);await useTalent(a,{id:'ironJaw'},'jaw',gm);assert.equal(hasCondition(a,'stunned'),false);
});
test('Leap Up removes Prone for zero CHD',async()=>{
 give('Подскок');game.combat=combat;await condition(a,'prone');await useTalent(a,{id:'leap'},'up',gm);assert.equal(hasCondition(a,'prone'),false);assert.equal(turnState(a,combat).spent,0);
});
test('Meditation removes one fatigue; Electrical Succour counts degrees and cannot over-heal fatigue',async()=>{
 give('Медитация','Подзарядка плоти');a.system.fatigue.value=3;queue.push(20);await useTalent(a,{id:'meditation'},'m',gm);assert.equal(a.system.fatigue.value,2);
 queue.push(20);await useTalent(a,{id:'electrical'},'e',gm);assert.equal(a.system.fatigue.value,0);
 game.combat=combat;a.system.fatigue.value=1;await assert.rejects(()=>useTalent(a,{id:'meditation'},'m',gm),/вне текущего боя/);
});
test('Technical Knock keeps ammo, spends half action, rejects second weapon in same round',async()=>{
 give('Ритуал освобождения');game.combat=combat;w.kind='ranged';w.jammed=true;w.ammo=5;
 await useTalent(a,{id:'unjam',weaponId:w.id},'unjam',gm);assert.equal(W.record(a).weapons[0].jammed,false);assert.equal(W.record(a).weapons[0].ammo,5);assert.equal(turnState(a,combat).spent,1);
 a.flags.koronus.combatData.weapons[0].jammed=true;await assert.rejects(()=>useTalent(a,{id:'unjam',weaponId:w.id},'repeat',gm),/этом раунде/);
});
test('Foresight bonus is consumed by next Intelligence check even on failure, not by other stats',async()=>{
 give('Дальновидность');await useTalent(a,{id:'foresight'},'foresight',gm);queue.push(30,80,30);
 await R.featureCheck(a,{stat:'wp'},W.createEventLog());assert.equal(a.getFlag('koronus','foresightReady'),true);
 assert.equal((await R.featureCheck(a,{stat:'int'},W.createEventLog())).target,50);assert.equal((await R.featureCheck(a,{stat:'int'},W.createEventLog())).target,40);
});
test('HUD Sprint doubles run distance and gives fatigue for consecutive rounds',async()=>{
 give('Спринт');game.combat=combat;assert.equal(movement(a).full,12);
 const run=()=>combatAction(a,{combatId:'c',operation:'move',mode:'run',sprint:true},'run',gm);
 assert.match((await run()).lines.join(' '),/48 м/);assert.equal(a.system.fatigue.value,0);combat.round=2;await run();assert.equal(a.system.fatigue.value,1);
});
test('official active abilities are only shown to actors who own them',()=>{
 assert.equal(availableActions(a).length,0);give('Подскок','Медитация');assert.deepEqual(availableActions(a).map(x=>x.id).sort(),['leap','meditation']);
});
test('Hatred has optional explicit opponent group and changes only matching melee attacks',async()=>{
 give('Ненависть (Орки)');queue.push(49);await quickAttack(a,w,{targetGroup:'орки'},'hate');assert.equal(a.getFlag('koronus','weaponPendingDamage').target,50);
 queue.push(49);await quickAttack(a,w,{},'ordinary');assert.equal(a.getFlag('koronus','weaponPendingDamage').target,40);
});
test('Catfall reduces damage distance by Ag bonus times 1+DoS but actual fall is unchanged',async()=>{
 give('Кошачье приземление');a.token.elevation=30;queue.push(20,12);
 const out=await R.equipmentAction(a,{operation:'fall',height:20},'fall',gm);assert.match(out.lines.join(' '),/высота для урона 8 м/);assert.equal(a.token.elevation,10);assert.equal(out.rolls[1].formula,'1d10+8');
});
test('active talent request authenticates ownership and is idempotent in the existing GM pipeline',async()=>{
 give('Медитация');a.system.fatigue.value=3;queue.push(20);
 const msg={id:'talent-request',author:gm,flags:{koronus:{weaponRequest:{actor:a.uuid,action:'talent:use',context:{id:'meditation'}}}},getFlag(ns,k){return this.flags[ns]?.[k]},async setFlag(ns,k,v){this.flags[ns][k]=v},async update(p){patch(this,p)}};
 await W.processRequest(msg);await W.processRequest(msg);assert.equal(msg.getFlag('koronus','weaponRequestState'),'done');assert.equal(a.system.fatigue.value,2);assert.equal(queue.length,0);
});
test('Hotshot grants +10 to trained piloting; Polyglot imposes -10 only on unlearned language',()=>{
 give('Ас','Полиглот');a.system.skills.pilot.advance=1;assert.equal(bonus({skill:'pilot',stat:'ag'}),10);
 a.system.skills.speakLanguage.advance=0;assert.equal(bonus({skill:'speakLanguage',stat:'int'}),-10);
 a.system.skills.speakLanguage.advance=1;assert.equal(bonus({skill:'speakLanguage',stat:'int'}),0);
});
test('Foundry Item prototype getters survive normalization and satisfy exact weapon training',()=>{
 const item=Object.create({get type(){return 'talent'},get id(){return 'i'},get name(){return 'Владение пистолетами (Лазерное)'},get system(){return {effect:'none'}}});a.items.push(item);
 assert.equal(talentEntries(a)[0].name,item.name);assert.equal(trainedWith(a,{trainingTalent:item.name}),true);
});
test('Flagellant records daily mortification and enables immediate free Frenzy with its Willpower protection',async()=>{
 give('Флагеллант','Неистовство');game.combat=null;game.time.worldTime=0;a.system.wounds.value=90;
 await useTalent(a,{id:'flagellant'},'ritual',gm);
 assert.equal(a.system.wounds.value,89);assert.equal(a.getFlag('koronus','flagellantDay'),0);
 assert.equal(bonus({stat:'wp',purpose:'malignancy'}),10);
 await assert.rejects(()=>useTalent(a,{id:'flagellant'},'repeat',gm),/уже отмечен/);
 game.combat=combat;
 const out=await useTalent(a,{id:'frenzy'},'rage',gm);
 assert.ok(out.lines.some(line=>line.includes('свободным действием')));
 assert.equal(turnState(a,combat).spent,0);
 assert.ok(effectiveStat(a,'s').value>40);
});
