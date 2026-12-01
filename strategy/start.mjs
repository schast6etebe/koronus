// Выбор стартовой базы (своё правило, 0.107.0). Чистые функции, данные — в карте.
// Игрок сам выбирает регион: столица не дальше START_EDGE гексов от края карты и не ближе START_GAP к чужой базе.
// Выбранный регион становится базой с укреплением 5 уровня; гарнизон (20 слотов) заполняется бесплатно
// базовыми шаблонами фракции (START_GARRISON), а если такого нет — самым дешёвым подходящим. Ведущий может отменить старт.
import {colRow,distance} from './hexgrid.mjs';
import {FORT_SLOTS,SLOT_TYPES,MAX_FORT,addToGarrison} from './garrison.mjs';

export const START_EDGE=4,START_GAP=12;

/** Расстояние от гекса до ближайшего края карты (0 — крайний ряд). */
export function edgeDistance(grid,hex){const {col,row}=colRow(grid,hex);return Math.min(col,row,grid.cols-1-col,grid.rows-1-row);}
export const baseOf=(map,jid)=>(map.regions||[]).find(r=>r.owner===jid&&r.building==='base')||null;

/** Почему регион нельзя взять стартом ('' — можно). */
export function startError(map,jid,regionId){
  const r=(map.regions||[]).find(x=>x.id===regionId);if(!r||!(r.capital>=0))return 'У региона нет столицы.';
  if(baseOf(map,jid))return 'Стартовая база уже выбрана.';
  if(r.owner&&r.owner!==jid)return 'Регион уже занят.';
  const e=edgeDistance(map.grid,r.capital);if(e>START_EDGE)return `Старт — только у края карты: до края ${e} гекс., можно не больше ${START_EDGE}.`;
  const near=(map.regions||[]).filter(x=>x.building==='base'&&x.owner&&x.owner!==jid&&x.capital>=0).map(x=>distance(map.grid,x.capital,r.capital)).filter(d=>d<START_GAP);
  if(near.length)return `Слишком близко к чужой базе: ${Math.min(...near)} гекс., нужно не меньше ${START_GAP}.`;
  return '';
}
export const startCandidates=(map,jid)=>(map.regions||[]).filter(r=>!startError(map,jid,r.id));

/** Базовые отряды гарнизона стартовой базы по типу фракции. У орков и Хаоса нет артиллерии — эти 2 слота пустые. */
export const START_GARRISON=Object.freeze({
  'rogue-trader':{infantry:'rt-guard',tank:'rt-chimera',artillery:'rt-basilisk'},
  orks:{infantry:'ork-boyz',tank:'ork-battlewagon'},
  chaos:{infantry:'chaos-cultist',tank:'chaos-helbrute'},
});
/** Шаблоны под слоты укрепления 5 уровня: базовый из START_GARRISON, иначе самый дешёвый подходящий. {slot: template|null} */
export function garrisonPicks(templates,priceOf,prefer={}){
  const out={};
  for(const slot of Object.keys(FORT_SLOTS[MAX_FORT])){
    const fit=templates.filter(t=>!t.air&&SLOT_TYPES[slot].kinds.includes(t.kind||'other')).sort((a,b)=>priceOf(a)-priceOf(b));
    out[slot]=fit.find(t=>t.id===prefer[slot])||fit[0]||null;}
  return out;
}
/**
 * Занять старт: регион → база, укрепление 5, гарнизон из makeUnit(template) по всем слотам.
 * Возвращает {region, filled:{slot:n}}.
 */
export function claimStart(map,jid,regionId,{templates=[],priceOf=()=>0,makeUnit,pct=0,prefer={}}={}){
  const err=startError(map,jid,regionId);if(err)throw new Error(err);
  const r=map.regions.find(x=>x.id===regionId);
  Object.assign(r,{owner:jid,building:'base',fortLevel:MAX_FORT});delete r.construction;delete r.garrison;
  const picks=garrisonPicks(templates,priceOf,prefer),filled={};
  for(const [slot,t] of Object.entries(picks)){if(!t||!makeUnit)continue;
    for(;;){try{addToGarrison(r,slot,makeUnit(t),pct);filled[slot]=(filled[slot]||0)+1;}catch{break;}}}
  map.starts={...(map.starts||{}),[jid]:{region:regionId,turn:Number(map.turn)||0}};
  return {region:r,filled};
}
/** Отмена старта ведущим: регион снова ничей, укрепление 1, гарнизон снят. */
export function cancelStart(map,jid){
  const id=map.starts?.[jid]?.region,r=(map.regions||[]).find(x=>x.id===id)||baseOf(map,jid);if(!r)throw new Error('У фракции нет стартовой базы.');
  Object.assign(r,{owner:'',building:'',fortLevel:1});delete r.garrison;delete r.construction;
  const s={...(map.starts||{})};delete s[jid];map.starts=s;
  return r;
}

