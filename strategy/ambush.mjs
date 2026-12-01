// Обнаружение засад (своё правило, 0.108.0). Засаду можно ставить на любой местности; местность меняет шанс,
// что её заметят. Каждый ход каждая чужая армия в пределах 2 гексов бросает d100:
// шанс = база местности + 5% за каждый отряд засады сверх 8 − навык «Скрытность» командира засады (прикреплённого героя, без героя 0)
// + половина Восприятия командира заметившей армии − 20 у засад Дон Карреона + 100 у армии с артефактом.
// Без пределов (меньше 0 — не заметить, 100 и больше — заметят наверняка). Заметившая фракция видит засаду до конца хода.
import {distance} from './hexgrid.mjs';

export const AMBUSH_SPOT_RANGE=2,AMBUSH_BIG=8,AMBUSH_PER_UNIT=5,CARREON_AMBUSH=20,ARTIFACT_SPOT=100;
/** База шанса заметить по местности гекса засады. */
export const AMBUSH_SPOT=Object.freeze({p:70,d:70,g:70,r:70,h:40,k:40,u:40,f:15,s:15,m:15});
export const spotBase=key=>AMBUSH_SPOT[key]??40;
const alive=u=>u&&u.status!=='destroyed'&&(Number(u.hp)||0)>0;

/** Шанс заметить засаду: {terrain, units, stealth, perception (Восприятие командира замечающей армии), carreon, artifact}. */
export function spotChance({terrain='p',units=0,stealth=0,perception=0,carreon=false,artifact=false}={}){
  return Math.round(spotBase(terrain)+AMBUSH_PER_UNIT*Math.max(0,units-AMBUSH_BIG)-Math.max(0,Number(stealth)||0)+Math.floor(Math.max(0,Number(perception)||0)/2)
    -(carreon?CARREON_AMBUSH:0)+(artifact?ARTIFACT_SPOT:0));
}
/**
 * Броски на обнаружение за ход. forces: [{jid, armies}]. stealthOf(armyId) — «Скрытность» командира засады, perceptionOf(armyId) — Восприятие
 * командира замечающей армии (0 — без героя), carreon(jid) — фракция Дон Карреон, artifactArmy — id армии с артефактом.
 * revealed(jid, armyId) — уже раскрыта этой фракции. roll() — d100 (1..100).
 * Возвращает [{spotter, owner, armyId, armyName, by, chance, roll, seen}] — по броску на каждую чужую армию рядом.
 */
export function ambushChecks(map,forces,{stealthOf=()=>0,perceptionOf=()=>0,carreon=()=>false,artifactArmy='',revealed=()=>false,roll=()=>1+Math.floor(Math.random()*100)}={}){
  const out=[];
  for(const f of forces)for(const a of f.armies||[]){
    if(!a.ambush)continue;const units=(a.units||[]).filter(alive).length;if(!units)continue;
    const base={terrain:map.terrain?.[a.hex]||'p',units,stealth:stealthOf(a.id),carreon:carreon(f.jid),artifact:!!artifactArmy&&artifactArmy===a.id};
    for(const g of forces){if(g.jid===f.jid||revealed(g.jid,a.id))continue;
      for(const b of g.armies||[]){if(!(b.units||[]).some(alive)||distance(map.grid,a.hex,b.hex)>AMBUSH_SPOT_RANGE)continue;
        const chance=spotChance({...base,perception:perceptionOf(b.id)}),r=roll(),seen=r<=chance;out.push({spotter:g.jid,owner:f.jid,armyId:a.id,armyName:a.name,by:b.name,chance,roll:r,seen});
        if(seen)break;}}
  }
  return out;
}
