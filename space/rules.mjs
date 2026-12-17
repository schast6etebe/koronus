// Космический бой по главе VIII базовой книги Rogue Trader. Чистые функции без Foundry.
// Карта — квадратная сетка: 1 клетка = 1 пустотная единица (ПЕ).
import {computeDesign,COMPONENT_BY_ID,HULL_BY_ID,installedRows,rowWeapon} from '../factions/scripts/ships.mjs';

const SMALL=['transport','raider','frigate'];
export const isSmall=hullClass=>SMALL.includes(hullClass);
/** Побег из боя (прыжок в варп): ходов подготовки по классу корпуса. */
export const ESCAPE_TURNS={transport:1,raider:1,frigate:2,lightCruiser:3,cruiser:4,battlecruiser:4,grandCruiser:4};
export const escapeTurns=hullClass=>ESCAPE_TURNS[hullClass]??4;
export const degrees=(target,roll)=>Math.floor((target-roll)/10);
export const passed=(target,roll)=>roll<=5||(roll<96&&roll<=target);

// ---------- состояние корабля в бою ----------
/** Снимок корабля для боя: характеристики проекта + текущее состояние экземпляра. */
export function battleShip(design,yard,ship,{crewRating=30,side='a',journalId=''}={}){
  const calc=computeDesign(design,yard),hull=HULL_BY_ID[design.hullId];
  const rows=installedRows(design);
  const FLAGS=['reliable','fragile','flicker','depressReduce','boardingBonus','ramBonus','suppression','flak','oneShot','mines','beacon','external','holofield'];
  const components=rows.map(r=>{const c=COMPONENT_BY_ID[r.componentId];if(!c)return null;
    const weapon=rowWeapon(c,r.builtIn?null:r,calc.stats);
    const row={uid:r.uid,id:c.id,name:c.name,category:c.actsAs||c.category,slot:r.slot||'',weapon,state:ship.components?.[r.uid]||'ok'};
    for(const k of FLAGS)if(c[k])row[k]=c[k];
    if(weapon?.kind==='torpedo'){row.stock=ship.ammo?.[r.uid]??weapon.ammo;row.loaded=ship.loaded?.[r.uid]??weapon.strength;}
    if(weapon?.kind==='nova')row.stock=ship.ammo?.[r.uid]??weapon.ammo;
    if(weapon?.kind==='bay'){const wing=ship.wing?.[r.uid];row.craft=wing?.craft||design.bayCraft?.[r.uid]||weapon.craft||'fury';row.squadrons=wing?.squadrons??weapon.strength;row.half=wing?.half||0;row.ready=Math.min(row.squadrons,weapon.strength);}
    if(c.mines)row.stock=ship.ammo?.[r.uid]??c.mines;
    if(c.oneShot)row.used=!!ship.consumed?.[r.uid];
    return row;}).filter(Boolean);
  return {shipId:ship.id,journalId,side,name:ship.name,designId:design.id,hullClass:hull.class,
    base:{speed:calc.stats.speed,manoeuvrability:calc.stats.manoeuvrability,detection:calc.stats.detection,armour:calc.stats.armour,prowArmour:calc.stats.armourProw,
      turrets:calc.stats.turrets,shields:calc.stats.shields,maxHull:calc.stats.hull,gunnery:calc.stats.gunnery||0,command:calc.stats.command||0,craftBonus:calc.stats.craftBonus||0,space:hull.space,
      fireOnCrit:hull.fireOnCrit||0,aftArmour:calc.stats.aftArmour||null,crewLoss:hull.npcRules?.crewLoss||0,moraleLoss:hull.npcRules?.moraleLoss||0,
      turnLimit:hull.npcRules?.turnLimit||null,straightBonus:hull.npcRules?.straightBonus||null,ramTest:hull.npcRules?.ramTest||0,ramDie:hull.npcRules?.ramDie||null,noSpeedChange:!!hull.npcRules?.noSpeedChange,npc:!!hull.npc},
    hull:ship.hull,crew:ship.crew??100,morale:ship.morale??100,crewRating,crippled:!!ship.crippled||ship.hull<=0,hulk:!!ship.hulk,
    components,effects:{},turn:{},staleAir:components.some(c=>c.id.startsWith('sustainerMk1r')),log:[]};
}
const working=(s,cat)=>s.components.filter(c=>c.category===cat&&c.state==='ok');
const has=(s,cat)=>working(s,cat).length>0;

