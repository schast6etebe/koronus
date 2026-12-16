import {outcome} from '../core/rules.mjs';
import {hasTalent as hasRuleTalent,trainedWith} from '../talents/model.mjs';
import {record, saveWeapon, request, registerFeatureAction, createEventLog, serial, spendAction, dodgeTarget, flags} from '../weapons/runtime.mjs';
import {canAct,condition} from '../weapons/states.mjs';
import {parryModifier, test} from '../weapons/rules.mjs';
import {movement, featureEffects, modifiersFor, requireResolved} from '../features/model.mjs';
import {statSources} from '../character/scripts/progression.mjs';
import {activeCombat} from '../play/mode.mjs';
import {memberFor, turnState, refundLast} from './state.mjs';
import {readyCost} from './traits.mjs';
import {handsRequired,handsUsed} from '../character/scripts/combat.mjs';
import {assigned} from '../core/talents.mjs';
import {nearTarget} from '../play/context.mjs';
import {ironcladWorn} from '../defenses/armor-catalog.mjs';
import {requestTalentChoice} from './talent-choice.mjs';
import {armManeuver} from './maneuvers.mjs';
import {armCounter} from './counter.mjs';
import {psynisciencePlan} from './psyniscience.mjs';
import {chargeLabel} from './assault.mjs';
import {originEffects} from '../origins/catalog.mjs';
export const sendCombatAction = (actor, operation, data={}) => request(actor, null, operation==='undo'?'combat:undo':'combat:action', {operation,...data,combatId:game.combat?.id});
export function activeTalents(actor) {
  const originActions=originEffects(actor).talents.filter(t=>['Выявленная склонность (Быстрый как ветер)','Выявленная склонность (Пример для подражания)','Выявленная склонность (Умелый охотник)'].includes(t.name)).map(t=>({...t,activation:t.name.includes('Быстрый')?'reaction':t.name.includes('Пример')?'half':'full'}));
  return [...new Map([...Object.values(assigned(actor)),...Array.from(actor.items||[]).filter(i=>['talent','trait'].includes(i.type)).map(i=>({id:i.id,name:i.name,activation:i.system.activation,notes:i.system.notes})),...originActions].map(t=>[t.name,t])).values()]
    .filter(t=>['half','full','free','reaction'].includes(t.activation));
}
export async function combatAction(actor,c,event,author) {
  const combat=activeCombat();
  if(!combat?.started||combat.id!==c.combatId||!memberFor(combat,actor))throw Error('Действие относится к начатому текущему бою.');
  const log=createEventLog();
  if(c.operation==='undo'){
    if(!author?.isGM)throw Error('Возврат ЧД доступен только ведущему.');
    const state=turnState(actor,combat),last=refundLast(state);
    await actor.setFlag('koronus','weaponActions',state);
    log.lines.push(`Возвращено ${last.units} ЧД: ${last.label}. Броски, урон и боеприпасы не отменены.`);return log;
  }
  canAct(actor,{fearMove:['move','disengage'].includes(c.operation)});
  const weapon=record(actor).weapons.find(w=>w.id===c.weaponId);
  if(c.operation==='spend'){
    await spendAction(actor,1,false,false,false,'Ручное списание');log.lines.push('Потрачено 1 ЧД.');
  }else if(c.operation==='armManeuver'){
    if(!weapon)throw Error('Выберите оружие для манёвра.');
    const armed=await armManeuver(actor,c.kind,weapon,c.source);
    log.lines.push(`${armed.kind==='charge'?`${chargeLabel(actor)} подготовлен`:'Стрельба от бедра подготовлена'}. Передвиньте свой токен на расстояние до ${armed.maximum} м, выберите цель и нажмите «Атака» с этим оружием. Полное действие спишется при атаке.`);
  }else if(c.operation==='psyniscience'){
    const plan=psynisciencePlan(actor);if(!plan)throw Error('Нужно умение «Психическое чутьё» (псайкер или навигатор).');
    await spendAction(actor,plan.units,false,false,false,'Психическое чутьё');
    const {featureCheck}=await import('../features/runtime.mjs');
    const r=await featureCheck(actor,{skill:'psyniscience',purpose:'psyniscience'},log,{label:'Психическое чутьё'});
    log.lines.push(`Психическое чутьё: ${plan.label}. ${r.success?'Ведущий сообщает, что персонаж ощущает в Варпе.':'Ничего определённого.'}`);
  }else if(c.operation==='assassinStrike'){
    if(!hasRuleTalent(actor,'Удар и отскок'))throw Error('Нужен талант «Удар и отскок».');
    const ready=actor.getFlag('koronus','assassinStrikeReady'),turn=turnState(actor,combat).turn;
    if(ready?.turn!==turn||!ready.tokenUuid)throw Error('Сначала проведите рукопашную атаку этим токеном.');
    const stamp=`${combat.id}:${combat.round}`;
    if(actor.getFlag('koronus','assassinStrikeUsed')===stamp)throw Error('Манёвр уже использован в этом раунде.');
    const token=await fromUuid(ready.tokenUuid);
    if(!token||token.actor?.uuid!==actor.uuid)throw Error('Токен атакующего не найден.');
    const {featureCheck}=await import('../features/runtime.mjs');
    const result=await featureCheck(actor,{skill:'acrobatics',purpose:'assassinStrike'},log,{label:'Удар и отскок · Акробатика'});
    await actor.setFlag('koronus','assassinStrikeUsed',stamp);
    await actor.setFlag('koronus','assassinStrikeReady',null);
    if(result.success){
      const maximum=movement(actor).half;if(!Number.isFinite(maximum)||maximum<=0)throw Error('Половинная скорость не определена.');
      const point={x:token.x,y:token.y};
      await actor.setFlag('koronus','freeMoveAllowance',{turn,tokenUuid:token.uuid,sceneId:token.parent.id,last:point,start:point,travelled:0,maximum});
      log.lines.push(`Удар и отскок: свободное перемещение до ${maximum} м. Передвиньте токен; автоматический предел не даст превысить дистанцию. Противник не получает свободной атаки за этот манёвр.`);
    }
  }else if(c.operation==='finishFreeMove'){
    await actor.setFlag('koronus','freeMoveAllowance',null);
    log.lines.push('Свободное перемещение завершено.');
  }else if(c.operation==='cancelManeuver'){
    await actor.setFlag('koronus','armedManeuver',null);
    log.lines.push('Подготовка манёвра отменена; ЧД не потрачены.');
  }else if(c.operation==='disarm'){
    if(!hasRuleTalent(actor,'Разоружение'))throw Error('Нужен талант «Разоружение».');
    if(!c.source||!c.target)throw Error('Выберите соседний токен целью.');
    const pair=await nearTarget(actor,c,2);
    if(pair.mode!=='tactical'||!pair.target.actor)throw Error('Разоружение применяется к соседнему токену.');
    const foe=pair.target.actor,foeWeapon=record(foe).weapons.find(w=>w.id===c.targetWeaponId&&w.carried&&w.equipped&&!w.destroyed);
    if(foeWeapon?.natural)throw Error('Природное оружие нельзя выбить или отнять.');
    if(!foeWeapon)throw Error('Выбранного оружия нет в руках цели.');
    const targetA=statSources(actor.system,flags(actor),'ws')?.total||0,targetB=statSources(foe.system,flags(foe),'ws')?.total||0;
    const ownMod=requireResolved(modifiersFor(actor,{stat:'ws',purpose:'disarm',targetUuid:foe.uuid})).value;
    const foeMod=requireResolved(modifiersFor(foe,{stat:'ws',purpose:'disarmDefense',targetUuid:actor.uuid})).value;
    await spendAction(actor,2,false,true,false,'Разоружение');
    const a=await log.roll('1d100'),b=await log.roll('1d100');
    const own=test(a.total,targetA+ownMod+(Number(c.modifier)||0)),def=test(b.total,targetB+foeMod);
    const won=own.success&&(!def.success||own.degrees>def.degrees||own.degrees===def.degrees&&(Math.floor(own.target/10)>Math.floor(def.target/10)||Math.floor(own.target/10)===Math.floor(def.target/10)&&a.total<b.total));
    log.lines.push(`Разоружение: ${actor.name} ${a.total}/${own.target} (${own.degrees} степ.) против ${foe.name} ${b.total}/${def.target} (${def.degrees} степ.) — ${won?'победа':'оружие удержано'}.`);
    if(won){
      const margin=own.degrees-(def.success?def.degrees:-def.degrees);
      let result='drop';
      if(margin>=3)result=await requestTalentChoice(actor,'Разоружение',`Победа с преимуществом ${margin} ступени: можно отнять «${foeWeapon.name}».`,[{id:'drop',label:'Выбить к ногам цели'},{id:'take',label:'Отнять оружие себе'}]);
      if(result==='take'){
        const owned=record(actor),enemy=record(foe);
        enemy.weapons=enemy.weapons.filter(w=>w.id!==foeWeapon.id);
        await foe.update({'flags.koronus.combatData':enemy});
        await saveWeapon(actor,{...foeWeapon,id:foundry.utils.randomID(),originRow:undefined,carried:true,equipped:false});
        await condition(foe,'disarmed');
        log.lines.push(`⚔ ${actor.name} отнял «${foeWeapon.name}». Оружие добавлено в имущество; чтобы применять его, возьмите в руки.`);
      }else{
        await saveWeapon(foe,{...foeWeapon,carried:false,equipped:false});
        await condition(foe,'disarmed');
        log.lines.push(`⚔ ${foe.name} выронил «${foeWeapon.name}» у своих ног. Предмет отмечен «не при себе», на токене показан значок выбитого оружия.`);
      }
    }
  }else if(c.operation==='ready'){
    if(!weapon)throw Error('Выберите оружие для подготовки.');
    const method=['stowDraw','dropDraw','draw','stow'].includes(c.method)?c.method:'stowDraw';
    // Сначала рассчитать новое положение оружия, чтобы не списать ЧД за невозможную смену.
    const list=record(actor).weapons.map(w=>({...w}));
    const chosen=list.find(w=>w.id===weapon.id),others=list.filter(w=>w.id!==weapon.id&&w.equipped&&handsRequired(w)>0);
    if(method==='stow'){if(!chosen.equipped)throw Error(`«${weapon.name}» и так не в руках.`);chosen.equipped=false;}
    else{
      if(method==='stowDraw')for(const w of others)w.equipped=false;
      if(method==='dropDraw')for(const w of others){w.equipped=false;w.carried=false;}
      if(!chosen.equipped&&handsUsed(list)+handsRequired(chosen)>2)throw Error('Руки заняты: выберите «Убрать прежнее и достать новое» или освободите руки.');
      chosen.equipped=true;
    }
    const cost=readyCost(actor,weapon,method);
    await spendAction(actor,cost,false,false,false,'Смена оружия');
    const changed=list.filter(w=>{const old=record(actor).weapons.find(x=>x.id===w.id);return old&&(old.equipped!==w.equipped||old.carried!==w.carried);});
    for(const w of changed)await saveWeapon(actor,w);
    const dropped=changed.filter(w=>!w.carried).map(w=>`«${w.name}»`),stowed=changed.filter(w=>w.carried&&!w.equipped).map(w=>`«${w.name}»`);
    log.lines.push(`Смена оружия, ${cost} ЧД: ${method==='stow'?`«${weapon.name}» убрано.`:`в руках «${weapon.name}».`}${stowed.length&&method!=='stow'?` Убрано: ${stowed.join(', ')}.`:''}${dropped.length?` Брошено на землю: ${dropped.join(', ')}.`:''}`);
  }else if(c.operation==='aim'){
    if(!weapon?.equipped||!weapon.carried||weapon.destroyed)throw Error('Возьмите исправное оружие в руки.');
    const units=c.units===2?2:1;
    await spendAction(actor,units,false,false,false,'Прицеливание');
    await actor.setFlag('koronus','weaponAim',{weapon:weapon.id,bonus:units*10});
    log.lines.push(`Прицеливание: +${units*10} к следующей атаке этим оружием. Другое действие или реакция снимает бонус.`);
  }else if(c.operation==='move'||c.operation==='disengage'){
    const mode=c.operation==='disengage'?'half':c.mode;
    if(!['half','full','run'].includes(mode))throw Error('Выберите вид движения.');
    const speed=movement(actor);if(c.sprint&&(mode!=='run'||!speed.sprintAvailable))throw Error('Спринт доступен только при беге с этим талантом.');
    const distance=speed[mode]*(c.sprint?2:1);if(distance==null)throw Error('В листе не определён источник скорости передвижения.');
    if(mode==='run'&&distance<=0)throw Error('Персонаж не может бегать из-за действующей особенности.');
    const {freeDisengage}=await import('../talents/group.mjs'),free=c.operation==='disengage'&&freeDisengage(actor,combat);
    const cost=free?0:c.operation==='disengage'||mode!=='half'?2:1;
    if(free){await actor.unsetFlag?.('koronus','freeDisengage');log.lines.push('Тактическая гибкость: отступление без затраты действия.');}
    if(c.operation==='disengage'&&hasRuleTalent(actor,'Бесстрашие')){const {featureCheck}=await import('../features/runtime.mjs');if(!(await featureCheck(actor,{stat:'wp',purpose:'fearlessDisengage'},log,{label:'Бесстрашие: отступление'})).success){log.lines.push('Отступление невозможно: проверка Силы воли провалена.');return log;}}
    await spendAction(actor,cost,false,false,false,c.operation==='disengage'?'Отступление':'Движение');
    if(mode==='run'&&combat?.started)await actor.setFlag('koronus','lastRun',{combat:combat.id,round:combat.round});
    log.lines.push(`${c.operation==='disengage'?'Отступление':mode==='run'?'Бег':'Движение'}: ${cost} ЧД, до ${distance} м. Передвиньте токен вручную или опишите перемещение.`);
    if(c.sprint){const previous=actor.getFlag('koronus','lastSprint');if(previous?.combat===combat.id&&previous.round===combat.round-1){await actor.update({'system.fatigue.value':actor.system.fatigue.value+1});log.lines.push('Спринт второй раунд подряд: +1 усталость.');}await actor.setFlag('koronus','lastSprint',{combat:combat.id,round:combat.round});}
    if(c.operation==='disengage')log.lines.push('Противники в ближнем бою не получают свободных атак за это отступление.');
    else if(mode==='run')log.lines.push('До следующего хода: противнику −20 к стрельбе по бегущему, +20 к ближней атаке. Учтите это в модификаторе ГМ.');
    else log.lines.push('Если выходите из ближнего боя без Отступления, противники получают свободные атаки.');
  }else if(c.operation==='dodge'||c.operation==='parry'){
    if(c.operation==='dodge'&&ironcladWorn(actor))throw Error('В «Броненосце» Уклонение автоматически проваливается.');
    let target=dodgeTarget(actor),extra=0;
    if(c.operation==='parry'){
      if(!weapon?.equipped||!weapon.carried||weapon.destroyed)throw Error('Нужно исправное оружие в руках.');
      if(featureEffects(actor).effects.some(e=>e.type==='frenzy')&&!hasRuleTalent(actor,'Боевая ярость'))throw Error('В Неистовстве нельзя парировать.');
      target=statSources(actor.system,flags(actor),'ws')?.total||0;
      extra=parryModifier(weapon,null,{trained:trainedWith(actor,weapon),fatigue:actor.system.fatigue?.value>0});
    }
    if(c.operation==='dodge'&&actor.system.fatigue?.value>0)extra-=10;
    const mod=requireResolved(modifiersFor(actor,{stat:c.operation==='parry'?'ws':'ag',purpose:c.operation})).value;
    await spendAction(actor,0,c.operation);
    const roll=await log.roll('1d100'),r=test(roll.total,target+extra+mod+(Number(c.modifier)||0));
    r.success=roll.total<=5||(roll.total<96&&r.success);
    log.lines.push(`${c.operation==='parry'?'Парирование':'Уклонение'}: ${roll.total} против ${r.target}, ${outcome(r)}. Потрачена реакция; ЧД не потрачены.`);
    if(c.operation==='parry'&&r.success)await armCounter(actor,weapon,null,log,combat);
    log.lines.push(c.operation==='parry'?'Засчитывайте против допустимой рукопашной атаки. Свойства оружия противника и последствия успешного парирования проверяет ГМ.':'При очереди: успех избегает одного попадания и ещё одного за каждую степень успеха. Допустимость уклонения определяет ГМ.');
  }else if(c.operation==='talent'){
    const t=activeTalents(actor).find(t=>t.id===c.id);if(!t)throw Error('Активируемая способность отсутствует.');
    const cost={half:1,full:2,free:0,reaction:0}[t.activation];
    await spendAction(actor,cost,t.activation==='reaction',false,false,t.name);
    log.lines.push(`${t.name}: ${t.activation==='reaction'?'реакция':cost+' ЧД'}. ${t.notes||''}`);
    log.lines.push('Способность с описанием: результат применяют игрок и ведущий.');
  }else throw Error('Неизвестное боевое действие.');
  return log;
}
registerFeatureAction('combat:action',combatAction,{preflight:()=>{}});
registerFeatureAction('combat:undo',combatAction,{gmOnly:true,preflight:()=>{}});

// Persist actual turn entry; sorting initiative must never grant an extra action budget.
export async function markCurrentTurn(combat) {
  const member=combat?.combatant;
  if(!combat?.started||!member?.actor||member.getFlag?.('koronus','actionTurnRound')===combat.round)return;
  await member.setFlag('koronus','actionTurnRound',combat.round);
}
Hooks.once('ready',()=>{
  const mark=combat=>{if(game.users.activeGM?.id===game.user.id)void serial(()=>markCurrentTurn(combat)).catch(console.error);};
  Hooks.on('updateCombat',(combat,changes)=>{if('turn' in changes||'round' in changes)mark(combat);});
  mark(game.combat);
});
