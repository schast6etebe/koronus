// 0.118.0: язык интерфейса RU / EN. Весь текст системы написан по-русски, поэтому английский
// подставляется при показе: окна, чат, уведомления и подсказки переводятся по словарю (i18n/en/*.mjs).
// Данные (имена талантов в листах, правила) не меняются — меняется только то, что видит игрок.
import {EN_UI} from './en/ui.mjs';
import {EN_TERMS} from './en/terms.mjs';
import {EN_DATA} from './en/data.mjs';
import {EN_STRINGS} from './en/strings.mjs';
const MOD='koronus',CYR=/[А-Яа-яЁё]/;
let DICT=null,RX=null;
const cap=s=>s.charAt(0).toLocaleUpperCase('ru')+s.slice(1);
const enCap=s=>s.charAt(0).toUpperCase()+s.slice(1);
function build(extra={}){
  const d=new Map();
  for(const src of [EN_UI,EN_STRINGS,EN_DATA,EN_TERMS,extra])for(const [ru,en] of Object.entries(src||{})){
    if(!ru||!en||!CYR.test(ru))continue;
    d.set(ru,en);
    if(ru!==ru.toLocaleUpperCase('ru'))d.set(ru.toLocaleUpperCase('ru'),en.toUpperCase());
    if(/^[а-яё]/.test(ru))d.set(cap(ru),enCap(en));
    else if(src===EN_TERMS&&/^[А-ЯЁ][а-яё]/.test(ru)){const lo=ru.charAt(0).toLocaleLowerCase('ru')+ru.slice(1);if(!d.has(lo))d.set(lo,/^[A-Z][a-z]/.test(en)&&!/^(High|Low|Imperial|Eldar|Kroot|Tau|Ork|Koronus|Adeptus|Rogue)/.test(en)?en.charAt(0).toLowerCase()+en.slice(1):en);}
  }
  DICT=d;
  const keys=[...d.keys()].filter(k=>k.length>=4).sort((a,b)=>b.length-a.length).map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  RX=keys.length?new RegExp(`(?<![А-Яа-яЁё])(?:${keys.join('|')})(?![А-Яа-яЁё])`,'g'):null;
}
/** Для тестов и будущих модулей: добавить словарь. */
export function extendDictionary(extra){build(extra);}
export function uiLang(){
  let v='auto';try{v=globalThis.game?.settings?.settings?.has?.(`${MOD}.uiLang`)?game.settings.get(MOD,'uiLang'):'auto';}catch{v='auto';}
  if(v==='ru'||v==='en')return v;
  return String(globalThis.game?.i18n?.lang||'ru').startsWith('ru')?'ru':'en';
}
export const isEnglish=()=>uiLang()==='en';
/** Перевод строки: целиком по словарю, иначе по известным фразам внутри. */
export function tr(text,force=false){
  if(text==null||(!force&&!isEnglish()))return text;
  const s=String(text);if(!CYR.test(s))return s;
  if(!DICT)build();
  const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(s),core=m[2];
  const exact=DICT.get(core);if(exact)return m[1]+exact+m[3];
  return RX?s.replace(RX,k=>DICT.get(k)||k):s;
}
const SKIP=new Set(['SCRIPT','STYLE','TEXTAREA','INPUT','CODE','PRE']);
const ATTRS=['title','placeholder','aria-label','data-tooltip','data-tooltip-text','alt'];
/** Перевод содержимого элемента на месте (текст и подсказки). */
export function translateElement(root,force=false){
  if(!root||(!force&&!isEnglish()))return;
  const el=root instanceof Element?root:root?.[0];if(!el)return;
  const doc=el.ownerDocument||globalThis.document;if(!doc)return;
  const walker=doc.createTreeWalker(el,4,{acceptNode(n){
    const p=n.parentElement;if(!p||SKIP.has(p.tagName)||p.closest('[contenteditable="true"],.kor-no-tr,.editor-content,.ProseMirror'))return 2;
    return CYR.test(n.nodeValue)?1:2;}});
  const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
  for(const n of nodes){const t=tr(n.nodeValue,true);if(t!==n.nodeValue)n.nodeValue=t;}
  const all=[el,...el.querySelectorAll('*')];
  for(const e of all){
    if(e.closest?.('.kor-no-tr'))continue;
    for(const a of ATTRS){const v=e.getAttribute?.(a);if(v&&CYR.test(v))e.setAttribute(a,tr(v,true));}
    if(e.tagName==='INPUT'&&['button','submit'].includes(e.type)&&CYR.test(e.value))e.value=tr(e.value,true);
  }
}
globalThis.Hooks?.once?.('init',()=>{
  game.settings.register(MOD,'uiLang',{name:'Язык интерфейса системы / System interface language',hint:'Авто — как язык Foundry. Auto follows the Foundry language.',scope:'client',config:true,type:String,
    choices:{auto:'Авто / Auto',ru:'Русский',en:'English'},default:'auto',requiresReload:true});
  // Уведомления: переводим текст до показа.
  const notifs=globalThis.ui?.notifications;
  if(notifs&&!notifs.__korTr){for(const k of ['info','warn','error','notify']){const f=notifs[k]?.bind(notifs);if(f)notifs[k]=(msg,...rest)=>f(typeof msg==='string'?tr(msg):msg,...rest);}notifs.__korTr=true;}
});
globalThis.Hooks?.once?.('ready',()=>{
  const notifs=globalThis.ui?.notifications;
  if(notifs&&!notifs.__korTr){for(const k of ['info','warn','error','notify']){const f=notifs[k]?.bind(notifs);if(f)notifs[k]=(msg,...rest)=>f(typeof msg==='string'?tr(msg):msg,...rest);}notifs.__korTr=true;}
  if(isEnglish())document.documentElement.classList.add('kor-lang-en');
});
for(const hook of ['renderApplicationV2','renderApplication','renderDialogV2'])globalThis.Hooks?.on?.(hook,(app,html)=>{if(isEnglish())translateElement(html instanceof HTMLElement?html:app?.element);});
globalThis.Hooks?.on?.('renderChatMessageHTML',(message,html)=>{if(isEnglish())translateElement(html);});
/** Переключатель RU ↔ EN для окна «Коронус» (перезагружает страницу этого игрока). */
export async function toggleLanguage(){
  const next=uiLang()==='en'?'ru':'en';
  await game.settings.set(MOD,'uiLang',next);
  globalThis.foundry?.utils?.debouncedReload?.()??globalThis.location?.reload();
}