/** Пороги численности экипажа и боевого духа (таблицы 8-13, 8-14). */
export function thresholdEffects(s){
  const e={manoeuvrability:0,gunnery:0,command:0,speed:0,detection:0,crippled:false,dead:false,noBoarding:false,notes:[]};
  if(s.crew<50){e.manoeuvrability-=10;e.notes.push('Экипаж <50%: −10 к манёвренности');}
  if(s.crew<20){e.crippled=true;e.notes.push('Экипаж <20%: корабль полуразрушен');}
  if(s.crew<10)e.noBoarding=true;
  if(s.crew<=0){e.dead=true;e.notes.push('Экипаж погиб');}
  if(s.morale<80)e.command-=5;
  if(s.morale<60){e.gunnery-=5;e.notes.push('Дух <60: −5 к стрельбе');}
  if(s.morale<50)e.command-=10;
  if(s.morale<40){e.manoeuvrability-=10;e.gunnery-=5;e.notes.push('Дух <40: −10 к манёвренности и стрельбе');}
  if(s.morale<20)e.noBoarding=true;
  if(s.morale<10){e.command-=15;e.manoeuvrability-=10;e.speed-=10;e.detection-=10;e.notes.push('Дух <10: −10 к манёвренности, скорости, обнаружению');}
  if(s.morale<=0)e.notes.push('Бунт!');
  return e;
}
/** Действующие характеристики с учётом повреждений, полуразрушенности и порогов. */
export function liveStats(s){
  const t=thresholdEffects(s),crippled=s.crippled||t.crippled;
  let speed=s.base.speed,man=s.base.manoeuvrability+t.manoeuvrability,det=s.base.detection+t.detection,shields=s.base.shields;
  if(!has(s,'shields'))shields=0;
  // «Сканирование Эфира» навигатора: повреждённый ауспик работает до следующего хода.
  const augurOk=has(s,'augur')||!!s.effects?.navAugur;
  if(!augurOk)det-=10;
  if(s.effects?.navInterfere)det+=Number(s.effects.navInterfere.value)||0;
  if(s.effects.engines==='half')speed=Math.floor(speed/2);
  if(s.effects.engines==='one')speed=1;
  if(s.effects.thrusters==='slow')man-=20;
  if(s.effects.aid?.stat==='manoeuvrability')man+=s.effects.aid.value;
  if(s.effects.aid?.stat==='detection')det+=s.effects.aid.value;
  // Свои зоны ведущего (домашнее правило) меняют показатели корабля внутри.
  if(s.zoneMods){man+=s.zoneMods.manoeuvrability||0;det+=s.zoneMods.detection||0;}
  if(crippled){man-=10;det-=10;speed=Math.floor(speed/2);}
  // «Перебор колоды» (сила навигатора, адепт/мастер): скорость и броня +БИнт.
  const nb=s.effects?.navBoost,navArm=nb?Number(nb.armour)||0:0;if(nb)speed+=Number(nb.speed)||0;
  const flak=s.effects.flak&&s.components.some(c=>c.flak&&c.state==='ok');
  if(flak)det-=10;
  speed=Math.max(0,speed+(t.speed?Math.floor(t.speed/10):0));
  const flagship=s.components.some(c=>c.id==='flagBridge'&&c.state==='ok')?10:0;
  return {speed,manoeuvrability:man,detection:det,shields,armour:s.base.armour+navArm,prowArmour:(s.base.prowArmour??null)==null?s.base.prowArmour:s.base.prowArmour+navArm,turrets:s.base.turrets+(flak?1:0),crippled,
    command:(s.base.command||0)+flagship+t.command,beacon:s.components.filter(c=>c.beacon&&c.state==='ok').reduce((n,c)=>n+c.beacon,0),
    canTurn:s.effects.thrusters!=='gone',sensorsDown:!augurOk||s.effects.sensors===true,gunnery:s.base.gunnery+t.gunnery+(s.zoneMods?.gunnery||0)+(s.components.some(c=>c.id.startsWith('commandBridge')&&c.state==='ok')?5:0),
    threshold:t,initiativeBonus:Math.floor(Math.max(0,det)/10)};
}

// ---------- геометрия ----------
/** Направление носа: угол Foundry (0 — «вверх»), шаг 45°. Вектор клетки. */
export function headingVector(rotation){
  const r=((Math.round(rotation/45)*45)%360+360)%360;
  return {0:[0,-1],45:[1,-1],90:[1,0],135:[1,1],180:[0,1],225:[-1,1],270:[-1,0],315:[-1,-1]}[r];
}
export const cellDistance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
/** Сектор цели относительно корабля: prow / port / starboard / aft. На границе — борт (правило книги). */
export function arcTo(from,rotation,to){
  const dx=to.x-from.x,dy=to.y-from.y;if(!dx&&!dy)return 'prow';
  const ang=(Math.atan2(dx,-dy)*180/Math.PI+360)%360;
  const rel=((ang-rotation)%360+360)%360;
  if(rel<45||rel>315)return 'prow';
  if(rel>135&&rel<225)return 'aft';
  return rel<=180?'starboard':'port';
}
/** Какие секторы доступны орудию в позиции (схема 8-1). */
export function weaponArcs(slot,hullClass){
  if(slot==='keel')return ['prow','port','starboard','aft'];
  if(slot==='dorsal')return ['prow','port','starboard'];
  if(slot==='prow')return isSmall(hullClass)?['prow']:['prow','port','starboard'];
  if(slot==='port')return ['port'];
  if(slot==='starboard')return ['starboard'];
  return [];
}
/** Путь манёвра: прямо dist клеток, поворот после turnAt клеток (и второй — после second). */
export function plotMove(start,rotation,{dist,turns=[]}){
  let pos={...start},rot=rotation;const path=[{...pos}];
  for(let i=1;i<=dist;i++){
    const [dx,dy]=headingVector(rot);pos={x:pos.x+dx,y:pos.y+dy};path.push({...pos});
    for(const t of turns)if(t.at===i)rot=(rot+t.delta+360)%360;
  }
  for(const t of turns)if(t.at===0||t.at>dist)rot=(rot+t.delta+360)%360;
  return {position:pos,rotation:rot,path};
}
export const maxTurn=hullClass=>isSmall(hullClass)?90:45;
/** Шаг базового поворота корабля: 45° для крейсеров, 90° для малых кораблей (или ограничение профиля NPC). */
export const turnStepOf=s=>s.base?.turnLimit||maxTurn(s.hullClass);
/** С какой клетки пути разрешён бесплатный поворот: после половины пути. */
export const freeTurnFrom=dist=>Math.max(1,Math.ceil(dist/2));

