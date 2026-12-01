// Данные раздела «Флот» для шаблона листа фракции.
import {featureStatus,STATUS_LABEL,HULLS,HULL_BY_ID,HULL_CLASSES,SLOTS,CATEGORIES,COMPONENTS,COMPONENT_BY_ID,shipyardOf,computeDesign,componentChoices,componentAvailable,installedRows,weaponMounts,QUALITY,qualityOptions,CRAFT_TYPES,navyHullOpen} from './ships.mjs';

const signed=n=>n>0?`+${n}`:String(n);
const statChips=s=>[
  ['Прочность',s.hull],['Броня',s.armourProw!==s.armour?`${s.armour} (нос ${s.armourProw})`:s.armour],['Щиты',s.shields],['Турели',s.turrets],
  ['Скорость',s.speed],['Манёвр.',signed(s.manoeuvrability)],['Обнаруж.',signed(s.detection)],['Боевой дух',s.morale],
].map(([label,value])=>({label,value}));
const componentSummary=c=>{
  const bits=[c.generates?`энергия +${c.generates}`:`энергия ${c.power}`,`место ${c.external?'0 (внешний)':c.space}`,`ОК ${c.shipPoints}`];
  const w=c.weapon;
  if(w?.kind==='torpedo')bits.push(`залп ${w.strength} торпед, запас ${w.ammo}`);
  else if(w?.kind==='bay')bits.push(`палуба: сила ${w.strength}, вмещает ${w.strength*3} эскадр.`);
  else if(w?.kind==='nova')bits.push(`нова: урон ${w.damage}, ${w.minRange}–${w.range} ПЕ, снарядов ${w.ammo}`);
  else if(w)bits.push(`сила ${w.strength}, урон ${w.damage}, КУ ${w.crit??'—'}, дальн. ${w.range}`);
  if(c.source)bits.push(c.source);
  return bits.join(' · ');
};
const tagged=f=>{const st=featureStatus(f.name);return STATUS_LABEL[st.status]?`${f.name} (${STATUS_LABEL[st.status]})`:f.name;};
const componentTitle=c=>[c.description,...(c.features||[]).map(f=>{const st=featureStatus(f.name);return `${f.name}: ${f.text}${st.note?` [${st.note}]`:''}`;})].filter(Boolean).join('\n');

export function hullCards({isGM=false,data=null}={}){
  return HULLS.filter(h=>isGM||!h.gmOnly||(data&&navyHullOpen(data,h))).map(h=>({...h,classLabel:HULL_CLASSES[h.class],slotText:Object.entries(h.weapons).map(([s,n])=>`${SLOTS[s].toLowerCase()} (${n})`).join(', '),
    stats:statChips({...h,shields:0,morale:100,armourProw:h.armour})}));
}

/** Шаблоны корпусов по разделам: корабли династии — по классам, корабли противников — по фракциям. */
const CLASS_ORDER=['transport','raider','frigate','lightCruiser','cruiser','battlecruiser','grandCruiser'];
const CLASS_PLURAL={transport:'Транспорты',raider:'Рейдеры и эсминцы',frigate:'Фрегаты',lightCruiser:'Лёгкие крейсеры',cruiser:'Крейсеры',battlecruiser:'Линейные крейсеры',grandCruiser:'Гранд-крейсеры'};
export function hullGroups(cards){
  const groups=[];
  for(const c of CLASS_ORDER){const items=cards.filter(h=>!h.npc&&h.class===c);if(items.length)groups.push({id:'class-'+c,label:CLASS_PLURAL[c],items});}
  const factions=[...new Set(cards.filter(h=>h.npc).map(h=>h.faction||'Прочие'))];
  for(const f of factions){const items=cards.filter(h=>h.npc&&(h.faction||'Прочие')===f).sort((a,b)=>CLASS_ORDER.indexOf(a.class)-CLASS_ORDER.indexOf(b.class));groups.push({id:'npc-'+f,label:`Противник · ${f}`,items});}
  return groups.map(g=>({...g,count:g.items.length,items:g.items.map(h=>({...h,search:`${h.name} ${h.classLabel} ${h.faction||''} ${h.source||''}`.toLowerCase()}))}));
}
export function designCard(design,yard,{isGM=false,entry=null}={}){
  const calc=computeDesign(design,yard),hull=HULL_BY_ID[design.hullId];
  return {id:design.id,name:design.name,img:design.img||hull?.img||'',notes:design.notes,hullName:hull?.name||'—',hullClass:HULL_CLASSES[hull?.class]||'',
    valid:calc.valid,errors:calc.errors,warnings:calc.warnings,combatPower:calc.combatPower||0,supplyCost:calc.supplyCost||0,shipPoints:calc.shipPoints||0,
    stats:calc.stats?statChips(calc.stats):[],features:(calc.features||[]).map(f=>({...f,tag:STATUS_LABEL[f.status]||''})),abilities:calc.abilities||[],
    inRoster:!!entry||yard.roster.some(r=>r.designId===design.id),locked:!isGM&&yard.roster.some(r=>r.designId===design.id)};
}

