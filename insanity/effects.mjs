// Действующие психические травмы как эффекты для проверок (подключаются в features/model.mjs).
const worldTime=()=>Number(globalThis.game?.time?.worldTime);
export const insanityFlag=actor=>actor?.getFlag?.('koronus','insanityState')||{};
/** Травма действует, если она запущена (сцена окончена) и срок не вышел. Срок считается по игровому времени мира. */
export function traumaActive(row,now=worldTime()){
 if(!row?.started)return false;
 if(row.until==null||!Number.isFinite(now))return true;
 return now<row.until;
}
export const activeTraumas=actor=>(Array.isArray(insanityFlag(actor).traumas)?insanityFlag(actor).traumas:[]).filter(row=>traumaActive(row));
export function insanityEffects(actor,q={}){
 const effects=[];
 for(const trauma of activeTraumas(actor))for(const effect of trauma.effects||[]){
  if(effect.combatOnly&&!globalThis.game?.combat?.started)continue;
  const base={sourceName:`Психическая травма: ${trauma.name}`,definitionId:`trauma:${trauma.id}:${effect.stat}`,group:`trauma:${trauma.id}:${effect.stat}`};
  if(effect.kind==='attribute')effects.push({...base,type:'attribute',stat:effect.stat,value:effect.value});
  else if(effect.stat==='*')effects.push({...base,type:'modifier',skill:'*',value:effect.value});
  else effects.push({...base,type:'modifier',stat:effect.stat,value:effect.value});
 }
 return effects;
}
