// Торпеды, бортовая авиация, нова-орудия и мины по главе I «Линейного флота Коронуса». Чистые функции без Foundry.
import {passed,degrees,liveStats} from './rules.mjs';

// ---------- торпеды (таблица 1-1) ----------
export const WARHEADS={
  plasma:{label:'Плазменная',damage:[2,10,14],crit:10,depth:3},
  melta:{label:'Мельта',damage:[2,10,15],crit:9,depth:4,fire:true},
  vortex:{label:'Вихревая',damage:[2,10,5],crit:6,depth:5,ignoreArmour:true,morale:'1d5'},
  virus:{label:'Вирусная',damage:[2,10,10],crit:null,depth:1,virus:true},
  boarding:{label:'Абордажная',damage:[2,10,11],crit:null,depth:2,boarding:true,guidance:'remote'},
};
export const GUIDANCE={
  standard:{label:'Стандартная система наведения',bonus:20},
  seeking:{label:'Система самонаведения',bonus:30},
  remote:{label:'Удалённое управление',bonus:20,remote:true},
  boosted:{label:'Форсированные двигатели',bonus:15,speed:15,range:30},
};
export const TORPEDO_SPEED=10,TORPEDO_RANGE=60;
/** Параметры залпа при запуске. */
export function torpedoSalvo(weapon,{count,warhead='plasma',guidance='standard',spread=false}){
  // Профили противников: своя дальность (трофейные торпеды — 35 ПЕ, эльдарские — 40), свой урон и игнорирование турелей.
  const w=WARHEADS[warhead]?warhead:'plasma',g=GUIDANCE[guidance]?guidance:'standard';
  const gd=WARHEADS[w].guidance?GUIDANCE[WARHEADS[w].guidance]:GUIDANCE[g];
  const speed=gd.speed||TORPEDO_SPEED,range=gd.range||TORPEDO_RANGE;
  return {kind:'torpedo',count,warhead:w,guidance:WARHEADS[w].guidance||g,spread:!!spread&&count>=2,speed,range:weapon.torpRange&&!gd.range?weapon.torpRange:range,travelled:0,
    damageOverride:weapon.torpDamage||null,noTurrets:!!weapon.noTurrets,
    launchBonus:weapon.launchBonus||0,guidanceBonus:(gd.bonus||0)+(weapon.guidanceBonus||0),reach:spread&&count>=2?2:1,maxHits:spread&&count>=2?Math.floor(count/2):count};
}
/** Тест попадания: Дальний бой командовавшего запуском + наведение; веер −20; контрмеры цели −30. */
export function torpedoTarget(salvo,skill,{countermeasures=false}={}){
  const mods=[['наведение',salvo.guidanceBonus]];
  if(salvo.spread)mods.push(['веер',-20]);
  if(countermeasures)mods.push(['защитные контрмеры',-30]);
  return {target:skill+mods.reduce((n,[,v])=>n+v,0),mods};
}
export const torpedoHits=(salvo,dos)=>Math.min(1+dos,salvo.count,salvo.maxHits);
/**
 * Урон одной торпеды: кости бросаются по одной, кости ≤ «Глубины разрушения» перебрасываются один раз.
 * die() → Promise<number> (1к10). Возвращает {dice,total,damage,crit}.
 */
export async function torpedoDamage(warhead,armour,die,override=null){
  const w=WARHEADS[warhead]||WARHEADS.plasma,[n,,mod]=override||w.damage,dice=[];
  for(let i=0;i<n;i++){let v=await die();if(v<=w.depth)v=await die();dice.push(v);}
  const total=dice.reduce((s,v)=>s+v,0)+mod;
  return {dice,total,damage:w.ignoreArmour?total:Math.max(0,total-armour),crit:w.crit!=null&&dice.some(v=>v>=w.crit)};
}

// ---------- турели ----------
/** Дальний бой турелей против торпед и авиации: искусность + 5 за турель, −10 за каждую эскадрилью сопровождения. */
export function turretTarget(ship,{escorts=0,flak=false}={}){
  const turrets=liveStats(ship).turrets+(flak?1:0);if(turrets<1)return null;
  const mods=[['турели',5*turrets]];if(escorts)mods.push(['истребители сопровождения',-10*escorts]);
  return {target:ship.crewRating+mods.reduce((n,[,v])=>n+v,0),mods};
}
export const turretHits=dos=>1+Math.floor(dos/2);

