// Данные раздела «Армия» для шаблона листа фракции.
import {UNIQUE_ABILITIES} from '../../battle/scripts/unique-abilities.mjs';
import {tierOf,TIER_NAMES} from '../../battle/scripts/unit-tiers.mjs';
import {isWalker,walkerArmorMod} from '../../battle/scripts/rules.mjs';
import {capacityOf} from '../../battle/scripts/transport.mjs';
import {barracksOf,designStats,templateChoices,templateAvailable,priceOf,kindLabel,rosterKind,ROSTER_CLASSES,ORK_ROSTER_CLASSES,priceHint,currencyOf,CURRENCY_SHORT} from './ground.mjs';
import {templatesForFaction} from '../../battle/scripts/roster.mjs';
import {factionGroup,ARMY_GEAR,gearProfile,gearPrice,gearLabel} from '../../battle/scripts/army-gear.mjs';
import {CHAOS_GODS} from '../../battle/scripts/chaos.mjs';
import {secondarySlots,validateSecondary,secondaryWeapon,modelsOf} from '../../battle/scripts/vehicle-weapons.mjs';
const SLOT_NAMES=['Корпус','Спонсоны'];
const GROUP_LABEL={doctrine:'Доктрины (поле «Улучшения», одна на отряд)',crew:'Выучка экипажей (поле «Улучшения», одна на машину)',vehicleGear:'Снаряжение техники',armor:'Броня',shield:'Щиты',field:'Силовые поля',quality:'Качество оружия',weaponMod:'Модификации оружия (до 2)',personal:'Персонализация (ветеранам, одна)',ammo:'Особые боеприпасы (один вид)',shell:'Снаряды артиллерии',grenade:'Гранаты (без рюкзака — один вид)',mine:'Мины и заряды',drug:'Препараты',stealth:'Невидимость',gas:'Защита от газа',detect:'Обнаружение и разведка',medical:'Медицина и ремонт',command:'Связь и командование',mobility:'Мобильность',bionic:'Бионика',mount:'Ездовые животные',beast:'Звери',relic:'Святыни и реликвии',archeotech:'Археотех',other:'Прочее'},KIND_LABEL={gear:'снаряжение',upgrade:'улучшение',implant:'имплант'};
/** Каталог снаряжения армии для подсказки в редакторе проекта. */
const gearNote=g=>[g.templates?`только ${g.templateNote||'особые машины'}`:'',g.eliteOnly?'только элита':''].filter(Boolean).join(', ');
const gearCatalog=(faction='')=>Object.entries(GROUP_LABEL).filter(([id])=>!(['doctrine','crew'].includes(id)&&['orks','chaos'].includes(faction))).map(([id,label])=>({label,items:ARMY_GEAR.filter(g=>g.group===id&&(!g.factions||g.factions.includes(factionGroup(faction)))).map(g=>({name:gearLabel(g,faction)+(gearNote(g)?` (${gearNote(g)})`:''),price:g.price,kind:KIND_LABEL[g.kind]}))}));
/** Особенности, которые дают снаряжение и улучшения проекта (кратко). */
function gearSummary(d,faction=''){const p=gearProfile({gear:d.gear,improvements:d.improvements}),out=[],L=g=>gearLabel(g,faction);
  if(p.stealthLevel)out.push(`Невидимость, уровень ${p.stealthLevel}`);
  if(p.gas)out.push(`Защита от газа: ${p.gas.mode==='immune'?'иммунитет':p.gas.mode==='charges'?`${p.gas.charges} заряд.`:p.gas.mode==='plugs'?'1 ход при атаке газом':'Детокс'}`);
  if(p.detectRadius)out.push(`Обнаружение невидимок, радиус ${p.detectRadius}`);
  if(p.mark)out.push('Отметка цели (1 ОД)');if(p.scout)out.push(p.scout==='hawk'?'Ловчий ястреб (разведка)':'Сервочереп (разведка)');
  if(p.ignoreCover)out.push('Атака игнорирует укрытие');if(p.armorPierce)out.push(`Цель −${p.armorPierce} брони`);
  if(p.armor)out.push(`+${p.armor} броня`);if(p.move)out.push(`+${p.move} движение`);if(p.damage)out.push(`${p.damage} урон`);
  if(p.heal)out.push(`Перевязка +${Math.ceil(p.heal*p.healMult)} HP (раз за бой)`);if(p.repair)out.push(`Полевой ремонт +${Math.ceil(p.repair*p.healMult)} HP технике (раз за бой)`);
  if(p.injector)out.push('Препараты без ОД (с препаратами)');if(p.quality)out.push(`+${p.quality} к мастерству`);
  if(p.markBoost)out.push(`Метка +${p.markBoost} уровень`);if(p.banner)out.push('Знамя: +15 морали союзнику (раз в 3 раунда)');
  if(p.armorItem)out.push(`Броня ${p.armorValue} (${p.armorItem})${p.light?', лёгкая: +1 движение':''}${p.sealed?', герметичная':''}`);if(p.shield)out.push(`Щиты: укрытие +${p.shield} спереди`);if(p.field)out.push(`Силовое поле ${p.field}`);
  if(p.jump)out.push(`Прыжок на ${p.jump} клетки без ОД (раз за ход)`);if(p.gravChute)out.push('Спуск с любой высоты');if(p.climb)out.push('Кошка: подъём на любой перепад за всё движение');if(p.belay)out.push('Страховка: без срывов на горах');
  const Q={poor:'плохое (d9)',good:'хорошее',best:'лучшее (d12)'};if(Q[p.weaponQuality])out.push(`Оружие: ${Q[p.weaponQuality]} качество`);
  if(p.weaponMods.size)out.push(`Модификации: ${p.items.filter(g=>g.wmod).map(L).join(', ')}`);
  if(p.personal)out.push(`Персонализация: ${L(p.items.find(g=>g.personal))}`);if(p.ammo)out.push(`Боеприпасы: ${L(p.items.find(g=>g.ammo))}`);if(p.shell)out.push(`Снаряды: ${L(p.items.find(g=>g.shell))}`);
  if(p.grenades.length)out.push(`Гранаты (раз за бой, ${p.grenadeRange} кл.): ${p.grenades.map(g=>L(g)).join(', ')}`);
  if(p.mines.length)out.push(`Заряды: ${p.mines.map(m=>`${L(m)} ×${m.charges}`).join(', ')}`);
  if(p.drugs.length)out.push(`Препараты: ${p.items.filter(g=>g.drug).map(L).join(', ')}`);
  if(p.antiHeavy)out.push('Без штрафа «Тяжёлое»');if(p.charge)out.push('Кавалерия: «Натиск» в ближнем бою');if(p.meleeBonus)out.push(`+${p.meleeBonus} урон в ближнем бою`);
  if(p.icon)out.push('Святая икона: +5 к максимуму морали себе и соседям');if(p.litany)out.push('Литании: снять потерю морали (раз за бой)');if(p.holyOil)out.push('+1 урон по Хаосу');
  if(p.terror)out.push(`Цели: +${p.terror} к потере морали`);if(p.teleport)out.push(`Телепорт до ${p.teleport} клеток (раз за бой)`);if(p.climate)out.push('Защита от зноя и мороза');
  if(p.moraleMax)out.push(`+${p.moraleMax} к максимуму морали`);
  if(p.hp)out.push(`+${p.hp} HP`);if(p.range)out.push(`+${p.range} дальность`);if(p.pen)out.push(`+${p.pen} пробивание`);
  if(p.volley)out.push('Залповый огонь: +1 урон каждому в общем огне');if(p.dugIn)out.push('+1 укрытие, если не двигался');if(p.discipline)out.push('Подавление вдвое слабее');
  if(p.vengeance)out.push(`+${p.vengeance} урона по фракции в скобках`);if(p.boarding)out.push('Отбивается в ближнем бою без штыка');if(p.underBanner)out.push('+1 броня рядом со знаменем');
  if(p.fireMove)out.push('После атаки — шаг на 1 клетку без ОД');if(p.selfHeal)out.push(`+${p.selfHeal} HP в начале хода`);if(p.voidDrill)out.push('Погода не снижает дальность');
  if(p.longShot)out.push(`+${p.longShot} урон на дальности 4+`);if(p.chargeMelee)out.push(`+${p.chargeMelee} урон в ближнем бою после движения`);if(p.sappers)out.push(`+${p.sappers} заряд к минам`);if(p.shockGlove)out.push('Ближний бой: «Шок» — 30% оглушить цель');
  if(p.smokeLaunch)out.push('Дымовые пусковые (раз за бой)');if(p.extraSecondary.length)out.push(`Доп. оружие: ${p.extraSecondary.join(', ')}`);if(p.ignoreZoneMove)out.push('Зоны не замедляют');
  if(p.trackGuards)out.push('Мины и огонь — половина урона');if(p.mainDamage)out.push(`+${p.mainDamage} урон главным орудием`);if(p.mainRange)out.push(`+${p.mainRange} дальность главного орудия`);
  if(p.mainPen)out.push(`+${p.mainPen} пробивание главного орудия`);if(p.crewRepair)out.push(`Ремонт +${p.crewRepair} HP (раз за бой)`);if(p.ramBonus)out.push(`+${p.ramBonus} урона тараном`);
  if(p.minePlough)out.push('Минный трал: мины снимаются без урона');if(p.roughTerrain)out.push('Погода не замедляет');if(p.commandAura)out.push(`Соседним своим отрядам +${p.commandAura} урона`);
  if(p.ceramite)out.push(`Плавящее оружие −${p.ceramite} урона`);if(p.ramInfantry)out.push(`+${p.ramInfantry} урона тараном по пехоте`);
  return out;}

