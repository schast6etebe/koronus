import {malignancies} from '../corruption/effects.mjs';
/** Fate from Rogue Trader RU 1.03.01, p.225. Burning is allowed at 0 current. */
import {confirmedOriginChoice} from '../origins/catalog.mjs';
export async function useFate(actor,{burn=false}={}){
  if(!actor?.isOwner&&!actor?.testUserPermission?.(game.user,'OWNER'))throw Error('Нет прав на очки судьбы этого персонажа.');
  const current=Number(actor.system.fate?.value)||0,max=Number(actor.system.fate?.max)||0;
  if(burn){
    if(max<1)throw Error('Максимум очков судьбы уже равен нулю.');
    const first=await foundry.applications.api.DialogV2.confirm({window:{title:'Сжечь очко судьбы?'},content:`<p>Максимум очков судьбы «${actor.name}» уменьшится навсегда: ${max} → ${max-1}. Сжечь можно даже при нуле текущих очков.</p>`});
    if(!first)return false;
    const second=await foundry.applications.api.DialogV2.confirm({window:{title:'Второе подтверждение: сжечь очко судьбы'},content:'<p>Подтвердите окончательно. Вернуть максимум сможет только ведущий.</p>'});
    if(!second)return false;
    // The origin model derives Fate maximum, so record the permanent loss there.
    await actor.update({'system.fate.max':max-1,'system.fate.value':Math.min(max-1,Math.max(0,current-1)),'flags.koronus.fateMaxOverride':max-1});
    await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`${actor.name} сжигает очко судьбы. Максимум: ${max} → ${max-1}. Персонаж выживает; конкретные последствия определяет ведущий.`});
  }else{
    if(current<1){
      // Тотем круута-ястреба: одно дополнительное очко, которое можно только потратить. Возвращается, когда ведущий восстанавливает очки судьбы.
      const {featureEffects}=await import('../features/model.mjs');
      const bonus=featureEffects(actor).effects.filter(e=>e.type==='fateBonus').reduce((n,e)=>n+(Number(e.value)||0),0),used=Number(actor.getFlag('koronus','fateBonusSpent'))||0;
      if(bonus>used){await actor.setFlag('koronus','fateBonusSpent',used+1);await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`${actor.name} тратит дополнительное очко судьбы тотема (осталось ${bonus-used-1}).`});return true;}
      throw Error('Текущих очков судьбы нет.');
    }
    if(malignancies(actor).includes('Невезение')){
      const roll=await new Roll('1d10').evaluate(),failed=roll.total>=7;
      await roll.toMessage({speaker:ChatMessage.getSpeaker({actor}),flavor:`Невезение: ${roll.total} — ${failed?'очко судьбы потрачено без эффекта':'эффект судьбы разрешён'}`});
      if(failed){await actor.update({'system.fate.value':current-1});return true;}
    }
    const voidborn=confirmedOriginChoice(actor,'homeWorld')==='Пустота';
    const charm=voidborn?await new Roll('1d10').evaluate():null;
    const saved=charm?.total===9;
    await actor.update({'system.fate.value':saved?current:current-1});
    if(charm)await charm.toMessage({speaker:ChatMessage.getSpeaker({actor}),flavor:`Зачарованный · ${charm.total}/10${saved?' — очко судьбы сохраняется':' — очко судьбы тратится'}`});
    await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`${actor.name} тратит очко судьбы (${current} → ${saved?current:current-1})${saved?' · Зачарованный: натуральная 9, очко сохранено':''}. Эффект: переброс провала, +10 до теста, +1 степень успеха после теста, инициатива 10, восстановление 1к5 ран или снятие оглушения — по заявлению игрока.`});
  }
  return true;
}
/**
 * Оплата судьбой эффекта таланта на стороне ведущего: без окон подтверждения.
 * Возвращает true, если эффект таланта срабатывает («Невезение» может отменить его).
 */
export async function payFate(actor,{burn=false,log}={}){
  const current=Number(actor.system.fate?.value)||0,max=Number(actor.system.fate?.max)||0;
  if(burn){
    if(max<1)throw Error('Максимум очков судьбы уже равен нулю.');
    await actor.update({'system.fate.max':max-1,'system.fate.value':Math.min(max-1,Math.max(0,current-1)),'flags.koronus.fateMaxOverride':max-1});
    log?.lines.push(`${actor.name} сжигает очко судьбы: максимум ${max} → ${max-1}.`);
    return true;
  }
  if(current<1)throw Error('Текущих очков судьбы нет.');
  if(malignancies(actor).includes('Невезение')){
    const roll=await (log?log.roll('1d10'):new Roll('1d10').evaluate());
    if(roll.total>=7){await actor.update({'system.fate.value':current-1});log?.lines.push(`Невезение: ${roll.total} — очко судьбы потрачено без эффекта.`);return false;}
    log?.lines.push(`Невезение: ${roll.total} — эффект судьбы разрешён.`);
  }
  const voidborn=confirmedOriginChoice(actor,'homeWorld')==='Пустота';
  const charm=voidborn?await (log?log.roll('1d10'):new Roll('1d10').evaluate()):null,saved=charm?.total===9;
  await actor.update({'system.fate.value':saved?current:current-1});
  log?.lines.push(`${actor.name} тратит очко судьбы (${current} → ${saved?current:current-1})${saved?' · Зачарованный: натуральная 9, очко сохранено':''}.`);
  return true;
}

// Очки судьбы восстановлены ведущим — дополнительное очко тотема снова доступно.
Hooks.on('updateActor',(actor,changes,options,userId)=>{
  if(userId!==game.user?.id)return;const v=changes?.system?.fate?.value;
  if(v!=null&&actor.getFlag?.('koronus','fateBonusSpent'))void actor.unsetFlag('koronus','fateBonusSpent');
});
