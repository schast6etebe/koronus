// Раздел «Армия» фракции: проекты наземных отрядов из шаблонов ростера, ростер, резерв.
// Чистые функции над данными фракции (data.barracks). Характеристики берутся из шаблона — вручную не вводятся.
// Отряд живёт в одном месте: в резерве фракции или в армии на стратегической карте (журнал фракции, флаг strategy).
import {relationOf,FACTION_BY_KEY,relationUnitOpen,chaosDiscount,discounted,astartesHireError,isAstartesUnit} from './relations.mjs';
import {ORK_BASE_GEAR,lowCasteError} from './ork-army.mjs';
import {templatesForFaction,templateToUnit,ALL_ROSTER_BY_ID,ROSTER_CLASSES,ORK_ROSTER_CLASSES,RT_ROSTER,RELATION_ROSTER,DYNASTY_ROSTER} from '../../battle/scripts/roster.mjs';
import {computePower,computeArmor,UNIT_TYPES,maxMorale,unitBaseArmor,INFANTRY_KINDS as INF_KINDS} from '../../battle/scripts/rules.mjs';
import {taintTier,CHAOS_GODS,clampFavor} from '../../battle/scripts/chaos.mjs';
import {chaosRoll,summonGrade,summonBudget} from '../../battle/scripts/chaos-roulette.mjs';
import {traitsFor,applyDynastyTraits,isSpecialist} from './dynasty-traits.mjs';
import {templatePrice,isRegularTpl} from '../../battle/scripts/unit-value.mjs';
import {validateSecondary,randomSecondary,defaultSecondary,modelsOf,modelWeapon} from '../../battle/scripts/vehicle-weapons.mjs';
import {unitName,takenNames} from './unit-names.mjs';
import {gearPrice,gearErrors,gearProfile} from '../../battle/scripts/army-gear.mjs';

const uid=()=>globalThis.crypto?.randomUUID?.()||`g${Date.now().toString(36)}${Math.random().toString(36).slice(2,8)}`;
/** Цена шаблона до снаряжения (своё правило 0.104.0): обычная пехота 20, специальная 25, замеренные — по лаборатории боя. */
export const DEFAULT_PRICE=Object.freeze({regular:20,special:25});
/** Очки хода на стратегической карте по типу (для карточки; правило — strategy/terrain.mjs). */
const MAP_MP={lightInfantry:3,infantry:3,heavyInfantry:2,other:3,lightVehicle:4,mediumTank:3,heavyTank:2,artillery:2,air:5};

export function barracksOf(data){
  const b=data.barracks||={};
  b.designs??=[];b.roster??=[];b.reserve??=[];b.availability??={};b.prices??={};
  return b;
}
/** Ростер шаблонов фракции: Вольные торговцы — общий имперский, орки и Хаос — свои. */
const RT_SLOTS=['rt1','rt2','rt3'];
/** Ростер фракции; у Вольных торговцев — слот династии (rt1 Рогал, rt2 Фон Манибег, rt3 Дон Карреон) для уникальных отрядов. */
export function rosterKind(data){const t=data?.factionType||'rogue-trader';return t==='orks'?'orks':t==='chaos'?'chaos':t==='astartes'?'astartes':t==='mechanicus'?'mechanicus':RT_SLOTS.includes(data?.dynastySlot)?data.dynastySlot:'rt1';}
/** Слот династии Вольных торговцев по порядку журналов (как в тактическом бою). */
export function dynastySlotFor(journal){const g=globalThis.game;if(!journal||!g?.journal)return null;
  // 0.120.0: фракция с сохранённым выбором особенностей слота не имеет — всё задаёт ведущий.
  if(Array.isArray((journal.getFlag?.('koronus','data')||{}).traitPicks))return null;
  const traders=(g.journal.contents||[]).filter(j=>j.getFlag?.('koronus','kind')==='dynasty'&&((j.getFlag('koronus','data')||{}).factionType||'rogue-trader')==='rogue-trader');
  const k=traders.findIndex(j=>j.id===journal.id);return k>=0&&k<3?RT_SLOTS[k]:null;}
