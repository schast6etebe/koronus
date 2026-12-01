import {fearRestriction} from '../combat/fear-state.mjs';
import {grappleState} from '../combat/grapple-state.mjs';
import {gmManual,gmCommand} from '../gm/permissions.mjs';
import {activeCombat} from "../play/mode.mjs";
import {effectiveStat,protectionFor,featureEffects} from '../features/model.mjs';
export const CONDITIONS={grappled:{name:'В захвате',icon:'icons/svg/net.svg'},surprised:{name:'Застигнут врасплох',icon:'icons/svg/daze.svg'},blind:{name:'Слепота',icon:'icons/svg/blind.svg'},deaf:{name:'Глухота',icon:'icons/svg/deaf.svg'},numb:{name:'Нет вкуса и осязания',icon:'icons/svg/aura.svg'},pinned:{name:'Подавление огнём',icon:'icons/svg/terror.svg'},helpless:{name:'Беспомощность',icon:'icons/svg/unconscious.svg'},prone:{name:'Сбит с ног',icon:'icons/svg/falling.svg'},unconscious:{name:'Без сознания',icon:'icons/svg/unconscious.svg'},dead:{name:'Мёртв',icon:'icons/svg/skull.svg'},burning:{name:'Горение',icon:'icons/svg/fire.svg'},stunned:{name:'Оглушение',icon:'icons/svg/daze.svg'},restrained:{name:'Опутан · беспомощен',icon:'icons/svg/net.svg'},disarmed:{name:'Оружие выбито',icon:'icons/svg/sword.svg'},transfixed:{name:'Скован взором навигатора',icon:'icons/svg/eye.svg'}};
export function hasCondition(actor,id){if(id==='stunned'&&protectionFor(actor,'stunned'))return false;return actor?.statuses?.has(id)||actor?.effects?.some(e=>!e.disabled&&(e.statuses?.has(id)||e.getFlag?.('koronus','weaponCondition')===id));}
export function immune(actor,id){return (actor?.getFlag('koronus','weaponImmunities')||[]).includes(id)||protectionFor(actor,id);}
export async function condition(actor,id,rounds=0){
 if(immune(actor,id))return false;
 const exists=actor.effects?.find(e=>!e.disabled&&(e.statuses?.has(id)||e.getFlag?.('koronus','weaponCondition')===id));
 const expiry=rounds?{rounds,startRound:activeCombat()?.round||0,startTurn:activeCombat()?.turn||0,combat:activeCombat()?.id}:{};
 if(exists){
  // A manual indefinite condition stays indefinite. A shorter new shock never
  // replaces a longer existing shock, including its initiative position.
  if(rounds&&exists.duration?.rounds){
   const turns=activeCombat()?.turns?.length||1000,d=exists.duration;
   const oldEnd=(d.startRound+d.rounds)*turns+(d.startTurn||0),newEnd=(expiry.startRound+rounds)*turns+expiry.startTurn;
   if(newEnd>oldEnd)await exists.update({duration:expiry,'flags.koronus.weaponCondition':id});
  }
  return true;
 }
 const def=CONDITIONS[id]||{name:id,icon:'icons/svg/aura.svg'},native=CONFIG.statusEffects?.find(e=>e.id===id);
 await actor.createEmbeddedDocuments('ActiveEffect',[{name:def.name,img:native?.img||def.icon,statuses:[id],duration:expiry,flags:{koronus:{weaponCondition:id}}}]);
 return true;
}
export async function removeCondition(actor,id){
 const ids=actor.effects.filter(e=>e.statuses?.has(id)||e.getFlag?.('koronus','weaponCondition')===id).map(e=>e.id);
 if(ids.length)await actor.deleteEmbeddedDocuments('ActiveEffect',ids);
}
export function canAct(actor,options={}){
 if(gmCommand())return;
 if(featureEffects(actor).effects.some(e=>e.type==='servitorMind'))throw Error('Личность разрушена кортикальной операцией; действия определяет ведущий.');
 if(hasCondition(actor,'dead')||hasCondition(actor,'unconscious')||hasCondition(actor,'helpless'))throw new Error('Персонаж без сознания или беспомощен.');
 if(grappleState(actor)&&!options.grapple)throw Error('Персонаж в захвате: используйте действия захвата в способностях. Реакции недоступны.');
 const shock=fearRestriction(actor);if(shock&&!(options.fearMove&&shock==='panic')&&!options.forced)throw Error('Шок: '+shock+'. Используйте восстановление или дождитесь окончания эффекта.');
 if(!options.forced&&featureEffects(actor).effects.some(e=>e.type==='hallucinationAction'))throw new Error('Галлюцинации определяют действия персонажа в этот ход.');
 if(hasCondition(actor,'stunned'))throw new Error('Персонаж оглушён и не может действовать или реагировать.');
 if(hasCondition(actor,'restrained'))throw new Error('Персонаж опутан: доступно только освобождение от пут.');
 if(hasCondition(actor,'burning')&&actor.getFlag('koronus','firePanic'))throw new Error('Паника от огня: в этот ход доступны только бег и крик.');
 if(!protectionFor(actor,'fatigue')&&actor.system?.fatigue?.value>effectiveStat(actor,'t').bonus)throw new Error('Персонаж без сознания от усталости.');
}
export function characteristic(actor,key){return effectiveStat(actor,key).value;}
export function compatibleTarget(actor){return Boolean(actor?.system?.characteristics?.toughness&&actor.system.wounds);}
export function blockMovement(doc,change,options,userId){
 if(gmManual(options,userId))return;
 if((change.x!==undefined||change.y!==undefined)&&['paralysis','unconscious','vomiting','collapse','stupor'].includes(fearRestriction(doc.actor))){ui.notifications.warn('Шок не позволяет двигаться.');return false;}
 if((change.x!==undefined||change.y!==undefined)&&grappleState(doc.actor)&&!options?.koronusGrappleMove){ui.notifications.warn('В захвате перемещение доступно через толчок или после освобождения.');return false;}
 if((change.x!==undefined||change.y!==undefined)&&(hasCondition(doc.actor,'restrained')||hasCondition(doc.actor,'transfixed')||hasCondition(doc.actor,'stunned')||hasCondition(doc.actor,'helpless')||hasCondition(doc.actor,'unconscious')||hasCondition(doc.actor,'dead'))){ui.notifications.warn('Оглушённый или опутанный персонаж не может перемещаться.');return false;}
}
