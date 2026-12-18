// Окно «Коронус» в нижнем левом углу: династии, идущие битвы с переходом, инструменты ведущего.
// Сворачивается в значок, прокручивается, перетаскивается за заголовок; состояние хранится у каждого пользователя.
import {battleRows,dockState} from './dock-model.mjs';
import {openEnvironment} from './environment.mjs';
import {translateElement,uiLang,toggleLanguage} from '../i18n/translator.mjs';
import {partOn} from '../core/parts.mjs';

let openFactions=()=>game.koronus?.factions?.api?.open?.();
export function setDockFactionsOpener(fn){openFactions=fn;}
const KEY=()=>`koronus.dock.${game.user?.id||'anon'}`;
const load=()=>{try{return dockState(globalThis.localStorage?.getItem(KEY()));}catch{return dockState(null);}};
const save=s=>{try{globalThis.localStorage?.setItem(KEY(),JSON.stringify(s));}catch{/* хранилище недоступно — окно просто не запомнит состояние */}};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const warn=e=>ui.notifications?.warn(e?.message||String(e));

const GM_TOOLS=[
  {id:'gm',icon:'fa-solid fa-crown',label:'Режим ведущего',run:()=>import('../gm/ui.mjs').then(m=>m.openGMPanel())},
  {id:'parts',icon:'fa-solid fa-puzzle-piece',label:'Части системы',title:'Выключить наземный бой или глобальную карту',run:()=>import('../core/parts.mjs').then(m=>m.openParts())},
  {id:'auto',icon:'fa-solid fa-robot',label:'Автоматизация',title:'Тактические проверки, авто-урон по цели, реакции неписей',run:()=>import('../gm/automation.mjs').then(m=>m.openAutomation())},
  {id:'env',icon:'fa-solid fa-wind',label:'Среда сцены',title:'Вакуум, гравитация, газ, жара, дым',run:()=>openEnvironment()},
  {id:'day',icon:'fa-solid fa-sun',label:'Прошли сутки',title:'Лечение, усталость, урон характеристикам, игровое время',run:()=>import('../character/healing.mjs').then(m=>m.openTimeDialog(24))},
  {id:'time',icon:'fa-solid fa-hourglass-half',label:'Прошло время',title:'Часы, сутки, недели: лечение, длительный уход, отдых',run:()=>import('../character/healing.mjs').then(m=>m.openTimeDialog(null))},
  {id:'tokens',icon:'fa-solid fa-images',label:'Библиотека токенов',title:'Токены и портреты: бойцы, техника, корабли, станции',run:()=>import('../tokens/library.mjs').then(m=>m.openTokenLibrary())},
  {id:'session',icon:'fa-solid fa-flag-checkered',label:'Игровая сессия',title:'Начать новую, вернуть ресурсы «раз за сцену»',run:()=>import('../talents/session.mjs').then(m=>m.openSessionDialog())},
];