/** Все шаблоны, которые вообще может иметь фракция (проверка проектов; уникальные — по слоту, если он известен). */
/** 0.120.0: особенности фракции по журналу (выбор ведущего или старый слот). */
export const factionTraits=journal=>{const d=journal?.getFlag?.('koronus','data')||{};return traitsFor(d,dynastySlotFor(journal)||d.dynastySlot);};
/** Уникальные отряды династий, которые ведущий отметил фракции. */
export const UNIQUE_UNITS=DYNASTY_ROSTER;
/** Шаблоны ростера: у вольных торговцев с сохранённым выбором — общий ростер, отряды отношений и отмеченные уникальные. */
export function rosterTemplates(data){
  if(rosterKind(data).startsWith('rt')&&Array.isArray(data?.uniqueUnits)){const u=new Set(data.uniqueUnits);return [...RT_ROSTER,...DYNASTY_ROSTER.filter(t=>u.has(t.id)),...RELATION_ROSTER];}
  return templatesForFaction(rosterKind(data));
}
const factionTemplates=data=>{const k=rosterKind(data);if(Array.isArray(data?.uniqueUnits)||!k.startsWith('rt')||RT_SLOTS.includes(data?.dynastySlot))return rosterTemplates(data);
  return [...new Set(RT_SLOTS.flatMap(s=>templatesForFaction(s)))];};
export const templateById=id=>ALL_ROSTER_BY_ID[id]||null;
export const isAir=t=>t?.category==='air';
export const kindLabel=t=>isAir(t)?'Авиация':UNIT_TYPES[t?.kind]||'Другой';
/** Доступен ли шаблон игрокам: ведущий не выключил его, а для Хаоса открыт тир скверны. */
export function templateAvailable(data,t){
  if(!t)return false;
  if(barracksOf(data).availability[t.id]===false)return false;
  if(t.relation&&!relationUnitOpen(data,t.id))return false;
  if(t.tier&&rosterKind(data)==='chaos'&&t.tier>taintTier(data?.chaosMechanics?.taintLevel))return false;
  if(excommunicatedHire(data,t))return false;
  if(rosterKind(data).startsWith('rt')&&traitsFor(data)?.banned?.includes(t.id))return false;
  return true;
}
/** Отлучение (Экклезиархия −3): имперские отряды не нанимаются — ростер Вольных торговцев и имперские отряды отношений. */
export function excommunicatedHire(data,t){
  if(relationOf(data,'ecclesiarchy').level>-3||!t)return false;
  if(t.relation)return FACTION_BY_KEY[t.relation.faction]?.group==='imperium';
  return rosterKind(data).startsWith('rt');
}
/** Шаблоны для создания проекта. Отряды чужих фракций — только при нужном уровне отношений, и у ведущего тоже. */
export function templateChoices(data,{isGM=false}={}){
  return rosterTemplates(data).filter(t=>(!t.relation||relationUnitOpen(data,t.id))&&(isGM||templateAvailable(data,t)));
}
const lines=v=>(Array.isArray(v)?v:String(v??'').split(/\r?\n/)).map(x=>String(x).trim().slice(0,200)).filter(Boolean).slice(0,40);
export const DESIGN_LISTS={improvements:'Улучшения',features:'Особенности',gear:'Снаряжение'};
export const basePriceOf=(data,t)=>{const p=barracksOf(data).prices[t?.id];return p!=null&&p!==''?Number(p):templatePrice(t);};
/** Династии вольных торговцев мира (для скидок Хаосу от их отношений). */
export function worldDynasties(){try{return (globalThis.game?.journal?.contents||[]).filter(j=>j.getFlag?.('koronus','kind')==='dynasty').map(j=>({name:j.name,...(j.getFlag('koronus','data')||{})})).filter(d=>!d.factionType||d.factionType==='rogue-trader');}catch{return [];}}
/**
 * Дары скверны (своё правило, 0.106.0): Хаос платит полную стоимость гарантированного комплекта
 * текущей ступени скверны (при половине цены Хаос в симуляции выигрывал 42% партий). До 2000 скверны — 0.
 * CH_GIFT — доля для прогонов симуляции.
 */