// ---------- авиация (таблица 1-3) ----------
export const CRAFT={
  fury:{label:'Перехватчик «Фурия»',race:'Империум',roles:{fighter:10},speed:10,size:20,trait:'reliable'},
  starhawk:{label:'Бомбардировщик «Звёздный ястреб»',race:'Империум',roles:{bomber:0},speed:6,size:10,trait:'reliable'},
  shark:{label:'Штурмовой баркас «Акула»',race:'Империум',roles:{assault:5},speed:10,size:8},
  swiftdeath:{label:'Истребитель «Стремительная смерть»',race:'Хаос',roles:{fighter:10},speed:11,size:30,trait:'fragile'},
  doomfire:{label:'Бомбардировщик «Погибельное пламя»',race:'Хаос',roles:{bomber:0},speed:7,size:15,trait:'fragile'},
  dreadclaw:{label:'Штурмовой катер «Коготь ужаса»',race:'Хаос',roles:{assault:5},speed:11,size:15},
  darkstar:{label:'Истребитель «Тёмная звезда»',race:'Эльдары',roles:{fighter:15},speed:12,size:12,trait:'skilled'},
  eagle:{label:'Бомбардировщик «Орёл»',race:'Эльдары',roles:{bomber:6},speed:9,size:6,trait:'skilled',holo:true},
  flayer:{label:'«Кровавый свежеватель»',race:'Рак’голы',roles:{assault:8,fighter:4},speed:9,size:15},
  fightaBomba:{label:'Орочий истребомбер',race:'Орки',roles:{fighter:8,bomber:5},speed:8,size:25},
  orkAssault:{label:'Орочий штурмовой катер',race:'Орки',roles:{assault:8},speed:10,size:15},
};
export const ROLE_LABEL={fighter:'истребители',bomber:'бомбардировщики',assault:'абордажные баркасы'};
/** Сколько ходов эскадрилья может оставаться вдали от носителя (патруль — без ограничения). */
export const SORTIE_TURNS={fighter:4,bomber:6,assault:4,patrol:Infinity,escort:null};
export const effectiveness=(craftId,role,bonus=0)=>(CRAFT[craftId]?.roles?.[role]??0)+bonus;
/** Эффективная численность для бонусов: неполные эскадрильи (кроме «Искусных пилотов») идут по половине. */
const strengthOf=(n,half,craftId)=>CRAFT[craftId]?.trait==='skilled'?n:n-half+Math.floor(half/2);
/** Бонус собачьей схватки: +5 за каждого истребителя после первого, +5 за каждые две эскадрильи прочих после первой. */
export function dogfightBonus({fighters=0,others=0,halfFighters=0,halfOthers=0,craftId}){
  const f=strengthOf(fighters,halfFighters,craftId),o=strengthOf(others,halfOthers,craftId);
  return 5*Math.max(0,f-1)+5*Math.ceil(Math.max(0,o-1)/2);
}
/** Тест авиации: Командование + эффективность + бонусы. */
export function craftTarget(skill,eff,bonus,extra=[]){
  const mods=[['эффективность',eff]];if(bonus)mods.push(['численность',bonus]);for(const m of extra)if(m[1])mods.push(m);
  return {target:skill+mods.reduce((n,[,v])=>n+v,0),mods};
}
/** Сколько вражеских эскадрилий/торпед уничтожает успешный тест истребителей. */
export const fighterKills=(test)=>test.success?Math.max(1,test.degrees):0;
/** Исход собачьей схватки по ступеням: разница 4+ — победитель без потерь. */
export function dogfightOutcome(a,b){
  const ka=fighterKills(a),kb=fighterKills(b);
  const da=a.success?a.degrees:-1,db=b.success?b.degrees:-1;
  return {killsByA:ka,killsByB:kb,aSafe:da-db>=4,bSafe:db-da>=4};
}
/** Бомбовый удар: попаданий 1 + ступени, предел 3 + доп. эскадрильи; крит при 4+ ступенях. */
export function bomberStrike(test,squadrons){
  if(!test.success)return {hits:0,crit:false};
  return {hits:Math.min(1+test.degrees,3+Math.max(0,squadrons-1)),crit:test.degrees>=4};
}
export const bomberArmour=s=>Math.min(s.base.armour,s.base.prowArmour||s.base.armour);
/** Десант баркасов: приземлились 1 + ступени (не больше вылетевших). */
export const boatsLanded=(test,squadrons)=>test.success?Math.min(squadrons,1+test.degrees):0;
/** Потери эскадрильи после боя (детальный метод, стр. 14): 1к10 − десятки искусности экипажа носителя. */
export function squadronLoss(roll,crewRating,craftId){
  const c=CRAFT[craftId]||{size:10};let lost=Math.max(0,roll-Math.floor(crewRating/10));
  if(c.trait==='reliable')lost=Math.max(0,lost-1);
  if(c.trait==='fragile')lost=Math.min(c.size,lost+1);
  return {lost:Math.min(c.size,lost),destroyed:lost>=c.size,incomplete:lost>=Math.ceil(c.size/2)&&lost<c.size};
}

// ---------- нова-орудия ----------
/** Можно ли стрелять из нова-орудия в этот ход. */
export function novaAllowed(s,maneuverTest){
  const live=liveStats(s);
  if(live.crippled)return 'Полуразрушенный корабль не может стрелять из нова-орудия.';
  if(maneuverTest!=null&&maneuverTest<0)return 'Манёвр со штрафом: нова-орудие в этот ход не стреляет.';
  return null;
}
/** Смещение точки детонации при промахе: чётные ступени провала — от стрелка, нечётные — к нему, на число ступеней. */
export function novaScatter(from,point,failDegrees){
  if(!failDegrees)return {...point};
  const dx=point.x-from.x,dy=point.y-from.y,len=Math.max(Math.abs(dx),Math.abs(dy))||1;
  const sign=failDegrees%2===0?1:-1,k=failDegrees*sign/len;
  return {x:Math.round(point.x+dx*k),y:Math.round(point.y+dy*k)};
}
/** «Живая десятка» нова-орудия: сумма костей урона равна 10 (обе пятёрки на 2к5). */
export const novaFury=dice=>dice.reduce((s,v)=>s+v,0)>=10;

// ---------- мины ----------
export const MINEFIELD_RADIUS=4;
/** Тест мин: Проницательность 40 + 10 за каждые 20 пространства корабля; тихий ход −40. */
export function mineTarget(space,{silent=false}={}){return 40+10*Math.floor((space||0)/20)-(silent?40:0);}

export {passed,degrees};