let el=null,state=null;
function section(id,title,body){
  const closed=state.closed.includes(id);
  return `<section class="kor-dock-sec${closed?' closed':''}" data-sec="${id}"><h4 data-toggle="${id}"><i class="fa-solid fa-caret-${closed?'right':'down'}"></i> ${esc(title)}</h4><div class="kor-dock-body">${body}</div></section>`;
}
function html(){
  const rows=battleRows(game.scenes?.contents||[],game.user,{journals:game.journal,viewedId:canvas?.scene?.id})
    .filter(r=>(r.kind!=='tactical'||partOn('ground'))&&(r.kind!=='strategy'||partOn('campaign')));
  const battles=rows.length?`<ul class="kor-dock-battles">${rows.map(r=>`<li class="${r.viewed?'viewed':''}${r.live?' live':''}">
      <i class="${r.icon}" title="${esc(r.label)}"></i><span class="name" title="${esc(r.name)}">${esc(r.name)}</span><span class="st">${esc(r.status)}</span>
      ${r.viewed?'<span class="here" title="Вы здесь"><i class="fa-solid fa-eye"></i></span>':`<button type="button" data-jump="${r.id}" title="Перейти на сцену"><i class="fa-solid fa-right-to-bracket"></i></button>`}</li>`).join('')}</ul>`
    :'<p class="kor-dock-empty">Нет битв вашей фракции.</p>';
  let body=section('dyn','Династии',`<button type="button" class="kor-dock-btn" data-act="factions"><i class="fa-solid fa-users"></i> Листы фракций</button>`)
    +section('battles',`Идущие битвы (${rows.length})`,battles);
  if(game.user.isGM)body+=section('gm','Ведущий',GM_TOOLS.map(t=>`<button type="button" class="kor-dock-btn" data-tool="${t.id}" title="${esc(t.title||t.label)}"><i class="${t.icon}"></i> ${esc(t.label)}</button>`).join(''));
  return `<header class="kor-dock-head" data-drag><i class="fa-solid fa-skull"></i><b>Коронус</b><button type="button" class="kor-dock-lang" data-act="lang" title="Язык интерфейса / Interface language">${uiLang()==='en'?'EN':'RU'}</button><button type="button" data-act="collapse" title="${state.collapsed?'Развернуть':'Свернуть'}"><i class="fa-solid fa-${state.collapsed?'chevron-up':'chevron-down'}"></i></button></header>
    <div class="kor-dock-content">${body}</div>`;
}
export function renderDock(){
  if(!game.ready&&!game.user)return;
  state??=load();
  if(!el){el=document.createElement('aside');el.id='kor-dock';document.body.appendChild(el);bind();}
  el.classList.toggle('collapsed',state.collapsed);
  el.style.left=`${state.left}px`;el.style.bottom=`${state.bottom}px`;
  const scroll=el.querySelector('.kor-dock-content')?.scrollTop||0;
  el.innerHTML=html();
  translateElement(el);
  const c=el.querySelector('.kor-dock-content');if(c)c.scrollTop=scroll;
}
let pending=null;
export function refreshDock(){if(pending)return;pending=setTimeout(()=>{pending=null;renderDock();},50);}

function bind(){
  el.addEventListener('click',ev=>{
    const b=ev.target.closest('button,[data-toggle]');if(!b||!el.contains(b))return;
    if(b.dataset.act==='collapse'){state.collapsed=!state.collapsed;save(state);return renderDock();}
    if(b.dataset.act==='factions'){try{openFactions();}catch(e){warn(e);}return;}
    if(b.dataset.act==='lang'){Promise.resolve().then(toggleLanguage).catch(warn);return;}
    if(b.dataset.toggle){const id=b.dataset.toggle;state.closed=state.closed.includes(id)?state.closed.filter(x=>x!==id):[...state.closed,id];save(state);return renderDock();}
    if(b.dataset.jump){const scene=game.scenes.get(b.dataset.jump);if(!scene)return warn('Сцена не найдена.');
      Promise.resolve(scene.view()).catch(warn);return;}
    if(b.dataset.tool){const t=GM_TOOLS.find(x=>x.id===b.dataset.tool);if(t)Promise.resolve().then(t.run).catch(warn);}
  });
  // Перетаскивание за заголовок; двойной щелчок по заголовку сворачивает.
  el.addEventListener('pointerdown',ev=>{
    const head=ev.target.closest('[data-drag]');if(!head||ev.target.closest('button')||ev.button!==0)return;
    const start={x:ev.clientX,y:ev.clientY,left:state.left,bottom:state.bottom};let moved=false;
    const move=e=>{const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.abs(dx)+Math.abs(dy)>3)moved=true;
      const w=el.offsetWidth,h=el.offsetHeight;
      state.left=Math.min(Math.max(0,start.left+dx),Math.max(0,window.innerWidth-w));
      state.bottom=Math.min(Math.max(0,start.bottom-dy),Math.max(0,window.innerHeight-h));
      el.style.left=`${state.left}px`;el.style.bottom=`${state.bottom}px`;};
    const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);if(moved)save(state);};
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);
  });
  el.addEventListener('dblclick',ev=>{if(ev.target.closest('[data-drag]')&&!ev.target.closest('button')){state.collapsed=!state.collapsed;save(state);renderDock();}});
}

Hooks.once('ready',()=>{
  renderDock();
  for(const h of ['createScene','updateScene','deleteScene','canvasReady','createToken','deleteToken','updateJournalEntry'])Hooks.on(h,refreshDock);
});
