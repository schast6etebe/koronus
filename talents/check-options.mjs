// Вопросы о ситуации в окне проверки — только у персонажей с подходящим талантом.
import {hasTalent} from './model.mjs';
import {altRankCheckOptions} from './alt-ranks.mjs';
const option=(id,label,value)=>({id,label,value});
export function talentCheckOptions(actor,q={}){
  const out=[];
  if(hasTalent(actor,'Что не убивает, то не убивает')&&q.stat==='t'&&!q.skill)
    out.push(option('environmentHazard','Что не убивает: жара, холод, вакуум, удушье, болезнь или яд',20));
  if(hasTalent(actor,'Пустотный тактик')&&q.stat==='bs'&&!q.skill)
    out.push(option('shipShooting','Пустотный тактик: стрельба из орудий звёздного корабля',10));
  if(hasTalent(actor,'Превосходные линии снабжения')&&(q.purpose==='acquisition'||q.stat==='fel'&&!q.skill))
    out.push(option('tauGear','Линии снабжения: приобретение оружия или снаряжения тау',20));
  if(hasTalent(actor,'Неубиваемый здоровяк')&&q.stat==='t'&&!q.skill)
    out.push(option('criticalDeath','Неубиваемый здоровяк: тест против смерти от критического урона (переброс провала)',0));
  out.push(...altRankCheckOptions(actor,q));
  return out;
}
