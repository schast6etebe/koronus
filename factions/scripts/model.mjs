// Pure, testable dynasty data helpers. No Foundry globals required.
export const VERSION = 5;
export const FACTION_TYPES = [
  {id:'rogue-trader', label:'Вольные торговцы'},
  {id:'orks', label:'Орки'},
  {id:'chaos', label:'Хаос'},
  {id:'astartes', label:'Космодесант (NPC)'},
  {id:'mechanicus', label:'Механикус (NPC)'}
];
export const factionType = data => data?.factionType || 'rogue-trader'; // Old records remain trader dynasties.
export const factionLabel = data => FACTION_TYPES.find(x=>x.id===factionType(data))?.label||'Вольные торговцы';
export const ROUTE_STATUSES = [
  {id:'current',label:'Текущая система'},
  {id:'supply',label:'Узел снабжения'},
  {id:'raided',label:'Налёт / нарушение снабжения'},
  {id:'captured',label:'Система захвачена'},
  {id:'other',label:'Иной статус'}
];
export const uid = () => (globalThis.crypto?.randomUUID?.() || `gw-${Date.now()}-${Math.random().toString(36).slice(2)}`);
export function freshDynasty(name = 'Новая фракция', type = 'rogue-trader') {
  if(!FACTION_TYPES.some(x=>x.id===type)) throw new Error('Неизвестный тип фракции.');
  return {
    schemaVersion: VERSION,
    name,
    factionType:type,
    userIds: [],
    leaderActorId: '',
    crewActorIds: [],
    sharedAccess: {},
    resources: {profitFactor: 0, supplyPoints: 0, teeth: 0, orkMetal: 0, sacrifices: 0, chaosMetal: 0},
    route: [{id:'start', name:'Исходная система', status:'start', notes:''}],
    arrived: false,
    fleet: [],
    worlds: [],
    forcesNotes: '',
    specialRules: '',
    development: [],
    diplomacy: [],
    chronicles: [],
    orkMechanics: { waaaghLevel: 3 },
    chaosMechanics: { taintLevel: 0, godFavors: {khorne:0, slaanesh:0, nurgle:0, tzeentch:0} }
  };
}
export function routeJumps(data) {
  return Math.max(0,(data.route?.length||1)-1) + (data.arrived?1:0);
}
export function visitSystem(data, name, notes='') {
  if (data.arrived) throw new Error('Фракция уже прибыла к цели. Снимите отметку прибытия.');
  if (!String(name||'').trim()) throw new Error('Укажите название системы.');
  for (const node of data.route || []) if (node.status === 'current') node.status = 'supply';
  data.route.push({id:uid(),name:String(name).trim().slice(0,140),status:'current',notes:String(notes).slice(0,1200)});
  return data;
}
/** Переименовать систему и поменять заметки (в том числе стартовую). */
export function updateRouteNode(data,id,{name,notes}={}){
  const node=(data.route||[]).find(n=>n.id===id);if(!node)throw new Error('Система не найдена.');
  if(name!==undefined){const n=String(name).trim();if(!n)throw new Error('Укажите название системы.');node.name=n.slice(0,140);}
  if(notes!==undefined)node.notes=String(notes).slice(0,1200);return node;
}
/** Удалить систему из пути (кроме стартовой). Флоты в ней переходят в предыдущую систему; текущая — предыдущей. */
export function removeRouteNode(data,id){
  const i=(data.route||[]).findIndex(n=>n.id===id);if(i<0)throw new Error('Система не найдена.');if(id==='start')throw new Error('Стартовую систему удалить нельзя.');
  const node=data.route[i],prev=data.route[i-1];data.route.splice(i,1);
  if(node.status==='current'&&!data.route.some(n=>n.status==='current')&&prev&&prev.id!=='start')prev.status='current';
  for(const f of data.shipyard?.fleets||[]){if(f.location===id)f.location=prev?.id||'start';if(f.transit?.to===id)f.transit.to=prev?.id||'start';}
  return node;
}
/** Сдвинуть систему по пути на шаг (стартовая всегда первая). */
export function moveRouteNode(data,id,dir){
  const i=(data.route||[]).findIndex(n=>n.id===id),j=i+(dir<0?-1:1);
  if(i<1||j<1||j>=data.route.length)throw new Error('Дальше сдвинуть нельзя.');
  [data.route[i],data.route[j]]=[data.route[j],data.route[i]];return data.route;
}
export function setRouteState(data,id,status) {
  if (!['start','current','supply','raided','captured','other'].includes(status)) throw new Error('Неизвестный статус системы.');
  const node=data.route.find(n=>n.id===id);
  if (!node) throw new Error('Система не найдена.');
  if (node.id==='start' && status!=='start') throw new Error('Стартовая система сохраняет обозначение S.');
  if (node.id!=='start' && status==='start') throw new Error('Статус S предназначен для стартовой системы.');
  if (status==='current') for(const n of data.route) if(n.status==='current') n.status='supply';
  node.status=status; return data;
}
export function toCount(value, min=1, max=99999) {
  const n=Number(value);
  if(!Number.isSafeInteger(n) || n<min || n>max) throw new Error(`Количество должно быть целым числом от ${min} до ${max}.`);
  return n;
}
export function toResource(value) {
  const n=Number(value);
  if(!Number.isFinite(n) || n<0 || n>1000000000) throw new Error('Ресурс должен быть числом от 0 до 1 000 000 000.');
  return Math.round(n*100)/100;
}
export const linkedActors = d => [...new Set([d.leaderActorId,...(d.crewActorIds||[])].filter(Boolean))];
export function validateMembership(id,data,allDynasties,gmIds=[]) {
  const gmSet=new Set(gmIds);
  const linked=linkedActors(data), users=new Set(data.userIds||[]);
  for (const other of allDynasties) {
    if(other.id===id) continue;
    const o=other.data;
    if(linked.some(actorId=>linkedActors(o).includes(actorId))) throw new Error('Один персонаж не может одновременно состоять в двух династиях.');
    if((o.userIds||[]).some(uid=>users.has(uid) && !gmSet.has(uid))) throw new Error('Обычный игрок не может одновременно состоять в двух фракциях.');
  }
}
// Returned mapping tells the GM what permissions to grant; the Foundry side is separate.
export function desiredShares(data,gmIds=[]) {
  const gmSet=new Set(gmIds);
  const map={};
  for(const actorId of linkedActors(data)) map[actorId]=Object.fromEntries((data.userIds||[]).filter(u=>!gmSet.has(u)).map(u=>[u,2]));
  return map;
}