// ---------- манёвры (домашнее правило 0.46.0 на основе таблицы 8-10) ----------
// Базовый поворот на свой шаг после половины пути доступен всегда, без теста. Сложнее — тест Пилотирования
// (рейтинг экипажа + манёвренность + модификатор). Провал — базовый поворот в ту же сторону, без смены скорости.
export const MANEUVERS={
  standard:{label:'Обычный манёвр',test:null,hint:'Прямо или один поворот на базовый угол после половины пути.'},
  earlyTurn:{label:'Ранний поворот',test:10,hint:'Один поворот на базовый угол раньше половины пути.'},
  adjustSpeed:{label:'Смена скорости',test:0,hint:'Разгон или торможение на 1 ПЕ (+1 за ступень успеха); можно с базовым поворотом.'},
  twoTurns:{label:'Два поворота',test:0,hint:'Два поворота на базовый угол в любых клетках пути.'},
  hardTurn:{label:'Крутой поворот',test:-10,hint:'Поворот на двойной угол после половины пути.'},
  sharpTurn:{label:'Резкий разворот',test:-20,hint:'Поворот на тройной угол (крейсер 135°) после половины пути; −20 к стрельбе в этот ход.'},
  adjustBoth:{label:'Курс и скорость',test:-20,hint:'Смена скорости вместе с ранним поворотом или двумя поворотами.'},
  evasive:{label:'Манёвр уклонения',test:-10,hint:'По пути обычного манёвра.'},
  disengage:{label:'Отступление',test:0,hint:'По пути обычного манёвра.'},
};
const LEGACY={adjustBearing:'earlyTurn',newHeading:'twoTurns'};
const sgn=v=>Math.sign(Number(v)||0);
/**
 * Приводит ввод к виду {full, turns:[{at,delta}], speedDelta:-1|0|1, special}.
 * Поддерживает старый ввод {maneuver, turn, turn2}: поворот в конце (или на середине и в конце для «нового курса»).
 */
export function normalizeManeuver(s,input={}){
  const live=liveStats(s),step=turnStepOf(s);
  let dist=input.full?live.speed:Math.floor(live.speed/2);if(s.effects?.flank)dist+=s.effects.flank;
  const special=['evasive','disengage'].includes(input.special)?input.special:['evasive','disengage'].includes(input.maneuver)?input.maneuver:null;
  let turns;
  if(Array.isArray(input.turns))turns=input.turns.filter(t=>Number(t?.delta)).map(t=>({at:Math.max(0,Math.round(Number(t.at)||0)),delta:Math.round(Number(t.delta)/45)*45}));
  else{
    const kind=LEGACY[input.maneuver]||input.maneuver,t1=sgn(input.turn)*step,t2=sgn(input.turn2)*step;turns=[];
    if(t1&&kind==='twoTurns'){turns.push({at:Math.max(1,Math.floor(dist/2)),delta:t1});if(t2)turns.push({at:dist,delta:t2});}
    else if(t1&&kind==='earlyTurn')turns.push({at:Math.max(1,freeTurnFrom(dist)-1),delta:t1});
    else if(t1)turns.push({at:dist,delta:t1});
  }
  turns.sort((a,b)=>a.at-b.at);
  const speedDelta=(input.speedDelta!=null&&(Array.isArray(input.turns)||['adjustSpeed','adjustBoth'].includes(input.maneuver)))?sgn(input.speedDelta):0;
  return {full:!!input.full,dist,turns,speedDelta,special};
}
/**
 * Вид манёвра по геометрии. d — путь с учётом смены скорости на 1 ПЕ.
 * Возвращает {kind} или {invalid:'причина'}.
 */
