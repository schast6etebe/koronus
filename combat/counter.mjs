// «Контратака» (базовая книга): после успешного парирования — немедленная свободная атака
// тем же оружием по тому же противнику со штрафом −20. Реакция и ЧД не тратятся.
import {hasTalent} from '../talents/model.mjs';

const stamp=combat=>combat?.started?`${combat.id}:${combat.round}:${combat.turn}`:null;

export function counterReady(actor,combat=globalThis.game?.combat){
  const ready=actor?.getFlag?.('koronus','counterReady');
  return ready&&ready.stamp&&ready.stamp===stamp(combat)?ready:null;
}
/** Вызывается после успешного парирования. attacker — актёр, чей удар отбит (если известен). */
export async function armCounter(defender,weapon,attacker,log,combat=globalThis.game?.combat){
  if(!hasTalent(defender,'Контратака')||!combat?.started||!weapon||weapon.kind!=='melee')return false;
  const foe=attacker||combat.combatant?.actor||null;
  if(foe?.uuid===defender.uuid)return false;
  await defender.setFlag('koronus','counterReady',{stamp:stamp(combat),weaponId:weapon.id,targetUuid:foe?.uuid||null,targetName:foe?.name||''});
  log?.lines.push(`Контратака: ${defender.name} может сразу атаковать ${foe?.name||'этого противника'} «${weapon.name}» свободным действием, −20 (кнопка в «Способностях»).`);
  return true;
}
export async function consumeCounter(actor,weapon,target){
  const ready=counterReady(actor);
  if(!ready)throw Error('Контратака доступна только сразу после успешного парирования, пока длится этот ход.');
  if(ready.weaponId!==weapon.id)throw Error('Контратаку проводят тем же оружием, которым парировали.');
  if(ready.targetUuid&&target&&target.uuid!==ready.targetUuid)throw Error(`Контратака — только по ${ready.targetName||'парированному противнику'}.`);
  await actor.setFlag('koronus','counterReady',null);
  return {bonus:-20,label:'Контратака: свободная атака тем же оружием, −20. Реакция не тратится.'};
}
