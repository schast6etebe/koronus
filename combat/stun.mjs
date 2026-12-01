// Оглушение (базовая книга, действия): полное действие, Ближний бой −20.
// При попадании: 1к10+БС атакующего против 1к10+БВ+броня головы цели; если атакующий не ниже,
// цель оглушена на разницу раундов и получает 1 уровень усталости.
// «Нокдаун» снимает штраф −20 с Оглушения и даёт приём: обычная атака, но если она нанесла хотя бы
// 1 рану, урон не засчитывается, а цель проходит тест Выносливости или оглушена на 1 раунд.
import {hasTalent,talentEffects} from '../talents/model.mjs';

export const stunPenalty=actor=>hasTalent(actor,'Нокдаун')?0:-20;
export function stunPlan(actor){
  const penalty=stunPenalty(actor);
  return {units:2,bonus:penalty,label:`Оглушение: полное действие, Ближний бой ${penalty?'−20':'без штрафа (Нокдаун)'}; при попадании — состязание 1к10+БС против 1к10+БВ+броня головы.`};
}
export function takedownPlan(actor){
  if(!hasTalent(actor,'Нокдаун'))throw Error('Нужен талант «Нокдаун».');
  return {units:2,bonus:0,label:'Нокдаун: заявлен частичным действием перед атакой. Если удар нанесёт хотя бы 1 рану, урон не засчитывается: цель проходит тест Выносливости или оглушена на 1 раунд.'};
}
/** Бонус к сопротивлению нокдауну/оглушению от талантов цели (например, «Коренастое»). */
export const resistBonus=target=>talentEffects(target,{stat:'t',purpose:'takedown'}).filter(e=>e.type==='modifier').reduce((n,e)=>n+e.value,0);

/** Состязание оглушения. Возвращает число раундов (0 — не оглушена). */
export async function resolveStun({attacker,target,headArmor,strengthBonus,toughnessBonus,log,roll,condition,addFatigue}){
  const a=(await roll('1d10')).total,b=(await roll('1d10')).total;
  const atk=a+strengthBonus,def=b+toughnessBonus+headArmor;
  if(atk<def){log.lines.push(`Оглушение: ${a}+${strengthBonus}=${atk} против ${b}+${toughnessBonus}+${headArmor}=${def} — ${target.name} устоял.`);return 0;}
  const rounds=atk-def;
  log.lines.push(`Оглушение: ${atk} против ${def} — ${target.name} ${rounds?`оглушён на ${rounds} раунд(а)`:'не оглушён (разница 0)'} и получает 1 уровень усталости.`);
  if(rounds)await condition(target,'stunned',rounds);
  await addFatigue(target,1);
  return rounds;
}