export function classifyManeuver(s,{turns,speedDelta},d){
  const live=liveStats(s),step=turnStepOf(s);
  if(turns.length&&!live.canTurn)return {invalid:'Манёвровые двигатели уничтожены: поворот невозможен.'};
  if(speedDelta&&s.base?.noSpeedChange)return {invalid:'Этот корабль не меняет скорость.'};
  if(turns.length>2)return {invalid:'Не больше двух поворотов за ход.'};
  for(const t of turns){if(Math.abs(t.delta)>180||Math.abs(t.delta)%step)return {invalid:`Поворот должен быть кратен ${step}° и не больше 180°.`};
    if(t.at>d)return {invalid:'Поворот за пределами пути.'};}
  const half=freeTurnFrom(d),late=t=>t.at>=Math.min(d,half)||t.at===0;
  let kind='standard';
  if(turns.length===2){if(turns.some(t=>Math.abs(t.delta)>step))return {invalid:'Два поворота — только на базовый угол.'};kind='twoTurns';}
  else if(turns.length===1){const t=turns[0],k=Math.abs(t.delta)/step;
    if(k>1&&!late(t))return {invalid:'Крутой поворот — только после половины пути.'};
    kind=k>=3?'sharpTurn':k===2?'hardTurn':late(t)?'standard':'earlyTurn';}
  if(speedDelta){if(kind==='standard')kind='adjustSpeed';else if(['earlyTurn','twoTurns'].includes(kind))kind='adjustBoth';else return {invalid:'Смена скорости не сочетается с крутым поворотом.'};}
  return {kind};
}
/** Запасной вариант при провале: базовый поворот в ту же сторону после половины пути, без смены скорости. */
function fallbackTurns(s,turns,dist){
  const t=turns[0];if(!t)return [];
  return [{at:Math.min(dist,Math.max(t.at,freeTurnFrom(dist))),delta:Math.sign(t.delta)*turnStepOf(s)}];
}
/**
 * План манёвра после теста. input: {full, turns:[{at,delta}], speedDelta, special} (или старый формат).
 * test: {success,degrees}; null — без теста. Положения поворотов даны для смены скорости ровно на 1 ПЕ;
 * лишние ступени успеха удлиняют/укорачивают путь, и повороты сдвигаются вместе с концом пути.
 */
export function maneuverPlan(s,input,test){
  const n=normalizeManeuver(s,input),live=liveStats(s),base=n.dist;
  const d1=Math.max(0,Math.min(live.speed*2,base+n.speedDelta));
  const cls=classifyManeuver(s,n,d1);
  if(cls.invalid)return {kind:'invalid',invalid:cls.invalid,dist:base,turns:[],firePenalty:0,evasive:0,notes:[cls.invalid]};
  const geo=cls.kind;let kind=n.special&&geo==='standard'?n.special:geo;
  if(n.special&&geo!=='standard')return {kind:'invalid',invalid:'Уклонение и отступление — только по пути обычного манёвра.',dist:base,turns:[],firePenalty:0,evasive:0,notes:[]};
  const failed=test?.success===false,dos=test?.success?test.degrees:0,notes=[];
  let dist=base,turns=n.turns.map(t=>({...t})),firePenalty=0,evasive=0;
  if(failed){turns=fallbackTurns(s,turns,base);notes.push(`${MANEUVERS[kind]?.label||'Манёвр'} не удался: ${turns.length?'базовый поворот после половины пути':'обычный манёвр'}.`);kind='standard';}
  else if(n.speedDelta){
    const change=(1+dos)*n.speedDelta;dist=Math.max(0,Math.min(live.speed*2,base+change));
    const shift=(dist-d1);turns=turns.map(t=>({...t,at:t.at===0?0:Math.max(1,Math.min(dist,t.at+shift))}));
    notes.push(`Скорость ${change>0?'+':''}${change} ПЕ`);
  }
  if(kind==='sharpTurn'){firePenalty=-20;notes.push('Резкий разворот: −20 к стрельбе в этот ход');}
  if(kind==='evasive'){evasive=-10-10*dos;notes.push(`Уклонение: ${evasive} к стрельбе по кораблю и его собственной стрельбе до следующего хода`);}
  return {kind,dist,turns,firePenalty,evasive,disengage:kind==='disengage',notes,input:n};
}
const sideWord=d=>d<0?'влево':'вправо';
/** Подпись манёвра для списка и чата. */
export function describeManeuver(plan,{full}={}){
  const parts=[MANEUVERS[plan.kind]?.label||'Манёвр',full==null?null:full?'полный ход':'половинный ход'];
  if(plan.input?.speedDelta)parts.push(plan.input.speedDelta>0?'разгон':'торможение');
  for(const t of plan.turns)parts.push(`${sideWord(t.delta)} ${Math.abs(t.delta)}° ${t.at>=plan.dist||t.at===0?'в конце':`после ${t.at} ПЕ`}`);
  if(!plan.turns.length)parts.push('прямо');
  return parts.filter(Boolean).join(', ');
}

