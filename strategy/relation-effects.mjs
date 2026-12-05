// Эффекты сюжетных отношений на стратегической карте: Администратум, Арбитрес, Астропаты.
// Чистые функции от данных фракции (data = флаг журнала династии) — чтобы их можно было тестировать.
import {relationOf,connection} from '../factions/scripts/relations.mjs';

const lvl=(data,key)=>relationOf(data||{},key).level;

// ---------- Администратум ----------
/** Длина цикла снабжения для фракции (блокада −3 — 12 ходов). */
export const cycleLengthFor=(data,base=10)=>lvl(data,'administratum')<=-3?12:base;
/** Процент к пополнению цикла от Администратума (+10 на +3 заменяет +5). */
export function adminSupplyPercent(data){
  const l=lvl(data,'administratum');
  return l>=3?10:l>=1?5:l<=-3?-12:l<=-1?-3:0;
}
/** Замороженные ФП (−2 и ниже): 10%, округление вниз. */
export const frozenProfit=data=>lvl(data,'administratum')<=-2?Math.floor((Number(data?.resources?.profitFactor)||0)*0.1):0;
/** Базовые сроки и цены построек. Укрепление: каждый следующий уровень +1 ход. */
export const BUILD_BASE_TURNS=2;
/** Цены построек по умолчанию, в снабжении (своё правило 0.100.0); ведущий меняет в настройках карты. */
export const DEFAULT_BUILD_COSTS=Object.freeze({fort:100,depot:60,auspex:60,landing:80,retraining:80,temple:80});
export const buildCostOf=(costs,building)=>Math.max(0,Number(costs?.[building]??DEFAULT_BUILD_COSTS[building])||0);
export function buildPlan(data,building,{fortLevel=0,costs={},quick=false,fortMult=1}={}){
  let turns=quick?0:BUILD_BASE_TURNS+(building==='fort'?Math.max(0,fortLevel):0);
  let cost=buildCostOf(costs,building);
  const rogal=building==='fort'&&fortMult>1;if(rogal)cost=Math.round(cost*fortMult);
  const l=lvl(data,'administratum'),lines=[];
  if(l<=-2){turns=quick?2:turns*2;cost*=2;lines.push('Имперские санкции: срок и цена ×2');}
  else if(l<=-1){turns+=1;lines.push('Бюрократические препятствия: +1 ход');}
  if(lvl(data,'savages')<=-3){turns+=1;lines.push('Великая орда: +1 ход');}
  {const mc=connection(data,'middleClass');if(mc){const t=quick&&turns===0?0:Math.max(1,turns+mc);if(t!==turns)lines.push(`Средний класс: ${t-turns>0?'+':''}${t-turns} ход.`);turns=t;}}
  if(rogal)lines.unshift(`Династия Рогала: укрепления ×${fortMult} (гарнизон из отрядов династии)`);
  return {turns,cost,lines};
}

// ---------- Арбитрес ----------
/** Задержание героя: сколько раз за цикл и на сколько ходов. */
export function detainRule(data){const l=lvl(data,'arbites');return l<=-2?{times:2,turns:2}:l<=-1?{times:1,turns:1}:null;}
/** Имперский регион: ничейный или во владении династии вольных торговцев (не Хаоса и не орков). */
export const imperialRegion=(region,typeOf)=>!region?.owner||!['chaos','orks'].includes(typeOf(region.owner));
/** Штраф к «Диверсии» и «Заложить мины» героев династии в имперских регионах (−2 и ниже). */
export const outlawSabotagePenalty=(data,action,imperial)=>['sabotage','mines'].includes(action)&&imperial&&lvl(data,'arbites')<=-2?-10:0;
/** «Устранить героя» против героев династии-преступника (−3): +10 любой фракции. */
export const outlawAssassinBonus=targetData=>lvl(targetData,'arbites')<=-3?10:0;
/** Битвы против династии-преступника (−3): противнику 2 отряда Арбитрес и +10 к навыку армии. */
export const outlawBattle=data=>lvl(data,'arbites')<=-3?{units:2,skill:10}:null;
/** Гарнизон Арбитрес (+3): один регион, смена раз в 10 ходов. */
export const GARRISON_COOLDOWN=10,GARRISON_UNITS=5,GARRISON_PENALTY=-20;
export const canGarrison=data=>lvl(data,'arbites')>=3;

