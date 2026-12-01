// Порядок и скверна регионов (документ «навыки героев»). Чистые функции над картой.
//  Порядок: −100…+100%. За цикл: −1 за каждые 10% скверны (до −10), до +9 от веры владельца (30 веры = +9).
//  Скверна: не ниже 0. Хаос получает +1 к своему уровню скверны за каждый 1% скверны регионов и теряет его, когда она падает.
//  Сама скверна −1% за цикл, если в регионе город с укреплением 3+. При порядке −100% у города появляется мятежная армия.
import {fortLevelOf} from './map.mjs';

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const ORDER_MIN=-100,ORDER_MAX=100,REBEL_RETURN_ORDER=-40;
export const orderOf=r=>clamp(Math.round(Number(r?.order)||0),ORDER_MIN,ORDER_MAX);
export const taintOf=r=>Math.max(0,Math.round(Number(r?.taint)||0));
/** Изменить порядок; возвращает фактический сдвиг. */
export function addOrder(r,n){const b=orderOf(r);r.order=clamp(b+Math.round(Number(n)||0),ORDER_MIN,ORDER_MAX);return r.order-b;}
export function addTaint(r,n){const b=taintOf(r);r.taint=Math.max(0,b+Math.round(Number(n)||0));return r.taint-b;}
/** Сумма скверны всех регионов карты — к ней привязан уровень скверны Хаоса. */
export const totalTaint=map=>(map?.regions||[]).reduce((t,r)=>t+taintOf(r),0);
/** Прирост порядка за цикл от веры: 30 веры = +9 (вниз). */
export const faithOrder=faith=>Math.min(9,Math.floor((Math.max(0,Number(faith)||0))*9/30));
/** Сдвиг порядка региона за цикл. */
export function cycleOrderDelta(r,faith=0){return -Math.min(10,Math.floor(taintOf(r)/10))+(r?.owner?faithOrder(faith):0);}
/**
 * Цикл для регионов фракции-владельца (или ничейных): порядок по скверне и вере, скверна −1% в городе с укреплением 3+.
 * faithOf(jid) — вера владельца. Возвращает строки по регионам и список регионов, где порядок дошёл до −100.
 */
export function cycleRegions(map,regions,faithOf=()=>0){
  const lines=[],rebels=[];
  for(const r of regions){
    const d=cycleOrderDelta(r,faithOf(r.owner)),was=orderOf(r);if(d)addOrder(r,d);
    if(r.owner&&r.capital>=0&&fortLevelOf(r)>=3&&taintOf(r)>0)addTaint(r,-1);
    if(orderOf(r)!==was)lines.push(`«${r.name}»: порядок ${was}% → ${orderOf(r)}%.`);
    if(orderOf(r)<=ORDER_MIN&&r.owner&&r.capital>=0&&!r.rebellion)rebels.push(r);
  }
  return {lines,rebels};
}
/** Разница скверны с прошлого раза: на столько меняется уровень скверны Хаоса. */
export function taintSync(map){const now=totalTaint(map),was=Number(map.taintSynced)||0;map.taintSynced=now;return now-was;}
