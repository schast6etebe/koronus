import {center,scale} from '../play/geometry.mjs';
import {effectiveStat,modifiersFor,requireResolved} from '../features/model.mjs';
import {test} from '../core/rules.mjs';

function human(actor){return actor?.type==='acolyte'||actor?.type==='npc'&&actor.getFlag('koronus','ritualHuman')===true;}
export function aweSources(actor){
  if(!human(actor))return [];
  const scenes=Array.from(game.scenes||[]),sources=[];
  for(const scene of scenes){
    const tokens=Array.from(scene.tokens||[]),victims=tokens.filter(token=>token.actor?.uuid===actor.uuid);
    if(!victims.length)continue;
    let px;try{px=scale(scene);}catch{continue;}
    for(const token of tokens){
      const rite=token.actor?.getFlag?.('koronus','riteAwe');
      if(token.actor?.uuid===actor.uuid)continue;
      if(!rite?.active||rite.sceneId!==scene.id)continue;
      if(victims.some(victim=>Math.hypot(center(victim).x-center(token).x,center(victim).y-center(token).y)<=50*px))
        sources.push({actor:token.actor,key:`${token.actor.uuid}:${rite.templateId||rite.startedAt}`,scene});
    }
  }
  return [...new Map(sources.map(source=>[source.key,source])).values()];
}
/** Return a single -10 penalty; resisting once suppresses this active rite. */
export async function aweSkillPenalty(actor,log){
  const sources=aweSources(actor),resisted={...(actor.getFlag('koronus','riteAweResisted')||{})};
  for(const source of sources){
    if(resisted[source.key])continue;
    const target=effectiveStat(actor,'wp').value+requireResolved(modifiersFor(actor,{stat:'wp',purpose:'riteAweResistance'})).value;
    const die=await log.roll('1d100'),save=test(die.total,target);
    log.lines.push(`Ритуал трепета (${source.actor.name}): Сила воли ${die.total}/${save.target} — ${save.success?'воздействие снято':'провал; −10 к проверке умения'}.`);
    if(save.success){resisted[source.key]=true;await actor.setFlag('koronus','riteAweResisted',resisted);continue;}
    return -10;
  }
  return 0;
}