export const CHAOS_GIFT_SHARE=Number(globalThis.process?.env?.CH_GIFT)||1;
const GIFT=new Map();
export function chaosPremium(t,taint){if(!t)return 0;const g=summonGrade(taint);if(!g)return 0;const key=t.id+':'+g;if(GIFT.has(key))return GIFT.get(key);
  const v=Math.round(CHAOS_GIFT_SHARE*summonBudget(templateToUnit(t,'chaos'),g));GIFT.set(key,v);return v;}
/** Хаос: +5 за тир к цене шаблона (своё правило) — высокие тиры сильнее сами по себе. */
export const CHAOS_TIER_PRICE=5;
/** Разбор цены шаблона: {template, tier, roulette, discountPct, total}. */
export function priceParts(data,t,dynasties){const own=barracksOf(data).prices[t?.id],gmSet=own!=null&&own!=='';
  const out={template:basePriceOf(data,t),tier:0,roulette:0,discountPct:0,gmSet};
  if(rosterKind(data)==='chaos'&&t){if(!gmSet){out.tier=CHAOS_TIER_PRICE*(Number(t.tier)||1);out.roulette=chaosPremium(t,data?.chaosMechanics?.taintLevel);}out.discountPct=chaosDiscount(t.id,dynasties??worldDynasties()).pct||0;}
  const sum=out.template+out.tier+out.roulette;out.total=out.discountPct?discounted(sum,out.discountPct):sum;return out;}
export const priceOf=(data,t,dynasties)=>priceParts(data,t,dynasties).total;
/** Валюта покупки отряда: снабжение, зубы, жертвы или металл Хаоса. */
export const currencyOf=(data,t)=>rosterKind(data)==='chaos'?chaosCurrency(t):rosterKind(data)==='orks'?'teeth':'supplyPoints';
export const CURRENCY_SHORT=Object.freeze({supplyPoints:'снаб.',teeth:'зуб.',sacrifices:'жертв',chaosMetal:'мет. Хаоса'});
/** Строка-подсказка: из чего сложилась цена проекта. */
export function priceHint(data,design,dynasties){const t=templateById(design?.templateId);if(!t)return '';const p=priceParts(data,t,dynasties),g=gearPrice([...(design?.gear||[]),...(design?.improvements||[])]),c=CURRENCY_SHORT[currencyOf(data,t)];
  if(p.gmSet)return `Цена шаблона задана ведущим: ${p.template}${g?` + снаряжение ${g}`:''} ${c}`;
  return [`шаблон ${p.template}`,p.tier&&`тир ${p.tier}`,p.roulette&&`дары скверны ${p.roulette}`,g&&`снаряжение ${g}`].filter(Boolean).join(' + ')+(p.discountPct?`, скидка ${p.discountPct}%`:'')+` = ${designPriceOf(data,design,dynasties)} ${c}`;}
