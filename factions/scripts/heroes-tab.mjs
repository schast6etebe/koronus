// Вкладка «Герои»: персонажи игроков (всегда герои) и выбранные НПС. Стиль игры, титул, девиз, история,
// славные деяния с датами по календарю фракции, а также что герой делает сейчас (командует армией, флотом,
// занимает должность, стоит на стратегической карте) и показатели из листа. Чистые функции.
import {SHIP_ROLES,DYNASTY_ROLES} from './roles.mjs';
import {formatDate,normalizeDate,nowOf} from './calendar.mjs';
import {getCharacteristics,getResources} from '../../character/scripts/model.mjs';
import {ROLES,ACTIONS,PASSIVES,BASE_ACTIONS} from '../../strategy/heroes.mjs';

/** Навыки стиля (3): действия и пассив роли карты с тем же ключом. */
export function styleSkills(key,data){
  if(String(key).startsWith('tpl:')){const t=(data?.styleTemplates||[]).find(x=>'tpl:'+x.id===key);return t?[...t.actions.map(a=>ACTIONS[a]?.label||a),...(t.passive?[PASSIVES[t.passive]?.split(':')[0]||t.passive]:[])]:[];}
  const r=ROLES[key];if(!r)return [];return [...r.actions.map(a=>ACTIONS[a].label),...(r.passive?[PASSIVES[r.passive].split(':')[0]]:[])];
}
/** Навыки, из которых собирают свой шаблон: действия (без навыков связей и общих) и пассивы (без особых). */
const RELATION_ONLY=new Set(['whisper','corrupt','uprising','scrapcode','inventory','requisition','investigate','arrest','blessMad','curseMad','prophecy','ambush','summonTribes','consecrate','purge']);
export const TEMPLATE_ACTIONS=Object.keys(ACTIONS).filter(k=>!RELATION_ONLY.has(k)&&!BASE_ACTIONS.includes(k));
export const TEMPLATE_PASSIVES=['vision','noRout','noForcedLoss','attritionHalf','ignoreRivers','mp','evacuate'];
/** Новый шаблон стиля: ровно 3 навыка, не больше одного пассива. */
export function addStyleTemplate(data,{name,skills=[]}){
  const n=String(name||'').trim().slice(0,60);if(!n)throw new Error('Назовите шаблон.');
  const list=[...new Set(skills.filter(Boolean))];if(list.length!==3)throw new Error('Выберите 3 разных навыка.');
  const acts=list.filter(k=>TEMPLATE_ACTIONS.includes(k)),pas=list.filter(k=>TEMPLATE_PASSIVES.includes(k));
  if(acts.length+pas.length!==3)throw new Error('Неизвестный навык.');if(pas.length>1)throw new Error('Пассив в шаблоне — не больше одного.');
  const t={id:uid(),name:n,actions:acts,passive:pas[0]||''};(data.styleTemplates??=[]).push(t);return t;
}
export function removeStyleTemplate(data,id){const n=(data.styleTemplates||[]).length;data.styleTemplates=(data.styleTemplates||[]).filter(t=>t.id!==id);if(data.styleTemplates.length===n)throw new Error('Шаблон не найден (стартовые стили удалить нельзя).');}
/** Можно ли менять стиль: герои связей — никогда; уже выбранный — только ведущий. */
export function styleLocked(h,{relationHero=false,isGM=false}={}){if(relationHero)return 'Герой связей: стиль и навыки заданы отношениями.';if(h?.style&&!isGM)return 'Стиль выбран — менять может только ведущий.';return '';}

const S=(key,label,icon)=>({key,label,icon});
export const HERO_STYLES=[
  S('commander','Полководец','fa-chess-king'),S('diplomat','Дипломат','fa-handshake'),S('merchant','Торговец','fa-coins'),S('duelist','Дуэлянт','fa-khanda'),
  S('marksman','Стрелок','fa-crosshairs'),S('scout','Разведчик','fa-binoculars'),S('psyker','Псайкер','fa-hat-wizard'),S('tech','Техножрец','fa-gear'),
  S('navigator','Навигатор','fa-compass'),S('zealot','Святой воин','fa-cross'),S('scholar','Учёный','fa-book'),S('schemer','Интриган','fa-mask'),
  S('explorer','Первопроходец','fa-route'),S('pilot','Пилот','fa-jet-fighter'),S('brute','Громила','fa-hand-fist'),S('healer','Лекарь','fa-kit-medical'),
];
const STYLE_BY=Object.fromEntries(HERO_STYLES.map(s=>[s.key,s]));
const uid=()=>globalThis.crypto?.randomUUID?.()||`h${Date.now().toString(36)}${Math.random().toString(36).slice(2,7)}`;
const clean=(v,n)=>String(v??'').trim().slice(0,n);

