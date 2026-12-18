// Эффекты надетого снаряжения на фигурке персонажа: что даёт каждый предмет, на какой части тела, работает ли сейчас.
// Источники: снаряжение (вкладка «Снаряжение»), броня, импланты, оружие в руках. Чистые функции: данные готовит лист.
import {STAT_NAMES} from '../character/scripts/progression.mjs';
import {CATALOG} from '../character/scripts/skills-catalog.mjs';
import {IMPLANT_BY_ID} from '../cyber/catalog.mjs';
import {placeHeld} from './figure-model.mjs';

export const ZONE_NAMES={head:'Голова',body:'Туловище',rightArm:'Правая рука',leftArm:'Левая рука',rightLeg:'Правая нога',leftLeg:'Левая нога',global:'Общие бонусы'};
/** Значок, место на теле и подпись для каждого типа эффекта. */
const TYPES={
  vision:['fa-eye','head'],breathing:['fa-lungs','head'],communication:['fa-tower-broadcast','head'],light:['fa-lightbulb','head'],
  scan:['fa-satellite-dish','head'],alarm:['fa-bell','body'],hallucination:['fa-brain','head'],
  protection:['fa-shield-virus','body'],armor:['fa-shield-halved','body'],armorAdd:['fa-shield-halved','body'],concealment:['fa-user-secret','body'],
  explosive:['fa-bomb','body'],condition:['fa-triangle-exclamation','body'],
  oneHanded:['fa-hand','rightArm'],grapple:['fa-anchor','rightArm'],rangeShift:['fa-crosshairs','rightArm'],opposedPenalty:['fa-hand-back-fist','rightArm'],
  movement:['fa-person-running','legs'],movementMultiplier:['fa-person-running','legs'],safeFall:['fa-parachute-box','legs'],hover:['fa-feather','legs'],magneticGrip:['fa-magnet','legs'],noRun:['fa-person-walking','legs'],
  modifier:['fa-arrow-trend-up','global'],bonusAdd:['fa-dumbbell','global'],bonusMultiplier:['fa-dumbbell','global'],attribute:['fa-dumbbell','global'],sizeAdd:['fa-up-right-and-down-left-from-center','global'],
  talent:['fa-star','global'],rangeMultiplier:['fa-ruler-horizontal','rightArm'],ignoreRunningTarget:['fa-crosshairs','head'],fateBonus:['fa-dove','global'],armorNotPrimitive:['fa-shield-halved','body'],psyRatingAdd:['fa-brain','head'],psyRating:['fa-brain','head'],light:['fa-lightbulb','head'],basicSkill:['fa-graduation-cap','global'],reroll:['fa-dice','global'],ignoreInjuryPenalties:['fa-heart-pulse','body'],
};
const SKILL=Object.fromEntries(CATALOG.map(s=>[s.key,s.name]));
const sign=v=>`${Number(v)>0?'+':''}${Number(v)}`;
/** Подпись эффекта по-русски. */
export function describeEffect(e={}){
  const target=e.stat?STAT_NAMES[e.stat]||e.stat:e.skill==='*'?'все тесты':e.skill?SKILL[e.skill]||e.skill:'';
  switch(e.type){
    case 'modifier':return `${target||'тесты'} ${sign(e.value)}`;
    case 'attribute':case 'bonusAdd':return `${target||'характеристика'} ${sign(e.value)}${e.type==='bonusAdd'?' к бонусу':''}`;
    case 'bonusMultiplier':return `бонус ${target} ×${e.value}`;
    case 'sizeAdd':return `размер ${sign(e.value)}`;
    case 'vision':return e.mode==='night'?'ночное зрение':e.mode==='thermal'?'тепловое зрение':'улучшенное зрение';
    case 'breathing':return 'своё дыхание: газы и вакуум';
    case 'protection':return `защита${e.hazards?.length?': '+e.hazards.join(', '):''}`;
    case 'communication':return `связь${e.range?` до ${e.range} м`:''}`;
    case 'armor':case 'armorAdd':return `броня ${sign(e.value)}${e.zones?.length?' ('+e.zones.map(z=>ZONE_NAMES[z]?.toLowerCase()||z).join(', ')+')':''}`;
    case 'concealment':return 'маскировка';case 'light':return 'освещение';case 'scan':return 'сканирование';case 'alarm':return 'сигнализация';
    case 'safeFall':return 'безопасное падение';case 'hover':return 'парение';case 'magneticGrip':return 'магнитный захват';case 'grapple':return 'трос и захват';
    case 'movement':return `движение ${e.value!=null?sign(e.value):''}`.trim();case 'movementMultiplier':return `скорость ×${e.value}`;case 'noRun':return 'нельзя бежать';
    case 'oneHanded':return 'стрельба одной рукой';case 'rangeShift':return 'дальность лучше на шаг';case 'reroll':return 'переброс';
    case 'talent':return `талант «${e.name||e.id}»`;case 'basicSkill':return `базовое умение ${SKILL[e.skill]||e.skill||''}`.trim();
    case 'ignoreInjuryPenalties':return 'не чувствует штрафов ран';case 'explosive':return 'взрывчатка';case 'hallucination':return 'галлюцинации';
    case 'opposedPenalty':return `штраф противнику ${e.value!=null?sign(-Math.abs(e.value)):''}`.trim();
    case 'condition':return `состояние: ${e.status||''}`;
    case 'rangeMultiplier':return `дальность оружия ×${e.value}`;case 'ignoreRunningTarget':return 'нет штрафа по бегущей цели';
    case 'fateBonus':return `+${e.value} очко судьбы (только потратить)`;case 'armorNotPrimitive':return 'броня не примитивная';
    case 'psyRatingAdd':return `пси-рейтинг +${e.value} с нажимом`;case 'psyRating':return `пси-рейтинг ${sign(e.value)}`;
    default:return e.type||'особое свойство';
  }
}
const iconOf=type=>(TYPES[type]||['fa-gear','body'])[0];
/** Зона эффекта; для «ног» и «рук» — обе стороны, если место не уточнено. */
function zonesOf(e,place){
  if(e.zones?.length&&['armor','armorAdd'].includes(e.type))return e.zones;
  if(place)return place;
  const z=(TYPES[e.type]||['','body'])[1];
  return z==='legs'?['leftLeg','rightLeg']:[z];
}
/** Место импланта по слоту и выбранной стороне. */
function implantPlace(item){
  const d=IMPLANT_BY_ID[item.profileId]||{},slot=d.slot,loc=String(item.location||'');
  if(['leftArm','rightArm'].includes(loc))return [loc];
  if(['arm','palmLight'].includes(slot))return ['rightArm'];
  if(slot==='legs')return ['leftLeg','rightLeg'];
  if(/Eye$/.test(loc)||['eye','sense','cortex','miu','weaponMiu','cranial','face','etherReceiver'].includes(slot)||['voxImplant','calculus','augurArray','memorance','locator','heightened','interlock'].includes(item.profileId))return ['head'];
  return ['body'];
}
/**
 * Отметки для фигурки. sources:
 *  effects, trace — из featureEffects(actor); gear — equipment(actor); armor — [{name,zones,rating,equipped}];
 *  implants — implants(actor); weapons — [{name,kind,equipped}] оружие в руках; field — {name,...,ready}.
 * Возвращает {items:[{name,zone(s),icon,active,lines,reason,kind}], global:[{text,source}]}.
 */