/** Цена отряда по проекту: шаблон + снаряжение + улучшения (цены каталога снаряжения армии). */
export const designPriceOf=(data,design,dynasties)=>{const t=templateById(design?.templateId);return Math.round((priceOf(data,t,dynasties)+gearPrice([...(design?.gear||[]),...(design?.improvements||[])]))*100)/100;};
/** Цена уже набранного отряда (для лечения гарнизона и т.п.). */
export const unitPriceOf=(data,u)=>designPriceOf(data,{templateId:u?.templateId,gear:u?.gear,improvements:u?.improvements});
/** Бесплатные отряды в резерв (подкрепления по отношениям). */
export function grantUnits(data,templateId,n,{reason=''}={}){
  const b=barracksOf(data);let d=b.designs.find(x=>x.templateId===templateId);
  if(!d)d=createDesign(data,{templateId,isGM:true,author:'Отношения'});
  if(!b.roster.some(r=>r.designId===d.id))b.roster.push({id:uid(),designId:d.id,free:true,log:[]});
  const taken=takenNames(data);const units=Array.from({length:n},()=>unitFromDesign(data,d,{taken}));b.reserve.push(...units);return {design:d,units};
}
/** Характеристики проекта — всё из шаблона. */
export function designStats(data,design){
  const t=templateById(design.templateId);if(!t)return null;
  const u=templateToUnit(t,t.dynasty||rosterKind(data));
  {const mw=modelWeapon(t.id,design.model);if(mw)u.weapon=mw;} // модель Русса (Аннигилятор и т. п.)
  return {template:t,unit:u,chips:[
    ['Тип',kindLabel(t)],['Численность',u.personnel],['Хиты',u.maxHp],['Мощь',computePower(u.basePower,u.equipment,u.technology)],
    ['Броня',(()=>{const a=gearProfile({...u,gear:design?.gear||[]}).armorValue;return INF_KINDS.includes(u.kind)&&a!=null?a:unitBaseArmor(u);})()],['Качество',u.quality],['Ход в бою',u.movement],['Ход на карте',MAP_MP[isAir(t)?'air':t.kind]??3],
    ['Оружие',u.weapon.name],['Дальность',u.weapon.range],['Пробивание',u.weapon.penetration],['Урон +',u.weapon.bonus]].map(([label,value])=>({label,value})),
    price:designPriceOf(data,design)};
}
const designOf=(b,id)=>{const d=b.designs.find(x=>x.id===id);if(!d)throw new Error('Проект отряда не найден.');return d;};
const inRoster=(b,id)=>b.roster.some(r=>r.designId===id);

// ---------- проекты ----------
export function createDesign(data,{templateId,name,author='',isGM=false}={}){
  const b=barracksOf(data),t=templateById(templateId);
  if(!t||!factionTemplates(data).includes(t))throw new Error('Такого шаблона нет в ростере фракции.');
  if(!isGM&&!templateAvailable(data,t))throw new Error('Этот шаблон закрыт ведущим или ещё недоступен.');
  const d={id:uid(),templateId:t.id,name:String(name||t.name).trim().slice(0,120),img:t.img||'',notes:'',author,createdAt:Date.now()};
  b.designs.push(d);return d;
}
export function updateDesign(data,id,{name,notes,img,templateId,improvements,features,gear,blessing,secondary,model,elite},{isGM=false}={}){
  const b=barracksOf(data),d=designOf(b,id),locked=inRoster(b,id)&&!isGM;
  if(templateId!==undefined&&templateId!==d.templateId){
    if(inRoster(b,id))throw new Error('Шаблон проекта в ростере не меняется: создайте новый проект.');
    const t=templateById(templateId);if(!t||!factionTemplates(data).includes(t)||(!isGM&&!templateAvailable(data,t)))throw new Error('Шаблон недоступен.');
    const wasDefault=d.name===templateById(d.templateId)?.name;d.templateId=t.id;d.img=t.img||d.img;if(wasDefault)d.name=t.name;
  }
  if(name!==undefined){if(locked)throw new Error('Название проекта в ростере меняет ведущий.');d.name=String(name).trim().slice(0,120)||d.name;}
  if(img!==undefined){if(locked)throw new Error('Изображение проекта в ростере меняет ведущий.');d.img=String(img).slice(0,500);}
  if(notes!==undefined)d.notes=String(notes).slice(0,3000);
  // Элитный отряд (метку ставит ведущий): машина без лимита снаряжения, доступно реликтовое качество оружия.
  let eliteChanged=false;
  if(elite!==undefined){const e=elite===true||elite==='1'||elite==='true';if(e!==Boolean(d.elite)){if(!isGM)throw new Error('Элитным отряд делает ведущий.');d.elite=e;eliteChanged=true;}}
  // Модель машины (Леман Русс: Аннигилятор, Палач…) — только с разрешения ведущего.
  if(model!==undefined){const m=String(model||'');if(m!==String(d.model||'')){if(!isGM)throw new Error('Модель машины меняет ведущий.');
    if(m&&!modelsOf(d.templateId).some(x=>x.id===m))throw new Error('Такой модели нет у этой машины.');d.model=m||null;}}
  // Второстепенное оружие техники: выбор в проекте (у Хаоса — случайно при призыве).
  if(secondary!==undefined&&rosterKind(data)!=='chaos'){if(locked&&rosterKind(data)!=='orks')throw new Error('Проект в ростере меняет ведущий.');
    const v=validateSecondary(d.templateId,Array.isArray(secondary)?secondary:[secondary]);if(v.error)throw new Error(v.error);d.secondary=v.list;}
  // Хаос: проект — стандартный отряд; выбирается только благословение, комплект выдаётся по скверне при призыве.
  if(rosterKind(data)==='chaos'){
    if(blessing!==undefined){const god=String(blessing||'');if(god&&!CHAOS_GODS.some(g=>g.id===god))throw new Error('Неизвестный бог.');d.blessing=god||null;}
    if([improvements,gear].some(v=>v!==undefined&&lines(v).length))throw new Error('У Хаоса снаряжение и дары выдаются по скверне при призыве — в проект их не вписывают.');
    if(features!==undefined)d.features=lines(features);
    return;
  }
  // Орки снаряжают и переснаряжают проекты без ограничений (деньги при замене не возвращаются — платят при наборе).
  const orks=rosterKind(data)==='orks';
  for(const [k,v] of Object.entries({improvements,features,gear}))if(v!==undefined){if(locked&&!(orks&&k!=='features'))throw new Error('Проект в ростере меняет ведущий.');d[k]=lines(v);}
  if(gear!==undefined||improvements!==undefined||eliteChanged){const t=templateById(d.templateId),errs=gearErrors([...(d.gear||[]),...(d.improvements||[])],{kind:t?.kind,faction:orks?'orks':'',templateId:d.templateId,elite:Boolean(d.elite)});if(errs.length){if(eliteChanged)d.elite=!d.elite;throw new Error(errs.join(' '));}}
}
export function copyDesign(data,id,author=''){
  const b=barracksOf(data),d=designOf(b,id);
  const c={...structuredClone(d),id:uid(),name:`${d.name} (копия)`.slice(0,120),author,createdAt:Date.now()};
  b.designs.push(c);return c;
}
export function deleteDesign(data,id,{isGM=false}={}){
  const b=barracksOf(data);designOf(b,id);
  if(inRoster(b,id)&&!isGM)throw new Error('Проект в ростере удаляет ведущий.');
  if(b.reserve.some(u=>u.designId===id))throw new Error('В резерве есть отряды этого проекта: сначала спишите их.');
  b.roster=b.roster.filter(r=>r.designId!==id);b.designs=b.designs.filter(x=>x.id!==id);
}