export function heroOf(data,key){return (data.heroes??={})[key]??={};}
export function saveHero(data,key,{style,customStyle,title,motto,story},{relationHero=false,isGM=false}={}){
  const h=heroOf(data,key);
  if(style!==undefined&&style!==(h.style||'')){const why=styleLocked(h,{relationHero,isGM});if(why)throw new Error(why);
    h.style=STYLE_BY[style]?style:String(style).startsWith('tpl:')&&(data.styleTemplates||[]).some(t=>'tpl:'+t.id===style)?style:style==='custom'?'custom':'';}
  if(customStyle!==undefined)h.customStyle=clean(customStyle,60);
  if(title!==undefined)h.title=clean(title,80);if(motto!==undefined)h.motto=clean(motto,200);if(story!==undefined)h.story=clean(story,3000);
  return h;
}
export function addDeed(data,key,{text,date}){const t=clean(text,500);if(!t)throw new Error('Опишите деяние.');const d={id:uid(),text:t,date:normalizeDate(date||nowOf(data))};(heroOf(data,key).deeds??=[]).unshift(d);return d;}
export function removeDeed(data,key,id){const h=heroOf(data,key);h.deeds=(h.deeds||[]).filter(d=>d.id!==id);}
/** НПС-герои: ключи 'a:<актёр>' или 'n:<НПС по имени>'. */
export function toggleNpcHero(data,key){const s=new Set(data.heroNpcs||[]);s.has(key)?s.delete(key):s.add(key);data.heroNpcs=[...s];return s.has(key);}

/** Самые сильные характеристики из листа (до трёх). */
// 0.117.0: все характеристики героя в порядке листа; три сильнейшие помечены.
const STAT_RU={ws:'НББ',bs:'НС',s:'С',t:'СТ',ag:'ЛВ',int:'ИНТ',per:'ВОС',wp:'СВ',fel:'ОБ'};
export function topStats(system){const all=getCharacteristics(system||{}).filter(c=>c.available);const top=new Set([...all].sort((a,b)=>b.value-a.value).slice(0,3).map(c=>c.id));
  return all.map(c=>({short:STAT_RU[c.id]||c.short,name:c.name,value:c.value,top:top.has(c.id)}));}

/**
 * Карточки героев. people: [{key,name,img,player,isLeader,npc,system}] — члены династии и выбранные НПС.
 * where: {armies:[{name,commanderActorId,scene}], fleets:[{name,commanderActorId}], mapHeroes:[{actorId,role,wounded,scene}]}.
 */
export function heroesView(data,people,where={},{isGM=false}={}){
  const type=data?.factionType||'rogue-trader';
  const roleNames=key=>{const out=[];
    for(const r of SHIP_ROLES)if(data?.shipRoles?.[r.key]?.holder===key)out.push(r.title);
    for(const r of DYNASTY_ROLES)if(data?.dynastyRoles?.[r.key]?.holder===key)out.push(r.title);
    for(const c of data?.customRoles||[])if(c.holder===key)out.push(c.title);return out;};
  return people.map(p=>{
    const h=data?.heroes?.[p.key]||{},actorId=p.key.startsWith('a:')?p.key.slice(2):null,style=STYLE_BY[h.style],tpl=String(h.style||'').startsWith('tpl:')?(data?.styleTemplates||[]).find(t=>'tpl:'+t.id===h.style):null;
    const duties=[...roleNames(p.key).map(t=>({icon:'fa-id-badge',text:t}))];
    if(actorId){for(const a of where.armies||[])if(a.commanderActorId===actorId)duties.push({icon:'fa-flag',text:`Командует армией «${a.name}»${a.scene?` (${a.scene})`:''}`});
      for(const f of where.fleets||[])if(f.commanderActorId===actorId)duties.push({icon:'fa-rocket',text:`Командует флотом «${f.name}»`});
      for(const m of where.mapHeroes||[])if(m.actorId===actorId)duties.push({icon:'fa-map',text:`На стратегической карте: ${m.role}${m.wounded?' · ранен':''}`});}
    const res=p.system?getResources(p.system):null;
    return {key:p.key,name:p.name,img:p.img,player:p.player||'',npc:!!p.npc,isLeader:!!p.isLeader,actorId,
      style:h.style||'',styleLabel:p.relationRole?p.relationRole:h.style==='custom'?(h.customStyle||'Свой стиль'):tpl?tpl.name:style?.label||'',styleIcon:p.relationRole?'fa-link':h.style==='custom'||tpl?'fa-star':style?.icon||'fa-user',
      styleSkills:p.relationSkills||styleSkills(h.style,data),styleLock:styleLocked(h,{relationHero:!!p.relationRole,isGM}),relationHero:!!p.relationRole,
      canCommand:!!p.canCommand,elite:!!p.elite,
      customStyle:h.customStyle||'',title:h.title||'',motto:h.motto||'',story:h.story||'',duties,
      stats:p.system?topStats(p.system):[],res:res?{wounds:res.wounds,woundsMax:res.woundsMax,fate:res.fate,corruption:res.corruption,insanity:res.insanity}:null,
      deeds:(h.deeds||[]).map(d=>({...d,dateText:formatDate(d.date,type)})),
      styles:[...HERO_STYLES.map(s=>({...s,selected:s.key===h.style,skills:styleSkills(s.key,data).join(', ')})),...(data?.styleTemplates||[]).map(t=>({key:'tpl:'+t.id,label:`${t.name} (шаблон)`,selected:'tpl:'+t.id===h.style,skills:styleSkills('tpl:'+t.id,data).join(', ')}))],customSelected:h.style==='custom'};
  });
}

/** Список стилей и шаблонов для блока «Шаблоны стилей». */
export function stylesView(data){
  return {base:HERO_STYLES.map(s=>({...s,skills:styleSkills(s.key,data).join(', ')})),
    custom:(data?.styleTemplates||[]).map(t=>({id:t.id,name:t.name,skills:styleSkills('tpl:'+t.id,data).join(', ')})),
    options:[...TEMPLATE_ACTIONS.map(k=>({key:k,label:ACTIONS[k].label})),...TEMPLATE_PASSIVES.map(k=>({key:k,label:`${PASSIVES[k].split(':')[0]} (пассив)`}))]};
}