const classLabels=data=>rosterKind(data)==='orks'?ORK_ROSTER_CLASSES:ROSTER_CLASSES;
const templateCard=(data,t)=>{const s=designStats(data,{templateId:t.id});return {id:t.id,name:t.name,img:t.img,kind:kindLabel(t),chips:s.chips.slice(1,8),price:s.price};};

export function groundView(data,{isGM=false,canEdit=false,designId=null,picking=false,deployed={}}={}){
  const b=barracksOf(structuredClone(data||{})),labels=classLabels(data);
  const card=d=>{const s=designStats(data,d);const entry=b.roster.find(r=>r.designId===d.id);
    const reserve=b.reserve.filter(u=>u.designId===d.id).length,field=deployed[d.id]||0;
    return {id:d.id,name:d.name,img:d.img||s?.template?.img,notes:d.notes,
      improvements:d.improvements||[],features:d.features||[],gear:d.gear||[],improvementsText:(d.improvements||[]).join('\n'),featuresText:(d.features||[]).join('\n'),gearText:(d.gear||[]).join('\n'),templateName:s?.template?.name||'—',kind:s?kindLabel(s.template):'',chips:s?.chips||[],price:s?.price??0,
      inRoster:!!entry,locked:!!entry&&!isGM,entryId:entry?.id,free:entry?.free!==false,reserve,field,total:reserve+field,
      log:(entry?.log||[]).slice(0,6).map(l=>({...l,when:new Date(l.at).toLocaleString('ru-RU'),deltaText:l.delta>0?`+${l.delta}`:String(l.delta)})),
      gearFeatures:[...(tierOf(s?.template?.id)?[`◆ ${TIER_NAMES[tierOf(s.template.id)]}`]:[]),...(UNIQUE_ABILITIES[s?.template?.id]?[`★ ${UNIQUE_ABILITIES[s.template.id].name}: ${UNIQUE_ABILITIES[s.template.id].text} Мастерство ${UNIQUE_ABILITIES[s.template.id].quality}.`]:[]),...(capacityOf({templateId:s?.template?.id})?[`Транспорт: ${capacityOf({templateId:s?.template?.id})} отр. пехоты`]:[]),...(isWalker({templateId:s?.template?.id})?[`Шагоход: зоны не замедляют${walkerArmorMod({templateId:s?.template?.id})?', броня −1':''}, +2 урона в ближнем бою, стреляет в ближнем бою`]:[]),...gearSummary(d,rosterKind(data))],blessing:d.blessing||'',elite:Boolean(d.elite),models:modelsOf(s?.template?.id).length?[{id:'',name:'Стандартная',note:'',selected:!d.model},...modelsOf(s?.template?.id).map(m=>({...m,selected:d.model===m.id}))]:[],secondarySlots:(()=>{const tid=s?.template?.id,cur=validateSecondary(tid,d.secondary).list;return secondarySlots(tid).map((opts,i)=>({i,label:secondarySlots(tid).length>1?SLOT_NAMES[i]:'Второстепенное оружие',options:opts.map(n=>{const w=secondaryWeapon(n);return {name:n,selected:cur[i]===n,info:w?`${w.range} кл., пробивание ${w.penetration}, +${w.bonus}`:''};})}));})(),blessingOptions:CHAOS_GODS.map(g=>({id:g.id,label:`${g.label} — ${g.effect}`,selected:g.id===d.blessing})),gearPrice:gearPrice([...(d.gear||[]),...(d.improvements||[])]),
      currency:s?.template?CURRENCY_SHORT[currencyOf(data,s.template)]:'снаб.',priceHint:s?.template?priceHint(data,d):'',
      addLabel:entry&&entry.free===false?`Набрать · ${s?.price??0} ${s?.template?CURRENCY_SHORT[currencyOf(data,s.template)]:'снаб.'}`:'Пополнить'};};
  const roster=b.roster.map(r=>b.designs.find(d=>d.id===r.designId)).filter(Boolean).map(card);
  const designs=b.designs.map(card);
  const editor=designId?designs.find(d=>d.id===designId)||null:null;
  // Выбор шаблона: группы ростера фракции (классы, тиры).
  const groups=picking||editor?Object.entries(labels).filter(([k])=>k!=='all').map(([id,label])=>({id,label,items:templateChoices(data,{isGM}).filter(t=>t.category===id).map(t=>({...templateCard(data,t),current:editor?.templateName===t.name}))})).filter(g=>g.items.length):[];
  const availability=isGM?templatesForFaction(rosterKind(data)).map(t=>({id:t.id,name:t.name,kind:kindLabel(t),on:b.availability[t.id]!==false,locked:!templateAvailable({...data,barracks:{...b,availability:{}}},t),
    price:b.prices[t.id]??'',defaultPrice:priceOf({...data,barracks:{...b,prices:{}}},t)})):[];
  return {roster,designs,editor,picking,groups,availability,isGM,canEdit,chaos:rosterKind(data)==='chaos',orks:rosterKind(data)==='orks',gearCatalog:editor?gearCatalog(rosterKind(data)):[],
    totalReserve:b.reserve.length,totalField:Object.values(deployed).reduce((s,n)=>s+n,0),hasRoster:roster.length>0,hasDesigns:designs.length>0};
}