// ---------- ростер и резерв ----------
export function addToRoster(data,designId){
  const b=barracksOf(data);designOf(b,designId);
  if(inRoster(b,designId))throw new Error('Проект уже в ростере.');
  const e={id:uid(),designId,free:true,log:[]};b.roster.push(e);return e;
}
const logEntry=(e,delta,reason,by,cost=0)=>{e.log=[{at:new Date().toISOString(),delta,reason:String(reason||'').slice(0,200),by,cost},...(e.log||[])].slice(0,50);};
/** Чем Хаос платит за призыв: техника — металлом Хаоса, остальное — жертвами (кровью). */
export const chaosCurrency=t=>['lightVehicle','mediumTank','heavyTank','artillery','superHeavy','titan','air'].includes(t?.kind)||t?.category==='air'?'chaosMetal':'sacrifices';
const CURRENCY_LABEL={supplyPoints:'очков снабжения',teeth:'зубов',sacrifices:'жертв (крови)',chaosMetal:'металла Хаоса'};
/** Готовый отряд по проекту: характеристики шаблона, имя и изображение проекта. */
export function unitFromDesign(data,design,{taken=null,rand=Math.random}={}){
  const t=templateById(design.templateId);if(!t)throw new Error('Шаблон проекта не найден.');
  const names=taken||takenNames(data);const name=unitName(data,names);names.add(name);
  const u={...templateToUnit(t,t.dynasty||rosterKind(data)),id:uid(),designId:design.id,name,designName:design.name,img:design.img||t.img||'',air:isAir(t),status:'active',
    improvements:[...(design.improvements||[])],features:[...(design.features||[])],gear:[...(design.gear||[])],
    ...(rosterKind(data)==='orks'&&ORK_BASE_GEAR[t.id]?{baseGear:[...ORK_BASE_GEAR[t.id]]}:{})};
  if(u.secondary)u.secondary=validateSecondary(t.id,design.secondary||defaultSecondary(t.id)).list;
  {const mw=modelWeapon(t.id,design.model);if(mw){u.weapon=mw;u.model=design.model;}}
  if(design.elite)u.elite=true;
  // Хаос: гарантированный комплект по скверне и благословение проекта (уровень — по милости бога у фракции).
  if(rosterKind(data)==='chaos'){
    if(u.secondary)u.secondary=randomSecondary(t.id,rand);
    const roll=chaosRoll(u,{taint:data?.chaosMechanics?.taintLevel,rand});
    // Всё по скверне: вписанное в старые проекты снаряжение не выдаётся.
    u.gear=[...roll.lines];u.improvements=[];if(roll.weapon)u.weapon=roll.weapon;u.chaosRoll={grade:roll.grade,budget:roll.budget,full:roll.full,spent:roll.spent,lines:[...roll.lines],...(roll.terminator?{terminator:true}:{})};
    const god=design.blessing,level=god?Math.min(3,clampFavor(data?.chaosMechanics?.godFavors?.[god])):0;
    if(level){u.chaosBlessing={god,level};u.chaosWardHp=god==='nurgle'?level*5:0;}
  }
  // Особенности династии (Рогал: броня, пробитие, мастерство, ход техники).
  {const tr=rosterKind(data).startsWith('rt')?traitsFor(data):null;if(tr)applyDynastyTraits(u,tr);}
  // Доктрины и дары с HP: сразу в запас.
  const hp=gearProfile(u).hp;if(hp){u.maxHp=Math.max(1,(Number(u.maxHp)||1)+hp);u.hp=Math.max(0,(Number(u.hp)||0)+hp);}
  return u;
}
/**
 * Пополнение: n новых отрядов в резерв. Бесплатно, пока ведущий не снимет галочку;
 * иначе игрок платит снабжением (цена × n). Ведущий добавляет без оплаты.
 */