// ---------- стрельба ----------
export function rangeModifier(weapon,distance){
  if(distance>weapon.range*2)return null;
  if(distance>weapon.range)return -10;
  if(distance<weapon.range/2)return 10;
  return 0;
}
/** Работающее эльдарское голополе. */
export const hasHolofield=s=>s.components.some(c=>c.holofield&&c.state==='ok');
/** Порог теста стрельбы орудийного узла. */
export function firingTarget(attacker,target,weapon,distance,{surprise=false,extra=[]}={}){
  const live=liveStats(attacker),mods=[];
  const range=rangeModifier(weapon,distance);if(range===null)return null;
  if(range)mods.push(['дистанция',range]);
  if(live.gunnery)mods.push(['управление огнём и дух экипажа',live.gunnery]);
  if(live.sensorsDown)mods.push(['сбой датчиков',-30]);
  if(attacker.turn.firePenalty)mods.push(['новый курс',attacker.turn.firePenalty]);
  if(attacker.effects.evasive)mods.push(['своё уклонение',attacker.effects.evasive]);
  if(target?.effects?.evasive)mods.push(['уклонение цели',target.effects.evasive]);
  if(surprise)mods.push(['внезапность',20]);
  const beacon=target?liveStats(target).beacon:0;if(beacon)mods.push(['сигнальный маяк цели',beacon]);
  if(target?.effects?.countermeasures)mods.push(['защитные контрмеры цели',-20]);
  if(target&&hasHolofield(target))mods.push(['голополе цели',weapon.kind==='macro'?-20:-40]);
  if(weapon.accuracy)mods.push(['превосходная точность',weapon.accuracy]);
  if(attacker.navyFire)mods.push(['немилость Линейного флота',attacker.navyFire]);
  if(attacker.connFire)mods.push(['связи с Пиратами',attacker.connFire]);
  if(attacker.effects?.psyMask&&attacker.effects.psyMask.vs===target?.name)mods.push([`«Пустотные миражи» (${attacker.effects.psyMask.by})`,attacker.effects.psyMask.value]);
  for(const [label,value] of extra)if(value)mods.push([label,value]);
  return {target:attacker.crewRating+mods.reduce((n,[,v])=>n+v,0),mods};
}
export function hitsFor(weapon,dos,crippled){
  const strength=crippled?Math.max(1,Math.floor(weapon.strength/2)):weapon.strength;
  return Math.min(strength,weapon.kind==='lance'?1+Math.floor(dos/3):1+dos);
}
/**
 * Урон залпа одного орудийного узла по цели. rolls — значения урона по попаданиям.
 * shield — объект {left} общий для всех залпов этого стрелка в его ход.
 */
export function volleyDamage(weapon,hits,rolls,{armour,shield,flickerFails=0}){
  let blocked=0;
  while(hits>0&&shield.left>0){hits--;shield.left--;blocked++;}
  const through=Math.min(blocked,flickerFails);blocked-=through;hits+=through;
  const used=rolls.slice(0,hits),sum=used.reduce((n,r)=>n+r,0);
  if(weapon.ion)return {blocked,hits,damage:0,ionDamage:sum,unpower:Math.floor(sum/5),flickered:through,armourIgnored:true};
  if(weapon.kind==='lance')return {blocked,hits,damage:sum,each:used,armourIgnored:true,flickered:through};
  const arm=Math.max(0,armour-(weapon.pierce||0));
  return {blocked,hits,damage:hits?Math.max(0,sum-arm):0,raw:sum,armour:arm,flickered:through};
}
/** Бонус Командования корабля: «Флагманский мостик» +10, особенности корпуса (например, −5 «Буйного»). */
export function commandBonus(s){return (s.base.command||0)+(s.components.some(c=>c.id==='flagBridge'&&c.state==='ok')?10:0);}
/** Броня цели со стороны стрелка: бронированный нос действует по лобовому сектору. */
export function armourFacing(target,targetPos,targetRot,attackerPos){
  const arc=arcTo(targetPos,targetRot,attackerPos),zone=target.zoneMods?.armour||0;
  if(arc==='prow')return target.base.prowArmour+zone;
  if(arc==='aft'&&target.base.aftArmour)return target.base.aftArmour+zone;
  return target.base.armour+zone;
}

// ---------- урон, полуразрушенность, критические попадания ----------
/** Применить урон прочности. Возвращает критическое значение от урона по полуразрушенному кораблю. */
export function applyHullDamage(s,amount){
  if(amount<=0)return {crit:0,lost:0};
  const wasCrippled=s.crippled;
  const before=s.hull;s.hull=Math.max(0,s.hull-amount);
  const overflow=amount-(before-s.hull);
  loseCrewMorale(s,amount,amount);
  if(s.hull<=0)s.crippled=true;
  return {crit:wasCrippled?amount:overflow>0?overflow:0,lost:before-s.hull,crippledNow:!wasCrippled&&s.crippled};
}
export function loseCrewMorale(s,crew,morale){
  const c0=s.crew,m0=s.morale;
  // Профили: орки теряют экипажа на 1 меньше, эльдары — на 1 больше; «Бесстрашный экипаж», «Преданный экипаж» — духа меньше (минимум 1).
  if(crew>0&&s.base?.crewLoss)crew=Math.max(0,crew+s.base.crewLoss);
  if(morale>0&&s.base?.moraleLoss)morale=Math.max(1,morale+s.base.moraleLoss);
  s.crew=Math.max(0,s.crew-Math.max(0,crew));
  s.morale=Math.max(0,s.morale-Math.max(0,morale)-(morale>0&&s.staleAir?1:0));
  // Учёт потерь с начала прошлого хода корабля — для «Ни шагу назад!» и «Сортировки раненых».
  s.lossLog={crew:(s.lossLog?.crew||0)+(c0-s.crew),morale:(s.lossLog?.morale||0)+(m0-s.morale)};
}
export const CRITS={
  1:'Пробоина',2:'Внутренние повреждения',3:'Сбой датчиков',4:'Поломка манёвровых двигателей',5:'Пожар!',6:'Отказ двигателей',
  7:'Рассерженные технодухи',8:'Обезглавление',9:'Пролом в корпусе',10:'Пролом в корпусе',11:'Катастрофический урон'};