export function equipmentMarks({effects=[],trace=[],gear=[],armor=[],implants=[],weapons=[]}={}){
  const items=new Map(),global=[];
  const key=(name,kind)=>`${kind}:${name}`;
  const get=(name,kind,zones,icon)=>{const k=key(name,kind);let it=items.get(k);if(!it)items.set(k,it={name,kind,zones:new Set(),icon,active:false,lines:[],off:[]});zones.forEach(z=>it.zones.add(z));return it;};
  const implantByName=new Map(implants.map(i=>[i.name,i]));
  const kindOf=e=>String(e.source||'').startsWith('cyber:')?'cyber':String(e.source||'').startsWith('armorItem:')||e.source==='legacyArmor'?'armor':/^(item|legacy):/.test(String(e.source||''))?'gear':null;
  // Действующие эффекты.
  for(const e of effects){
    const kind=kindOf(e);if(!kind)continue;
    const imp=kind==='cyber'?implantByName.get(e.sourceName):null;
    const zones=TYPES[e.type]?.[1]==='global'&&!imp?['global']:zonesOf(e,imp?implantPlace(imp):null);
    const text=describeEffect(e);
    if(zones[0]==='global'){global.push({text,source:e.sourceName||'',icon:iconOf(e.type)});continue;}
    const it=get(e.sourceName||'Предмет',kind,zones,iconOf(e.type));it.active=true;if(!it.lines.includes(text))it.lines.push(text);
  }
  // Недействующие свойства (выключено, нет заряда, не выполнено условие).
  const gearNames=new Set(gear.map(g=>g.name)),cyberNames=new Set(implants.map(i=>i.name));
  for(const t of trace){
    if(t.active)continue;const kind=cyberNames.has(t.source)?'cyber':gearNames.has(t.source)?'gear':null;if(!kind)continue;
    const imp=kind==='cyber'?implantByName.get(t.source):null;
    const zones=t.effect?.type&&TYPES[t.effect.type]?.[1]!=='global'?zonesOf(t.effect,imp?implantPlace(imp):null):imp?implantPlace(imp):['body'];
    const it=get(t.source,kind,zones,iconOf(t.effect?.type));
    const line=`${t.effect?describeEffect(t.effect):t.feature}: ${t.reason||'не действует'}`;if(!it.off.includes(line))it.off.push(line);
  }
  // Надетое снаряжение без автоматического эффекта — тоже на фигурке.
  for(const g of gear)if(g.equipped&&g.carried!==false&&!items.has(key(g.name,'gear')))get(g.name,'gear',['body'],'fa-box-open').lines.push(g.damaged?'повреждено':'без автоматического эффекта');
  for(const i of implants)if(!items.has(key(i.name,'cyber'))){const it=get(i.name,'cyber',implantPlace(i),'fa-microchip');const st=i.status;
    if(['damaged','disabled'].includes(st))it.off.push(st==='damaged'?'повреждён':'отключён');else if(st==='installed')it.lines.push('установлен');else it.off.push('ещё не установлен');}
  // Броня — пластины уже на фигурке; здесь — строка с ОБ по зонам.
  for(const a of armor.filter(a=>a.equipped)){const it=get(a.name,'armor',a.zones,'fa-shield-halved');it.active=true;it.lines.unshift(`ОБ ${a.rating}${a.zones.length<6?' · '+a.zones.map(z=>ZONE_NAMES[z].toLowerCase()).join(', '):' · всё тело'}`);}
  // Оружие в руках.
  // Встроенное оружие (hands=0) рук не занимает и значка в руке не получает; двуручное метит обе руки.
  const placed=placeHeld(weapons),seen=new Set();
  for(const side of ['rightArm','leftArm']){const w=placed.hands[side];if(!w||seen.has(w.name))continue;seen.add(w.name);
    const it=get(w.name,'weapon',w.twoHanded?['rightArm','leftArm']:[side],w.kind==='melee'?'fa-khanda':'fa-gun');it.active=true;it.lines.push(w.twoHanded?'в обеих руках':'в руке');}
  const list=[...items.values()].map(it=>({...it,zones:[...it.zones],active:it.active||(!it.off.length&&it.lines.length>0),icon:it.icon||'fa-gear'}));
  return {items:list,global};
}