/** Все отряды фракции в армиях стратегических карт (флаг журнала 'strategy': {sceneId:{armies}}). */
export const deployedUnits=journal=>Object.values(journal?.getFlag?.('koronus','strategy')||{}).flatMap(f=>(f?.armies||[]).flatMap(a=>a.units||[]));
/** Космодесант: убрать все отряды ордена из резерва; вернуть, сколько убрано. */
export function dropAstartesReserve(data){const b=barracksOf(data),n=b.reserve.filter(isAstartesUnit).length;b.reserve=b.reserve.filter(u=>!isAstartesUnit(u));return n;}
export function addUnits(data,entryId,n,{isGM=false,by='',reason='',deployed=[]}={}){
  const b=barracksOf(data),e=b.roster.find(r=>r.id===entryId);if(!e)throw new Error('Запись ростера не найдена.');
  n=Math.trunc(Number(n)||0);if(n<1||n>200)throw new Error('Пополнение — от 1 до 200 отрядов.');
  const d=designOf(b,e.designId),t=templateById(d.templateId);
  if(!isGM&&t?.relation&&!relationUnitOpen(data,t.id))throw new Error('Найм закрыт: отношения с фракцией ниже нужного уровня.');
  if(!isGM&&excommunicatedHire(data,t))throw new Error('Отлучение Экклезиархии: имперские отряды не нанимаются.');
  {const err=astartesHireError([...b.reserve,...(deployed||[])],d.templateId,n);if(err)throw new Error(err);}
  // Орки отряды не покупают: только бесплатная низшая каста до 4 отрядов вида (ведущий — без ограничений).
  if(rosterKind(data)==='orks'&&!isGM){const err=lowCasteError([...b.reserve,...(deployed||[])],d.templateId,n);if(err)throw new Error(err);e.free=true;}
  // Фон Манибег: не больше 5 специалистов (элита не считается).
  {const cap=rosterKind(data).startsWith('rt')?traitsFor(data)?.specialCap:0;
    if(cap&&!isGM&&t&&!d.elite){const reg=u=>isRegularTpl(templateById(u.templateId)||{}),probe={kind:t.kind,templateId:t.id};
      if(isSpecialist(probe,reg)){const have=[...b.reserve,...(deployed||[])].filter(u=>u&&u.status!=='destroyed'&&isSpecialist(u,reg)).length;
        if(have+n>cap)throw new Error(`Особенность фракции: не больше ${cap} отрядов специалистов (сейчас ${have}); элитные отряды в лимит не входят.`);}}}
  let cost=0;
  if(!e.free&&!isGM){
    cost=designPriceOf(data,d)*n;
    // Хаос призывает за кровь (пехота, демоны, звери) и металл (техника) — своё правило.
    const res=currencyOf(data,t),have=Number(data.resources?.[res])||0;
    if(cost>have)throw new Error(`Нужно ${cost} ${CURRENCY_LABEL[res]}, у фракции ${have}.`);
    data.resources={...(data.resources||{}),[res]:Math.round((have-cost)*100)/100};
  }
  const taken=takenNames(data,deployed);
  const units=Array.from({length:n},()=>unitFromDesign(data,d,{taken}));
  b.reserve.push(...units);
  const chaosNote=rosterKind(data)==='chaos'?` · дары скверны: ${units.map(u=>u.chaosRoll?.grade?`ступень ${u.chaosRoll.grade}${u.chaosRoll.lines?.length?` (${u.chaosRoll.lines.join(', ')})`:''}${u.chaosRoll.terminator?' + ТЕРМИНАТОРСКАЯ БРОНЯ':''}`:'стандарт').join('; ')}`:'';
  logEntry(e,n,(reason||(e.free||isGM?'Пополнение':rosterKind(data)==='chaos'?'Призыв':'Набор за снабжение'))+chaosNote,by,cost);
  return {units,cost};
}
/** Списание отрядов из резерва (потери вне боя, роспуск). */
export function removeReserve(data,entryId,n,{by='',reason=''}={}){
  const b=barracksOf(data),e=b.roster.find(r=>r.id===entryId);if(!e)throw new Error('Запись ростера не найдена.');
  n=Math.trunc(Number(n)||0);const have=b.reserve.filter(u=>u.designId===e.designId);
  if(n<1||n>have.length)throw new Error(`В резерве ${have.length} отрядов этого проекта.`);
  const drop=new Set(have.slice(0,n).map(u=>u.id));b.reserve=b.reserve.filter(u=>!drop.has(u.id));
  logEntry(e,-n,reason||'Списание',by);
}
/** Забрать из резерва n отрядов проекта (для высадки в армию). */
export function takeFromReserve(data,designId,n){
  const b=barracksOf(data),have=b.reserve.filter(u=>u.designId===designId&&!u.resting);
  const resting=b.reserve.filter(u=>u.designId===designId&&u.resting).length;
  n=Math.trunc(Number(n)||0);if(n<1||n>have.length)throw new Error(`Готовы к высадке ${have.length} отрядов этого проекта${resting?` (ещё ${resting} отдыхают до следующего глобального хода)`:''}.`);
  const take=have.slice(0,n),ids=new Set(take.map(u=>u.id));b.reserve=b.reserve.filter(u=>!ids.has(u.id));
  return take;
}
/** Отряды уходят в резерв. rest — пришли из армии: отдыхают и не высаживаются до следующего глобального хода. */
export function returnToReserve(data,units,{rest=false}={}){barracksOf(data).reserve.push(...units.map(u=>({...u,status:u.status==='destroyed'?'destroyed':'active',...(rest?{resting:true}:{})})).filter(u=>u.status!=='destroyed'&&(Number(u.hp)||0)>0));}
export const RESERVE_HEAL=0.05;
/** Глобальный ход резерва армии: +5% ХП и −5% штрафа морали от максимума каждому отряду, отдых заканчивается. */
export function reserveTurn(data){
  const b=barracksOf(data);let healed=0,rested=0;
  for(const u of b.reserve){
    if(u.resting){delete u.resting;rested++;}
    const max=Number(u.maxHp)||0,hp=Number(u.hp)||0;let changed=false;
    if(max&&hp<max){u.hp=Math.min(max,hp+Math.max(1,Math.ceil(max*RESERVE_HEAL)));changed=true;}
    const pen=Number(u.moralePenalty)||0;if(pen>0){const mm=maxMorale(u.quality,u.maxHp,u.moraleBonus);u.moralePenalty=Math.max(0,Math.round((pen-Math.max(0.5,mm*RESERVE_HEAL))*10)/10);changed=true;}
    if(changed)healed++;
  }
  const lines=[];if(healed)lines.push(`Резерв армии: восстанавливаются ${healed} отр. (+5%).`);if(rested)lines.push(`Резерв армии: ${rested} отр. отдохнули и готовы к высадке.`);
  return lines;
}
export function setFree(data,entryId,free,{isGM=false}={}){
  if(!isGM)throw new Error('Бесплатность пополнения меняет только ведущий.');
  const e=barracksOf(data).roster.find(r=>r.id===entryId);if(!e)throw new Error('Запись ростера не найдена.');e.free=!!free;
}
export function setAvailability(data,templateId,on,{isGM=false}={}){
  if(!isGM)throw new Error('Доступность шаблонов определяет ведущий.');
  if(!templateById(templateId))throw new Error('Шаблон не найден.');barracksOf(data).availability[templateId]=!!on;
}
export function setPrices(data,prices,{isGM=false}={}){
  if(!isGM)throw new Error('Цены отрядов задаёт только ведущий.');
  const b=barracksOf(data),clean={};
  for(const [id,v] of Object.entries(prices||{})){if(v===''||v==null)continue;const n=Number(v);if(!Number.isFinite(n)||n<0)throw new Error('Цена — неотрицательное число.');if(templateById(id))clean[id]=n;}
  b.prices=clean;
}
/** Отряды проекта в армиях на всех картах: strategy — флаг журнала фракции {sceneId:{armies}}. */
export function deployedCounts(strategy){
  const out={};
  for(const s of Object.values(strategy||{}))for(const a of s?.armies||[])for(const u of a.units||[])if(u.designId&&(Number(u.hp)||0)>0&&u.status!=='destroyed')out[u.designId]=(out[u.designId]||0)+1;
  return out;
}
/** Поля, которые игрок менять не может (проверка при сохранении журнала). */
export function restrictedGroundChanges(previous,proposed){
  if(!proposed?.barracks)return [];
  const a=barracksOf(structuredClone(previous||{})),b=barracksOf(structuredClone(proposed)),out=[];
  if(JSON.stringify(a.availability)!==JSON.stringify(b.availability))out.push('barracks.availability');
  if(JSON.stringify(a.prices)!==JSON.stringify(b.prices))out.push('barracks.prices');
  for(const r of b.roster){const old=a.roster.find(x=>x.id===r.id);if((!old&&r.free!==true)||(old&&old.free!==r.free))out.push('barracks.free');}
  // Платное пополнение должно сопровождаться списанием снабжения.
  let owed=0;
  for(const r of b.roster){if(r.free)continue;const d=b.designs.find(x=>x.id===r.designId),t=templateById(d?.templateId);
    const before=a.reserve.filter(u=>u.designId===r.designId).length,after=b.reserve.filter(u=>u.designId===r.designId).length;
    const added=b.reserve.filter(u=>u.designId===r.designId&&!a.reserve.some(x=>x.id===u.id)).length;
    if(added&&after>before)owed+=designPriceOf(proposed,d)*added;}
  const paid=(Number(previous?.resources?.supplyPoints)||0)-(Number(proposed?.resources?.supplyPoints)||0);
  if(owed>0&&paid+1e-9<owed)out.push('barracks.reserve');
  // Нельзя «подлечить» отряд в резерве.
  for(const u of b.reserve){const old=a.reserve.find(x=>x.id===u.id);if(old&&Number(u.hp)>Number(old.hp))out.push('barracks.reserve');}
  return [...new Set(out)];
}
export {ROSTER_CLASSES,ORK_ROSTER_CLASSES};