const PROTECTED=['bridge','drive','warp'];
/**
 * Критическое попадание (таблица 8-12). roll(f) → Promise<{total}>; pick(list) → элемент (выбор атакующего).
 * Возвращает {value,name,lines,destroyed:'hulk'|'plasma'|'warp'|null}.
 */
export async function applyCrit(s,value,{roll,pick,damageRoll=0,double=false}){
  const v=Math.max(1,Math.min(11,value)),lines=[],name=CRITS[v];
  const depress=s.components.filter(c=>c.depressReduce&&c.state==='ok').reduce((n,c)=>n+c.depressReduce,0);
  const fragile=s.components.some(c=>c.fragile&&c.state!=='destroyed'),reliable=s.components.some(c=>c.reliable&&c.state!=='destroyed');
  const pool=ex=>s.components.filter(c=>c.state!=='destroyed'&&!ex.includes(c.category));
  const choose=ex=>{const list=pool(ex);return list.length?pick(list):null;};
  const r=async f=>(await roll(f)).total;
  let destroyed=null;
  const times=double&&(v===1||v===2)?2:1;
  for(let i=0;i<times;i++){
    if(v===1){const c=choose(PROTECTED);if(c){c.state='depressurised';const cr=Math.max(0,await r('1d10')-depress),mo=Math.max(0,await r('1d5')-depress);loseCrewMorale(s,cr,mo);lines.push(`«${c.name}» разгерметизирован: экипаж −${cr}, дух −${mo}${depress?` (снижено на ${depress})`:''}.`);}}
    if(v===2){const c=choose(PROTECTED);if(c){c.state='damaged';lines.push(`«${c.name}» повреждён.`);}}
  }
  if(times===2)lines.push('«Испарение»: поражены два узла.');
  if((v===4||v===6)&&reliable&&!fragile){const d=await r('1d10');if(d>=4){lines.push(`Надёжная конструкция двигателя (${d}): повреждение не прошло.`);return {value:v,name,lines,destroyed:null};}}
  if(v===3){s.effects.sensors=true;for(const c of s.components.filter(c=>c.category==='augur'))c.state='damaged';lines.push('Авгуры отключены: −30 к стрельбе до ремонта.');}
  if(v===4){const d=fragile?10:await r('1d10');if(d<=7){s.effects.thrusters='slow';lines.push('Манёвровые двигатели повреждены: −20 к манёвренности.');}else{s.effects.thrusters='gone';lines.push('Манёвровые двигатели уничтожены: корабль не может поворачивать.');}}
  if(v===5){const c=choose(PROTECTED);if(c){c.state='fire';const cr=await r('1d5'),mo=await r('1d10');loseCrewMorale(s,cr,mo);lines.push(`Пожар в узле «${c.name}»: экипаж −${cr}, дух −${mo}. Потушите до конца следующего хода.`);}}
  if(v===6){const d=fragile?10:await r('1d10');s.effects.engines=d<=7?'half':'one';lines.push(d<=7?'Отказ двигателей: скорость вдвое ниже.':'Двигатели почти уничтожены: скорость 1.');}
  if(v===7){const mo=await r('1d5');loseCrewMorale(s,0,mo);const off=[];for(const c of s.components.filter(c=>c.state==='ok')){if((await r('1d10'))<=3){c.state='unpowered';off.push(c.name);}}lines.push(`Рассерженные технодухи: дух −${mo}; обесточены: ${off.join(', ')||'ничего'}.`);}
  if(v===8){const b=s.components.find(c=>c.category==='bridge');if(b){b.state=damageRoll>16?'destroyed':damageRoll>12?'depressurised':'damaged';lines.push(`Обезглавление: мостик ${b.state==='destroyed'?'уничтожен':b.state==='depressurised'?'разгерметизирован':'повреждён'}. Персонажи на мостике проходят Уклонение.`);}}
  if(v===9||v===10){const n=await r('1d5'),hit=[];for(let i=0;i<n;i++){const c=choose(['bridge']);if(!c)break;const d=await r('1d10');c.state=d<=7?'depressurised':'destroyed';hit.push(`${c.name} — ${d<=7?'повреждён и разгерметизирован':'уничтожен'}`);}
    s.crew=Math.floor(s.crew/2);s.morale=Math.floor(s.morale/2);lines.push(`Пролом в корпусе: ${hit.join('; ')||'—'}. Экипаж и дух уменьшены вдвое.`);}
  if(v===11){const d=await r('1d10');
    if(d<=7){destroyed='hulk';s.hulk=true;for(const c of s.components){const x=await r('1d10');c.state=x<=2?'unpowered':x<=7?'depressurised':'destroyed';}lines.push('Катастрофический урон: корабль превращается в космический скиталец — дрейфующий остов.');}
    else{destroyed=d===10&&s.components.some(c=>c.category==='warp')?'warp':'plasma';lines.push(destroyed==='warp'?'Взрыв варп-двигателя! Разлом в Варп: корабли в 2к10 ПЕ проходят Пилотирование −20, в 1к5 ПЕ — тест против затягивания в разлом (ведущий).':'Взрыв плазменных двигателей! Корабли в 1к10 ПЕ проходят Пилотирование −20 или получают 1к5 попаданий 1к10+4.');}
  }
  if(!destroyed&&v!==5&&s.base?.fireOnCrit&&(await r('1d100'))<=s.base.fireOnCrit){const c=choose(PROTECTED);if(c&&c.state!=='destroyed'){c.state='fire';lines.push(`Дополнительные плазмопроводы: пожар в узле «${c.name}»!`);}}
  return {value:v,name,lines,destroyed};
}
export const CRIT_COMPONENT_STATES=['damaged','depressurised','destroyed','unpowered','fire'];
/** Состояние узлов для записи в фракцию. */
export function componentStates(s){return Object.fromEntries(s.components.filter(c=>c.state!=='ok').map(c=>[c.uid,c.state]));}
export const RAM_DIE={transport:'1d5',raider:'1d5',frigate:'1d10',lightCruiser:'2d5',cruiser:'2d10',battlecruiser:'2d10',grandCruiser:'2d10'};

