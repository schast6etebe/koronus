import {stacksOf} from './registry.mjs';
import {seekPathActive,curseActive} from '../navigator/view.mjs';
import {actorWeaponProfile} from './actor-profile.mjs';
import {corruptionEffects} from '../corruption/effects.mjs';
import {insanityEffects} from '../insanity/effects.mjs';
import {fearPenalty} from '../combat/fear-state.mjs';
import {damageTalentBonus,talentEffects,hasTalent,talentEntries,meleeModes,unarmedProfile,trainedWith,calledShotPenalty,furiousFusillade} from '../talents/model.mjs';
import {effectiveStat,modifiersFor,requireResolved} from '../features/model.mjs';
import {record,saveWeapon,createEventLog,rawDamage,LUMINEN_WEAPON_ID,isLuminen,applyWeaponHit,beginArmorAttack} from './runtime.mjs';
import {properties,ammoCost,failure,hitCount,test,damageFormula,hitZone} from './rules.mjs';
import {location,zones,outcome} from '../core/rules.mjs';
/** Дистанция без токенов: полоса (в упор, близко, обычная, далеко, предельная) — модификатор по книге и условная дистанция для свойств оружия. */
export const RANGE_BANDS=[['point','В упор (до 2 м)',30],['short','Близко (до ½ дальности)',10],['normal','Обычная',0],['long','Далеко (до 3× дальности)',-10],['extreme','Предельная (больше 3×)',-30]];
export function bandDistance(w,band){const r=Math.max(1,Number(w?.range)||10);return {point:1,short:Math.max(1.5,r*0.4),normal:r,long:r*2.5,extreme:r*3.5}[band]??r;}
export function hitZones(roll,hits,called=''){const first=called||location(roll);return Array.from({length:Math.max(0,hits)},(_,i)=>i?hitZone(first,i):first);}
import {weaponModifier,fireModeOptions,handsRequired} from '../character/scripts/combat.mjs';
import {effectiveWeapon} from './upgrades.mjs';
import {statSources} from '../character/scripts/progression.mjs';
import {archMilitantWeaponBonus} from '../origins/career-gear.mjs';
import {flags} from './runtime.mjs';
import {spendAction} from './runtime.mjs';
import {canAct} from './states.mjs';
import {wrathReady} from '../talents/faith.mjs';
import {stunPlan,takedownPlan} from '../combat/stun.mjs';
import {consumeCounter} from '../combat/counter.mjs';
import {manualOutnumber,outnumberBonus} from '../combat/outnumber.mjs';
import {assaultPlan,afterAssault,consumeFurious,brutalChargeBonus} from '../combat/assault.mjs';
export const fireModes=fireModeOptions;
export function dualWeapons(actor,primary,secondary){
 const weapons=[primary,secondary],specs=talentEntries(actor).filter(t=>t.base==='парное оружие').map(t=>t.spec);
 if(!primary||!secondary||primary.id===secondary.id||weapons.some(w=>!w.carried||!w.equipped||w.destroyed||w.jammed||w.cooldown>0||w.reloadRemaining>0||w.needsAmmoProfile||w.needsDamageType||handsRequired(w)!==1||w.kind==='ranged'&&!(w.weaponClass==='Пистолет'||w.oneHandedBasic)))throw Error('Нужны два разных исправных одноручных оружия в разных руках; стрелковое — пистолет.');
 if(primary.heldHand===secondary.heldHand)throw Error('Укажите разную руку для каждого оружия.');
 for(const w of weapons){
  const valid=w.kind==='ranged'?['стрельба','дальний бой']:['рукопашная','ближний бой','холодное оружие'];
  if(!specs.some(spec=>valid.includes(spec)))throw Error(`Нужен талант «Парное оружие (${w.kind==='ranged'?'Стрельба':'Рукопашная'})».`);
 }
 const base=-20+(hasTalent(actor,'Амбидекстрия')?10:0);
 const penalties=weapons.map(w=>Math.min(0,base+(w.kind==='ranged'&&weapons.every(g=>g.kind==='ranged')&&hasTalent(actor,'Акимбо')?10:0)));
 return {penalty:penalties[0],penalties};
}
export const dualPistols=dualWeapons;
/** «Двойной удар» / «Двойной выстрел»: один тест на оба оружия, без −20 за два оружия. */
export function twinStrikeTalent(actor,primary,secondary){
 const pair=[primary,secondary];
 if(pair.every(w=>w?.kind==='melee'))return hasTalent(actor,'Двойной удар')?'Двойной удар':null;
 if(pair.every(w=>w?.kind==='ranged'&&w.weaponClass==='Пистолет'))return hasTalent(actor,'Двойной выстрел')?'Двойной выстрел':null;
 return null;
}
export function twinStrikePlan(actor,primary,secondary,c={}){
 dualWeapons(actor,primary,secondary);
 const talent=twinStrikeTalent(actor,primary,secondary);
 if(!talent)throw Error(primary?.kind==='melee'?'Нужен талант «Двойной удар» и два холодных оружия.':'Нужен талант «Двойной выстрел» и два пистолета.');
 if(c.calledZone)throw Error(`${talent} не совмещается с точечной атакой.`);
 for(const w of [primary,secondary])if(w.kind==='ranged'&&w.ammo<1)throw Error(`Нет патронов: ${w.name}.`);
 return {talent,label:`${talent}: один тест ${primary.kind==='melee'?'Ближнего':'Дальнего'} боя за полное действие, без штрафа −20; при успехе попадают оба оружия. Броня считается для каждого попадания, БВ — один раз от суммы. Одна успешная защита отменяет оба.`};
}
export function dualPlan(actor,primary,secondary,c={}){
 const {penalties}=dualWeapons(actor,primary,secondary);
 if(c.calledZone)throw Error('Парная атака не совмещается с точечной атакой.');
 const plan=[primary,secondary].map((original,index)=>{
  const mode=original.kind==='melee'?'single':(index?c.offhandMode:c.fireMode)||'single';
  if(!fireModes(original).some(([id])=>id===mode)||original.kind==='ranged'&&original.ammo<ammoCost({...original,mode}))throw Error(`Недоступный режим или недостаточно патронов: ${original.name}.`);
  return {original,weapon:unarmedProfile(actor,actorWeaponProfile(actor,effectiveWeapon({...original,mode}))),mode,penalty:penalties[index]};
 });
 return plan;
}
export async function quickAttack(actor,w,c={},event){
 const original=w;w=unarmedProfile(actor,actorWeaponProfile(actor,effectiveWeapon(w)));
 const crowd=w.kind==='melee'?outnumberBonus(actor,manualOutnumber(c)):{bonus:0,lines:[]};
 if(crowd.bonus)c={...c,modifier:(Number(c.modifier)||0)+crowd.bonus};
 const withCrowd=async promise=>{const log=await promise;if(crowd.lines.length&&log?.lines)log.lines.unshift(...crowd.lines);return log;};
 const style=c.attackStyle||'single';
 if(style==='dual'&&c.twinStrike){
  const second=record(actor).weapons.find(x=>x.id===c.offhandId),plan=twinStrikePlan(actor,original,second,c);
  canAct(actor);await spendAction(actor,2,false,true,false,plan.talent);
  const log=await singleAttack(actor,w,{...c,fireMode:'single',modifier:Number(c.modifier)||0},event,{paid:true,original});
  log.lines.unshift(plan.label);
  const pending=actor.getFlag('koronus','weaponPendingDamage');
  if(pending?.hits){
   const offhand=unarmedProfile(actor,actorWeaponProfile(actor,effectiveWeapon({...second,mode:'single'})));
   if(second.kind==='ranged')await saveWeapon(actor,{...second,ammo:second.ammo-1});
   await actor.setFlag('koronus','weaponPendingDamage',{...pending,hits:2,attacks:[{...pending,hits:1},{...pending,hits:1,weapon:offhand,mode:'single'}],consumed:false});
   log.lines.push(`Оба оружия попали. Нажмите «Урон»: при подсчёте вычтите БВ цели один раз из суммы урона обоих попаданий.`);
  }
  return withCrowd(Promise.resolve(log));
 }
 if(style==='dual'){
  const second=record(actor).weapons.find(x=>x.id===c.offhandId),plan=dualPlan(actor,w,second,c);
  canAct(actor);
  await spendAction(actor,2,false,true,false,'Множественные атаки · два оружия');
  const result=createEventLog(),attacks=[];
  result.lines.push(`Множественные атаки: два оружия, полное действие; штрафы ${plan.map(p=>p.penalty).join(" / ")}.`);
  for(const part of plan){
   const gun=part.weapon;
   const log=await singleAttack(actor,gun,{...c,fireMode:part.mode,modifier:(Number(c.modifier)||0)+part.penalty},event+':'+gun.id,{paid:true,original:part.original});
   result.lines.push(...log.lines);result.rolls.push(...log.rolls);
   attacks.push(actor.getFlag('koronus','weaponPendingDamage'));
  }
  const hits=attacks.reduce((n,a)=>n+(a?.hits||0),0);
  await actor.setFlag('koronus','weaponPendingDamage',{...attacks[0],attacks,hits,event,consumed:false});
  result.lines.push(`Итого ${hits} попаданий. ${hits?'Нажмите «Урон» для отдельного броска по каждому попаданию.':''}`);
  return result;
 }
 if(style==='supportFire'){
  if(!hasTalent(actor,'Огневая поддержка'))throw Error('Нужен талант «Огневая поддержка».');
  if(w.kind!=='ranged')throw Error('Огневая поддержка — выстрел из дальнобойного оружия.');
  canAct(actor);const plan=assaultPlan(actor,'supportFire');
  await spendAction(actor,0,true,false,false,'Огневая поддержка');
  const log=await singleAttack(actor,w,{...c,fireMode:'single',modifier:(Number(c.modifier)||0)+plan.bonus},event,{paid:true,original});
  log.lines.unshift(plan.label);
  if(actor.getFlag('koronus','weaponPendingDamage')?.hits)log.lines.push('Нажмите «Урон», чтобы бросить урон.');
  return log;
 }
 if(['allOut','charge','furious'].includes(style)){
  if(w.kind!=='melee')throw Error('Этот приём выполняется холодным оружием.');
  if(c.calledZone)throw Error('Приём не совмещается с точечной атакой.');
  canAct(actor);
  let plan,label;
  if(style==='furious'){const ready=await consumeFurious(actor,original);plan={style:ready.style,bonus:ready.bonus};label=`${ready.talent}: дополнительная атака за реакцию, +${ready.bonus}.`;await spendAction(actor,0,'furious',false,false,ready.talent);}
  else{plan=assaultPlan(actor,style);label=plan.label;await spendAction(actor,plan.units,false,true,false,style==='allOut'?'Безоглядная атака':'Натиск');}
  const log=await singleAttack(actor,w,{...c,modifier:(Number(c.modifier)||0)+plan.bonus},event,{paid:true,original});
  log.lines.unshift(label);
  const pending=actor.getFlag('koronus','weaponPendingDamage');
  if(style!=='furious')await afterAssault(actor,style,original,!!pending?.hits,log);
  if(pending?.hits)log.lines.push('Нажмите «Урон», чтобы бросить отдельный урон за каждое попадание.');
  return log;
 }
 if(style==='counter'){
  if(w.kind!=='melee')throw Error('Контратака выполняется холодным оружием.');
  const ready=await consumeCounter(actor,original,null);
  const log=await singleAttack(actor,w,{...c,calledZone:'',modifier:(Number(c.modifier)||0)+ready.bonus},event,{paid:true,original});
  log.lines.unshift(ready.label);return log;
 }
 if(w.kind!=='melee'&&style!=='single')throw Error('Серия рукопашных атак требует холодного оружия.');
 const choice=meleeModes(actor).find(([id])=>id===style);
 if(w.kind==='melee'&&!choice)throw Error('Талант для выбранной серии атак отсутствует.');
 if(c.calledZone&&style!=='single')throw Error('Точечная атака не совмещается с серией ударов.');
 if(style==='stun'||style==='takedown'){
  if(w.kind!=='melee')throw Error('Приём выполняется холодным оружием или без оружия.');
  const plan=style==='stun'?stunPlan(actor):takedownPlan(actor);
  canAct(actor);await spendAction(actor,plan.units,false,true,false,style==='stun'?'Оглушение':'Нокдаун');
  const log=await singleAttack(actor,w,{...c,calledZone:'',modifier:(Number(c.modifier)||0)+plan.bonus},event,{paid:true,original});
  log.lines.unshift(plan.label);
  log.lines.push(style==='stun'?'Без токена цели: при попадании сравните 1к10+БС атакующего с 1к10+БВ+броня головы цели. Разница — раунды оглушения, плюс 1 уровень усталости.':'Без токена цели: если урон пробьёт броню и БВ, не вычитайте его; цель проходит тест Выносливости («Коренастое» +20) или оглушена на 1 раунд.');
  return withCrowd(Promise.resolve(log));
 }
 if(style==='single')return withCrowd(singleAttack(actor,w,c,event,{original}));
 canAct(actor);
 if(!w.carried||!w.equipped||w.destroyed||w.jammed||w.cooldown>0||w.reloadRemaining>0)throw Error('Оружие не готово к атаке.');
 const aim=actor.getFlag('koronus','weaponAim');
 await spendAction(actor,2,false,true,false,choice[1]);
 const result=createEventLog(),attacks=[];
 result.lines.push(choice[1]+'. Полное действие оплачено один раз.');
 for(let i=0;i<choice[2];i++){
  const log=await singleAttack(actor,w,c,event+':'+i,{paid:true,aim:i===0?aim:null,original});
  result.lines.push('Атака '+(i+1),...log.lines);result.rolls.push(...log.rolls);
  attacks.push(actor.getFlag('koronus','weaponPendingDamage'));
 }
 const totalHits=attacks.reduce((n,a)=>n+a.hits,0);
 await actor.setFlag('koronus','weaponPendingDamage',{...attacks[0],event,attacks,hits:totalHits,consumed:false});
 result.lines.push(`Серия завершена: ${totalHits} попаданий из ${attacks.length} атак.${totalHits?' Нажмите «Урон» один раз для всех попаданий.':''}`);
 return result;
}
async function singleAttack(actor,w,c,event,internal={}){
 const log=createEventLog(),available=fireModes(w);
 if(c.fireMode&&!available.some(([id])=>id===c.fireMode))throw Error('Выбранный режим стрельбы недоступен для этого оружия.');
 const mode=c.fireMode||available[0]?.[0]||'single',
  weapon={...w,mode},p=properties(weapon),mods=[];
 if(c.calledZone&&(!['head','body','leftArm','rightArm','leftLeg','rightLeg'].includes(c.calledZone)||mode!=='single'||p.has('blast')||p.has('flame')))throw Error('Точечная атака требует одну обычную пулю или один рукопашный удар и конкретную зону.');
 const trained=trainedWith(actor,weapon);
 canAct(actor);
 const ranged=w.kind==='ranged',savedAim=internal.paid?internal.aim:actor.getFlag('koronus','weaponAim'),aim=savedAim?.weapon===w.id&&!p.has('inaccurate')?Number(savedAim.bonus)||0:0;
 const stat=statSources(actor.system,flags(actor),ranged?'bs':'ws'),seekStat=seekPathActive(actor)?statSources(actor.system,flags(actor),'per'):null,base=Math.max(stat?.total||0,seekStat?.total||0),gmModifier=Number(c.modifier)||0,
  talentMod=talentEffects(actor,{stat:ranged?'bs':'ws',purpose:'attack',targetGroup:c.targetGroup}).filter(e=>e.type==='modifier').reduce((n,e)=>n+e.value,0)+(archMilitantWeaponBonus(actor,weapon)?10:0),
  modeMod=mode==='single'?0:mode==='semi'?10:20,twinMod=p.has('twinLinked')?Math.min(60,20*Math.max(1,stacksOf(w,'twinLinked'))):0,accMod=aim&&p.has('accurate')?10*Math.max(1,stacksOf(w,'accurate')):0,
  skillPenalty=trained?0:-20,weaponMod=weaponModifier(weapon),
  traitMod=weaponMod+modeMod+twinMod+skillPenalty+aim+accMod+(ranged?0:({poor:-10,good:5,best:10}[w.quality]||0))-(p.has('defensive')?10:0)+(c.calledZone?calledShotPenalty(actor,w.kind):0),target=base+Math.max(-100,Math.min(100,traitMod+gmModifier+talentMod+corruptionEffects(actor,c).reduce((n,e)=>n+e.value,0)+insanityEffects(actor,c).filter(e=>e.type==='modifier'&&(e.skill==='*'||e.stat===(ranged?'bs':'ws'))).reduce((n,e)=>n+e.value,0)+fearPenalty(actor)));
 const band=ranged?(RANGE_BANDS.find(b=>b[0]===c.rangeBand)||null):null,bandMod=band&&!(p.has('inaccurate')&&false)?band[2]:0;
 mods.push(`${ranged?'Дальний':'Ближний'} бой ${base}`,`прицеливание +${aim}${accMod?` +${accMod} Точное`:''}`,`оружие ${weaponMod>=0?'+':''}${weaponMod}`,`режим ${modeMod>=0?'+':''}${modeMod}`,...(p.has('twinLinked')?[`Спаренное +${twinMod}`]:[]),...(skillPenalty?[`нет владения ${skillPenalty}`]:[]),`модификатор ГМ ${gmModifier>=0?'+':''}${gmModifier}`);
 if(talentMod)mods.push(`таланты ${talentMod>0?'+':''}${talentMod}`);
 if(band)mods.push(`дистанция «${band[1]}» ${bandMod>=0?'+':''}${bandMod}`);else if(ranged)mods.push('дистанция не указана — без поправки');
 if(gmModifier)mods.push(`прочее ${gmModifier>0?'+':''}${gmModifier}`);
 if(c.calledZone)mods.push(`точечная атака ${calledShotPenalty(actor,w.kind)>=0?'+':''}${calledShotPenalty(actor,w.kind)}`);
 if(!weapon.carried||(!weapon.equipped&&weapon.weaponClass!=='Метательное')||weapon.destroyed||weapon.jammed||weapon.cooldown>0||weapon.reloadRemaining>0||weapon.needsAmmoProfile||weapon.needsDamageType||(ranged&&weapon.ammo<ammoCost(weapon))){
  log.lines.push(`Атака не выполнена: ${!weapon.carried||(!weapon.equipped&&weapon.weaponClass!=='Метательное')?'оружие не при себе или не в руках':weapon.destroyed?'оружие уничтожено':weapon.jammed?'оружие заклинило':weapon.cooldown>0?'оружие не остыло':weapon.reloadRemaining>0?'нужна перезарядка':weapon.needsDamageType?'тип урона не указан в переводе: выберите его с ГМ в настройках оружия':weapon.needsAmmoProfile?'сначала укажите профиль боеприпаса':'недостаточно боеприпасов'}.`);return log;
 }
 try{if(!internal.paid)await spendAction(actor,c.calledZone?2:mode==='single'?1:2,false,true);}catch(e){log.lines.push(`Атака не выполнена: ${e.message}`);return log;}
 if(isLuminen(weapon)&&hasTalent(actor,'Запас энергии'))log.lines.push(`Запас энергии: ${weapon.name} не вызывает усталости.`);
 else if(isLuminen(weapon)){
  const tolerance=effectiveStat(actor,'t').value+requireResolved(modifiersFor(actor,{stat:'t',purpose:'weaponSave'})).value;
  const fatigueDie=await log.roll('1d100'),fatigueTest=test(fatigueDie.total,tolerance);
  log.lines.push(`${weapon.name} — Выносливость ${fatigueDie.total}/${fatigueTest.target}: ${outcome(fatigueTest)}.`);
  if(!fatigueTest.success){await actor.update({'system.fatigue.value':(Number(actor.system.fatigue?.value)||0)+1});log.lines.push(`${weapon.name}: +1 уровень усталости.`);}
 }
 const finalTarget=Math.max(-100,target+bandMod);
 const die=await log.roll('1d100'),r=test(die.total,finalTarget);
 if(die.total<=5)r.success=true;if(die.total>=96)r.success=false;
 const cursed=curseActive(actor.getFlag?.('koronus','navigatorCurse')),err=failure(weapon,die.total,r.success,10,{cursed}),reliable=err.potential&&!err.overheat&&p.has('reliable')?(await log.roll('1d10')).total:10,
  fault=failure(weapon,die.total,r.success,reliable,{cursed});
 if(die.total>=96||fault.potential)r.success=false;
 if(furiousFusillade(actor,weapon,aim,r))log.lines.push('Шквальный огонь: +1 ступень успеха к прицельной очереди.');
 weapon.jammed=fault.jam;
 if(fault.overheat){weapon.cooldown=(await log.roll('1d10')).total;weapon.cooldownKind='overheat';}
 if(p.has('recharge')){weapon.cooldown=2;weapon.cooldownKind='recharge';}
 const hits=hitCount(weapon,r,band?{distance:bandDistance(weapon,band[0])}:{}),shots=ammoCost(weapon),hz=hitZones(die.total,hits,c.calledZone||'');
 weapon.ammo=Math.max(0,weapon.ammo-shots);
 await saveWeapon(actor,{...internal.original,ammo:weapon.ammo,jammed:weapon.jammed,cooldown:weapon.cooldown,cooldownKind:weapon.cooldownKind,mode:w.mode});
 const pending={weaponId:weapon.id,weapon,aim,strengthBonus:effectiveStat(actor,'s').bonus,hits,mode,shots,event,success:r.success,degrees:r.degrees,roll:die.total,target:finalTarget,zones:hz,targetUuid:String(c.targetOnly||''),calledZone:c.calledZone||'',created:game.time?.worldTime||0,consumed:false};
 await actor.setFlag('koronus','weaponPendingDamage',pending);
 log.lines.push(`${weapon.name} · ${!ranged?'удар':mode==='single'?'одиночный выстрел':mode==='semi'?`короткая очередь (${weapon.shots.semi})`:`длинная очередь (${weapon.shots.auto})`}.`);
 log.lines.push(`d100: ${die.total} против ${finalTarget} (${mods.join('; ')}): ${r.success?'попадание':'промах'}, ${r.degrees} степ. ${r.success?'успеха':'провала'}; попаданий: ${hits}.`);
 if(hits&&!p.has('blast')&&!p.has('flame'))log.lines.push(`Куда попало: ${hz.map((z,i)=>`${i+1}-я — ${zones[z]}`).join(', ')}${c.calledZone?'':` (первая — по перевёрнутому броску ${String(die.total%100).padStart(2,'0').split('').reverse().join('')}, следующие — по таблице очереди)`}.`);
 if(hits&&p.has('blast'))log.lines.push('Взрыв: зону каждой цели бросьте отдельно (кнопка «Урон» на листе цели).');
 if(hits&&p.has('flame'))log.lines.push('Огонь: попадание в корпус.');
 if(c.calledZone&&hits)log.lines.push(`Заявлена точечная атака в зону ${c.calledZone}; без токена защиту и последствия применяет ведущий.`);
 if(ranged&&weapon.id!==LUMINEN_WEAPON_ID)log.lines.push(`Боеприпасы: −${shots}; осталось ${weapon.ammo}.${weapon.jammed?' Осечка.':''}${fault.overheat?` Перегрев на ${weapon.cooldown} раунд(а).`:''}`);
 if(hits&&!internal.paid)log.lines.push('Нажмите «Урон», чтобы бросить отдельный урон за каждое попадание.');
 return log;
}
export async function quickDamage(actor,w,event){
 const log=createEventLog(),pending=actor.getFlag('koronus','weaponPendingDamage'),weapon=record(actor).weapons.find(x=>x.id===w.id);
 if(actor.getFlag('koronus','weaponLastResult')?.weaponId===w.id&&(!pending||pending.consumed)){
  log.lines.push('Атака по токену уже рассчитала и применила урон. Повторный бросок не требуется.');return log;
 }
 if(!pending||pending.weaponId!==w.id||pending.consumed){log.lines.push('Нет неразрешённого попадания этим оружием. Сначала выполните «Атаку».');return log;}
 if(!pending.hits){log.lines.push(`Последняя атака: ${pending.roll} против ${pending.target}, попаданий нет. Урон не бросается.`);return log;}
 const wrathFlag=wrathReady(actor),wrathState=wrathFlag?{...wrathFlag,actorUuid:actor.uuid,used:false}:null;
 // Цель отмечена (T), но своего токена на сцене нет: урон применяется к цели сам — по зоне каждого попадания.
 const victimDoc=pending.targetUuid?await fromUuid(pending.targetUuid):null,victim=victimDoc?.actor||(victimDoc?.documentName==='Actor'?victimDoc:null);
 const firstArmor=victim?await beginArmorAttack(victim,event):null;
 if(victim)log.lines.push(`Цель: ${victim.name} — урон применяется сразу (броня зоны, ББ, БВ, критический урон).`);
 let hitIndex=0;for(const strike of pending.attacks||[pending]){
 if(!strike.hits)continue;
 const mode={...(strike.weapon||weapon),mode:strike.mode},p=properties(mode),talentDamage=damageTalentBonus(actor,mode.kind)+(archMilitantWeaponBonus(actor,mode)?2:0)+brutalChargeBonus(actor);
 log.lines.push(`${mode.name}: ${strike.hits} попаданий; ${talentDamage?`модификатор таланта к урону ${talentDamage>0?'+':''}${talentDamage}.`: 'модификаторов талантов к урону нет.'}`);
 if(mode.ammoProfileNotes||mode.notes)log.lines.push(mode.ammoProfileNotes||mode.notes);
 for(let i=0;i<strike.hits;i++){
  const d=await rawDamage(mode,{wrathState,strengthBonus:strike.strengthBonus||0,talentDamage,attackTarget:strike.target,aim:strike.aim||0,degrees:strike.degrees},log);
  const zoneName=p.has('flame')?zones.body:strike.zones?.[i]?zones[strike.zones[i]]:'';
  log.lines.push(`Попадание ${++hitIndex}${zoneName?` (${zoneName})`:''}: ${damageFormula(mode,{strengthBonus:strike.strengthBonus||0,talentDamage,aim:strike.aim||0,degrees:strike.degrees})} = ${d.damage} урона${p.has('unstable')?` (${d.unstableDie===1?'половина':d.unstableDie===10?'двойной':'обычный'} по Непредсказуемому)`:''}.`);
  if(victim){const zone=p.has('flame')?'body':strike.zones?.[i]||'body';await applyWeaponHit(actor,mode,victim,zone,{fixedDamage:d.damage,damageType:mode.damageType,firstAttack:firstArmor,degrees:strike.degrees,cover:0},log,`${event}:${i}`);continue;}
  const criticalTalent=mode.kind==='melee'?'Калечащий удар':'Калечащий выстрел';if(hasTalent(actor,criticalTalent))log.lines.push(`${criticalTalent}: если попадание нанесло критический урон после брони, БВ и оставшихся ран, увеличьте только критический урон на ${mode.kind==='melee'?4:2}. В показанный обычный урон эта добавка не включена.`);
  if(p.has('shocking'))log.lines.push(`Шоковое: если это попадание нанесло раны, цель проходит тест Выносливости с +10 за каждое ОБ поражённой зоны; при провале оглушается на половину потерянных ран, округляя вверх.`);
  if(p.has('toxic'))log.lines.push('Отравленное: если это попадание нанесло раны, цель проходит Выносливость с −5 за каждую потерянную рану; при провале получает 1к10 ран без ББ и БВ.');
  if(p.has('snare'))log.lines.push('Опутывающее: цель проходит Ловкость; при провале становится опутанной.');
  if(p.has('flame'))log.lines.push('Огненное: цель проходит Ловкость; при провале начинает гореть. Живая 9 на кубике урона вызывает осечку.');
 }
 }
 if(wrathState?.used)await actor.setFlag('koronus','wrathReady',null);
 await actor.setFlag('koronus','weaponPendingDamage',{...pending,consumed:true});
 return log;
}