// ---------- Астропаты ----------
/** −1 и ниже: результат пеленга приходит на ход позже. */
export const signalDelay=data=>lvl(data,'astropaths')<=-1?1:0;
/** Сдвиг ширины кольца пеленга: +1 (шире) на −2 и ниже, −1 (уже) на +2 и выше. */
export const ringShift=data=>{const l=lvl(data,'astropaths');return l<=-2?1:l>=2?-1:0;};
/** Сдвиг длительности орбитального скана: −1 на −2 и ниже, +1 на +2 и выше (минимум 1 ход). */
export const scanShift=data=>{const l=lvl(data,'astropaths');return l<=-2?-1:l>=2?1:0;};
/** −3: пеленг недоступен, замеры утекают. */
export const signalBlocked=data=>lvl(data,'astropaths')<=-3;
/** +1: дальность видимости героев +1. */
export const heroVisionBonus=data=>lvl(data,'astropaths')>=1?1:0;
/** +3: тесты героев, где решают астропатические передачи. */
export const ASTRAL_ACTIONS=['terror','whisper','corrupt','sabotage','psystrike','signal','scout'];
export const astralHeroBonus=(data,action)=>lvl(data,'astropaths')>=3&&ASTRAL_ACTIONS.includes(action)?10:0;
/** +3: инициатива наземной армии +20; кораблей +1; варп и психические способности кораблей ×1,5. */
export const groundInitiativeBonus=data=>lvl(data,'astropaths')>=3?20:0;
export const shipInitiativeBonus=data=>lvl(data,'astropaths')>=3?1:0;
export const warpPowerMultiplier=data=>lvl(data,'astropaths')>=3?1.5:1;
/** Кому уходит утечка: фракции с наименьшим числом замеров; при равенстве — случайно. */
export function leakRecipient(counts,rng=Math.random){
  const entries=Object.entries(counts);if(!entries.length)return null;
  const min=Math.min(...entries.map(([,n])=>n)),pool=entries.filter(([,n])=>n===min).map(([j])=>j);
  return pool[Math.floor(rng()*pool.length)]||pool[0];
}

// ---------- Военные ----------
/** Процент к гарнизонам укреплений. */
export function militaryPercent(data){const l=lvl(data,'military');return {'-3':-50,'-2':-50,'-1':-25,'1':25,'2':40,'3':60}[String(l)]||0;}
/** Навык наземных армий: −5 на −3, +5 на +2/+3, ещё +5 за «Переподготовку» (+3 и постройка в своём регионе). */
export function militarySkill(data,{retraining=false}={}){
  const l=lvl(data,'military');let v=0;const lines=[];
  if(l<=-3){v-=5;lines.push('Мятеж офицеров −5');}
  if(l>=2){v+=5;lines.push('Офицерский корпус +5');}
  if(l>=3&&retraining){v+=5;lines.push('Переподготовка +5');}
  return {value:v,lines};
}
export const canRetrain=data=>lvl(data,'military')>=3;
export const mutinyAllowed=data=>lvl(data,'military')<=-3;
/** −3: в битвах в регионе династии против неё 1 отряд СПО. */
export const pdfAgainst=data=>lvl(data,'military')<=-3?1:0;
/** +3: доп. отряды в каждую битву за укреплённую столицу: 1 + уровень укрепления. */
export const fortReinforcements=(data,fortLevel)=>lvl(data,'military')>=3&&fortLevel>0?1+Number(fortLevel):0;

// ---------- Дикари ----------
/** Сдвиг цены сложной местности (лес, горы, болото и т. п.): −1 → +1, +1 и выше → −1. */
export const terrainDelta=data=>{const l=lvl(data,'savages');return l<=-1?1:l>=1?-1:0;};
/** Ходов на изучение региона героем: базово 4, −1 и ниже — 5, +1 и выше — 3. */
export const SURVEY_TURNS=4;
export const surveyTurns=data=>{const l=lvl(data,'savages');return Math.max(1,SURVEY_TURNS+(l<=-1?1:l>=1?-1:0)+connection(data,'scholars'));};
/** −2: дикари воюют за врага в боях на ничейной территории: 1 + новые регионы (сверх первого), максимум 5. */
export const savagesAgainst=(data,ownedRegions=0)=>lvl(data,'savages')<=-2?Math.min(5,1+Math.max(0,Number(ownedRegions)-1)):0;
/** +3: 2 отряда дикарей за династию в боях в Диких землях. */
export const savagesFor=data=>lvl(data,'savages')>=3?2:0;
/** +3: потери вне снабжения вдвое меньше. */
export const savageAttritionHalf=data=>lvl(data,'savages')>=3;
/** −3: потери на ничейной территории (10% текущих хитов) и в своём неизученном регионе (5%). */
export function savageAttrition(data,{owner,jid,surveyed}={}){
  if(lvl(data,'savages')>-3)return 0;
  if(!owner)return 0.10;
  if(owner===jid&&!surveyed)return 0.05;
  return 0;
}
export const savageNoRegen=data=>lvl(data,'savages')<=-3;
/** −3: стройка на 1 ход дольше. */
export const savageBuildDelay=data=>lvl(data,'savages')<=-3?1:0;

// ---------- Безумцы ----------
/** Шанс знамения за цикл (%): 30/40/50 по модулю уровня. */
export const omenChance=data=>{const l=Math.abs(lvl(data,'madmen'));return l?20+10*l:0;};
export const madmenLevel=data=>lvl(data,'madmen');

// ---------- Имперская Гвардия (простые эффекты; шлифуются позже) ----------
/**
 * Наземный бой: +1 — мораль армий +5%; +2 — ещё +1 к навыку армии; +3 — ещё 2 отряда гвардейцев в подкрепление в боях на своей земле.
 * −1 — мораль −5%; −2 — ещё навык армии −1; −3 — мораль −10% (вместо −5%) и гвардейцы-дезертиры: 1 отряд врагу в боях на земле династии.
 */
export function guardMods(data){
  const l=lvl(data,'imperialGuard');
  return {morale:l>=1?5:l<=-3?-10:l<=-1?-5:0,skill:l>=2?1:l<=-2?-1:0,reinforce:l>=3?2:0,deserters:l<=-3?1:0};
}
