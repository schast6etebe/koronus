// Цель теста навыка героя из листа персонажа: лучший из навыков действия. Только браузер (нужен лист Коронуса).
import {calculateSkillTarget,statSources,STAT_OPTIONS,isBasicSkill} from '../character/scripts/progression.mjs';
import {flags} from '../weapons/runtime.mjs';
import {SKILL_LABEL} from './heroes.mjs';

/** Лучшая цель среди навыков; групповые навыки (Вождение, Пилотирование…) — по лучшей специализации. */
export function skillTargetFor(actor,keys){
  const chars=STAT_OPTIONS.map(s=>({id:s.id,value:statSources(actor.system,flags(actor),s.id)?.total||0}));
  let best=null;
  for(const key of keys){
    const sk=actor.system?.skills?.[key];if(!sk)continue;
    const variants=sk.specialities&&typeof sk.specialities==='object'?Object.values(sk.specialities).map(sp=>({...sk,...sp})):[sk];
    for(const v of variants){
      try{const r=calculateSkillTarget(v,chars,{isBasic:isBasicSkill(key),formula:actor.getFlag('koronus','skillFormulas')?.[key],other:actor.getFlag('koronus','skillOther')?.[key]});
        if(!r.canRoll)continue;if(!best||r.target>best.target)best={target:r.target,skill:key,label:SKILL_LABEL[key]||key};}catch(e){}
    }
  }
  return best;
}
/** Цель теста характеристики (ws, bs, s, t, ag, int, per, wp, fel) из листа. */
export function statTargetFor(actor,id){
  const v=statSources(actor.system,flags(actor),id)?.total||0,o=STAT_OPTIONS.find(s=>s.id===id);
  return {target:v,label:o?.name||id};
}