export function shipyardView(data,{isGM=false,canEdit=false,designId=null,picking=false}={}){
  const yard=shipyardOf(data);
  const roster=yard.roster.map(entry=>{
    const design=yard.designs.find(d=>d.id===entry.designId);if(!design)return null;
    const card=designCard(design,yard,{isGM,entry});
    return {...card,entryId:entry.id,count:entry.count,free:entry.free,log:(entry.log||[]).slice(0,6).map(l=>({...l,when:new Date(l.at).toLocaleString('ru-RU'),deltaText:signed(l.delta)})),
      buildLabel:entry.free?'Пополнить':`Построить · ${card.supplyCost} снаб.`};
  }).filter(Boolean);
  const designs=yard.designs.map(d=>designCard(d,yard,{isGM}));
  let editor=null;
  const design=yard.designs.find(d=>d.id===designId);
  if(design){
    const calc=computeDesign(design,yard),card=designCard(design,yard,{isGM});
    const hull=HULL_BY_ID[design.hullId];
    const rows=installedRows(design);
    const installed=rows.map(row=>{
      const c=COMPONENT_BY_ID[row.componentId];if(!c)return null;
      const slots=c.weapon&&!row.builtIn?weaponMounts(hull,c).filter(s=>(calc.limits.weapons[s]||0)>0).map(s=>({id:s,label:SLOTS[s],active:row.slot===s})):row.slot?[{id:row.slot,label:SLOTS[row.slot],active:true}]:[];
      const q=row.quality,qOpt=q?qualityOptions(c,q.level).options:{};
      const qualityText=q?`${QUALITY[q.level]} качество${q.pick?.length?`: ${q.pick.map(k=>qOpt[k]).join(', ')}`:''}${['poor','best'].includes(q.level)?` · дух ${q.level==='poor'?'−':'+'}${q.morale}`:''}`:'Среднее качество';
      const bay=c.weapon?.kind==='bay',craft=design.bayCraft?.[row.uid]||'fury';
      return {uid:row.uid,builtIn:!!row.builtIn,name:c.name,category:CATEGORIES[c.actsAs||c.category],essential:c.essential||!!c.actsAs,summary:componentSummary(c),title:componentTitle(c),slots,
        features:(c.features||[]).map(tagged).join(', '),qualityText,canQuality:!row.builtIn,
        bay,crafts:bay?Object.entries(CRAFT_TYPES).map(([id,label])=>({id,label,selected:id===craft})):[]};
    }).filter(Boolean);
    const choices=componentChoices(design,yard);
    const groups=Object.entries(CATEGORIES).map(([id,label])=>({id,label,items:choices.filter(c=>c.category===id).map(c=>({id:c.id,name:c.name,summary:componentSummary(c),title:componentTitle(c),
      features:(c.features||[]).map(tagged).join(', '),essential:c.essential,unique:!!c.unique}))})).filter(g=>g.items.length);
    editor={...card,editable:canEdit&&!card.locked,limits:design.limits||{},hull:{...hull,classLabel:HULL_CLASSES[hull.class]},
      space:calc.space,power:calc.power,spacePct:Math.min(100,Math.round(100*calc.space.used/Math.max(1,calc.space.total))),powerPct:Math.min(100,Math.round(100*calc.power.used/Math.max(1,calc.power.total))),
      spaceOver:calc.space.used>calc.space.total,powerOver:calc.power.used>calc.power.total,
      weaponSlots:calc.weaponSlots,weapons:calc.weapons,installed,groups,
      limitSlots:Object.keys(SLOTS).map(s=>({id:s,label:SLOTS[s],value:calc.limits.weapons[s]||0}))};
  }
  const availability=isGM?Object.entries(CATEGORIES).map(([id,label])=>({label,items:COMPONENTS.filter(c=>c.category===id&&!c.builtInOnly).map(c=>({id:c.id,name:c.name,hulls:c.hulls.map(h=>HULL_CLASSES[h]).join(', '),on:componentAvailable(yard,c),gmOnly:!!c.gmOnly}))})):[];
  return {roster,designs,editor,picking,hulls:picking?hullCards({isGM,data}):[],hullGroups:picking?hullGroups(hullCards({isGM,data})):[],availability,settings:yard.settings,
    totalShips:roster.reduce((s,r)=>s+r.count,0),hasRoster:roster.length>0,hasDesigns:designs.length>0,isGM,canEdit};
}