// ---------- абордаж и «Ударил-отступил» ----------
const working2=(s,id)=>s.components.some(c=>c.id.startsWith(id)&&c.state==='ok');
/** Состязательное Командование при абордаже (стр. 211–213). me/foe — состояния кораблей. */
export function boardingTarget(me,foe,{defender=false}={}){
  const mods=[],live=liveStats(me);
  if(live.threshold.command)mods.push(['боевой дух',live.threshold.command]);
  if(me.crew>foe.crew)mods.push(['численность экипажа',10*Math.floor((me.crew-foe.crew)/10)]);
  if(me.hull>foe.hull)mods.push(['прочность',10*Math.floor((me.hull-foe.hull)/10)]);
  if(me.base.turrets)mods.push(['турели',10*me.base.turrets]);
  const burn=me.components.filter(c=>c.boardingBonus&&c.state==='ok').reduce((n,c)=>Math.max(n,c.boardingBonus),0);if(burn)mods.push(['лазерные сжигатели',burn]);
  const cb=commandBonus(me);if(cb)mods.push(['командование корабля',cb]);
  if(working2(me,'barracks'))mods.push(['казармы',30]);
  if(defender&&(working2(me,'tenebro')||me.effects?.psyTenebro))mods.push([me.effects?.psyTenebro&&!working2(me,'tenebro')?'«Тёмный лабиринт» астропата':'тенебро-лабиринт',10]);
  if(defender&&me.effects.repel)mods.push(['«Приготовиться отразить абордаж!»',me.effects.repel]);
  if(me.effects.breakPenalty)mods.push(['не удалось расцепиться',me.effects.breakPenalty]);
  return {target:me.crewRating+mods.reduce((n,[,v])=>n+v,0),mods};
}
/** Командование при «Ударил-отступил»: простой (+10) тест; казармы, сервиторы-убийцы, телепортарий. */
export function hitRunTarget(me,foe){
  const mods=[['простой тест',10]];
  if(working2(me,'barracks'))mods.push(['казармы',30]);
  if(working2(me,'murderServitors'))mods.push(['сервиторы-убийцы',20]);
  if(working2(me,'teleportarium'))mods.push(['телепортарий',20]);
  const live=liveStats(me);if(live.threshold.command)mods.push(['боевой дух',live.threshold.command]);
  const cb=commandBonus(me);if(cb)mods.push(['командование корабля',cb]);
  if(me.effects.boatsLanded)mods.push(['высадившиеся баркасы',10*me.effects.boatsLanded]);
  return {target:me.crewRating+mods.reduce((n,[,v])=>n+v,0),mods};
}
export const hitRunDefence=foe=>{const mods=[];if(working2(foe,'tenebro')||foe.effects?.psyTenebro)mods.push(['тенебро-лабиринт',10]);const l=liveStats(foe);if(l.threshold.command)mods.push(['боевой дух',l.threshold.command]);
  return {target:foe.crewRating+mods.reduce((n,[,v])=>n+v,0),mods};};

