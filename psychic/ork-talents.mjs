// Таланты чудилы («Руководство по персонажам-оркам»):
// «Сверкающие сквиги» — свободным действием поглотить рой: +20 к следующему тесту фокусировки мощи в этом раунде; новый рой через 2к5 дней.
// «Варпоголовый» — результат таблиц 1-8 и 1-10 можно сдвинуть на число очков безумия.
// «Зог!» — после броска «Головотрясок» очко судьбы: погибает существо из свиты «Мелюзги», головотряска не действует.
import {hasTalent} from '../talents/model.mjs';
export const ZOG=-1;
const DAY=86400;
export const roundStamp=()=>{const c=globalThis.game?.combat;return c?.started?`${c.id}:${c.round}`:`time:${Math.floor((Number(globalThis.game?.time?.worldTime)||0)/6)}`;};
export function squigState(actor){
  const s=actor?.getFlag?.('koronus','glowSquigs')||{};
  const now=Number(globalThis.game?.time?.worldTime)||0;
  return {ready:hasTalent(actor,'Сверкающие сквиги')&&!(s.regrowAt>now),boost:s.boostRound===roundStamp(),regrowAt:s.regrowAt||0};
}
export function squigFocusBonus(actor){return squigState(actor).boost?20:0;}
export const warpheadReach=actor=>hasTalent(actor,'Варпоголовый')?Math.max(0,Number(actor.system?.insanity)||0):0;
export const zogAvailable=actor=>hasTalent(actor,'Зог!')&&(Number(actor.system?.fate?.value)||0)>0;
/** Варианты результата таблицы с учётом «Варпоголового» и «Зог!». */
export function waaaghChoices(actor,table,value,{zog=false}={}){
  const reach=warpheadReach(actor),labels={},candidates=[];
  const add=(v,label)=>{if(!candidates.includes(v)){candidates.push(v);labels[v]=label;}};
  const own=table.find(r=>value>=r.min&&value<=(r.max??Infinity))||table.at(-1);
  add(value,`${value} — ${own.name} (выпало)`);
  if(reach)for(const row of table){
    const lo=row.min,hi=row.max??row.min;
    const pick=value<lo?lo:value>hi?hi:value;
    if(Math.abs(pick-value)<=reach)add(pick,`${pick} — ${row.name} (Варпоголовый, сдвиг ${pick-value>0?'+':''}${pick-value})`);
  }
  if(zog&&zogAvailable(actor))add(ZOG,'Зог!: потратить очко судьбы — погибает существо из свиты, головотряска не действует');
  return {candidates,labels,choice:candidates.length>1};
}
export async function eatSquigs(actor,log,roll){
  const st=squigState(actor);
  if(!hasTalent(actor,'Сверкающие сквиги'))throw Error('Нужен талант «Сверкающие сквиги».');
  if(!st.ready)throw Error('Рой ещё не вырос.');
  const days=(await roll('2d5')).total,now=Number(globalThis.game?.time?.worldTime)||0;
  await actor.setFlag('koronus','glowSquigs',{boostRound:roundStamp(),regrowAt:now+days*DAY});
  log.lines.push(`Сверкающие сквиги: чудила поглощает рой — +20 к следующему тесту фокусировки мощи в этом раунде. Новый рой появится через ${days} дн.`);
}
