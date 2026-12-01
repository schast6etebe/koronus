import {grappleState,grappleController} from './grapple-state.mjs';
import {record,execute,createEventLog,registerFeatureAction,spendAction,applyWeaponHit,beginArmorAttack,serial} from '../weapons/runtime.mjs';
import {newWeapon,handsUsed} from '../character/scripts/combat.mjs';
import {unarmedProfile} from '../talents/model.mjs';
import {canAct,condition,removeCondition,hasCondition} from '../weapons/states.mjs';
import {effectiveStat,modifiersFor,requireResolved,movement,featureEffects} from '../features/model.mjs';
import {featureCheck} from '../features/runtime.mjs';
import {test} from '../core/rules.mjs';
import {center,scale,lineBlocked} from '../play/geometry.mjs';
import {turnState} from './state.mjs';

export async function beginGrapple(attacker,target,sourceToken,targetToken,event){
 if(grappleState(attacker)||grappleState(target))throw Error('В один захват могут входить только два персонажа.');
 const base={combatId:game.combat.id,controller:attacker.uuid,event,sourceToken:sourceToken.uuid,targetToken:targetToken.uuid,tokens:{[attacker.uuid]:sourceToken.uuid,[target.uuid]:targetToken.uuid}};
 await attacker.setFlag('koronus','grapple',{...base,other:target.uuid});
 await target.setFlag('koronus','grapple',{...base,other:attacker.uuid});
 await condition(attacker,'grappled');await condition(target,'grappled');
}
export async function endGrapple(actor){
 const state=actor.getFlag('koronus','grapple');
 const other=state?.other?await fromUuid(state.other):null;
 for(const participant of [actor,other].filter(Boolean)){
  if(participant!==actor&&participant.getFlag('koronus','grapple')?.event!==state.event)continue;
  await participant.setFlag('koronus','grapple',null);await removeCondition(participant,'grappled');
 }
}
function size(actor){return Number(actor.system.size?.value??actor.system.size??4)+featureEffects(actor).effects.filter(e=>e.type==='sizeAdd').reduce((n,e)=>n+e.value,0);}
async function opposed(actor,other,c,log){
 const results=[];
 for(const [who,foe,mod] of [[actor,other,Number(c.modifier)||0],[other,actor,Number(c.opponentModifier)||0]]){
  const held=!!grappleState(who)&&!grappleController(who);
  const target=effectiveStat(who,'s').value+requireResolved(modifiersFor(who,{stat:'s',purpose:'grapple',grappleRole:who===actor?'active':'resist',grappleHeld:held},{target:foe})).value+mod;
  const die=await log.roll('1d100'),out=test(die.total,target),unnatural=effectiveStat(who,'s').adjustment.bonusMultiplier,extra=Math.max(0,size(who)-size(foe))+(unnatural>1?unnatural:0);
  results.push({...out,extra});
  log.lines.push(`${who.name}: Сила ${die.total}/${target} — ${out.success?'успех':'провал'}, ${out.degrees} степ.${extra?`, размер и сверхъестественная Сила +${extra} ступ.`:''}`);
 }
 const [a,b]=results;
 // Opposed tests: success beats failure; tied degrees use characteristic, then tied rolls are repeated.
 if(!a.success&&!b.success){log.lines.push('Оба провалили тест: активный персонаж не добился результата.');return {won:false,degrees:0};}
 const da=(a.success?a.degrees:-a.degrees)+a.extra,db=(b.success?b.degrees:-b.degrees)+b.extra;
 const won=a.success&&(!b.success||da>db||da===db&&a.target>b.target);
 if(a.success&&b.success&&da===db&&a.target===b.target){log.lines.push('Полная ничья: повтор состязательного теста.');return opposed(actor,other,c,log);}
 return {won,degrees:a.degrees+a.extra};
}
export async function grappleAction(actor,c,event){
 const log=createEventLog(),combat=game.combat;
 if(!combat?.started||combat.combatant?.actor?.uuid!==actor.uuid)throw Error('Захват доступен в свой ход начатого боя.');
 canAct(actor,{grapple:true});
 if(c.operation==='start'){
  if(grappleState(actor))throw Error('Персонаж уже в захвате.');
  if(handsUsed(record(actor).weapons.filter(w=>w.weaponClass!=='Безоружное'))>=2)throw Error('Освободите руку для захвата.');
  const targetToken=await fromUuid(c.target),sourceToken=await fromUuid(c.source);
  if(!sourceToken||sourceToken.actor?.uuid!==actor.uuid||!targetToken?.actor||targetToken.actor.uuid===actor.uuid||targetToken.parent.id!==sourceToken.parent.id)throw Error('Выберите соседний токен целью.');
  if(grappleState(targetToken.actor))throw Error('Цель уже в захвате.');
  const fists=record(actor).weapons.find(w=>w.weaponClass==='Безоружное')||{...newWeapon('unarmed-grapple','melee'),name:'Захват',weaponClass:'Безоружное',damage:'1d5-3+СИЛ',traits:['primitive'],carried:true,equipped:true};
  return execute(actor,{...fists,equipped:true,carried:true},'attack',{...c,grapple:true,autoReaction:true,defense:'none'},event);
 }
 const state=grappleState(actor);if(!state)throw Error('Персонаж не находится в захвате.');
 const other=await fromUuid(state.other);if(!other||grappleState(other)?.event!==state.event){await endGrapple(actor);throw Error('Второй участник захвата отсутствует.');}
 const controller=grappleController(actor),options=controller?['damage','throw','push','stand','prepare','use','hold','release']:['escape','slip','takeover'];
 if(!options.includes(c.operation))throw Error('Это действие недоступно вашей стороне захвата.');
 if(c.operation==='release'){await endGrapple(actor);log.lines.push('Захват прекращён свободным действием.');return log;}
 if(c.operation==='push'&&(!Number.isFinite(Number(c.direction))||!Number.isFinite(Number(c.distance))||Number(c.distance)<=0))throw Error('Укажите направление и расстояние толчка.');
 if(['prepare','use'].includes(c.operation)&&!String(c.item||'').trim())throw Error('Укажите предмет и действие с ним.');
 if(c.operation==='stand'&&(!hasCondition(actor,'prone')||!hasCondition(other,'prone')))throw Error('Подъём нужен, когда оба участника лежат.');
 const bonus=controller&&state.bonusTurn===turnState(actor,combat).turn;
 await spendAction(actor,bonus?1:controller?2:1,false,false,false,'Захват · '+c.operation);
 await actor.setFlag('koronus','grapple',{...state,bonusTurn:null,actedTurn:turnState(actor,combat).turn});
 if(['hold','prepare','use'].includes(c.operation)){
  log.lines.push(c.operation==='hold'?'Контроль захвата сохранён до следующего хода.':`${c.operation==='prepare'?'Подготовлен предмет':'Использован подготовленный предмет'}: ${String(c.item).slice(0,150)}. Особые последствия предмета применяет ведущий.`);return log;
 }
 if(c.operation==='slip'){
  const result=await featureCheck(actor,{skill:'contortionist',stat:'ag',isBasic:true,purpose:'grappleEscape'},log,{label:'Побег из захвата'});
  if(result.success){await endGrapple(actor);log.lines.push('Персонаж выскользнул из захвата; осталось 1 ЧД.');}return log;
 }
 const result=await opposed(actor,other,c,log);
 if(!result.won){log.lines.push('Контроль и положение захвата не изменились.');return log;}
 if(c.operation==='escape'){await endGrapple(actor);log.lines.push('Захват разорван; осталось 1 ЧД.');}
 if(c.operation==='takeover'){
  for(const who of [actor,other])await who.setFlag('koronus','grapple',{...grappleState(who),controller:actor.uuid,bonusTurn:turnState(actor,combat).turn});
  log.lines.push('Контроль перехвачен. Можно немедленно выполнить одно действие контролирующего захват; других ЧД в этом ходу нет.');
 }
 if(c.operation==='damage'){
  const fists=unarmedProfile(actor,{...newWeapon('grapple-damage','melee'),name:'Урон в захвате',weaponClass:'Безоружное',damage:'1d5-3+СИЛ',traits:['primitive']});
  await applyWeaponHit(actor,fists,other,'body',{strengthBonus:effectiveStat(actor,'s').bonus,firstAttack:await beginArmorAttack(other,event),grappleDamage:true},log,event);
  await other.update({'system.fatigue.value':(Number(other.system.fatigue?.value)||0)+1});log.lines.push('Успешное нанесение урона в захвате: 1 усталость.');
 }
 if(c.operation==='throw'){await condition(other,'prone');log.lines.push('Жертва сбита с ног; захват сохранён.');}
 if(c.operation==='stand'){await removeCondition(actor,'prone');await removeCondition(other,'prone');log.lines.push('Оба участника поднялись.');}
 if(c.operation==='push'){
  const maximum=Math.min(movement(actor).half,1+result.degrees),distance=Math.min(Number(c.distance),maximum);
  if(distance<=0)throw Error('Нет доступной скорости для толчка.');
  const a=await fromUuid(state.tokens?.[actor.uuid]||state.sourceToken),b=await fromUuid(state.tokens?.[other.uuid]||state.targetToken);
  if(!a||!b)throw Error('Токены участников не найдены.');
  const angle=Number(c.direction)*Math.PI/180,dx=Math.cos(angle)*distance*scale(a.parent),dy=Math.sin(angle)*distance*scale(a.parent);
  const moves=[a,b].map(t=>({_id:t.id,x:t.x+dx,y:t.y+dy}));
  for(const t of [a,b])if(lineBlocked(t.parent,center(t),{x:center(t).x+dx,y:center(t).y+dy},'move'))throw Error('Путь толчка перекрыт преградой.');
  await a.parent.updateEmbeddedDocuments('Token',moves,{koronusGrappleMove:true});log.lines.push(`Оба токена перемещены на ${distance} м; захват сохранён.`);
 }
 return log;
}
registerFeatureAction('combat:grapple',grappleAction,{preflight:()=>{}});
Hooks.on('updateCombat',(combat,changes)=>{
 if(game.users.activeGM?.id!==game.user?.id||!('turn' in changes||'round' in changes))return;
 void serial(async()=>{
  for(const member of combat.combatants||[]){const actor=member.actor,state=grappleState(actor);if(!state||!grappleController(actor))continue;
   if(state.bonusTurn&&state.bonusTurn!==turnState(actor,combat).turn)await actor.setFlag('koronus','grapple',{...state,bonusTurn:null});
   // Declining the full grapple action ends control when the controller's turn finishes.
   if(state.turnStarted&&combat.combatant?.actor?.uuid!==actor.uuid&&state.actedTurn!==state.turnStarted)await endGrapple(actor);
   else if(combat.combatant?.actor?.uuid===actor.uuid)await actor.setFlag('koronus','grapple',{...state,turnStarted:turnState(actor,combat).turn});
  }
 }).catch(console.error);
});
Hooks.on('deleteCombat',combat=>{if(game.users.activeGM?.id===game.user?.id)void serial(async()=>{for(const member of combat.combatants||[])if(member.actor?.getFlag('koronus','grapple')?.combatId===combat.id)await endGrapple(member.actor);}).catch(console.error);});

Hooks.on('deleteToken',token=>{if(game.users.activeGM?.id===game.user?.id&&grappleState(token.actor))void serial(()=>endGrapple(token.actor)).catch(console.error);});
Hooks.on('deleteCombatant',member=>{if(game.users.activeGM?.id===game.user?.id&&grappleState(member.actor))void serial(()=>endGrapple(member.actor)).catch(console.error);});