export const ORK_WAAAGH_TIERS = [
  {level:1,title:'1 уровень',effect:'+1 уровень улучшения. Отряд или техника могут получить 1 уникальную особенность.'},
  {level:2,title:'2 уровень',effect:'Сила орочьих псайкеров ×2. Мастерство орков +3.'},
  {level:3,title:'3 уровень',effect:'Мастерство орков +8.'},
  {level:4,title:'4 уровень',effect:'Лимит особенностей отряда / техники: 2.'},
  {level:5,title:'5 уровень',effect:'Сила орочьих псайкеров ×3.'},
  {level:6,title:'6 уровень',effect:'Мастерство орков +13.'},
  {level:7,title:'7 уровень',effect:'Лимит особенностей отряда / техники: 3.'},
  {level:8,title:'8 уровень',effect:'Сила орочьих псайкеров ×4.'},
  {level:9,title:'9 уровень',effect:'Мастерство орков +17.'},
  {level:10,title:'10 уровень',effect:'ВАААГХ! — получаемые зубы и металл ×3, прирост орков ×3.'}
];

export const CHAOS_TAINT_TIERS = [
  {tier:1,threshold:1000,title:'Тени измены',effect:'Низшие отряды для подготовки вторжения.'},
  {tier:2,threshold:2000,title:'Зарождение культа',effect:'Первые боеспособные силы.'},
  {tier:3,threshold:3000,title:'Силы культа',effect:'Организованные отряды предателей.'},
  {tier:4,threshold:4000,title:'Техника и поддержка',effect:'Доступ к осквернённой военной технике.'},
  {tier:5,threshold:5000,title:'Первые демоны',effect:'Стабильный призыв младших демонов.'},
  {tier:6,threshold:6000,title:'Закалённые предатели',effect:'Опытные войска и мутанты.'},
  {tier:7,threshold:7000,title:'Тяжёлые силы Хаоса',effect:'Ударные отряды и демонические машины.'},
  {tier:8,threshold:8000,title:'Демонические легионы',effect:'Мощные демоны и тяжёлая техника.'},
  {tier:9,threshold:9000,title:'Владычество Варпа',effect:'Крупные силы и элита.'},
  {tier:10,threshold:10000,title:'Апогей Хаоса',effect:'Воплощение полной воли богов.'}
];

// God favor is an explicitly GM-assigned 0–3 tier. How it is earned is not yet specified.
export const CHAOS_GODS = Object.freeze([
  {id:'khorne',name:'Кхорн',effect:'Урон',unit:'урона'},
  {id:'slaanesh',name:'Слаанеш',effect:'Движение',unit:'к движению'},
  {id:'nurgle',name:'Нургл',effect:'Временные HP',unit:'временных HP'},
  {id:'tzeentch',name:'Тзинч',effect:'Броня',unit:'брони'}
]);
export function chaosUnlockedTier(taint){
  return Math.max(0,Math.min(10,Math.floor(Math.max(0,Number(taint)||0)/1000)));
}
export function favorLevel(favors, god){
  if(!CHAOS_GODS.some(x=>x.id===god))return 0;
  return Math.max(0,Math.min(3,Math.floor(Number(favors?.[god])||0)));
}


/** Shared WAAAGH! rules: improvements are unlocked by the level of the faction. */
export function orkUpgradeSlots(level){
  const n=Math.max(1,Math.min(10,Math.floor(Number(level)||1)));
  return n>=7?3:n>=4?2:1;
}

/** Разорение системы снабжения: доля каждого ресурса жертвы уходит разорителю. Возвращает перенесённое. */
export const RESOURCE_LABELS={supplyPoints:'снабжение',teeth:'зубы',orkMetal:'орочий металл',sacrifices:'жертвы',chaosMetal:'металл Хаоса'};
export function raidTransfer(victim,raider,percent=25){
  const share=Math.max(0,Math.min(100,Number(percent)||0))/100,moved={};
  victim.resources??={};raider.resources??={};
  for(const [k,v] of Object.entries(victim.resources)){if(k==='profitFactor')continue;const n=Math.floor((Number(v)||0)*share);if(n<=0)continue;
    victim.resources[k]=(Number(v)||0)-n;raider.resources[k]=(Number(raider.resources[k])||0)+n;moved[k]=n;}
  return moved;
}
/** Цепочка снабжения до системы nodeId (по умолчанию текущая): рвётся, если любая система перед ней захвачена. */
export function supplyChain(data,nodeId=''){
  const route=data?.route||[];let idx=nodeId?route.findIndex(n=>n.id===nodeId):route.findIndex(n=>n.status==='current');
  if(idx<0)idx=route.length-1;
  const cut=route.slice(0,Math.max(0,idx)).find(n=>n.status==='captured');
  return {broken:!!cut,at:cut?.name||'',node:route[idx]||null};
}
