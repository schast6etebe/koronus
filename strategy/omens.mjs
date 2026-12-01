// Знамения Безумцев: раз за цикл снабжения каждая наземная армия династии бросает шанс (30/40/50%),
// при успехе — d10 по таблице уровня отношений. Эффект живёт до конца цикла и пропадает после первой битвы армии.
// Чистые функции: rng — источник случайности (0…1), чтобы тестировать.

/** Эффекты знамений. tactical — поля отряда боя (battle/scripts/omens.mjs), map — эффект на карте. */
export const OMEN_EFFECTS={
  none:{label:'Знамение без последствий',text:'Знаки ничего не сулят.',good:0},
  morale5m:{label:'Тревожные знаки',text:'−5% морали в следующей битве.',tactical:{moraleShift:-0.05},good:-1},
  morale10m:{label:'Дурное знамение',text:'−10% морали в следующей битве.',tactical:{moraleShift:-0.10},good:-1},
  morale15m:{label:'Знамение ужаса',text:'−15% морали; нестандартные действия (проверки навыка) недоступны.',tactical:{moraleShift:-0.15,noSkill:true},good:-1},
  slowStart:{label:'Тяжёлые ноги',text:'−1 к движению отрядов в первом раунде битвы.',tactical:{mpRound1:-1},good:-1},
  madMood:{label:'Безумный настрой',text:'Каждая атака отряда: −1d3 урона (бросок на каждую атаку).',tactical:{dmgDie:'1d3'},good:-1},
  madMood5:{label:'Кровавое безумие',text:'Каждая атака отряда: −1d5 урона.',tactical:{dmgDie:'1d5'},good:-1},
  initM10:{label:'Смятение командиров',text:'−10 к инициативе армии в следующей битве.',initiative:-10,good:-1},
  skipFirst:{label:'Оцепенение',text:'Каждый отряд с шансом 50% пропускает свой первый ход.',perUnit:{skip:0.5},good:-1},
  shift:{label:'Блуждание',text:'В начале битвы каждый отряд сдвигается на 1 гекс в случайную сторону.',perUnit:{shift:1},good:-1},
  hpLoss:{label:'Самоистязание',text:'Каждый отряд теряет 1 хит перед битвой.',tactical:{hpLoss:1},good:-1},
  nearest:{label:'Слепая ярость',text:'Каждый отряд с шансом 50% при первой активации атакует ближайший отряд — даже союзный.',perUnit:{nearest:0.5},good:-1},
  rout30:{label:'Паника',text:'Порог бегства 30% морали вместо 20%.',tactical:{routFraction:0.3},good:-1},
  leave:{label:'Видения',text:'Каждый отряд с шансом 20% уходит с поля и возвращается после боя.',perUnit:{leave:0.2},good:-1},
  frenzy:{label:'Исступление',text:'+1 к наносимому и +1 к получаемому урону.',tactical:{dmgDealt:1,dmgTaken:1},good:0},
  inspire5:{label:'Неожиданное вдохновение',text:'+5% морали; первая атака каждого отряда +1 урон.',tactical:{moraleShift:0.05,firstStrike:1},good:1},
  steady10:{label:'Фанатичная стойкость',text:'+10% морали; отряды не отступают по морали.',tactical:{moraleShift:0.10,noRout:true},good:1},
  holy:{label:'Святое безумие',text:'+10% морали; первая атака каждого отряда +1 урон.',tactical:{moraleShift:0.10,firstStrike:1},good:1},
  morale5p:{label:'Добрые знаки',text:'+5% морали в следующей битве.',tactical:{moraleShift:0.05},good:1},
  mp1:{label:'Путеводная звезда',text:'+1 очко хода армии на следующий ход карты.',map:{mp:1},good:1},
  initP10:{label:'Пророческий сон',text:'+10 к инициативе армии в следующей битве.',initiative:10,good:1},
};
/** Таблицы d10 (индекс — результат минус 1). */
export const OMEN_TABLES={
  '-1':['morale5m','morale5m','morale5m','slowStart','madMood','madMood','none','none','initM10','inspire5'],
  '-2':['morale10m','morale10m','madMood','madMood','skipFirst','shift','hpLoss','none','none','steady10'],
  '-3':['morale15m','madMood5','madMood5','nearest','rout30','leave','frenzy','none','holy','holy'],
  '1':['morale5m','none','none','morale5p','morale5p','morale5p','mp1','mp1','initP10','holy'],
  '2':['morale5m','none','morale5p','morale5p','morale5p','mp1','mp1','initP10','holy','holy'],
};
OMEN_TABLES['3']=OMEN_TABLES['2'];
export const tableFor=level=>OMEN_TABLES[String(Math.max(-3,Math.min(3,Math.trunc(Number(level)||0))))]||null;
const d=(n,rng)=>1+Math.floor(rng()*n);

/** Бросок по таблице уровня: {id, roll, level}. */
export function rollOnTable(level,rng=Math.random){
  const t=tableFor(level);if(!t)return null;const roll=d(10,rng);
  return {id:t[roll-1],roll,level:Number(level)};
}
/** Шанс знамения армии за цикл: d100 ≤ шанса → бросок по таблице. */
export function rollOmen(level,chance,rng=Math.random){
  if(!level||!chance)return {hit:false,chanceRoll:null};
  const chanceRoll=d(100,rng);if(chanceRoll>chance)return {hit:false,chanceRoll};
  return {hit:true,chanceRoll,...rollOnTable(level,rng)};
}
/** Запись знамения на армии. until — последний ход действия (конец цикла). */
export function omenRecord(res,{turn,until,source='cycle',reroll=false}={}){
  const e=OMEN_EFFECTS[res.id]||OMEN_EFFECTS.none;
  return {id:res.id,label:e.label,text:e.text,good:e.good,level:res.level,roll:res.roll,turn,until,source,...(reroll?{reroll:true}:{})};
}
export const omenActive=(a,turn)=>!!(a?.omen&&a.omen.until>=turn);
/** Описание знамения для владельца: «Название (d10 = 7): текст». */
export const omenLine=o=>o?`${o.label}${o.roll?` (d10 = ${o.roll})`:''}: ${o.text}`:'';

/**
 * Тактические поля отряда по знамению армии. Для «на каждый отряд» эффектов бросок делается здесь,
 * leave — отряд не выходит на поле. Возвращает {omen (поле отряда или null), leave, hpLoss, label}.
 */
export function unitOmen(omen,rng=Math.random){
  const e=OMEN_EFFECTS[omen?.id];if(!e||omen.id==='none')return {omen:null,leave:false,hpLoss:0};
  const t={label:e.label,...(e.tactical||{})};
  const pu=e.perUnit||{};
  if(pu.skip&&rng()<pu.skip)t.skip=true;
  if(pu.shift)t.shift=true;
  if(pu.nearest&&rng()<pu.nearest)t.nearest=true;
  const leave=!!(pu.leave&&rng()<pu.leave);
  const hpLoss=Number(t.hpLoss)||0;delete t.hpLoss;
  const keys=Object.keys(t).filter(k=>k!=='label');
  return {omen:keys.length?t:null,leave,hpLoss,label:e.label};
}
/** Бонус инициативы стороны по знамениям её армий (сумма, в пределах ±20). */
export function omenInitiative(armies=[]){
  const v=armies.reduce((s,a)=>s+(Number(OMEN_EFFECTS[a?.omen?.id]?.initiative)||0),0);
  return Math.max(-20,Math.min(20,v));
}
