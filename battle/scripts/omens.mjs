// Эффекты стратегической карты на отряд боя: знамения Безумцев, пророк, гарнизон укрепления.
// Поле отряда unit.omen: {label, moraleShift, mpRound1, dmgDie, skip, shift, nearest, noRout, noSkill,
// routFraction, dmgDealt, dmgTaken, firstStrike, wallPct, holyFury, dmgPct}. Чистые функции.
import {maxMorale,currentMorale,moraleRetreat} from './rules.mjs';
import {gearQuality,gearProfile} from './army-gear.mjs';
/** Мастерство орков по уровню ВАААГХ (таблица фракции: 2 → +3, 3 → +8, 6 → +13, 9 → +17). */
export const waaaghSkill=lv=>{const n=Number(lv)||0;return n>=9?17:n>=6?13:n>=3?8:n>=2?3:0;};
let WAAAGH_LEVEL=0;
/** Уровень ВАААГХ фракции орков для боя (ставит main.mjs из листа фракции). */
export const setWaaaghLevel=lv=>{WAAAGH_LEVEL=Number(lv)||0;};
/** Мастерство с вокс-связью (бусина +10, вещатель +15) и ВАААГХ у орков, предел 100. */
export const qualityOf=u=>Math.min(100,(Number(u?.quality)||35)+gearQuality(u)+(u?.faction==='orks'?waaaghSkill(WAAAGH_LEVEL):0));

const om=u=>u?.omen||{};
/** Правка максимума морали: ведущий + именное оружие (+5) + святая икона рядом (+5, пересчёт в начале хода). */
export const moraleBonusOf=u=>(Number(u?.moraleBonus)||0)+gearProfile(u).moraleMax+(Number(u?.fx?.iconAura)||0);
/** Френзон: отряд не бежит, пока действует. */
const frenzied=u=>(Number(u?.fx?.frenzy)||0)>0;
/** Итоговый штраф морали: накопленный + внешний − сдвиг знамения/гарнизона (доля от максимума; плюс — бонус). */
export function moralePenaltyOf(u,extra=0){
  const shift=Number(om(u).moraleShift)||0;
  return (Number(u?.moralePenalty)||0)+(Number(extra)||0)-(Number(u?.moraleBoost)||0)-shift*maxMorale(qualityOf(u),u?.maxHp,moraleBonusOf(u));
}
export const routFractionOf=u=>Number(om(u).routFraction)||0.2;
/** Бежит ли отряд при этих хитах (учёт знамения: порог, «не бежит»). */
export function shouldRout(u,hp,extra=0){
  if(om(u).noRout||frenzied(u))return false;
  return moraleRetreat(qualityOf(u),u.maxHp,hp,moralePenaltyOf(u,extra),routFractionOf(u),moraleBonusOf(u));
}
export function moraleState(u){
  const maximum=maxMorale(qualityOf(u),u.maxHp,moraleBonusOf(u)),penalty=moralePenaltyOf(u);
  return {current:currentMorale(qualityOf(u),u.maxHp,u.hp,penalty,moraleBonusOf(u)),maximum,threshold:maximum*routFractionOf(u),penalty:Math.max(0,Number(u.moralePenalty)||0),shift:Number(om(u).moraleShift)||0,noRout:!!om(u).noRout||frenzied(u)};
}
/** Сдвиг движения: −1 в первом раунде («Тяжёлые ноги»). */
export const omenMove=(u,round)=>Number(round)===1?Number(om(u).mpRound1)||0:0;
/**
 * Поправка к итоговому урону атаки. attackers — отряды атакующих, target — цель, roll(formula) → число.
 * Возвращает {delta, notes, firstUsed:[индексы атакующих, потративших первую атаку]}.
 */
export async function omenDamage(attackers,target,roll){
  let delta=0,pct=0;const notes=[],firstUsed=[];
  for(const [i,u] of attackers.entries()){const o=om(u);
    if(o.dmgDie){const v=Number(await roll(o.dmgDie))||0;delta-=v;notes.push(`${o.label}: −${v} (${o.dmgDie})`);}
    if(o.dmgDealt){delta+=Number(o.dmgDealt);notes.push(`${o.label}: +${o.dmgDealt}`);}
    if(o.holyFury&&target?.faction==='chaos'){const v=Number(await roll(String(o.holyFury)))||0;delta+=v;notes.push(`Священная ярость: +${v} (${o.holyFury})`);}
    if(o.dmgPct){pct=Math.max(pct,Number(o.dmgPct));}
    if(o.firstStrike&&!u.firstAttackUsed){delta+=Number(o.firstStrike);firstUsed.push(i);notes.push(`${o.label}: первая атака +${o.firstStrike}`);}
  }
  const t=om(target);if(t.dmgTaken){delta+=Number(t.dmgTaken);notes.push(`${t.label} (цель): +${t.dmgTaken}`);}
  if(pct)notes.push(`Святая реликвия: +${Math.round(pct*100)}% урона`);
  return {delta,notes,firstUsed,pct};
}
/** Итог урона: + доля (вниз; 22 при 10% → +2) + поправка. */
export const applyDelta=(damage,delta,pct=0)=>Math.max(0,Math.floor(Number(damage)+Math.floor(Number(damage)*(Number(pct)||0)+1e-9)+Number(delta)));
/** Стена укрепления для гарнизона: прочность × (1 + % Военных), вниз. */
export function wallCover(value,zone,u){
  if(!zone?.fortWall||om(u).wallPct==null)return value;
  return Math.max(0,Math.floor(Number(value)*(1+Number(om(u).wallPct)/100)+1e-9)+(Number(om(u).wallFlat)||0));
}
export const blocksSkill=u=>!!om(u).noSkill;
/** Подписи для листа отряда и событий начала боя. */
export function omenSummary(u){
  const o=om(u),out=[];if(!u?.omen)return out;
  if(o.moraleShift)out.push(`мораль ${o.moraleShift>0?'+':''}${Math.round(o.moraleShift*100)}%`);
  if(o.mpRound1)out.push(`движение ${o.mpRound1} в 1-м раунде`);
  if(o.dmgDie)out.push(`−${o.dmgDie} урона за атаку`);
  if(o.firstStrike)out.push(`первая атака +${o.firstStrike}`);
  if(o.dmgDealt)out.push(`+${o.dmgDealt} наносимый урон`);
  if(o.holyFury)out.push(`+${o.holyFury} урона по Хаосу`);
  if(o.dmgPct)out.push(`+${Math.round(o.dmgPct*100)}% урона`);
  if(o.dmgTaken)out.push(`+${o.dmgTaken} получаемый урон`);
  if(o.skip)out.push('пропускает первый ход');
  if(o.shift)out.push('сдвиг на 1 гекс в начале');
  if(o.nearest)out.push('при первой активации атакует ближайший отряд (даже союзный)');
  if(o.noRout)out.push('не бежит');
  if(o.routFraction)out.push(`порог бегства ${Math.round(o.routFraction*100)}%`);
  if(o.noSkill)out.push('без нестандартных действий');
  if(o.wallPct)out.push(`стены укрепления ${o.wallPct>0?'+':''}${o.wallPct}%`);
  return out;
}
