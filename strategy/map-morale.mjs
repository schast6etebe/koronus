// Мораль на стратегической карте: постоянная характеристика отряда (текущая / максимум).
// Хранится как штраф морали отряда (moralePenalty; отрицательный — бонус), тактический бой берёт её на старте и пишет обратно.
import {maxMorale,currentMorale} from '../battle/scripts/rules.mjs';

const r1=n=>Math.round(n*10)/10;
export function unitMorale(u){
  const max=maxMorale(u?.quality,u?.maxHp,u?.moraleBonus),cur=Math.min(max,currentMorale(u?.quality,u?.maxHp,u?.hp,u?.moralePenalty,u?.moraleBonus));
  return {cur:r1(cur),max:r1(max),pct:max>0?Math.round(100*cur/max):0};
}
/**
 * Сдвинуть мораль отряда на долю максимума (+0.05 — +5%). Не выше максимума; floor — нижняя граница (доля максимума).
 * Возвращает фактический сдвиг в очках морали.
 */
export function shiftMorale(u,share,{floor=0}={}){
  if(!u||u.status==='destroyed'||!(Number(u.hp)>0))return 0;
  const {cur,max}=unitMorale(u),want=Math.max(floor*max,Math.min(max,cur+share*max)),d=want-cur;
  if(share<0&&d>0)return 0;
  u.moralePenalty=r1((Number(u.moralePenalty)||0)-d);return r1(d);
}
export const armyMoraleShift=(a,share,opts)=>(a?.units||[]).reduce((t,u)=>t+shiftMorale(u,share,opts),0);
/** Средняя мораль армии в % максимума (живые отряды). */
export function armyMorale(a){const live=(a?.units||[]).filter(u=>u.status!=='destroyed'&&Number(u.hp)>0);if(!live.length)return 0;
  return Math.round(live.reduce((t,u)=>t+unitMorale(u).pct,0)/live.length);}
/** «Устрашение» (навыки героев): −5% и −1% за каждую ступень сверх первой, не ниже 50% максимума. */
export const terrorShare=dos=>-(0.05+0.01*Math.max(0,(Number(dos)||1)-1));
export const TERROR_FLOOR=0.5;
/** Отряд с наименьшей моралью (для «Разложения»). */
export function lowestMoraleUnit(a){return (a?.units||[]).filter(u=>u.status!=='destroyed'&&Number(u.hp)>0).sort((x,y)=>unitMorale(x).pct-unitMorale(y).pct)[0]||null;}
