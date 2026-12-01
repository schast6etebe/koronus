// Условный календарь хроник. Дата хранится одинаково для всех: {y: полный год (41014), d: доля года 1–999, c: проверочная цифра 0–9},
// а показывается по-своему для каждой фракции: Империум — имперская датировка, Механикус — по счёту Марса,
// Космодесант — анналы ордена, орки — «пора» и большая драка, Хаос — годы Долгой войны и сезоны четырёх богов. Чистые функции.
export const DEFAULT_NOW={y:41014,d:1,c:0};
const pad=(n,k=3)=>String(Math.trunc(Math.abs(n))).padStart(k,'0');
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function normalizeDate(x={}){
  const y=Math.trunc(Number(x.y));const d=Math.trunc(Number(x.d));const c=Math.trunc(Number(x.c));
  return {y:Number.isFinite(y)&&y>0?clamp(y,1,99999):DEFAULT_NOW.y,d:Number.isFinite(d)?clamp(d,1,999):1,c:Number.isFinite(c)?clamp(c,0,9):0};
}
export const compareDates=(a,b)=>{a=normalizeDate(a);b=normalizeDate(b);return a.y-b.y||a.d-b.d;};
/** Имперская запись: «0 250 014.M41». */
// Условность игроков: «41014 год» = 014.M41 (тысячелетие — первые цифры года).
export function imperialCode(x){const v=normalizeDate(x);return `${v.c} ${pad(v.d)} ${pad(v.y%1000)}.M${Math.floor(v.y/1000)}`;}
const yearText=y=>`${String(y).replace(/\B(?=(\d{3})+(?!\d))/g,' ')} г.`;
const quarter=d=>Math.min(3,Math.floor((d-1)/250));
const ORK_SEASONS=['Пора грибов','Пора драки','Пора ржавчины','Пора большого Ваааагх!'];
const CHAOS_SEASONS=['Время Крови · Кхорн','Время Перемен · Тзинч','Время Гнили · Нургл','Время Наслаждений · Слаанеш'];
export const CALENDARS={
  imperial:{label:'Имперская датировка',hint:'Проверочная цифра (0 — Терра), доля года 001–999, год тысячелетия, тысячелетие.'},
  mechanicus:{label:'Исчисление Марса',hint:'Имперская датировка и номер цикла Омниссии.'},
  astartes:{label:'Анналы ордена',hint:'Имперская датировка в летописи ордена.'},
  orks:{label:'Счёт гитов',hint:'Орки не считают годы: по ним идут большие драки и поры.'},
  chaos:{label:'Летоисчисление Долгой войны',hint:'Годы с начала Ереси и сезоны четырёх богов.'},
};
export function calendarOf(type){return type==='orks'?'orks':type==='chaos'?'chaos':type==='mechanicus'?'mechanicus':type==='astartes'?'astartes':'imperial';}
/** {main, sub, code} — как дату показывает фракция. */
export function formatDate(x,type='rogue-trader'){
  const v=normalizeDate(x),code=imperialCode(v),cal=calendarOf(type);
  if(cal==='orks')return {main:`${ORK_SEASONS[quarter(v.d)]}, ${Math.max(1,v.y-41000)}-я большая драка`,sub:`по-имперски ${yearText(v.y)}`,code};
  if(cal==='chaos')return {main:`${Math.max(1,v.y-30999)}-й год Долгой войны`,sub:CHAOS_SEASONS[quarter(v.d)],code};
  if(cal==='mechanicus')return {main:yearText(v.y),sub:`${code} · цикл Омниссии ${Math.ceil(v.d/37)}`,code};
  if(cal==='astartes')return {main:yearText(v.y),sub:`${code} · анналы ордена`,code};
  return {main:yearText(v.y),sub:code,code};
}

const uid=()=>globalThis.crypto?.randomUUID?.()||`c${Date.now().toString(36)}${Math.random().toString(36).slice(2,7)}`;
const clean=(v,n)=>String(v??'').trim().slice(0,n);
/** Текущая дата кампании фракции. */
export const nowOf=data=>normalizeDate(data?.calendarNow||DEFAULT_NOW);
export function setNow(data,date){data.calendarNow=normalizeDate(date);return data.calendarNow;}
/** Сдвинуть «сегодня» на n долей года (переход через год). */
export function advanceNow(data,n){const v=nowOf(data);let d=v.d+Math.trunc(Number(n)||0),y=v.y;while(d>999){d-=999;y++;}while(d<1){d+=999;y--;}return setNow(data,{...v,y,d});}
export function upsertChronicle(data,{id,title,text,date,author,kind}){
  data.chronicles??=[];const i=id?data.chronicles.findIndex(e=>e.id===id):-1;
  const t=clean(text,3000);if(!t)throw new Error('Запись не может быть пустой.');
  const base=i>=0?data.chronicles[i]:{id:uid(),author:clean(author,80),at:new Date().toLocaleString('ru-RU')};
  const e={...base,title:clean(title,120),text:t,date:normalizeDate(date||nowOf(data)),kind:['event','plan','legend'].includes(kind)?kind:'event'};
  if(i>=0)data.chronicles[i]=e;else data.chronicles.push(e);return e;
}
export const KIND_LABELS={event:'Событие',plan:'Замысел',legend:'Легенда'};
/** Записи по дате (новые сверху), с пометками «прошлое / сегодня / грядущее». Старые записи без даты — внизу. */
export function chroniclesView(data){
  const type=data?.factionType||'rogue-trader',now=nowOf(data);
  const list=(data?.chronicles||[]).map(e=>{const has=!!e.date,cmp=has?compareDates(e.date,now):0;
    return {...e,title:e.title||'',kindLabel:KIND_LABELS[e.kind]||KIND_LABELS.event,hasDate:has,dateText:has?formatDate(e.date,type):null,date:has?normalizeDate(e.date):normalizeDate(now),
      future:has&&cmp>0,today:has&&cmp===0};});
  list.sort((a,b)=>(b.hasDate-a.hasDate)||compareDates(b.date,a.date));
  return {now,nowText:formatDate(now,type),calendar:CALENDARS[calendarOf(type)],future:list.filter(e=>e.future),past:list.filter(e=>!e.future)};
}
/** HTML полей даты для диалога. */
export function dateFields(date,esc=s=>s){
  const v=normalizeDate(date);
  return `<div class="gwd-form-grid gwd-date-fields"><label>Год (полный, напр. 41014) <input name="y" type="number" min="1" max="99999" value="${v.y}"></label>
    <label>Доля года (1–999) <input name="d" type="number" min="1" max="999" value="${v.d}"></label>
    <label>Проверочная цифра (0 — Терра) <input name="c" type="number" min="0" max="9" value="${v.c}"></label></div>`;
}