// ---------- длительные действия (таблица 8-11) ----------
export const EXTENDED={
  emergencyRepair:{label:'Срочный ремонт',skill:'Пользование техникой',mod:-10},
  flankSpeed:{label:'Полный вперёд!',skill:'Пользование техникой',mod:0,beforeManeuver:true},
  aidSpirit:{label:'Помощь машинному духу',skill:'Пользование техникой',mod:0},
  lockOn:{label:'Захват цели',skill:'Проницательность + обнаружение',mod:0,detection:true},
  putBacks:{label:'До седьмого пота!',skill:'Запугивание или Обаяние',mod:0},
  holdFast:{label:'Ни шагу назад!',skill:'Сила воли (нужна «Аура власти»)',mod:0},
  triage:{label:'Сортировка раненых',skill:'Медика',mod:-10},
  disinformation:{label:'Дезинформация',skill:'Обман или Трёп',mod:-10},
  repel:{label:'Приготовиться отразить абордаж!',skill:'Командование',mod:0},
  activeAugury:{label:'Активные ауспиции',skill:'Проницательность + обнаружение',mod:0,detection:true},
  focusedAugury:{label:'Точечные ауспиции',skill:'Проницательность + обнаружение',mod:0,detection:true,target:true},
  jam:{label:'Постановка помех',skill:'Пользование техникой',mod:-10,target:true},
  hitRun:{label:'Ударил-отступил',skill:'Пилотирование (Космические суда)',mod:0,target:true},
  hail:{label:'Связь',skill:'социальное умение',mod:0,target:true,free:true},
  reloadTorpedoes:{label:'Перезарядить торпедные аппараты',skill:'Командование или Пользование техникой',mod:-10,needs:'torpedo'},
  prepareSquadrons:{label:'Подготовить эскадрильи',skill:'Командование',mod:10,needs:'bay'},
  launchSquadrons:{label:'Вылет эскадрилий',skill:'—',mod:0,needs:'bay',auto:true},
  fireSuppression:{label:'Система пожаротушения',skill:'Пользование техникой',mod:-10,needs:'suppression'},
  layMines:{label:'Поставить минную банку',skill:'Пользование техникой',mod:20,needs:'mines'},
  detonateMines:{label:'Подорвать мины',skill:'Пользование техникой',mod:0,needs:'mines'},
  steerTorpedoes:{label:'Скорректировать торпеды',skill:'Пользование техникой',mod:0,needs:'torpedo'},
  stopVirus:{label:'Остановить вирус',skill:'Командование',mod:-10},
};
/** Исход длительного действия (кроме требующих сцены). Мутирует состояние корабля. */
export function extendedOutcome(s,id,{success,degrees:dos},param={}){
  const out=[];
  if(!success)return out;
  if(id==='aidSpirit'){const v=5+5*Math.floor(dos/2),stat=param.stat==='detection'?'detection':'manoeuvrability';s.effects.aid={stat,value:v};out.push(`+${v} к ${stat==='detection'?'обнаружению':'манёвренности'} до конца хода.`);}
  if(id==='lockOn'){const v=5+5*Math.floor(dos/2);s.effects.lock={uid:param.weapon,value:v};out.push(`+${v} к стрельбе выбранного орудия в этом ходу.`);}
  if(id==='putBacks'){const v=5+5*Math.floor(dos/3);s.effects.sweat={uid:param.weapon,value:v};out.push(`+${v} к стрельбе выбранного орудия в этом ходу.`);}
  if(id==='holdFast'){const lost=s.lastLoss?.morale||0,back=Math.max(0,Math.min(1+dos,lost-1));s.morale=Math.min(100,s.morale+back);out.push(back?`Боевой дух восстановлен на ${back} (потери прошлого хода ${lost}).`:'Потерь боевого духа в прошлом ходу не было.');}
  if(id==='triage'){const lost=s.lastLoss?.crew||0,back=Math.max(0,Math.min(1+dos,lost-1));s.crew=Math.min(100,s.crew+back);out.push(back?`Экипаж восстановлен на ${back}% (потери прошлого хода ${lost}).`:'Потерь экипажа в прошлом ходу не было.');}
  if(id==='repel'){s.effects.repel=10+5*dos;out.push(`+${s.effects.repel} к Командованию против абордажа в следующих ходах.`);}
  if(id==='flankSpeed'){s.effects.flank=1+dos;out.push(`+${1+dos} ПЕ к движению в этом ходу.`);}
  return out;
}

// ---------- 0.125.0: движение «как в ПК-игре» (своё правило) ----------
// Без тестов Пилотирования. Очки движения = скорость; за ход корабль проходит от половины скорости до полной.
// Поворот на 45° — после того, как корабль прошёл по прямой «инерцию» клеток (в этом ходу, считая от начала хода или прошлого поворота).
export const PC_INERTIA={transport:2,raider:1,frigate:1,lightCruiser:2,cruiser:3,battlecruiser:3,grandCruiser:4};
/** Инерция корабля: по классу корпуса; манёвренность +20 и выше — на 1 меньше, −10 и ниже — на 1 больше (не меньше 1). */
export function pcInertia(s){const live=liveStats(s),base=PC_INERTIA[s.hullClass]??3,m=Number(live.manoeuvrability)||0;
  return Math.max(1,base-(m>=20?1:0)+(m<=-10?1:0));}
export function pcLimits(s){const live=liveStats(s);let max=live.speed;if(s.effects?.flank)max+=s.effects.flank;
  return {min:Math.max(1,Math.floor(live.speed/2)),max:Math.max(1,max),inertia:pcInertia(s),step:45,canTurn:live.canTurn};}
/** Проверка пути ПК-манёвра: {dist, turns:[{at,delta}]}. Возвращает текст ошибки или null. */
export function pcInvalid(s,{dist,turns=[]}){
  const L=pcLimits(s);dist=Math.round(Number(dist));
  if(!(dist>=L.min&&dist<=L.max))return `Путь — от ${L.min} до ${L.max} ПЕ.`;
  if(turns.length&&!L.canTurn)return 'Манёвровые двигатели уничтожены: поворот невозможен.';
  let last=0;for(const t of [...turns].sort((a,b)=>a.at-b.at)){
    if(Math.abs(t.delta)!==45)return 'Поворот — на 45°.';
    if(t.at<1||t.at>dist)return 'Поворот за пределами пути.';
    if(t.at-last<L.inertia)return `Перед поворотом нужно пройти по прямой ${L.inertia} ПЕ.`;
    last=t.at;}
  return null;
}