/** Положение значков по сторонам фигурки (координаты viewBox 200×280) и точка, куда тянется линия. */
const ANCHOR={head:{side:'l',y:20,ax:88,ay:34},body:{side:'r',y:30,ax:116,ay:100},leftArm:{side:'l',y:100,ax:52,ay:130},rightArm:{side:'r',y:100,ax:148,ay:130},leftLeg:{side:'l',y:180,ax:84,ay:225},rightLeg:{side:'r',y:180,ax:116,ay:225}};
/** Раскладка значков: [{x,y,ax,ay,item}] — один значок на предмет в каждой его зоне, по 4 на зону, остальное — «+N». */
export function layoutMarks(items){
  const out=[],per={};
  for(const it of items){if(it.kind==='armor')continue;for(const z of it.zones){if(!ANCHOR[z])continue;(per[z]??=[]).push(it);}}
  for(const [z,list] of Object.entries(per)){const a=ANCHOR[z],x=a.side==='l'?13:187;
    list.slice(0,3).forEach((it,k)=>out.push({zone:z,x,y:a.y+k*19,ax:a.ax,ay:a.ay,item:it}));
    if(list.length>3)out.push({zone:z,x,y:a.y+3*19,ax:a.ax,ay:a.ay,more:list.length-3});}
  return out;
}
/** Линии от значков к частям тела — дорисовываются в SVG фигурки. */
export function markLines(layout){
  return layout.filter(m=>!m.more).map(m=>`<line x1="${m.x+(m.x<100?9:-9)}" y1="${m.y}" x2="${m.ax}" y2="${m.ay}" stroke="${m.item.active?'#d9c38c':'#6f6a5c'}" stroke-width="1" stroke-dasharray="${m.item.active?'':'3 3'}" opacity=".7"/>`).join('');
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KIND={gear:'Снаряжение',armor:'Броня',cyber:'Имплант',weapon:'Оружие'};
const tip=it=>[`${it.name} · ${KIND[it.kind]||''}`,...it.lines.map(l=>'✓ '+l),...it.off.map(l=>'✗ '+l)].join('\n');
/** Фигурка со значками поверх (HTML-значки в процентах от размеров рисунка) и список под ней. */
export function figureWithMarks(svg,marks,{overlay:withIcons=true}={}){
  const layout=withIcons===false?[]:layoutMarks(marks.items);
  const overlay=layout.map(m=>m.more?`<span class="kor-mark more" style="left:${m.x/2}%;top:${m.y/2.8}%">+${m.more}</span>`
    :`<span class="kor-mark ${m.item.active?'on':'off'}" style="left:${m.x/2}%;top:${m.y/2.8}%" title="${esc(tip(m.item))}" data-mark="${esc(m.item.kind+':'+m.item.name)}"><i class="fa-solid ${m.item.icon}"></i></span>`).join('');
  const withLines=svg.replace('</svg>',`<g class="kor-mark-lines">${markLines(layout)}</g></svg>`);
  const order=['head','body','rightArm','leftArm','rightLeg','leftLeg'];
  const worn=marks.items.filter(it=>it.kind!=='armor'),armor=marks.items.filter(it=>it.kind==='armor');
  const byZone=order.map(z=>({z,list:worn.filter(it=>it.zones.includes(z)&&(z!=='leftLeg'||!it.zones.includes('rightLeg')))})).filter(g=>g.list.length);
  const row=it=>`<li class="${it.active?'on':'off'}" title="${esc(tip(it))}"><i class="fa-solid ${it.icon}"></i><span><b>${esc(it.name)}</b><small>${esc([...it.lines,...it.off.map(l=>'не действует — '+l)].join(' · '))}</small></span></li>`;
  const legend=byZone.length||armor.length||marks.global.length?`<details class="kor-mark-legend" open><summary>Эффекты снаряжения</summary>
    ${byZone.map(g=>`<h5>${g.z==='rightLeg'&&g.list.every(it=>it.zones.includes('leftLeg'))?'Ноги':ZONE_NAMES[g.z]}</h5><ul>${g.list.map(row).join('')}</ul>`).join('')}
    ${armor.length?`<h5>Броня</h5><ul>${armor.map(row).join('')}</ul>`:''}
    ${marks.global.length?`<h5>${ZONE_NAMES.global}</h5><ul>${marks.global.map(x=>`<li class="on" title="${esc(x.source)}"><i class="fa-solid ${x.icon}"></i><span><b>${esc(x.text)}</b><small>${esc(x.source)}</small></span></li>`).join('')}</ul>`:''}
    <p class="kor-mark-hint">Светлые значки действуют, серые — надеты, но сейчас не работают (выключено, нет заряда, не выполнено условие). Наведите на значок — подробности.</p></details>`
    :'<p class="kor-mark-hint">Надетого снаряжения с эффектами нет.</p>';
  return {figure:`<div class="kor-mark-host">${withLines}${overlay}</div>`,legend};
}
