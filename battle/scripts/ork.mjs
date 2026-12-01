import {isMechUpgrade,mechUpgradeLabel} from './mechanicus.mjs';
/** Rules-independent catalogue of Ork battle upgrades.
 * Resource prices are display-only for now: the GM has not introduced spending.
 * All non-basic tactical effects are descriptive until the GM approves automation.
 */
const one=(id,name,category,effect,metal,scope='any',slots=1,repeatable=false,bonus={})=>Object.freeze({
  id,name,category,effect,metal,scope,slots,repeatable,bonus:Object.freeze(bonus)
});
export const ORK_UPGRADES=Object.freeze([
  one('dakka','Больше дакки!','simple','+1 к урону за уровень.',15,'any',1,true,{damage:1}),
  one('scrap-armor','Скрап-панцырь','simple','+1 к броне за уровень.',15,'any',1,true,{armor:1}),
  one('tough-gits','Живучие гады','simple','+10 основных HP за уровень.',15,'any',1,true,{hp:10}),
  one('too-angry','Слишком злые, шоб сдохнуть','simple','+5 временных HP в начале боя за уровень.',10,'any',1,true,{ward:5}),
  one('armor-piercing','Бронебойная дрань','simple','+1 к пробиванию за уровень.',15,'any',1,true,{penetration:1}),
  one('quick-feet','Быстрые лапы','simple','+1 к движению за уровень.',15,'any',1,true,{movement:1}),
  one('long-guns','Дальняк-стволы','simple','+1 клетка к дальности стрельбы за уровень.',10,'any',1,true,{range:1}),
  one('wild-charge','Дикий наскок','combat','+2 к урону в ближнем бою после движения на 2+ клетки.',20,'infantry'),
  one('crushing-bite','Дробильный хряст','combat','Цель получает −1 к движению на следующий ход.',15,'infantry'),
  one('thunder-charge','Громобойный наскок','combat','При атаке после движения игнорирует 2 брони.',20,'infantry'),
  one('kill-chop','Килл-храп','combat','1 раз за бой: +3 к пробиванию в ближнем бою.',25,'infantry'),
  one('grab-claws','Цап-цап клешни','combat','Реакцией бьёт убегающий соседний отряд.',15,'infantry'),
  one('come-here','ИДИ СЮДА!','combat','После победы в ближнем бою бесплатно идёт на 1 клетку.',15,'infantry'),
  one('iron-face','Железная харя','combat','Первый полученный за бой урон уменьшается на 3.',15,'infantry'),
  one('unyielding','Ниразбиваемый дух','combat','Ниже 50% HP получает «Устойчивая мораль».',15,'infantry'),
  one('fearless','Бесстрашные психи','combat','Не бегут и не теряют эффективность стрельбы при панике.',20,'infantry'),
  one('survivor','Хрен добьёшь!','combat','Если бой выигран, отряд выживает на 1 HP. Занимает 2 слота.',35,'infantry',2),
  one('pedal','Таз в пол!','tactics','При полном марше +2 к скорости.',15),
  one('fast-reaction','Шустрые гады','tactics','2 реакции за раунд (требуется отдельное правило восстановления).',25),
  one('ambush','Тихая засада','tactics','+2 к урону из маскировки.',20),
  one('flank','Заход с боку','tactics','При атаке с фланга игнорирует 2 брони.',20),
  one('waagh-formation','ВАААГ-строй!','tactics','Особая атака подавляющим огнём. Применение подтверждает ГМ.',25),
  one('weak-spot','Бей в щель!','tactics','Стрельба игнорирует защиту укрытия.',20),
  one('terrain-trick','Глазастый пройдоха','tactics','Игнорирует штраф трудной местности 1 раз за ход.',15),
  one('shoot-first','Стреляй первым!','tactics','1 раз за бой стреляет реакцией по вошедшей в обзор цели.',20),
  one('reroll','Дакки мало не бывает!','shooting','1 раз за бой можно перебросить урон.',20,'ranged'),
  one('shoot-again','ЕЩЁ ПАЛЬНИ!','shooting','1 раз за бой: +1d5 урона; если выпало 1, отряд получает 3 урона.',25,'ranged'),
  one('spiked-ram','Шипастый таран','vehicle','+3 к урону при таране.',15,'vehicle'),
  one('more-scrap','Ещё скрапа!','vehicle','+2 к броне, −1 к движению.',15,'vehicle',1,false,{armor:2,movement:-1}),
  one('floor-it','Жми газульку!','vehicle','1 раз за бой: +3 клетки движения.',20,'vehicle'),
  one('heap-of-iron','Куча железа','vehicle','+15 основных HP.',20,'vehicle',1,false,{hp:15}),
  one('angry-engine','Злющий двигун','vehicle','Игнорирует первое снижение скорости от повреждений.',15,'vehicle'),
  one('self-repair','Самопочинка','vehicle','1 раз за бой: восстановить 5 HP за 1 ОД.',20,'vehicle'),
  one('toothed-tracks','Зубастые катки','vehicle','+2 к урону при таране пехоты.',15,'vehicle'),
  one('firm-suspension','Крепкая трясучка','vehicle','Игнорирует штраф движения по пересечённой местности.',15,'vehicle')
]);
export const ORK_UPGRADE_BY_ID=Object.freeze(Object.fromEntries(ORK_UPGRADES.map(x=>[x.id,x])));
export const ORK_CATEGORIES=Object.freeze([
  {id:'simple',name:'Простые улучшения'},
  {id:'combat',name:'Боевые и защитные'},
  {id:'tactics',name:'Тактические'},
  {id:'shooting',name:'Стрелковые приколы'},
  {id:'vehicle',name:'Техника'}
]);
export function orkSlots(level){
  const n=Math.max(1,Math.min(10,Math.floor(Number(level)||1)));
  return n>=7?3:n>=4?2:1;
}
export function getOrkFactionState(gameRef){
  const scope='koronus';
  const j=(gameRef?.journal?.contents||[]).find(j=>{
    if(j.getFlag?.(scope,'kind')!=='dynasty')return false;
    const d=j.getFlag?.(scope,'data')||{};
    return d.factionType==='orks'||(j.name==='Орки'&&!d.factionType);
  });
  if(!j)return null;
  if(!gameRef?.user?.isGM&&!j.testUserPermission?.(gameRef.user,'OBSERVER'))return null;
  const d=j.getFlag(scope,'data')||{};
  const level=Math.max(1,Math.min(10,Math.floor(Number(d.orkMechanics?.waaaghLevel)||1)));
  return {level,slots:orkSlots(level),teeth:Number(d.resources?.teeth)||0,metal:Number(d.resources?.orkMetal)||0,journalId:j.id};
}
export function isOrkUpgrade(key){return /^ork:[a-z-]+:\d+$/.test(String(key||''));}
export function orkKey(id,rank){return `ork:${id}:${rank}`;}
export function orkEntries(unit,slots=3){
  if(unit?.faction!=='orks')return [];
  const owned=new Set(unit?.activeUpgrades||unit?.upgrades||[]);
  const out=[];
  let used=0;
  for(const key of unit?.upgrades||[]){
    if(!owned.has(key)||!isOrkUpgrade(key))continue;
    const [,id,rankText]=key.split(':'),info=ORK_UPGRADE_BY_ID[id],rank=Number(rankText);
    if(!info||!Number.isInteger(rank)||rank<1||rank>3)continue;
    // Slots limit only NEW purchases; earned upgrades survive a later WAAAGH! decrease.
    // Temporary merging losses are controlled by activeUpgrades, not faction level.
    used+=info.slots;
    out.push({...info,key,rank});
  }
  return out;
}
export function usedOrkSlots(unit){
  return (unit?.upgrades||[]).reduce((used,key)=>{
    if(isMechUpgrade(key))return used; // освящение Механикус слотов ВАААГХ! не занимает
    if(!isOrkUpgrade(key))return used+1; // legacy custom improvements occupy one slot.
    const id=key.split(':')[1];return used+(ORK_UPGRADE_BY_ID[id]?.slots||1);
  },0);
}
export function upgradeAvailability(unit,id,slots){
  if(unit?.faction!=='orks')return 'Доступно только Оркам.';
  const info=ORK_UPGRADE_BY_ID[id];if(!info)return 'Улучшение не найдено.';
  if(!Number.isInteger(slots)||slots<1||slots>3)return 'В листе Орков не определён уровень ВАААГХ!.';
  const vehicles=['lightVehicle','mediumTank','heavyTank','artillery'];
  if(info.scope==='vehicle'&&!vehicles.includes(unit.kind))return 'Улучшение предназначено для техники.';
  if(info.scope==='infantry'&&!['infantry','heavyInfantry','lightInfantry'].includes(unit.kind))return 'Улучшение предназначено для пехоты.';
  if(info.scope==='ranged'&&Number(unit.weapon?.range||0)<=1)return 'Нужно дальнобойное оружие.';
  const used=usedOrkSlots(unit);
  if(used+info.slots>slots)return `Недостаточно слотов ВАААГХ! (${used}/${slots}).`;
  const previous=(unit?.upgrades||[]).filter(k=>isOrkUpgrade(k)&&k.split(':')[1]===id).length;
  if(previous>=(info.repeatable?3:1))return 'Этот тип улучшения уже достиг своего лимита.';
  return null;
}
export function grantOrkUpgrade(unit,id,slots){
  const reason=upgradeAvailability(unit,id,slots);if(reason)throw Error(reason);
  const info=ORK_UPGRADE_BY_ID[id];
  const rank=(unit.upgrades||[]).filter(k=>isOrkUpgrade(k)&&k.split(':')[1]===id).length+1;
  const key=orkKey(id,rank);
  const addedHp=Number(info.bonus.hp)||0;
  return {...unit,
    maxHp:Math.max(1,Number(unit.maxHp||1)+addedHp),
    hp:Math.max(0,Number(unit.hp||0)+addedHp),
    upgrades:[...(unit.upgrades||[]),key],
    activeUpgrades:[...(unit.activeUpgrades||unit.upgrades||[]),key],
    orkWardHp:Math.max(0,Number(unit.orkWardHp||0)+(Number(info.bonus.ward)||0))
  };
}
/** Active mechanical bonuses only; all other perks are labelled for GM adjudication. */
export function orkEffects(unit,slots=3){
  const effect={damage:0,armor:0,movement:0,range:0,penetration:0,wardMax:0};
  for(const info of orkEntries(unit,3)){
    for(const [key,target] of [['damage','damage'],['armor','armor'],['movement','movement'],['range','range'],['penetration','penetration'],['ward','wardMax']])
      effect[target]+=Number(info.bonus[key]||0);
  }
  return effect;
}
export function orkUpgradeLabel(key){
  if(isMechUpgrade(key))return `${mechUpgradeLabel(key)} (Механикус)`;
  if(!isOrkUpgrade(key))return String(key);
  const [,id,rank]=key.split(':');
  return `${ORK_UPGRADE_BY_ID[id]?.name||id} ${ORK_UPGRADE_BY_ID[id]?.repeatable?`(${rank}/3)`:''}`.trim();
}
