import {partOn} from '../core/parts.mjs';
// Панель стратегической карты: вкладки «Армии», «Герои», «Поиск», «Регион», «Ведущий».
// Карта рисуется и при закрытой или свёрнутой панели.
import * as TU from './turn.mjs';
import {canGarrison,detainRule,militaryPercent,mutinyAllowed,canRetrain,madmenLevel,surveyTurns} from './relation-effects.mjs';
import * as RE from './relation-effects.mjs';
import * as GA from './garrison.mjs';
import * as ST from './start.mjs';
import * as MM from './map-morale.mjs';
import * as RO from './region-order.mjs';
import * as OM from './omens.mjs';
import {astartesAllied,isAstartesUnit} from '../factions/scripts/relations.mjs';
const fdata=jid=>game.journal.get(jid)?.getFlag('koronus','data')||{};
const detainOk=jid=>!!detainRule(game.journal.get(jid)?.getFlag('koronus','data')||{});
const garrisonAllowed=jid=>{const j=game.journal.get(jid);return canGarrison(j?.getFlag('koronus','data')||{});};
import {strategyRequest,mapOf,dynasties,myJids,forceOf,participants,colorOf,rosterFor,jidName,BUILDINGS,MOD,cycleIndex,ROLES,ACTIONS,BUILD_CHOICES,POI_TYPES,factionArmyMods,garrisonPriceFn} from './runtime.mjs';
import {REGION_FEATURES,regionHas,fortLevelOf,secondBuilding} from './map.mjs';
import * as G from '../factions/scripts/ground.mjs';
import {TERRAIN,TERRAIN_KEYS,armyMP,armyMoveClass,unitKind} from './terrain.mjs';
import {fitGrid,distance} from './hexgrid.mjs';
import {planRoute,reachableThisTurn,regionOfHex,pathTurns} from './map.mjs';
import {armySize,visibleHexes,factionIncome,supplyWindow,nextSupplyTurn} from './turn.mjs';
const ftype=j=>(j?.getFlag?.(MOD,'data')||{}).factionType||'rogue-trader';
const isTrader=j=>ftype(j)==='rogue-trader';
import {terrainFromPixels,scenePixels} from './imagemap.mjs';
import {drawStrategy,clearStrategy,setTextureListener} from './overlay.mjs';
import {UNIT_TYPES} from '../battle/scripts/rules.mjs';
import {startTactical,finishTactical,readTacticalResult,LINK} from './tactical.mjs';
import {heroActions,heroPassive,canAct,isWounded,PASSIVES,SKILL_LABEL,armyMods,heroStatus,heroImage} from './heroes.mjs';
import {candidates,visionMod,clockOf,secretOf} from './signal.mjs';
import {orbitOf,finaleOf,canLand,jammedRegions,contested,scanReadyIn,STANCES,artifactHex,canEvacuate} from './orbit.mjs';
import {chainOf,PUNITIVE,turnUndoOf,dynastyIncome} from './runtime.mjs';
import {shipsOf} from '../factions/scripts/fleets.mjs';
const {ApplicationV2,DialogV2}=foundry.applications.api;
/** Освящение Техножреца: отряд своей армии в гексе и одно улучшение. */
async function consecrateDialog(armies){
  const MC=await import('../battle/scripts/mechanicus.mjs');
  const units=armies.flatMap(a=>a.units.filter(u=>(Number(u.hp)||0)>0&&u.status!=='destroyed').map(u=>({a,u,why:MC.mechUpgradeOf(u)?`уже: ${MC.mechUpgradeOf(u).name}`:''})));
  if(!units.length){ui.notifications.warn('Нужна своя армия в гексе Техножреца.');return null;}
  const content=`<p>Одно улучшение сверх базы ростера на отряд. Цена ${MC.MECH_UPGRADE_COST} снабжения, не больше ${MC.MECH_CYCLE_LIMIT} отрядов за цикл.</p>
    <label>Отряд <select name="unit">${units.map(x=>`<option value="${x.a.id}:${x.u.id}" ${x.why?'disabled':''}>${esc(x.a.name)} — ${esc(x.u.name||'Отряд')}${MC.isVehicle(x.u)?' (техника)':''}${x.why?` (${esc(x.why)})`:''}</option>`).join('')}</select></label>
    <label>Улучшение <select name="upgrade">${MC.MECH_UPGRADES.map(m=>`<option value="${m.id}">${esc(m.name)} — ${esc(m.effect)}</option>`).join('')}</select></label>`;
  const r=await DialogV2.prompt({window:{title:'Освящение отряда'},content,ok:{label:'Освятить',callback:(ev,btn)=>({unit:btn.form.elements.unit.value,upgrade:btn.form.elements.upgrade.value})}}).catch(()=>null);
  if(!r?.unit)return null;const [armyId,unitId]=r.unit.split(':');return {armyId,unitId,upgrade:r.upgrade};
}
const esc=s=>foundry.utils.escapeHTML(String(s??''));
const btn=(op,icon,label,cls='',extra='')=>`<button type="button" class="kst-btn ${cls}" data-op="${op}" ${extra}><i class="fa-solid ${icon}"></i>${label?` ${esc(label)}`:''}</button>`;
const hex6=c=>'#'+Number(c??0x888888).toString(16).padStart(6,'0');
const CLASS_LABEL={foot:'пехота',vehicle:'техника',heavy:'тяжёлая техника',air:'авиация'};
const TABS=[['armies','Армии','fa-flag'],['heroes','Герои','fa-user-shield'],['defense','Оборона','fa-chess-rook'],['orbit','Орбита','fa-satellite'],['search','Поиск','fa-satellite-dish'],['region','Регион','fa-map-pin'],['gm','Ведущий','fa-crown']];
/** Справка о постройках (вкладка «Оборона»). */
const BUILDING_INFO={base:'Главная база: высадка, набор и снабжение армий фракции.',landing:'Посадочная площадка: высадка и набор под своей орбитой.',depot:'Склад: запасы снабжения региона.',
  fort:'Укрепление (1–5 ур.): гарнизон столицы региона по слотам уровня; на тактической карте — стены, которые рисует ведущий (зона «Стена укрепления»).',auspex:'Пеленгатор: +1 ступень пеленга владельцу за ход; герои в этом регионе могут делать «Пеленг сигнала».',
  retraining:'Переподготовка (Военные +3): +5 к навыку всей наземной армии династии.'};
/** Карты, которые идут вместе с системой. */
const READY_MAPS=[{name:'Вулканис — 26 регионов',path:'systems/koronus/strategy/maps/vulcanis.json'}];
const MODE_HINT={route:'Щёлкните гекс назначения — путь построится сам; номера — ходы. Щёлкните другой гекс, чтобы перестроить.',heroRoute:'Щёлкните гекс, куда идти герою.',
  paint:'Протяните мышью по гексам — местность меняется кистью.',regionPaint:'Протяните мышью — гексы переходят в выбранный регион.',capital:'Щёлкните гекс — он станет столицей выбранного региона.',
  river:'Щёлкните два соседних гекса — между ними появится или исчезнет река.',place:'Щёлкните гекс, куда поставить новую армию.',move:'Щёлкните гекс, куда переставить армию.',
  pick:'Щёлкните гекс, чтобы посмотреть регион.',fleetCourse:'Щёлкните соседний регион — флот перейдёт в его сектор за ход.',fleetPlace:'Щёлкните регион — флот встанет в его сектор.',sectorPaint:'Щёлкайте регионы — сектор орбиты переходит к выбранной фракции (или становится ничьим).',addRegion:'Щёлкните гекс — там будет столица нового региона.',tomb:'Щёлкните гекс склепа. Игроки его не видят.',
  poi:'Щёлкните гекс, где будет точка интереса.',heroTarget:'Выберите цель на карте: армию, героя или гекс (цели с красной каймой).'};
const groupUnits=units=>{const m=new Map();for(const u of units){const k=u.designId||u.templateId||u.name;const g=m.get(k)||m.set(k,{key:k,name:u.name||u.templateId,img:u.img,units:[]}).get(k);g.units.push(u);}return [...m.values()];};

/** Предупреждение в приказе: конечная точка вне снабжения (династии) или логистика орков/Хаоса. */
function supplyWarning(map,jid,a,hex){
  if(!map||!a||hex==null)return '';
  try{const type=fdata(jid)?.factionType;
    if(['orks','chaos'].includes(type)){const L=TU.logisticsAt(map,jid,hex);return L<0?`<p class="kst-note">⚠ Логистика в конце пути: ${L} — армия будет терять ${5*-L}% хитов за ход.</p>`:L===0?'<p class="kst-note">Логистика в конце пути: 0 — без лечения.</p>':'';}
    return TU.isSupplied(map,jid,{...a,hex})?'':'<p class="kst-note">⚠ Конечная точка вне снабжения: армия будет терять 3% хитов за ход.</p>';
  }catch{return '';}
}

class StrategyPanel extends ApplicationV2{
  static DEFAULT_OPTIONS={id:'kor-strategy-panel',classes:['kor-strategy-panel'],window:{title:'Стратегическая карта',resizable:true,minimizable:true,icon:'fa-solid fa-map-location-dot'},
    position:{width:440,height:'auto',top:70,left:110}};
  ui={tab:'armies',jid:null,mode:null,sel:null,heroSel:null,route:null,forced:false,brush:'p',regionId:null,riverA:-1,editor:false,grid:false,placeJid:'',paintBuf:null,zone:false,pickedHex:null,
    poiType:'ruins',heroAction:null,building:'fort',testTarget:'',fleetSel:null,orbitLayer:false,sectorJid:''};
  get scene(){return canvas?.scene;}
  get map(){return mapOf(this.scene);}
  /** Фракция, за которую действует и глазами которой смотрит пользователь. У ведущего «» — видно всё. */
  jid(){
    const own=myJids();
    if(game.user.isGM){if(this.ui.jid===null)this.ui.jid='';return this.ui.jid&&game.journal.get(this.ui.jid)?this.ui.jid:'';}
    if(!own.includes(this.ui.jid))this.ui.jid=own[0]||'';return this.ui.jid;
  }
  selArmy(){const jid=this.ui.sel?.jid;if(!jid)return null;const a=forceOf(jid).armies.find(x=>x.id===this.ui.sel.id);return a?{jid,a}:null;}
  selHero(){const jid=this.ui.heroSel?.jid;if(!jid)return null;const h=forceOf(jid).heroes.find(x=>x.id===this.ui.heroSel.id);return h?{jid,h}:null;}

  async _renderHTML(){
    const map=this.map,gm=game.user.isGM,parts=[];
    const link=this.scene?.getFlag(MOD,LINK);
    if(!map&&link)parts.push(this.battleSceneBlock(link));
    else if(!map){
      parts.push('<p class="kst-note">На этой сцене нет стратегической карты.</p>');
      if(gm)parts.push(`<section class="kst-gm">${btn('create','fa-wand-magic-sparkles','Создать карту на этой сцене')}${btn('import','fa-file-import','Вставить строку импорта')}${btn('newScene','fa-map','Новая сцена из строки импорта')}</section>
        <section class="kst-gm"><h4>Готовые карты</h4>${READY_MAPS.map(m=>btn('readyMap','fa-earth-europe',m.name,'',`data-path="${m.path}"`)).join('')}<p class="kst-note">Создаёт новую сцену с фоном и уже размеченными регионами.</p></section>
        <p class="kst-note">Своя карта: поставьте картинку планеты фоном сцены и нажмите «Создать карту» — система наложит гексы, распознает местность по цветам и разобьёт карту на регионы.</p>`);
    }else{
      const jid=this.jid(),len=Math.max(1,Number(map.cycle?.length)||10),left=len-(map.turn%len);
      parts.push(`<header class="kst-head"><b>${esc(map.name)}</b><span>Ход ${map.turn} · пополнение через ${left} · <i class="fa-solid fa-satellite-dish"></i> сигнал ${clockOf(map)}%</span>${btn('minimize','fa-window-minimize','','kst-mini','title="Свернуть панель — карта останется"')}</header>`);
      const options=gm?dynasties().map(j=>j.id):myJids();
      if(options.length>1||gm)parts.push(`<div class="kst-row"><select data-op="jid" class="kst-jid">${gm?`<option value="" ${!jid?'selected':''}>Ведущий — видно всё</option>`:''}${options.map(id=>`<option value="${id}" ${id===jid?'selected':''}>${gm?'Глазами: ':''}${esc(jidName(id))}</option>`).join('')}</select></div>`);
      if(jid)parts.push(this.factionBar(map,jid));
      parts.push(this.finaleBar(map,jid));
      const tabs=TABS.filter(([id])=>id!=='gm'||gm);if(!tabs.some(t=>t[0]===this.ui.tab))this.ui.tab='armies';
      parts.push(`<nav class="kst-tabs">${tabs.map(([id,label,icon])=>`<button type="button" data-op="tab" data-tab="${id}" class="${this.ui.tab===id?'on':''}"><i class="fa-solid ${icon}"></i> ${label}</button>`).join('')}</nav>`);
      if(this.ui.mode)parts.push(`<div class="kst-mode"><i class="fa-solid fa-hand-pointer"></i> ${esc(MODE_HINT[this.ui.mode]||'')} ${btn('cancelMode','fa-xmark','Отмена')}</div>`);
      const t=this.ui.tab;
      if(t==='gm')parts.push(this.gmTab(map));
      else if(t==='region')parts.push(this.regionTab(map,jid));
      else if(t==='orbit'&&!jid)parts.push(this.orbitTab(map,''));
      else if(!jid)parts.push('<p class="kst-note">Выберите фракцию вверху, чтобы управлять её армиями, героями и поиском.</p>');
      else if(t==='armies')parts.push(this.armiesTab(map,jid));
      else if(t==='heroes')parts.push(this.heroesTab(map,jid));
      else if(t==='orbit')parts.push(this.orbitTab(map,jid));
      else if(t==='search')parts.push(this.searchTab(map,jid));
      else if(t==='defense')parts.push(this.defenseTab(map,jid));
    }
    const el=document.createElement('div');el.className='kst';el.innerHTML=parts.join('');return el;
  }
  battleSceneBlock(link){
    const gm=game.user.isGM,src=game.scenes.get(link.mapSceneId),r=readTacticalResult(this.scene);
    return `<section class="kst-gm"><h4>Тактический бой стратегической карты</h4><p>${esc(src?.name||'карта удалена')}: ${link.sides.map(s=>esc(jidName(s.jid))).join(' против ')}</p>
      ${r?`<table class="kst-units"><tr><th>Сторона</th><th>В строю</th><th>Бегут</th><th>Потеряно</th></tr>${link.sides.map(s=>`<tr><td>${esc(jidName(s.jid))}</td><td>${r.strength[s.jid].alive}</td><td>${r.strength[s.jid].routed}</td><td>${r.strength[s.jid].lost}</td></tr>`).join('')}</table>`:''}
      ${gm?`<div class="kst-row">${btn('finishTactical','fa-flag-checkered','Записать итог в армии','primary')}${src?btn('toMap','fa-map','К стратегической карте'):''}</div>
      <p class="kst-note">Бой идёт по правилам Galactic Warfare в окне «Битва». Когда он закончится, нажмите «Записать итог»: хиты и потери уйдут в армии, проигравший отступит.</p>`:'<p class="kst-note">Итог боя записывает ведущий.</p>'}</section>`;
  }
  factionBar(map,jid){
    const f=forceOf(jid),data=game.journal.get(jid)?.getFlag(MOD,'data')||{};
    return `<div class="kst-faction" style="--c:${hex6(colorOf(map,jid))}"><div class="kst-chips"><i class="kst-dot"></i><b>${esc(jidName(jid))}</b>
      <span>снабжение <b>${Number(data.resources?.supplyPoints)||0}</b></span>${isTrader(game.journal.get(jid))?`<span>поставка <b>+${factionIncome(map,jid,undefined,dynastyIncome(jid))}</b></span><span>${(len=>supplyWindow(map.turn,len)?'<b>закупка открыта</b>':`закупка на ходу <b>${nextSupplyTurn(map.turn,len)}</b>`)(RE.cycleLengthFor(data,Math.max(1,Number(map.cycle?.length)||10)))}</span>`:''}<span>регионов <b>${map.regions.filter(r=>r.owner===jid).length}</b></span><span>ключей <b>${f.keys}</b></span></div>
      ${(c=>c.broken?`<p class="kst-warn"><i class="fa-solid fa-link-slash"></i> Цепочка снабжения оборвана: захвачена «${esc(c.at)}». Нет дохода из дома, набора и высадки из резерва, пока цепочку не восстановят.</p>`:'')(chainOf(map,jid))}
      <label class="kst-check"><input type="checkbox" data-op="ready" data-jid="${jid}" ${f.ready?'checked':''}> Приказы на ход отданы</label></div>`;
  }

  // ---------- вкладка «Армии» ----------
  armiesTab(map,jid){
    const f=forceOf(jid),gm=game.user.isGM,sel=this.ui.sel?.jid===jid?f.armies.find(a=>a.id===this.ui.sel.id):null;
    const bases=map.regions.filter(r=>r.capital>=0&&(gm||canLand(map,jid,r)));
    const list=f.armies.map(a=>{const state=[a.engaged?'⚔ в бою':'',OM.omenActive(a,map.turn)?`✦ ${a.omen.label}`:'',a.unsupplied?'⚠ вне снабжения: −3%/ход':'',a.logistics!=null?`логистика ${a.logistics}${a.logistics<0?` ⚠ −${5*-a.logistics}%/ход`:a.logistics>0?' · лечение 5%':''}`:'',a.penance?'покаяние':'',a.ambush?(a.ambush==='army'?'в засаде (командир)':'в засаде'):'',a.buffs?.litany?'литания':'',a.buffs?.storm?'штурм':'',a.buffs?.airDrop?'десант':'',a.church?.fury?'священная ярость':'',a.church?.bless?'благословение':'',a.order?.type==='explore'?'исследует':'',a.order?.path?.length?`идёт, ещё ${a.order.path.length} гекс.`:''].filter(Boolean).join(' · ');
      return `<div class="kst-army ${sel?.id===a.id?'on':''}" data-army="${a.id}" data-jid="${jid}"><span class="kst-emb" style="--c:${hex6(a.color??colorOf(map,jid))}">${a.img?`<img src="${esc(a.img)}">`:''}</span>
        <span><b>${esc(a.name)}</b><small>${armySize(a)} отр. · мораль ${MM.armyMorale(a)}% · ${armyMP(a,map)} оч. хода · ${CLASS_LABEL[armyMoveClass(a)]}${state?` · <em>${state}</em>`:''}</small></span></div>`;}).join('');
    const reserveAst=(fdata(jid).barracks?.reserve||[]).filter(isAstartesUnit).length;
    const orbital=reserveAst&&astartesAllied(fdata(jid))&&f.orbitalCycle!==cycleIndex(map)?`<div class="kst-row">${btn('orbitalReserve','fa-meteor',`Удар с орбиты из резерва (${reserveAst})`)}<small>Раз за цикл, в любой видимый гекс.</small></div>`:'';
    return `<section class="kst-tab">${orbital}<div class="kst-armies">${list||'<p class="kst-note">Армий нет. Соберите армию на своей базе.</p>'}</div>
      ${bases.length?`<div class="kst-row"><select data-base="${jid}">${bases.map(r=>`<option value="${r.id}">${esc(r.name)}${canLand(map,jid,r)?` · ${esc(BUILDINGS[r.building])}`:''}</option>`).join('')}</select>${btn('createArmy','fa-flag','Новая армия','',`data-jid="${jid}"`)}</div>`:'<p class="kst-note">Нет своей главной базы или посадочной площадки под своей орбитой — новые армии собирает ведущий.</p>'}
      ${sel?this.armyCard(map,jid,sel):''}</section>`;
  }
  armyCard(map,jid,a){
    const gm=game.user.isGM,r=regionOfHex(map,a.hex),others=forceOf(jid).armies.filter(x=>x.id!==a.id&&x.hex===a.hex);
    const poi=(map.pois||[]).find(p=>p.hex===a.hex&&(gm||p.discovered.includes(jid)));
    const heroes=forceOf(jid).heroes.filter(h=>h.attached===a.id),mods=armyMods(a,forceOf(jid).heroes,map.turn+1,factionArmyMods(jid));
    const omen=OM.omenActive(a,map.turn)?a.omen:null,bannerOk=madmenLevel(fdata(jid))>=3&&!omen&&forceOf(jid).bannerCycle!==cycleIndex(map);
    const route=this.ui.mode==='route'?this.ui.route:null;
    const groups=groupUnits(a.units).map(g=>{const hp=g.units.reduce((s,u)=>s+(Number(u.hp)||0),0),max=g.units.reduce((s,u)=>s+(Number(u.maxHp)||0),0);
      return `<details class="kst-group"><summary><span>${g.img?`<img src="${esc(g.img)}">`:''}<b>${esc(g.name)}</b> ×${g.units.length}</span><small>хиты ${hp}/${max} · ${esc(g.units[0].air?'Авиация':UNIT_TYPES[unitKind(g.units[0])]||'Другой')}</small></summary>
        ${g.units.map(u=>`<div class="kst-unit"><span>${esc(u.name)}</span>${gm?`<input type="number" class="kst-hp" data-hp="${u.id}" value="${u.hp}" min="0" max="${u.maxHp}">/${u.maxHp}`:`<span>${u.hp}/${u.maxHp}</span>`}</div>`).join('')}</details>`;}).join('');
    return `<div class="kst-army-card"><div class="kst-card-head"><span class="kst-emb big" style="--c:${hex6(a.color??colorOf(map,jid))}">${a.img?`<img src="${esc(a.img)}">`:''}</span>
        <span><b>${esc(a.name)}</b><small>${esc(r?.name||'')} · ${esc(TERRAIN[map.terrain[a.hex]]?.label||'')}${poi?` · ${esc(POI_TYPES[poi.type].label)} «${esc(poi.name)}»`:''}</small>
        ${heroes.length?`<small>Герои: ${heroes.map(h=>esc(h.name)).join(', ')}${Object.entries(mods).filter(([k,v])=>v&&k!=='mp'&&PASSIVES[k]).map(([k])=>` · ${PASSIVES[k]}`).join('')}${mods.mp?` · очки хода ${mods.mp>0?'+':''}${mods.mp}`:''}</small>`:''}</span></div>
      ${route?`<div class="kst-route">${route.length?`Путь: ${route.length} гекс., прибытие на ходу ${route.at(-1).turn+1}. Флажок на карте — цель.`:'До этой клетки дороги нет.'}
        <label class="kst-check"><input type="checkbox" data-op="forced" ${this.ui.forced?'checked':''}> форсированный марш (+1 очко, −5% хитов за ход)</label>${route.length?btn('sendOrder','fa-check','Отдать приказ','primary'):''}</div>`:''}
      ${omen?`<p class="kst-omen">✦ <b>${esc(omen.label)}</b>${omen.roll?` (d10 = ${omen.roll})`:''}: ${esc(omen.text)} <small>До хода ${omen.until} или до первой битвы.</small>${omen.reroll?btn('omenReroll','fa-dice','Перебросить (1 раз)'):''}${gm?btn('omenClear','fa-eraser','Снять'):''}</p>`:''}
      ${astartesAllied(fdata(jid))&&a.units.some(isAstartesUnit)&&!a.engaged&&forceOf(jid).orbitalCycle!==cycleIndex(map)?`<div class="kst-row">${btn('orbitalArmy','fa-meteor','Удар с орбиты')}<small>Раз за цикл: отряды ордена из этой армии — в любой видимый гекс.</small></div>`:''}
      ${bannerOk?`<div class="kst-row">${btn('omenBanner','fa-flag','Знамя безумцев')}<small>Раз за цикл: знамение по положительной таблице, с одним перебросом.</small></div>`:''}
      <div class="kst-row">${a.engaged?'<em>Армия в бою: приказы после итога битвы.</em>':`${btn('route','fa-route','Маршрут')}${btn('hold','fa-shield','Стоять')}${poi?btn('explore','fa-magnifying-glass','Исследовать'):''}`}</div>
      <div class="kst-groups">${groups||'<p class="kst-note">Отрядов нет.</p>'}</div>
      <div class="kst-row">${btn('split','fa-code-branch','Перебросить')}${others.length?btn('merge','fa-object-group','Объединить в гексе'):''}${btn('buy','fa-people-arrows','Резерв и набор')}${btn('style','fa-palette','Значок')}${btn('penance',a.penance?'fa-person-praying':'fa-hands-praying',a.penance?'Прекратить покаяние':'Покаяние',a.penance?'on':'')}${a.ambush?btn('ambushOff','fa-eye','Снять засаду','on'):!a.engaged?btn('ambushOn','fa-eye-slash','Засада'):''}${!a.units.length?btn('disband','fa-xmark','Распустить','danger'):''}</div>
      ${gm?`<div class="kst-row">${btn('move','fa-up-down-left-right','Переставить')}${btn('saveHp','fa-floppy-disk','Сохранить хиты')}${btn('removeArmy','fa-trash','Удалить','danger')}</div>`:''}</div>`;
  }

  // ---------- вкладка «Герои» ----------
  heroesTab(map,jid){
    const f=forceOf(jid),gm=game.user.isGM,sel=this.ui.heroSel?.jid===jid?f.heroes.find(h=>h.id===this.ui.heroSel.id):null;
    const data=game.journal.get(jid)?.getFlag(MOD,'data')||{},onMap=new Set(participants(map,this.scene.id).flatMap(j=>forceOf(j).heroes.map(h=>h.actorId)));
    const candidatesActors=[...new Set([data.leaderActorId,...(data.crewActorIds||[]),...game.actors.filter(a=>a.isOwner&&a.type==='acolyte').map(a=>a.id)])].map(id=>game.actors.get(id)).filter(a=>a&&(gm||a.isOwner)&&!onMap.has(a.id));
    const list=f.heroes.map(h=>`<div class="kst-army ${sel?.id===h.id?'on':''}" data-hero="${h.id}" data-jid="${jid}"><span class="kst-emb" style="--c:#e8d27a">${heroImage(h)?`<img src="${esc(heroImage(h))}">`:''}</span>
      <span><b>${esc(h.name)}</b><small>${esc(h.styleName||ROLES[h.role].label)}${heroStatus(h,map.turn)?` · <em>${esc(heroStatus(h,map.turn))}</em>`:''}${h.actedTurn===map.turn?' · действовал':''}${h.attached?` · с армией «${esc(f.armies.find(a=>a.id===h.attached)?.name||'')}»`:''}</small></span></div>`).join('');
    const actionOpts=Object.entries(ACTIONS).map(([k,v])=>`<option value="${k}">${esc(v.label)}</option>`).join('');
    return `<section class="kst-tab"><div class="kst-armies">${list||'<p class="kst-note">Героев нет. Героем становится персонаж игрока: он ходит по карте, раз в ход выполняет действие тестом навыка из своего листа и усиливает армию, к которой присоединён. Герои не погибают — раненые пропускают ходы.</p>'}</div>
      <details class="kst-editor"><summary>Вывести героя на карту</summary><div class="kst-form">
        <label>Персонаж <select name="heroActor">${candidatesActors.map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('')||'<option value="">— нет доступных персонажей —</option>'}</select></label>
        <label>Имя на карте (пусто — как у персонажа) <input name="heroName" placeholder="например, Пиромант"></label>
        <label>Стиль <select name="heroRole"><option value="">— как в листе фракции (вкладка «Герои») —</option>${Object.entries(ROLES).filter(([,v])=>v.style).map(([k,v])=>`<option value="${k}">${esc(v.label)} — ${[...v.actions.map(a=>ACTIONS[a].label.toLowerCase()),...(v.passive?[PASSIVES[v.passive].split(':')[0].toLowerCase()]:[])].join(', ')}</option>`).join('')}${(fdata(jid)?.styleTemplates||[]).map(t=>`<option value="tpl:${esc(t.id)}">${esc(t.name)} (шаблон) — ${[...t.actions.map(a=>ACTIONS[a]?.label.toLowerCase()||a),...(t.passive?[PASSIVES[t.passive]?.split(':')[0].toLowerCase()]:[])].join(', ')}</option>`).join('')}${game.user.isGM?'<option value="custom">Своя роль (ведущий) — любые 3 действия</option>':''}</select></label>
        ${game.user.isGM?'':'<!--'}<div class="kst-row"><small>Своя роль (ведущий):</small>${[0,1,2].map(i=>`<select name="heroAct${i}"><option value="">—</option>${actionOpts}</select>`).join('')}<select name="heroPassive"><option value="">без бонуса армии</option>${Object.entries(PASSIVES).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('')}</select></div>${game.user.isGM?'':'-->'}
        ${btn('heroAdd','fa-user-plus','Вывести на базу','primary')}<p class="kst-note">Герой появляется на главной базе или посадочной площадке фракции. Герои, нанятые через отношения (сслифы, эльдары, крут-разведчик, садист, джокаэро), получают свою особую роль сами.</p></div></details>
      ${sel?this.heroCard(map,jid,sel):''}</section>`;
  }
  heroCard(map,jid,h){
    const gm=game.user.isGM,f=forceOf(jid),here=f.armies.filter(a=>a.hex===h.hex&&a.units.length),cycle=cycleIndex(map),r=regionOfHex(map,h.hex);
    const opts={slot:G.factionTraits(game.journal.get(jid))?.dataTheft?'rt3':null,auspex:r?.building==='auspex'&&r.owner===jid},acts=heroActions(h,opts).map(k=>{const a=ACTIONS[k],why=canAct(h,k,map.turn,cycle,opts);
      return `<div class="kst-action"><div><b>${esc(a.label)}</b><small>${esc(a.stat==='bs'?'Дальний бой':a.noTest?'без теста':a.skills.map(s=>SKILL_LABEL[s]||s).join(' / '))}${a.mod?` · ${a.mod>0?'+':''}${a.mod}`:''}${a.range?` · до ${a.range} гекс.`:''}</small><small>${esc(a.text)}</small></div>
        ${k==='build'?`<select data-op="building">${Object.entries(BUILD_CHOICES).filter(([b])=>b!=='retraining'||canRetrain(fdata(jid))).map(([b,l])=>`<option value="${b}" ${this.ui.building===b?'selected':''}>${esc(l)}</option>`).join('')}</select>`:''}
        ${btn('heroAct','fa-dice-d20','',why?'':'primary',`data-action="${k}" ${why?`disabled title="${esc(why)}"`:''}`)}</div>`;}).join('');
    return `<div class="kst-army-card"><div class="kst-card-head"><span class="kst-emb big" style="--c:#e8d27a">${heroImage(h)?`<img src="${esc(heroImage(h))}">`:''}</span>
        <span><b>${esc(h.name)}</b><small>${esc(h.styleName||ROLES[h.role].label)} · ${esc(r?.name||'')}${heroPassive(h)?` · армии: ${esc(PASSIVES[heroPassive(h)])}`:''}</small>${isWounded(h,map.turn)?`<small><em>Ранен до хода ${h.woundedUntil}</em></small>`:''}</span></div>
      ${h.survey?`<p class="kst-note">🔎 Изучает «${esc(map.regions.find(x=>x.id===h.survey.region)?.name||'регион')}»: готово к ходу ${h.survey.ready} (сейчас ${map.turn}). ${btn('surveyCancel','fa-xmark','Прервать')}</p>`:r&&!(r.surveyed||[]).includes(jid)?`<p class="kst-note">«${esc(r.name)}» не изучен: «Изучить регион» — ${surveyTurns(fdata(jid))} ход.</p>`:''}
      ${h.spy?`<p class="kst-note">🕵 Шпион в ${h.spy.armyId?'армии':'городе'} «${esc(h.spy.name||'')}». ${btn('spyRecall','fa-person-walking-arrow-right','Отозвать')}</p>`:''}${h.dig?`<p class="kst-note">⛏ Раскопки до хода ${h.dig.ready}.</p>`:''}
      <div class="kst-row">${btn('heroRoute','fa-route','Маршрут')}${h.attached?btn('heroDetach','fa-link-slash','Отсоединить от армии'):here.length?`<select data-attach>${here.map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select>${btn('heroAttach','fa-link','Присоединить')}`:''}${btn('heroEdit','fa-pen','Изменить')}</div>
      <h4>Действия · раз в ход</h4>${acts}
      ${gm?`<div class="kst-row"><label>Цель теста вручную <input type="number" data-op="testTarget" value="${esc(this.ui.testTarget)}" min="1" max="99" style="width:60px"></label>${detainOk(jid)?btn('heroDetain','fa-handcuffs','Задержать (Арбитрес)'):''}${btn('heroWound','fa-kit-medical',isWounded(h,map.turn)?'Вылечить':'Ранить на 2 хода')}${btn('heroRemove','fa-trash','Убрать','danger')}</div>
        <p class="kst-note">Пустая цель — навык из листа персонажа. Участие героя в тактическом бою — по решению ведущего.</p>`:''}</div>`;
  }

  // ---------- артефакт ----------
  finaleBar(map,jid){
    const fin=finaleOf(map);if(!fin.opened&&!fin.artifact)return '';
    const forces=participants(map,this.scene.id).map(j=>({jid:j,...forceOf(j)})),a=fin.artifact,car=a?.carrier;
    const who=car?`${esc(jidName(car.jid))}${car.kind==='hero'?' (герой)':''}`:'лежит на земле',r=regionOfHex(map,artifactHex(map,forces));
    const why=jid&&car?.jid===jid?canEvacuate(map,forces,jid):'x';
    return `<div class="kst-finale"><i class="fa-solid fa-gem"></i> ${fin.evacuated?`<b>Артефакт вывезен: ${esc(jidName(fin.evacuated.jid))}, ход ${fin.evacuated.turn}.</b>`:`Склеп ${fin.opened?'вскрыт':'запечатан'} · артефакт: <b>${who}</b>${r?` в «${esc(r.name)}»`:''}`}
      ${!fin.evacuated&&jid&&car?.jid===jid?(why?`<small>${esc(why)}</small>`:btn('evacuate','fa-rocket','Эвакуировать на орбиту','primary')):''}</div>`;
  }
  // ---------- вкладка «Орбита» ----------
  orbitTab(map,jid){
    const o=orbitOf(map),gm=game.user.isGM,jam=jammedRegions(map),rn=id=>map.regions.find(r=>r.id===id)?.name||'—';
    const mine=Object.entries(o.fleets).filter(([,e])=>!jid||e.jid===jid);const sel=this.ui.fleetSel&&o.fleets[this.ui.fleetSel]&&mine.some(([id])=>id===this.ui.fleetSel)?this.ui.fleetSel:null;
    const counts={};for(const j of Object.values(o.sectors))counts[j]=(counts[j]||0)+1;
    const list=mine.map(([id,e])=>`<div class="kst-army ${sel===id?'on':''}" data-fleet="${id}"><span class="kst-emb" style="--c:${hex6(colorOf(map,e.jid))}"><i class="fa-solid fa-shuttle-space"></i></span>
      <span><b>${esc(e.name)}</b><small>${e.ships} кор. · ${e.region?`сектор «${esc(rn(e.region))}»`:'<em>вне секторов — ведущий ставит</em>'}${!jid?` · ${esc(jidName(e.jid))}`:''}${e.engaged?' · <em>⚔ бой</em>':''}${e.order?` · курс на «${esc(rn(e.order))}»`:''} · ${esc(STANCES[e.stance])}</small></span></div>`).join('');
    let card='';
    if(sel){const e=o.fleets[sel],ready=scanReadyIn(map,e),same=mine.filter(([id,x])=>id!==sel&&x.region===e.region&&x.jid===e.jid);
      card=`<div class="kst-army-card"><b>${esc(e.name)}</b>
        <div class="kst-row">${e.engaged?'<em>Флот в бою: приказы после итога ведущего.</em>':`${btn('fleetCourse','fa-route','Курс')}${e.order?btn('fleetHold','fa-anchor','Стоять'):''}`}
          <select data-op="stance">${Object.entries(STANCES).map(([k,v])=>`<option value="${k}" ${e.stance===k?'selected':''}>${esc(v)}</option>`).join('')}</select></div>
        <div class="kst-row">${btn('fleetScan','fa-satellite-dish',ready?`Скан через ${ready} ход.`:'Скан с орбиты','',ready||e.engaged||jam.has(e.region)?'disabled':'')}${btn('fleetSplit','fa-code-branch','Разделить')}${same.length?`<select data-merge>${same.map(([id,x])=>`<option value="${id}">${esc(x.name)}</option>`).join('')}</select>${btn('fleetMerge','fa-object-group','Влить в')}`:''}${gm?btn('fleetPlace','fa-up-down-left-right','Поставить'):''}</div>
        <p class="kst-note">Флот за ход проходит в соседний сектор и занимает его; сектор остаётся вашим и после ухода. Пришедший флот (захват) отступить не может. Стоящий выбирает заранее: защищать сектор или отойти в соседний свой без боя. Из сектора над главной базой отступать некуда.</p></div>`;}
    const battles=o.battles.filter(b=>b.status==='pending'&&(!jid||b.sides.some(x=>x.jid===jid)));
    return `<section class="kst-tab"><label class="kst-check"><input type="checkbox" data-op="orbitLayer" ${this.ui.orbitLayer?'checked':''}> показывать орбиту на карте и на других вкладках</label>
      <div class="kst-readies">${Object.entries(counts).map(([j,n])=>`<span class="kst-ready on" style="--c:${hex6(colorOf(map,j))}">${esc(jidName(j))}: ${n} сект.</span>`).join('')||'<em>Секторы никому не принадлежат.</em>'}</div>
      ${jam.size?`<p class="kst-warn"><i class="fa-solid fa-tower-broadcast"></i> Помехи склепа: ${[...jam].map(id=>esc(rn(id))).join(', ')} — ни высадки, ни взлёта с площадок, ни скана.</p>`:''}
      <div class="kst-armies">${list||'<p class="kst-note">Флотов на орбите нет. На орбиту попадают армии флота фракции, стоящие в системе этой планеты (раздел «Флот» → «Армии»). Новый флот появляется над главной базой.</p>'}</div>${card}
      ${battles.length?`<div class="kst-battles"><h4>Бои на орбите</h4>${battles.map(b=>`<div class="kst-battle"><span>«${esc(rn(b.region))}»: ${b.sides.map(x=>esc(jidName(x.jid))).join(' × ')}</span>${gm?btn('orbitBattle','fa-flag-checkered','Итог','',`data-id="${b.id}"`):'<em>ждёт ведущего</em>'}</div>`).join('')}
        ${gm?'<p class="kst-note">Бой ведущий проводит в режиме «Космическая битва» с флотами этих фракций, затем вписывает итог: проигравшие отходят в соседний свой сектор, иначе покидают орбиту.</p>':''}</div>`:''}
      ${gm?`<details class="kst-editor"><summary>Орбита: ведущему</summary>
        <div class="kst-row">${btn('orbitSync','fa-arrows-rotate','Обновить флоты')}<select data-op="sectorJid"><option value="">ничей</option>${dynasties().map(j=>`<option value="${j.id}" ${this.ui.sectorJid===j.id?'selected':''}>${esc(j.name)}</option>`).join('')}</select>${btn('sectorPaint','fa-paintbrush','Секторы')}</div>
        <table class="kst-units"><tr><th>Фракция</th><th>Система планеты в маршруте</th></tr>${dynasties().map(j=>{const route=j.getFlag(MOD,'data')?.route||[];return `<tr><td>${esc(j.name)}</td><td><select data-link="${j.id}"><option value="">текущая система</option>${route.map(n=>`<option value="${n.id}" ${o.links[j.id]===n.id?'selected':''}>${esc(n.name)}</option>`).join('')}</select></td></tr>`;}).join('')}</table>
        <div class="kst-row"><label>Скан раз в, ходов <input type="number" data-scan-cd min="1" value="${o.scanCooldown}" style="width:50px"></label><label>Длится, ходов <input type="number" data-scan-dur min="1" value="${o.scanDuration}" style="width:50px"></label>
          <label class="kst-check"><input type="checkbox" data-chain ${o.chain?'checked':''}> учитывать цепочку снабжения</label>${btn('orbitSettings','fa-floppy-disk','Сохранить')}</div>
        <p class="kst-note">На орбиту попадают армии флота, стоящие в выбранной системе маршрута фракции. Захват системы снабжения (статус «захвачена» в маршруте) обрывает цепочку: нет дохода из дома, набора и высадки из резерва.</p></details>`:''}</section>`;
  }

  // ---------- вкладка «Поиск» ----------
  searchTab(map,jid){
    const f=forceOf(jid),aw=clockOf(map);
    return `<section class="kst-tab"><div class="kst-clock"><span>Пробуждение склепа</span><div class="kst-bar"><i style="width:${aw}%"></i></div><b>${aw}%</b></div>
      <p class="kst-note">Чем сильнее пробуждение, тем точнее замеры. Ступени пеленга (15 на этап) дают: герои («Пеленг сигнала» раз в 10 ходов на героя; без навыка роли — только в регионе со своим пеленгатором), пеленгаторы в ваших регионах (+1 за ход), «Допрос пленных» после победы. Руины и эхо-места («Исследовать») дают улики. Найденный ключ склепа сразу завершает текущий этап пеленга.</p>
      <label class="kst-check"><input type="checkbox" data-op="zone" ${this.ui.zone?'checked':''}> показать зону поиска на карте (красным — где склепа точно нет)</label>
      <div class="kst-signal">${f.signal.map(m=>`<label class="kst-check"><input type="checkbox" data-signal="${m.id}"> <span>ход ${m.turn} · ${esc(m.text)}<small>${esc(m.by||'')}</small></span></label>`).join('')||'<p class="kst-note">Замеров пока нет.</p>'}</div>
      ${f.signal.length?`<div class="kst-row"><select data-share>${dynasties().filter(j=>j.id!==jid).map(j=>`<option value="${j.id}">${esc(j.name)}</option>`).join('')}</select>${btn('share','fa-share','Передать отмеченные')}${btn('forget','fa-eraser','Забыть отмеченные')}</div>
      <p class="kst-note">Передача — настоящие замеры. Можно продавать сведения или делиться с союзником — договоры остаются за игроками.</p>`:''}</section>`;
  }

  // ---------- вкладка «Оборона» ----------
  defenseTab(map,jid){
    const data=fdata(jid),pct=militaryPercent(data),forts=map.regions.filter(r=>r.owner===jid);
    const designs=G.barracksOf(foundry.utils.deepClone(data)).designs.map(d=>({d,t:G.templateById(d.templateId)})).filter(x=>x.t&&!G.isAir(x.t));
    const healed=Number(map.garrisonHealTurn?.[jid])===map.turn,price=garrisonPriceFn(jid);
    const ref=Object.entries(BUILDING_INFO).filter(([k])=>k!=='retraining'||canRetrain(data)).map(([k,v])=>`<p><b>${esc(BUILDINGS[k])}</b> — ${esc(v)}</p>`).join('');
    const levels=Object.entries(GA.FORT_SLOT_TEXT).map(([l,t])=>{const sl=GA.garrisonSlots(Number(l),pct);return `<tr><td>${l}</td><td>${esc(t)}</td><td>${Object.entries(sl).map(([k,n])=>`${esc(GA.SLOT_TYPES[k].label)} ${n}`).join(', ')}</td></tr>`;}).join('');
    const cards=forts.map(r=>{const use=GA.slotUsage(r,pct),units=GA.garrisonOf(r).units,plan=GA.supplyHealPlan(r,price);
      const rows=units.map(u=>`<div class="kst-unit"><span>${esc(u.name)} <small>${esc(GA.SLOT_TYPES[u.slot]?.label||'')}</small></span><span>${u.hp}/${u.maxHp} · мораль ${MM.unitMorale(u).pct}%</span>${btn('garrisonRemove','fa-xmark','','danger',`data-unit="${u.id}"`)}</div>`).join('');
      const free=Object.entries(use).filter(([,v])=>v.free>0);
      return `<div class="kst-army-card" data-fort="${r.id}"><b>${esc(r.name)}</b> · укрепление ${fortLevelOf(r)} ур.${secondBuilding(r)?` · ${esc(BUILDINGS[secondBuilding(r)])}`:''}${` · порядок ${RO.orderOf(r)}%`}${RO.taintOf(r)?` · скверна ${RO.taintOf(r)}%`:''}${r.rebellion?' · МЯТЕЖ':''}
        <p class="kst-note">${Object.entries(use).map(([k,v])=>`${esc(GA.SLOT_TYPES[k].label)}: ${v.used}/${v.max}`).join(' · ')}</p>
        <div class="kst-groups">${rows||'<p class="kst-note">Гарнизон пуст — поставьте свои проекты в слоты (бесплатно).</p>'}</div>
        ${units.length?`<div class="kst-row">${btn('garrisonPenance',r.penance?'fa-person-praying':'fa-hands-praying',r.penance?'Прекратить покаяние':'Покаяние гарнизона',r.penance?'on':'')}<small>−10% хитов и +5% морали за ход; +1 веры (не больше +3 за цикл).</small></div>`:''}
        ${free.length&&designs.length?`<div class="kst-row"><select data-gslot>${free.map(([k,v])=>`<option value="${k}">${esc(GA.SLOT_TYPES[k].label)} (свободно ${v.free})</option>`).join('')}</select>
          <select data-gdesign>${designs.map(({d,t})=>`<option value="${d.id}">${esc(d.name)} · ${esc(G.kindLabel(t))}</option>`).join('')}</select>${btn('garrisonAdd','fa-plus','В слот')}</div>`:''}
        ${plan.wounded?`<div class="kst-row">${btn('garrisonHeal','fa-kit-medical',`Снабжение: +10% недостающего за ${plan.cost}`,'',healed?'disabled title="Раз за ход — уже было"':'')}<small>Раненых ${plan.wounded}, недостаёт ${plan.missing} хит.; полное лечение ${plan.fullCost}.</small></div>`:''}</div>`;}).join('');
    return `<section class="kst-tab"><h4>Гарнизоны укреплений</h4>
      <p class="kst-note">Гарнизон — отдельная армия столицы региона: воюет, только когда атакуют столицу, сам или вместе с армиями. Слоты заполняются бесплатно вашими проектами подходящего типа. Враг видит только уровень укрепления. Лечение: 5% за ход само; кнопка «Снабжение» — раз за ход, один регион.${pct?` Отношения с Военными: ${pct>0?'+':''}${pct}% к численности слотов (вверх, минимум 1), морали гарнизона и стенам укрепления (вниз).`:''}</p>
      ${cards||'<p class="kst-note">У фракции нет регионов с укреплением на этой карте.</p>'}
      <details class="kst-editor"><summary>Справка: постройки и уровни укрепления</summary>${ref}
        <table class="kst-units"><tr><th>Ур.</th><th>Гарнизон</th><th>С учётом Военных</th></tr>${levels}</table>
        <p class="kst-note">Каждый следующий уровень укрепления строится на 1 ход дольше; максимум ${GA.MAX_FORT}. При потере региона укрепление падает до 1 уровня, гарнизон уничтожается.</p></details></section>`;
  }

  // ---------- вкладка «Регион» ----------
  regionTab(map,jid){
    const h=this.ui.pickedHex;
    let card='<p class="kst-note">Нажмите «Посмотреть регион» и щёлкните гекс на карте.</p>';
    if(h!=null){const r=regionOfHex(map,h),t=TERRAIN[map.terrain[h]];
      const pois=(map.pois||[]).filter(p=>regionOfHex(map,p.hex)?.id===r?.id&&(game.user.isGM||(jid&&p.discovered.includes(jid))));
      card=`<h4>${esc(r?.name||'Без региона')}</h4><p>Местность гекса: <b>${esc(t?.label)}</b>${r?` · владелец: <b>${esc(r.owner?jidName(r.owner):'ничей')}</b> · постройка: ${esc(BUILDINGS[r.building]||'нет')}${r.resource?` · ресурс: ${esc(r.resource)}`:''}`:''}</p>
        <p class="kst-note">Цена входа: пехота ${t?.cost.foot??'—'}, техника ${t?.cost.vehicle??'—'}, тяжёлая ${t?.cost.heavy??'—'}, авиация ${t?.cost.air??'—'} («—» — непроходимо).</p>${r?.notes?`<p>${esc(r.notes)}</p>`:''}
        ${r?`<p>Укрепление: уровень ${fortLevelOf(r)}. Следующий уровень строится дольше на 1 ход.${secondBuilding(r)?'':' Второй слот свободен.'}</p>`:''}
        ${r?.construction?`<p>🏗 Стройка: <b>${esc(BUILDINGS[r.construction.building]||r.construction.building)}</b> — готово к ходу ${r.construction.readyTurn} (сейчас ${map.turn}).${(game.user.isGM||r.owner===jid)?` ${btn('constructCancel','fa-xmark','Отменить')}`:''}</p>`:''}
        ${(r?.features||[]).length?`<p>${r.features.map(f=>`<span class="kst-tag" title="${esc(REGION_FEATURES[f]?.text||'')}">${esc(REGION_FEATURES[f]?.label||f)}</span>`).join(' ')}</p>`:''}
        ${r&&jid?`<p class="kst-note">${(r.surveyed||[]).includes(jid)?'Регион изучен вашей фракцией.':'Регион не изучен: «Изучить регион» может любой герой.'}</p>`:''}
        ${r&&r.owner&&r.owner!==jid&&!game.user.isGM?`<p class="kst-note">Гарнизон: видно только ${esc(GA.garrisonIntel(r))}. Состав узнаёт разведка героя (сообщает ведущий).</p>`:''}
        ${r&&r.owner&&(game.user.isGM||r.owner===jid)?`<p>🛡 Гарнизон: ${GA.garrisonAlive(r).length} отр. (вкладка «Оборона»).</p>`:''}
        ${game.user.isGM&&r?.owner?['astartes','mechanicus'].filter(by=>(fdata(r.owner).relations?.[by]?.level??0)<=-3&&!fdata(r.owner).relations?.[by]?.punitiveUsed).map(by=>`<div class="kst-row">${btn('punitive','fa-skull',PUNITIVE[by].label,'danger',`data-by="${by}"`)}<small>Раз за игру; предупреждение за 5–10 ходов.</small></div>`).join(''):''}
        ${(map.punitive||[]).filter(p=>p.region===r?.id&&['pending','orbit','intercept'].includes(p.status)&&(game.user.isGM||p.jid===jid)).map(p=>{const P=PUNITIVE[p.by||'astartes'];
          if(p.status==='pending')return `<p class="kst-omen">☠ ${esc(P.label)}: корабль «${esc(P.ship)}» к ходу ${p.arrive}.</p>`;
          const mine=p.jid===jid||game.user.isGM;
          return `<p class="kst-omen">☠ ${esc(P.label)}: «${esc(P.ship)}» ${p.status==='orbit'?'у системы — ждёт ответа династии':'перехватывается в космическом бою'}.</p>`
            +(p.status==='orbit'&&mine?`<div class="kst-row">${btn('punitiveIntercept','fa-shuttle-space','Перехватить','primary',`data-id="${p.id}" data-jid="${p.jid}"`)}${btn('punitiveAllow','fa-flag','Не мешать высадке','',`data-id="${p.id}" data-jid="${p.jid}"`)}</div>`:'')
            +(game.user.isGM?`<div class="kst-row">${btn('punitiveWon','fa-shield','Корабль отбит','',`data-id="${p.id}"`)}${btn('punitiveLost','fa-person-falling-burst','Высадка','danger',`data-id="${p.id}"`)}</div>`:'');}).join('')}
        ${game.user.isGM&&r?.owner&&mutinyAllowed(fdata(r.owner))?`<div class="kst-row">${btn('mutinyBuilding','fa-fire','Мятеж: потеря постройки','danger')}${btn('mutinyNeutral','fa-flag','Мятеж: регион ничейный','danger')}</div><p class="kst-note">Военные −3: раз за цикл.</p>`:''}
        ${r&&jid&&r.owner===jid&&!r.construction?`<div class="kst-row"><select data-build-pick>${Object.entries(BUILD_CHOICES).filter(([k])=>(k==='fort'?fortLevelOf(r)<GA.MAX_FORT:!secondBuilding(r))&&(k!=='retraining'||canRetrain(fdata(jid)))).map(([k,l])=>`<option value="${k}">${esc(l)}${k==='fort'?` → уровень ${fortLevelOf(r)+1}`:''}${map.buildCosts?.[k]?` (${map.buildCosts[k]} снабж.)`:''}</option>`).join('')}</select>${btn('construct','fa-trowel-bricks','Строить')}</div><p class="kst-note">Стройка идёт 2 хода (+1 за каждый следующий уровень укрепления). «Быстрая постройка» героя — сразу. Отношения с Администратумом удлиняют и удорожают стройку.</p>`:''}
        ${r&&jid&&!ST.baseOf(map,jid)?(()=>{const e=ST.startError(map,jid,r.id),late=!game.user.isGM&&(Number(map.turn)||0)>1&&!map.startOpen?.[jid];
          return late?'':e?`<p class="kst-note">Старт здесь нельзя: ${esc(e)}</p>`:`<div class="kst-row">${btn('startClaim','fa-flag','Выбрать стартовой базой','primary')}<small>Укрепление ${GA.MAX_FORT} ур., бесплатный гарнизон из базовых отрядов.</small></div>`;})():''}
        ${game.user.isGM&&r?.building==='base'&&r.owner&&map.starts?.[r.owner]?.region===r.id?`<div class="kst-row">${btn('startCancel','fa-rotate-left','Отменить старт','danger')}<small>Регион станет ничейным, игрок выберет заново.</small></div>`:''}
        ${r&&jid&&r.owner===jid&&garrisonAllowed(jid)?`<div class="kst-row">${(map.garrisons||{})[jid]?.region===r.id?'<span>🛡 Здесь гарнизон Арбитрес.</span>':btn('garrison','fa-shield-halved','Разместить гарнизон Арбитрес')}</div>`:''}
        ${(map.garrisons&&Object.entries(map.garrisons).filter(([,g])=>g.region===r?.id).map(([gj])=>`<p>🛡 Гарнизон Арбитрес фракции «${esc(jidName(gj))}»: чужие герои здесь −20 к тестам, в битвах +5 свежих отрядов Арбитрес.</p>`).join(''))||''}
        ${pois.map(p=>`<p>${POI_TYPES[p.type].icon} <b>${esc(p.name)}</b> — ${esc(POI_TYPES[p.type].label)}${jid&&p.explored.includes(jid)?' · исследовано':''}<br><small>${esc(POI_TYPES[p.type].text)}</small></p>`).join('')}`;}
    return `<section class="kst-tab"><div class="kst-row">${btn('pick','fa-magnifying-glass-location','Посмотреть регион')}<label class="kst-check"><input type="checkbox" data-op="grid" ${this.ui.grid?'checked':''}> сетка</label></div><div class="kst-region">${card}</div></section>`;
  }

  // ---------- вкладка «Ведущий» ----------
  gmTab(map){
    const ids=participants(map,this.scene.id),sec=secretOf(map);
    const ready=ids.map(j=>`<span class="kst-ready ${forceOf(j).ready?'on':''}" style="--c:${hex6(colorOf(map,j))}">${esc(jidName(j))}${forceOf(j).ready?' ✓':''}</span>`).join('');
    const battles=(map.battles||[]).filter(b=>b.status==='pending');
    const r=this.ui.regionId&&map.regions.find(x=>x.id===this.ui.regionId);
    return `<section class="kst-tab"><div class="kst-readies">${ready||'<em>На карте пока нет фракций.</em>'}</div>
      <div class="kst-row">${btn('resolve','fa-forward-step','Разрешить ход','primary')}${turnUndoOf(this.scene)?btn('undoTurn','fa-rotate-left',`Отменить ход ${turnUndoOf(this.scene).turn}`):''}${btn('intel','fa-eye','Обновить разведку')}${btn('settings','fa-sliders','Настройки')}</div>
      <div class="kst-row">${btn('export','fa-file-export','Экспорт')}${btn('import','fa-file-import','Импорт')}${btn('recreate','fa-wand-magic-sparkles','Пересоздать')}</div>
      <div class="kst-row"><select data-op="placeJid">${dynasties().map(j=>`<option value="${j.id}" ${this.ui.placeJid===j.id?'selected':''}>${esc(j.name)}</option>`).join('')}</select>${btn('place','fa-flag','Поставить армию')}</div>
      ${battles.length?`<div class="kst-battles"><h4>Битвы ждут итога · ${battles.length}</h4>${battles.map(b=>`<div class="kst-battle"><span>${esc(map.regions.find(x=>x.id===b.region)?.name||'Гекс '+b.hex)}: ${b.sides.map(s=>esc(jidName(s.jid))).join(' × ')}</span>
        ${b.tacticalSceneId&&game.scenes.get(b.tacticalSceneId)?btn('viewBattle','fa-eye','Сцена боя','',`data-scene="${b.tacticalSceneId}"`):b.sides.length===2?btn('tactical','fa-chess-rook','Тактический бой','primary',`data-id="${b.id}"`):''}${btn('battle','fa-flag-checkered','Итог вручную','',`data-id="${b.id}"`)}</div>`).join('')}</div>`:''}
      <details class="kst-editor" open><summary>Тайны и сигнал</summary>
        <div class="kst-row">${btn('tomb','fa-skull',sec.tomb>=0?'Перенести склеп':'Поставить склеп')}<span class="kst-note">${sec.tomb>=0?`склеп в «${esc(regionOfHex(map,sec.tomb)?.name||'гекс '+sec.tomb)}»${(sec.foundBy||[]).length?` · нашли: ${sec.foundBy.map(j=>esc(jidName(j))).join(', ')}`:''}`:'склеп не задан'}</span></div>
        <div class="kst-row"><label>Ступеней на этап пеленга <input type="number" data-signaldos min="1" max="20" value="${Number(map.signalDos)||3}" style="width:60px"></label>${btn('saveSignalDos','fa-floppy-disk','Сохранить')}<small>Пеленг в 3 этапа: 1 и 2 оставляют 4 региона, 3 — один.</small></div>
        <div class="kst-row"><label>Пробуждение, % <input type="number" data-awakening min="0" max="100" value="${clockOf(map)}" style="width:60px"></label>${btn('saveClock','fa-floppy-disk','Сохранить')}<label class="kst-check"><input type="checkbox" data-op="events" ${map.events?.enabled!==false?'checked':''}> события планеты каждый ход</label></div>
        <div class="kst-row"><select data-op="poiType">${Object.entries(POI_TYPES).map(([k,v])=>`<option value="${k}" ${this.ui.poiType===k?'selected':''}>${v.icon} ${esc(v.label)}</option>`).join('')}</select><input data-poi-name placeholder="название"><label class="kst-check"><input type="checkbox" data-poi-key> ключ</label>${btn('poi','fa-location-dot','Поставить')}</div>
        <div class="kst-signal">${(map.pois||[]).map(p=>`<div class="kst-battle"><span>${POI_TYPES[p.type]?.icon} ${esc(p.name)}${p.key?' · ключ':''}${p.taken?' · взято':''} <small>${esc(regionOfHex(map,p.hex)?.name||'')} · открыли: ${p.discovered.map(j=>esc(jidName(j))).join(', ')||'никто'}</small></span>${btn('poiRemove','fa-trash','','danger',`data-id="${p.id}"`)}</div>`).join('')||'<p class="kst-note">Точек интереса нет.</p>'}</div>
        <p class="kst-note">Мины на карте видны ведущему значком ✸. Склеп и неоткрытые точки игроки не видят.</p></details>
      ${this.finaleGm(map)}
      <details class="kst-editor" ${this.ui.editor?'open':''}><summary data-op="editor">Редактор карты</summary>
        <div class="kst-row"><select data-op="brush">${TERRAIN_KEYS.map(k=>`<option value="${k}" ${this.ui.brush===k?'selected':''}>${esc(TERRAIN[k].label)}</option>`).join('')}</select>${btn('paint','fa-paintbrush','Кисть')}</div>
        <div class="kst-row">${btn('river','fa-water','Река')}${btn('addRegion','fa-plus','Новый регион')}${btn('regrow','fa-arrows-rotate','Перестроить границы')}</div>
        <div class="kst-row"><select data-op="regionId"><option value="">— регион —</option>${map.regions.map(x=>`<option value="${x.id}" ${this.ui.regionId===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div>
        ${r?`<div class="kst-region-edit">
          <label>Название <input data-field="name" value="${esc(r.name)}"></label>
          <label>Владелец <select data-field="owner"><option value="">ничей</option>${dynasties().map(j=>`<option value="${j.id}" ${r.owner===j.id?'selected':''}>${esc(j.name)}</option>`).join('')}</select></label>
          <label>2-я постройка <select data-field="building">${Object.entries(BUILDINGS).filter(([k])=>k!=='fort').map(([k,v])=>`<option value="${k}" ${secondBuilding(r)===k?'selected':''}>${esc(v)}</option>`).join('')}</select></label>
          <label>Ресурс <input data-field="resource" value="${esc(r.resource)}"></label>
          <label>Заметки <textarea data-field="notes" rows="2">${esc(r.notes)}</textarea></label>
          <div class="kst-row"><small>Особенности:</small>${Object.entries(REGION_FEATURES).map(([k,v])=>`<label class="kst-check" title="${esc(v.text)}"><input type="checkbox" data-feature="${k}" ${regionHas(r,k)?'checked':''}> ${esc(v.label)}</label>`).join('')}</div>
          <label>Уровень укрепления <input data-field="fortLevel" type="number" min="1" max="${GA.MAX_FORT}" value="${fortLevelOf(r)}"></label>
          <label>Порядок, % <input data-field="order" type="number" min="-100" max="100" value="${RO.orderOf(r)}"></label><label>Скверна, % <input data-field="taint" type="number" min="0" value="${RO.taintOf(r)}"></label>
          <div class="kst-row">${btn('saveRegion','fa-floppy-disk','Сохранить')}${btn('regionPaint','fa-paintbrush','Кисть региона')}${btn('capital','fa-star','Столица')}${btn('deleteRegion','fa-trash','Удалить','danger')}</div></div>`:''}</details></section>`;
  }

  finaleGm(map){
    const fin=finaleOf(map),ids=participants(map,this.scene.id);
    const opts=ids.flatMap(j=>{const f=forceOf(j);return [...f.armies.filter(a=>a.units.length).map(a=>`<option value="${j}|army|${a.id}">${esc(jidName(j))}: ${esc(a.name)}</option>`),...f.heroes.map(h=>`<option value="${j}|hero|${h.id}">${esc(jidName(j))}: герой ${esc(h.name)}</option>`)];}).join('');
    return `<details class="kst-editor"><summary>Финал: склеп и артефакт</summary>
      <div class="kst-row">${btn('finaleOpen','fa-dungeon',fin.opened?'Запечатать склеп':'Вскрыть склеп',fin.opened?'':'primary')}${fin.artifact?btn('finaleDrop','fa-hand','Артефакт — на землю'):''}${fin.evacuated?`<em>Вывезен: ${esc(jidName(fin.evacuated.jid))}</em>`:''}</div>
      <div class="kst-row"><select data-give>${opts}</select>${btn('finaleGive','fa-gem','Отдать артефакт')}</div>
      <p class="kst-note">Взлом: ${fin.breach?`${esc(jidName(fin.breach.holder))} — ${fin.breach.progress}/${Math.max(1,Math.trunc(Number(map.breachTurns)||8))}`:'не начат'}${fin.inside?` · в склепе герои «${esc(jidName(fin.inside.jid))}» (${fin.inside.held}/2${fin.inside.trapped?', заперты':''})`:''}${fin.breach?.post?` · гарнизон у склепа ${fin.breach.post.fortLevel} ур.`:''}</p>
      ${fin.inside?`<div class="kst-row"><select data-killer>${ids.filter(j=>j!==fin.inside.jid).map(j=>`<option value="${j}">${esc(jidName(j))}</option>`).join('')}</select>${btn('finaleKilled','fa-skull','Герои в склепе погибли — артефакт у них')}</div>`:''}
      <p class="kst-note">Как идёт вскрытие (волны, тесты, ключи) — решает ведущий. Кнопка «Вскрыть» кладёт артефакт в гекс склепа и включает помехи: в регионе склепа и соседних не работают посадочные площадки. Армия, оставшаяся одна в гексе с артефактом, подбирает его; при поражении носителя артефакт переходит победителю. Улететь можно с главной базы всегда или с посадочной площадки под своей орбитой.</p></details>`;
  }
  _replaceHTML(result,content){content.replaceChildren(result);
    for(const b of content.querySelectorAll('[data-op]'))b.addEventListener(b.tagName==='SELECT'||b.type==='checkbox'||b.type==='number'?'change':'click',ev=>this.act(ev,b));
    for(const el of content.querySelectorAll('[data-army]'))el.addEventListener('click',()=>this.select(el.dataset.jid,el.dataset.army));
    for(const el of content.querySelectorAll('[data-hero]'))el.addEventListener('click',()=>this.selectHero(el.dataset.jid,el.dataset.hero));
    for(const el of content.querySelectorAll('[data-fleet]'))el.addEventListener('click',()=>{this.ui.fleetSel=this.ui.fleetSel===el.dataset.fleet?null:el.dataset.fleet;this.render();});
    this.draw();
  }
  _onClose(o){super._onClose?.(o);this.ui.mode=null;this.ui.route=null;this.draw();}

  // ---------- карта ----------
  draw(){
    const map=this.map;if(!map)return clearStrategy();
    const gm=game.user.isGM,jid=this.jid(),all=!jid&&gm,owners={},armies=[],heroes=[];
    for(const j of dynasties())owners[j.id]=colorOf(map,j.id);
    const ids=participants(map,this.scene.id);
    const pushArmy=(j,a,own)=>{const route=own&&a.order?.path?.length?pathTurns(map,a):null;
      armies.push({id:a.id,jid:j,hex:a.hex,name:a.name,label:String(armySize(a)),color:a.color??colorOf(map,j),img:a.img,own,engaged:!!a.engaged,selected:this.ui.sel?.id===a.id,route,omen:OM.omenActive(a,map.turn)?(a.omen.good>0?'good':a.omen.good<0?'bad':'mixed'):''});};
    const pushHero=(j,h,own)=>{
      heroes.push({id:h.id,jid:j,hex:h.hex,name:h.name,img:heroImage(h),color:colorOf(map,j),own,wounded:isWounded(h,map.turn),selected:this.ui.heroSel?.id===h.id,route:own&&!h.attached&&h.order?.path?.length?h.order.path.map(x=>({hex:x})):null});};
    let fog=null,pois;
    if(all){for(const j of ids){const f=forceOf(j);for(const a of f.armies)if(armySize(a))pushArmy(j,a,true);for(const h of f.heroes)pushHero(j,h,true);}
      pois=(map.pois||[]).map(p=>({...p,secret:!p.discovered.length}));}
    else{const f=forceOf(jid);for(const a of f.armies)if(armySize(a))pushArmy(jid,a,true);for(const h of f.heroes)pushHero(jid,h,true);
      for(const x of f.intel?.armies||[])if(!armies.some(a=>a.id===x.id))armies.push({id:x.id,jid:x.jid,hex:x.hex,name:x.count?`${x.owner} · ${x.count} отр.`:x.owner,label:x.count?String(x.count):'?',color:x.color??colorOf(map,x.jid),img:x.img,own:false,omen:x.omen?'hidden':''});
      for(const x of f.intel?.heroes||[])heroes.push({id:x.id,jid:x.jid,hex:x.hex,name:x.name,img:x.img,color:colorOf(map,x.jid),own:false});
      for(const a of f.armies)a.mods=armyMods(a,f.heroes,map.turn,factionArmyMods(jid));
      fog=visibleHexes(map,jid,f.armies,{heroes:f.heroes,scouted:f.scouted.filter(x=>x.until>=map.turn).map(x=>x.hex),mod:visionMod(map)});
      pois=(map.pois||[]).filter(p=>p.discovered.includes(jid)||fog.has(p.hex));}
    const secrets=gm?{tomb:secretOf(map).tomb,mines:map.mines||[]}:{tomb:-1,mines:(map.mines||[]).filter(m=>m.jid===jid)};
    const view={map:this.ui.paintBuf?{...map,terrain:this.ui.paintBuf.terrain??map.terrain}:map,owners,armies,heroes,pois,secrets,fog,grid:this.ui.grid,editor:gm&&this.ui.editor,selectedRegion:this.ui.regionId,
      zone:this.ui.zone&&jid?candidates(map,forceOf(jid).signal):null,
      onArmy:a=>this.onArmy(a),onHero:h=>this.onHero(h)};
    const sel=this.selArmy();
    if(sel&&!sel.a.engaged){sel.a.mods=armyMods(sel.a,forceOf(sel.jid).heroes,map.turn+1,factionArmyMods(sel.jid));
      if(this.ui.mode==='route'){view.reach=reachableThisTurn(map,sel.a);if(this.ui.route){view.route=this.ui.route;view.routeFrom=sel.a.hex;}}
      else if(sel.a.order?.path?.length){view.route=pathTurns(map,sel.a);view.routeFrom=sel.a.hex;}
      view.routeColor=0xffd166;}
    const hs=this.selHero();
    if(hs&&this.ui.mode==='heroRoute'&&this.ui.route){view.route=this.ui.route;view.routeFrom=hs.h.hex;view.routeColor=0xe8d27a;}
    if(this.ui.mode==='heroTarget'&&hs){const def=ACTIONS[this.ui.heroAction],g=map.grid;view.targets=new Set([
      ...(def.target==='enemyArmy'?armies.filter(a=>!a.own&&a.jid!==hs.jid&&distance(g,a.hex,hs.h.hex)<=def.range).map(a=>a.id):[]),
      ...(def.target==='ownArmyNear'?armies.filter(a=>a.jid===hs.jid&&distance(g,a.hex,hs.h.hex)<=def.range).map(a=>a.id):[]),
      ...(def.target==='enemyHero'?heroes.filter(h=>h.jid!==hs.jid&&distance(g,h.hex,hs.h.hex)<=def.range).map(h=>h.id):[])]);}
    view.convoys=(map.convoys||[]).filter(c=>all||c.jid===jid||fog?.has?.(c.hex)).map(c=>({hex:c.hex,color:colorOf(map,c.jid),label:all||c.jid===jid?String(c.value):'',arrived:c.arrived}));
    {const fin=finaleOf(map),forces=participants(map,this.scene.id).map(j=>({jid:j,...forceOf(j)}));view.artifact=fin.evacuated?-1:artifactHex(map,forces);}
    if(this.ui.tab==='orbit'||this.ui.orbitLayer){const o=orbitOf(map),jam=jammedRegions(map),cap=id=>map.regions.find(r=>r.id===id)?.capital??-1;
      view.orbit={sectors:map.regions.filter(r=>r.capital>=0&&(o.sectors[r.id]||jam.has(r.id)||contested(map,r.id))).map(r=>({hex:r.capital,color:o.sectors[r.id]?colorOf(map,o.sectors[r.id]):null,contested:contested(map,r.id),jammed:jam.has(r.id)})),
        fleets:Object.entries(o.fleets).filter(([,e])=>e.region&&cap(e.region)>=0).map(([id,e])=>{const own=!jid||e.jid===jid;return {id,jid:e.jid,name:e.name,ships:e.ships,color:colorOf(map,e.jid),own,engaged:!!e.engaged,selected:this.ui.fleetSel===id,
          fromHex:cap(e.region),toHex:own&&e.order?cap(e.order):null};})};
      view.onFleet=f=>{if(!f.own)return;this.ui.tab='orbit';this.ui.fleetSel=f.id;this.render();};}
    if(this.ui.mode)view.onHex=(h,ev)=>this.onHex(h,ev),view.drag=['paint','regionPaint'].includes(this.ui.mode);
    drawStrategy(view);
  }
  onArmy(a){
    if(this.ui.mode==='heroTarget'){const hs=this.selHero(),own=ACTIONS[this.ui.heroAction]?.target==='ownArmyNear';
      if(own?a.jid===hs?.jid:(!a.own||a.jid!==hs?.jid))return this.heroAct(this.ui.heroAction,own?{armyId:a.id}:{jid:a.jid,armyId:a.id});return;}
    if(a.own)this.select(a.jid,a.id);
  }
  onHero(h){
    if(this.ui.mode==='heroTarget'){const hs=this.selHero();if(hs&&h.jid!==hs.jid)return this.heroAct(this.ui.heroAction,{jid:h.jid,heroId:h.id});return;}
    if(h.own){this.ui.tab='heroes';this.selectHero(h.jid,h.id);}
  }
  select(jid,id){this.ui.sel=this.ui.sel?.id===id?null:{jid,id};this.ui.tab='armies';if(['route'].includes(this.ui.mode))this.ui.mode=null;this.ui.route=null;this.render();}
  selectHero(jid,id){this.ui.heroSel=this.ui.heroSel?.id===id&&this.ui.tab==='heroes'?null:{jid,id};if(['heroRoute','heroTarget'].includes(this.ui.mode))this.ui.mode=null;this.ui.route=null;this.render();}
  async heroAct(action,target={}){
    const hs=this.selHero();if(!hs)return;this.ui.mode=null;
    try{await strategyRequest('heroAction',{sceneId:this.scene.id,jid:hs.jid,heroId:hs.h.id,action,target,testTarget:game.user.isGM&&this.ui.testTarget!==''?Number(this.ui.testTarget):undefined});}
    catch(e){ui.notifications.error(e.message);}this.render();
  }
  async onHex(h,ev){
    const map=this.map,mode=this.ui.mode,sceneId=this.scene.id;
    try{
      if(mode==='paint'||mode==='regionPaint'){
        if(ev.start)this.ui.paintBuf={hexes:new Set(),terrain:map.terrain};
        if(h>=0&&this.ui.paintBuf){this.ui.paintBuf.hexes.add(h);if(mode==='paint'){const t=[...this.ui.paintBuf.terrain];t[h]=this.ui.brush;this.ui.paintBuf.terrain=t.join('');}
          clearTimeout(this._t);this._t=setTimeout(()=>this.draw(),60);}
        if(ev.end&&this.ui.paintBuf){const hexes=[...this.ui.paintBuf.hexes];this.ui.paintBuf=null;
          if(hexes.length)await strategyRequest('paint',{sceneId,hexes,...(mode==='paint'?{terrain:this.ui.brush}:{regionId:this.ui.regionId||''})});}
        return;
      }
      if(h<0||ev.end)return;
      if(mode==='route'){const sel=this.selArmy();if(!sel)return;sel.a.mods=armyMods(sel.a,forceOf(sel.jid).heroes,map.turn+1);this.ui.route=planRoute(map,sel.a,sel.a.hex,h)||[];return this.render();}
      if(mode==='heroRoute'){const hs=this.selHero();if(!hs)return;const path=planRoute(map,{hex:hs.h.hex,units:[{kind:'infantry',hp:1,maxHp:1}]},hs.h.hex,h);
        this.ui.mode=null;this.ui.route=null;if(!path)throw new Error('Туда герою не пройти.');return strategyRequest('heroOrder',{sceneId,jid:hs.jid,heroId:hs.h.id,path:path.map(s=>s.hex)});}
      if(mode==='heroTarget')return this.heroAct(this.ui.heroAction,{hex:h,...(this.ui.heroAction==='mines'?{mineType:this.ui.mineType}:{})});
      if(mode==='fleetCourse'||mode==='fleetPlace'||mode==='sectorPaint'){const r=regionOfHex(map,h);if(!r)return;const e=orbitOf(map).fleets[this.ui.fleetSel];
        if(mode==='sectorPaint')return strategyRequest('orbitSector',{sceneId,regionId:r.id,jid:this.ui.sectorJid});
        this.ui.mode=null;if(!e)return this.render();
        if(mode==='fleetPlace')return strategyRequest('orbitPlace',{sceneId,fleetId:this.ui.fleetSel,regionId:r.id});
        return strategyRequest('orbitOrder',{sceneId,jid:e.jid,fleetId:this.ui.fleetSel,to:r.id});}
      if(mode==='orbital'){this.ui.mode=null;return strategyRequest('orbitalStrike',{sceneId,jid:this.jid(),armyId:this.ui.orbitalFrom||'',hex:h});}
      if(mode==='pick'){this.ui.pickedHex=h;this.ui.mode=null;this.ui.tab='region';return this.render();}
      if(mode==='place'){this.ui.mode=null;await strategyRequest('placeArmy',{sceneId,jid:this.ui.placeJid||dynasties()[0]?.id,hex:h});return;}
      if(mode==='move'){const sel=this.selArmy();this.ui.mode=null;if(sel)await strategyRequest('editArmy',{sceneId,jid:sel.jid,armyId:sel.a.id,hex:h});return;}
      if(mode==='capital'){this.ui.mode=null;await strategyRequest('region',{sceneId,regionId:this.ui.regionId,patch:{capital:h}});return;}
      if(mode==='addRegion'){this.ui.mode=null;const name=await askText('Новый регион','Название','Новый регион');if(name)await strategyRequest('region',{sceneId,add:{name,hex:h}});return;}
      if(mode==='tomb'){this.ui.mode=null;await strategyRequest('secret',{sceneId,tomb:h});return;}
      if(mode==='poi'){this.ui.mode=null;const el=this.element;await strategyRequest('poi',{sceneId,add:{hex:h,type:this.ui.poiType,name:el?.querySelector('[data-poi-name]')?.value||'',key:!!el?.querySelector('[data-poi-key]')?.checked}});return;}
      if(mode==='river'){if(this.ui.riverA<0){this.ui.riverA=h;ui.notifications.info('Теперь соседний гекс.');return;}
        const a=this.ui.riverA;this.ui.riverA=-1;await strategyRequest('river',{sceneId,a,b:h});return;}
    }catch(e){ui.notifications.error(e.message);}
  }
  setMode(m){this.ui.mode=this.ui.mode===m?null:m;this.ui.route=null;this.ui.riverA=-1;this.render();}

  // ---------- кнопки ----------
  async act(ev,b){
    const op=b.dataset.op,map=this.map,sceneId=this.scene?.id,sel=this.selArmy(),hs=this.selHero(),q=s=>this.element.querySelector(s);
    try{
      if(op==='minimize')return this.minimize();
      if(op==='tab'){this.ui.tab=b.dataset.tab;this.ui.mode=null;this.ui.route=null;return this.render();}
      if(op==='jid'){this.ui.jid=b.value;this.ui.sel=null;this.ui.heroSel=null;return this.render();}
      if(op==='cancelMode'){this.ui.mode=null;this.ui.route=null;return this.render();}
      if(op==='grid'){this.ui.grid=b.checked;return this.draw();}
      if(op==='zone'){this.ui.zone=b.checked;return this.draw();}
      if(op==='pick')return this.setMode('pick');
      if(op==='construct'){const r=regionOfHex(map,this.ui.pickedHex);const building=q('[data-build-pick]')?.value;await strategyRequest('construct',{sceneId,jid:this.ui.jid||myJids()[0],regionId:r?.id,building});return;}
      if(op==='constructCancel'){const r=regionOfHex(map,this.ui.pickedHex);await strategyRequest('construct',{sceneId,jid:r?.owner,regionId:r?.id,cancel:true});return;}
      if(op==='startClaim'){const r=regionOfHex(map,this.ui.pickedHex);await strategyRequest('startClaim',{sceneId,jid:this.ui.jid||myJids()[0],regionId:r?.id});return;}
      if(op==='startCancel'){const r=regionOfHex(map,this.ui.pickedHex);await strategyRequest('startCancel',{sceneId,jid:r?.owner});return;}
      if(op==='garrison'){const r=regionOfHex(map,this.ui.pickedHex);await strategyRequest('garrison',{sceneId,jid:r?.owner,regionId:r?.id});return;}
      if(op==='punitive'){const r=regionOfHex(map,this.ui.pickedHex);const n=await askText(PUNITIVE[b.dataset.by||'astartes'].label,'Через сколько ходов корабль у системы (5–10)','5');if(n==null)return;
        return strategyRequest('punitiveDeclare',{sceneId,jid:r?.owner,regionId:r?.id,turns:Number(n),by:b.dataset.by||'astartes'});}
      if(op==='punitiveIntercept'||op==='punitiveAllow')return strategyRequest('punitiveChoice',{sceneId,jid:b.dataset.jid,id:b.dataset.id,choice:op==='punitiveAllow'?'allow':'intercept'});
      if(op==='punitiveWon'||op==='punitiveLost')return strategyRequest('punitiveResult',{sceneId,id:b.dataset.id,won:op==='punitiveWon'});
      if(op==='mutinyBuilding'||op==='mutinyNeutral'){const r=regionOfHex(map,this.ui.pickedHex);if(!(await DialogV2.confirm({window:{title:'Мятеж'},content:`<p>«${esc(r?.name)}»: ${op==='mutinyNeutral'?'регион станет ничейным':'постройка будет потеряна'}. Раз за цикл.</p>`})))return;
        return strategyRequest('mutiny',{sceneId,regionId:r?.id,mode:op==='mutinyNeutral'?'neutral':'building'});}
      if(op==='garrisonAdd'){const row=b.closest('[data-fort]'),slot=row.querySelector('[data-gslot]')?.value,designId=row.querySelector('[data-gdesign]')?.value;
        return strategyRequest('garrisonAdd',{sceneId,jid:this.jid(),regionId:row.dataset.fort,slot,designId});}
      if(op==='garrisonRemove')return strategyRequest('garrisonRemove',{sceneId,jid:this.jid(),regionId:b.closest('[data-fort]').dataset.fort,unitId:b.dataset.unit});
      if(op==='garrisonPenance'){const id=b.closest('[data-fort]').dataset.fort,r=map.regions.find(x=>x.id===id);return strategyRequest('penance',{sceneId,jid:this.jid(),regionId:id,on:!r?.penance});}
      if(op==='garrisonHeal')return strategyRequest('garrisonHeal',{sceneId,jid:this.jid(),regionId:b.closest('[data-fort]').dataset.fort});
      if(op==='create'||op==='recreate')return createDialog(this.scene);
      if(op==='import'){const text=await askText('Импорт карты','Вставьте строку импорта (JSON)','',true);if(text)await strategyRequest('importMap',{sceneId,text});return;}
      if(op==='newScene'){const text=await askText('Новая сцена из импорта','Вставьте строку импорта (JSON)','',true);if(text)await strategyRequest('createScene',{text});return;}
      if(op==='readyMap'){const res=await fetch(b.dataset.path);if(!res.ok)throw new Error('Файл карты не найден в системе.');await strategyRequest('createScene',{text:await res.text()});return;}
      if(op==='export'){const text=await strategyRequest('exportMap',{sceneId});await game.clipboard?.copyPlainText?.(text);
        return DialogV2.prompt({window:{title:'Строка экспорта'},content:`<p>Строка скопирована в буфер обмена.</p><textarea readonly rows="8" style="width:100%">${esc(text)}</textarea>`,ok:{label:'Закрыть'}});}
      if(op==='finishTactical')return finishTactical(this.scene);
      if(op==='toMap')return game.scenes.get(this.scene.getFlag(MOD,LINK)?.mapSceneId)?.view();
      if(op==='ready')return strategyRequest('ready',{sceneId,jid:b.dataset.jid,on:b.checked});
      // ведущий
      if(op==='resolve'){const pend=(map.battles||[]).filter(x=>x.status==='pending').length;
        if(!(await DialogV2.confirm({window:{title:`Разрешить ход ${map.turn+1}?`},content:`<p>Все армии и герои двинутся одновременно по приказам. ${pend?`<b>Есть ${pend} битв без итога</b> — их армии останутся на месте.`:''}</p>`})))return;
        return strategyRequest('resolveTurn',{sceneId});}
      if(op==='intel')return strategyRequest('refreshIntel',{sceneId});
      if(op==='settings')return settingsDialog(this.scene,map);
      if(op==='placeJid'){this.ui.placeJid=b.value;return;}
      if(op==='place'){if(!this.ui.placeJid)this.ui.placeJid=b.closest('.kst-row').querySelector('select').value;return this.setMode('place');}
      if(op==='battle')return battleDialog(this.scene,map,map.battles.find(x=>x.id===b.dataset.id));
      if(op==='tactical'){if(!(await DialogV2.confirm({window:{title:'Тактический бой'},content:'<p>Создать гексовую сцену боя? Отряды обеих армий станут отрядами боя, игроки получат управление своей стороной, расстановка — автоматически.</p>'})))return;return startTactical(sceneId,b.dataset.id);}
      if(op==='viewBattle')return game.scenes.get(b.dataset.scene)?.view();
      if(op==='editor'){ev.preventDefault();this.ui.editor=!this.ui.editor;if(!this.ui.editor&&['paint','regionPaint','capital','river','addRegion'].includes(this.ui.mode))this.ui.mode=null;return this.render();}
      if(op==='brush'){this.ui.brush=b.value;return;}
      if(op==='regionId'){this.ui.regionId=b.value||null;return this.render();}
      if(['paint','regionPaint','capital','river','addRegion','tomb','poi'].includes(op)){if(['regionPaint','capital'].includes(op)&&!this.ui.regionId)throw new Error('Сначала выберите регион.');return this.setMode(op);}
      if(op==='poiType'){this.ui.poiType=b.value;return;}
      if(op==='poiRemove')return strategyRequest('poi',{sceneId,poiId:b.dataset.id,remove:true});
      if(op==='saveSignalDos')return strategyRequest('secret',{sceneId,signalDos:Number(q('[data-signaldos]')?.value)});
      if(op==='saveClock')return strategyRequest('secret',{sceneId,awakening:Number(q('[data-awakening]')?.value)});
      if(op==='events')return strategyRequest('secret',{sceneId,events:b.checked});
      if(op==='regrow'){if(await DialogV2.confirm({window:{title:'Перестроить границы?'},content:'<p>Гексы заново поделятся между регионами от их столиц. Ручная правка границ кистью пропадёт.</p>'}))return strategyRequest('regrow',{sceneId});return;}
      if(op==='saveRegion'){const box=b.closest('.kst-region-edit'),patch={};for(const el of box.querySelectorAll('[data-field]'))patch[el.dataset.field]=el.type==='number'?Number(el.value):el.value;
        patch.features=[...box.querySelectorAll('[data-feature]:checked')].map(el=>el.dataset.feature);
        return strategyRequest('region',{sceneId,regionId:this.ui.regionId,patch});}
      if(op==='deleteRegion'){if(await DialogV2.confirm({window:{title:'Удалить регион?'},content:'<p>Его гексы станут ничьими.</p>'})){const id=this.ui.regionId;this.ui.regionId=null;return strategyRequest('region',{sceneId,regionId:id,remove:true});}return;}
      // армии фракции
      if(op==='createArmy'){const regionId=q(`[data-base="${b.dataset.jid}"]`)?.value;const name=await askText('Новая армия','Название',`Армия ${forceOf(b.dataset.jid).armies.length+1}`);if(!name)return;return strategyRequest('createArmy',{sceneId,jid:b.dataset.jid,regionId,name});}
      // орбита и финал
      if(op==='orbitLayer'){this.ui.orbitLayer=b.checked;return this.draw();}
      if(op==='sectorJid'){this.ui.sectorJid=b.value;return;}
      if(['fleetCourse','fleetPlace','sectorPaint'].includes(op))return this.setMode(op);
      if(op==='orbitSync')return strategyRequest('orbitSync',{sceneId});
      if(op==='orbitSettings'){const links={};for(const el of this.element.querySelectorAll('[data-link]'))links[el.dataset.link]=el.value;
        return strategyRequest('orbitSettings',{sceneId,links,scanCooldown:q('[data-scan-cd]')?.value,scanDuration:q('[data-scan-dur]')?.value,chain:!!q('[data-chain]')?.checked});}
      if(op==='orbitBattle'){const bt=orbitOf(map).battles.find(x=>x.id===b.dataset.id);if(!bt)return;
        const r=await DialogV2.input({window:{title:'Итог боя на орбите'},content:`<div class="kst-form"><label>Победитель <select name="winner"><option value="">ничья — все остаются, бой продолжается позже</option>${bt.sides.map(x=>`<option value="${x.jid}">${esc(jidName(x.jid))}</option>`).join('')}</select></label>
          <p class="kst-note">Потери кораблей записываются в армии флота самой космической битвой. Здесь — только кто удержал сектор.</p></div>`,ok:{label:'Записать'}});
        if(!r)return;if(!r.winner)return;return strategyRequest('orbitBattle',{sceneId,battleId:bt.id,winner:r.winner});}
      if(op==='finaleOpen')return strategyRequest('finale',{sceneId,opened:!finaleOf(map).opened});
      if(op==='finaleDrop')return strategyRequest('finale',{sceneId,drop:-1});
      if(op==='finaleKilled'){const v=q('[data-killer]')?.value;if(!v)return;return strategyRequest('finale',{sceneId,killedBy:v});}
      if(op==='finaleGive'){const v=q('[data-give]')?.value;if(!v)throw new Error('Нет армий и героев на карте.');const [gj,kind,id]=v.split('|');return strategyRequest('finale',{sceneId,give:{jid:gj,kind,id}});}
      if(op==='evacuate'){if(!(await DialogV2.confirm({window:{title:'Эвакуировать артефакт?'},content:'<p>Носитель поднимет артефакт на орбиту — гонка окончится.</p>'})))return;return strategyRequest('evacuate',{sceneId,jid:this.jid()});}
      {const fs=this.ui.fleetSel,e=fs&&orbitOf(map).fleets[fs];
        if(e){const fb={sceneId,jid:e.jid,fleetId:fs};
          if(op==='fleetHold')return strategyRequest('orbitOrder',{...fb,to:''});
          if(op==='stance')return strategyRequest('orbitStance',{...fb,stance:b.value});
          if(op==='fleetScan')return strategyRequest('orbitScan',fb);
          if(op==='fleetMerge')return strategyRequest('orbitMerge',{...fb,intoId:q('[data-merge]')?.value});
          if(op==='fleetSplit')return fleetSplitDialog(e,fb);}}
      // поиск
      if(op==='share'||op==='forget'){const ids=[...this.element.querySelectorAll('[data-signal]:checked')].map(x=>x.dataset.signal);
        if(op==='share')return strategyRequest('shareSignal',{sceneId,jid:this.jid(),toJid:q('[data-share]')?.value,ids});return strategyRequest('forgetSignal',{sceneId,jid:this.jid(),ids});}
      // герои
      if(op==='heroAdd'){const v=s=>q(`[name="${s}"]`)?.value||'';if(!v('heroActor'))throw new Error('Нет доступного персонажа.');
        return strategyRequest('heroAdd',{sceneId,jid:this.jid(),actorId:v('heroActor'),name:v('heroName'),role:v('heroRole'),customActions:[v('heroAct0'),v('heroAct1'),v('heroAct2')].filter(Boolean),customPassive:v('heroPassive')});}
      if(op==='testTarget'){this.ui.testTarget=b.value;return;}
      if(op==='building'){this.ui.building=b.value;return;}
      if(hs){const hb={sceneId,jid:hs.jid,heroId:hs.h.id};
        if(op==='heroRoute')return this.setMode('heroRoute');
        if(op==='heroAttach')return strategyRequest('heroAttach',{...hb,armyId:q('[data-attach]')?.value});
        if(op==='heroDetach')return strategyRequest('heroAttach',{...hb,armyId:''});
        if(op==='heroDetain')return strategyRequest('detainHero',{sceneId,jid:hs.jid,heroId:hs.h.id});
        if(op==='spyRecall')return strategyRequest('spyRecall',hb);
        if(op==='heroWound')return strategyRequest('heroWound',{...hb,turns:isWounded(hs.h,map.turn)?0:2});
        if(op==='heroRemove'){if(await DialogV2.confirm({window:{title:'Убрать героя с карты?'},content:'<p>Персонаж останется, на карте его не будет.</p>'})){this.ui.heroSel=null;return strategyRequest('heroEdit',{...hb,remove:true});}return;}
        if(op==='heroEdit')return heroEditDialog(hb,hs.h);
        if(op==='surveyCancel')return strategyRequest('surveyCancel',hb);
        if(op==='heroAct'){const a=ACTIONS[b.dataset.action];
          if(b.dataset.action==='mines'){const t=await DialogV2.wait({window:{title:'Тип мин'},content:'<p>Какие мины заложить?</p>',buttons:[{action:'infantry',label:'Противопехотные',default:true},{action:'tank',label:'Противотанковые'}]}).catch(()=>null);if(!['infantry','tank'].includes(t))return;this.ui.mineType=t;}
          if(['enemyArmy','enemyHero','hex','ownArmyNear'].includes(a.target)){this.ui.heroAction=b.dataset.action;if(a.target==='hex')ui.notifications.info(b.dataset.action==='spyNet'?'Выберите гекс с вражеской армией или городом.':b.dataset.action==='storm'?'Выберите гекс героя (своя армия) или вражеский город рядом.':'Выберите гекс.');return this.setMode('heroTarget');}
          if(b.dataset.action==='consecrate'){const t=await consecrateDialog(forceOf(hs.jid).armies.filter(x=>x.hex===hs.h.hex&&x.units.length));if(t)return this.heroAct('consecrate',t);return;}
          return this.heroAct(b.dataset.action,b.dataset.action==='build'?{building:this.ui.building}:{});}}
      if(op==='orbitalReserve'){this.ui.orbitalFrom='';ui.notifications.info('Выберите видимый гекс высадки.');return this.setMode('orbital');}
      if(!sel)return;
      const base={sceneId,jid:sel.jid,armyId:sel.a.id};
      if(op==='route')return this.setMode('route');
      if(op==='forced'){this.ui.forced=b.checked;return;}
      if(op==='sendOrder'){const path=(this.ui.route||[]).map(s=>s.hex);const a=forceOf(base.jid).armies.find(x=>x.id===base.armyId);
        if(!(await DialogV2.confirm({window:{title:'Отдать приказ?'},content:`<p>Армия «${esc(a?.name||'')}» пойдёт по маршруту: ${path.length} гекс.${this.ui.forced?' Форсированный марш.':''}</p>${supplyWarning(this.map||mapOf(this.scene),base.jid,a,path.at(-1))}<p>Вы уверены?</p>`,yes:{label:'Да'},no:{label:'Нет'}})))return;
        this.ui.mode=null;this.ui.route=null;return strategyRequest('order',{...base,path,forced:this.ui.forced});}
      if(op==='undoTurn'){const u=turnUndoOf(this.scene);if(!u)return;
        if(!(await DialogV2.confirm({window:{title:`Отменить ход ${u.turn}?`},content:`<p>Карта, армии, герои (с их действиями за ход), битвы и ресурсы всех фракций вернутся к моменту перед «Разрешить ход» (${esc(u.at)}).</p><p><b>Приказы и действия, сделанные после хода, тоже откатятся.</b></p>`})))return;
        return strategyRequest('undoTurn',{sceneId});}
      if(op==='penance'){const a=forceOf(base.jid).armies.find(x=>x.id===base.armyId);
        if(!a?.penance&&!(await DialogV2.confirm({window:{title:'Покаяние армии'},content:'<p>Каждый ход каждый отряд теряет 10% хитов (не ниже 1) и получает +5% морали. Раз за цикл — +1 веры (+2 при 6+ отрядах). Вы уверены?</p>'})))return;
        return strategyRequest('penance',{...base,on:!a?.penance});}
      if(op==='ambushOff')return strategyRequest('ambushOff',base);
      if(op==='ambushOn'){if(!(await DialogV2.confirm({window:{title:'Засада'},content:'<p>Армия остановится и станет невидимой для чужих армий. Каждый ход чужие армии в пределах 2 гексов бросают d100 на обнаружение: равнина 70%, холмы 40%, джунгли 15%, +5% за каждый ваш отряд сверх 8, минус «Скрытность» вашего героя-командира, плюс половина Восприятия их командира; засады Дон Карреона −20, армия с артефактом +100. Замеченная засада видна до конца хода. Разведка героя тоже раскрывает засаду. В бою жертва стоит колонной посередине, засада — где угодно вне колонны, и ходит первой. Герой-командир с навыком «Засада» действует сильнее: его отряды ещё и бьют первыми.</p>'})))return;return strategyRequest('ambushOn',base);}
      if(op==='hold')return strategyRequest('order',{...base,path:[]});
      if(op==='explore')return strategyRequest('explore',base);
      if(op==='omenBanner')return strategyRequest('omenBanner',base);
      if(op==='orbitalArmy'){this.ui.orbitalFrom=base.armyId;ui.notifications.info('Выберите видимый гекс высадки.');return this.setMode('orbital');}
      if(op==='omenReroll')return strategyRequest('omenReroll',base);
      if(op==='omenClear')return strategyRequest('omenClear',base);
      if(op==='split')return splitDialog(map,sel.jid,sel.a,sceneId);
      if(op==='merge')return strategyRequest('merge',{sceneId,jid:sel.jid,armyIds:forceOf(sel.jid).armies.filter(x=>x.hex===sel.a.hex).map(x=>x.id)});
      if(op==='buy')return buyDialog(map,sel.jid,sel.a,sceneId);
      if(op==='style')return styleDialog(map,sel.jid,sel.a,sceneId);
      if(op==='disband')return strategyRequest('disband',base);
      if(op==='move')return this.setMode('move');
      if(op==='saveHp'){const units=sel.a.units.map(u=>{const el=q(`[data-hp="${u.id}"]`);return {...u,hp:el?Number(el.value):u.hp};});return strategyRequest('editArmy',{...base,units});}
      if(op==='removeArmy'){if(await DialogV2.confirm({window:{title:'Удалить армию?'},content:`<p>«${esc(sel.a.name)}» исчезнет с карты вместе с отрядами.</p>`})){this.ui.sel=null;return strategyRequest('removeArmy',base);}return;}
    }catch(e){ui.notifications.error(e.message);}
  }
}

// ---------- диалоги ----------
async function askText(title,label,value='',area=false){
  const r=await DialogV2.input({window:{title},content:area?`<label>${esc(label)}<textarea name="text" rows="10" style="width:100%">${esc(value)}</textarea></label>`:`<label>${esc(label)} <input name="text" value="${esc(value)}"></label>`,ok:{label:'Готово'}});
  return r?.text?.trim()||null;
}
async function createDialog(scene){
  const has=!!scene.background?.src;
  const r=await DialogV2.input({window:{title:'Стратегическая карта на сцене'},content:`<div class="kst-form">
    <label>Столбцов гексов <input name="cols" type="number" min="10" max="160" value="60"></label>
    <label>Регионов <input name="regions" type="number" min="2" max="200" value="26"></label>
    <label class="kst-check"><input type="checkbox" name="classify" ${has?'checked':'disabled'}> распознать местность по цветам фона${has?'':' (у сцены нет фона)'}</label>
    <p class="kst-note">Чем больше столбцов, тем мельче гексы и дольше путь через карту. Для 5 фракций и 12–16 игроков удобно 60–80 столбцов и 24–40 регионов.</p></div>`,ok:{label:'Создать'}});
  if(!r)return;
  const cols=Number(r.cols)||60;let terrain=null;
  if(r.classify&&has){ui.notifications.info('Распознаю местность по картинке…');
    const {pixels,w,h}=await scenePixels(scene.background.src);terrain=terrainFromPixels(fitGrid(scene.width,scene.height,cols),pixels,w,h,4).terrain;}
  await strategyRequest('initMap',{sceneId:scene.id,cols,regions:Number(r.regions)||24,terrain});
}
async function settingsDialog(scene,map){
  const ds=dynasties();
  const r=await DialogV2.input({window:{title:'Настройки карты'},content:`<div class="kst-form">
    <label>Название <input name="name" value="${esc(map.name)}"></label>
    <label>Длина цикла снабжения, ходов <input name="cycle" type="number" min="1" value="${map.cycle?.length||10}"></label>
    <label>Обзор армии, гексов <input name="vision" type="number" min="0" max="10" value="${map.vision??2}"></label>
    <p class="kst-note">Цены построек в снабжении (стройка идёт 2 хода, каждый следующий уровень укрепления +1 ход; «Быстрая постройка» героя — сразу):</p><div class="kst-row">${Object.entries(BUILD_CHOICES).map(([k,l])=>`<label>${esc(l)} <input name="bc_${k}" type="number" min="0" style="width:60px" value="${RE.buildCostOf(map.buildCosts,k)}"></label>`).join('')}</div>
    <table class="kst-units"><tr><th>Фракция</th><th>На карте</th><th>Доход за цикл</th><th>Цвет</th></tr>${ds.map(j=>`<tr><td>${esc(j.name)}</td><td><input type="checkbox" name="p_${j.id}" ${(map.participants||[]).includes(j.id)||participants(map,scene.id).includes(j.id)?'checked':''}></td>
      <td>${isTrader(j)?`<input type="number" name="i_${j.id}" min="0" value="${factionIncome(map,j.id,undefined,dynastyIncome(j.id))}">`:'—'}</td><td><input type="color" name="c_${j.id}" value="${hex6(colorOf(map,j.id))}"></td></tr>`).join('')}</table>
    <p class="kst-note">Поставка за цикл — очки снабжения вольным торговцам раз в N ходов (по умолчанию 200); закупка — только в ход поставки и на первом ходу. Регионы снабжения не дают. Оркам и Хаосу ресурсы даёт ведущий в листе фракции, остальное — трофеи боёв.</p></div>`,ok:{label:'Сохранить'}});
  if(!r)return;
  const patch={name:r.name,cycle:{length:Math.max(1,Number(r.cycle)||10)},vision:Math.max(0,Number(r.vision)||0),income:{},colors:{},participants:[],buildCosts:Object.fromEntries(Object.keys(BUILD_CHOICES).map(k=>[k,Math.max(0,Number(r[`bc_${k}`])||0)]))};
  for(const j of ds){if(isTrader(j))patch.income[j.id]=Math.max(0,Number(r[`i_${j.id}`])||0);patch.colors[j.id]=parseInt(String(r[`c_${j.id}`]||'#888888').slice(1),16);if(r[`p_${j.id}`])patch.participants.push(j.id);}
  await strategyRequest('settings',{sceneId:scene.id,patch});
}
/** Переброска: по проектам — сколько отрядов уходит; в армию в том же гексе или в новую. */
async function splitDialog(map,jid,a,sceneId){
  const groups=groupUnits(a.units),others=forceOf(jid).armies.filter(x=>x.id!==a.id&&x.hex===a.hex);
  if(!groups.length)throw new Error('В армии нет отрядов.');
  const r=await DialogV2.input({window:{title:`Перебросить из «${a.name}»`},content:`<div class="kst-form">
    <table class="kst-units"><tr><th>Проект</th><th>В армии</th><th>Перебросить</th></tr>${groups.map((g,i)=>`<tr><td>${esc(g.name)}</td><td>${g.units.length}</td><td><input type="number" name="c_${i}" min="0" max="${g.units.length}" value="0"></td></tr>`).join('')}</table>
    <label>Куда <select name="to"><option value="">в новую армию</option>${others.map(x=>`<option value="${x.id}">в «${esc(x.name)}»</option>`).join('')}</select></label>
    <label>Название новой армии <input name="name" value="${esc(a.name)} (отряд)"></label>
    <p class="kst-note">Армии в одном гексе можно перестраивать как угодно. Резерв фракции — кнопка «Резерв и набор» на базе.</p></div>`,ok:{label:'Перебросить'}});
  if(!r)return;
  const counts=Object.fromEntries(groups.map((g,i)=>[g.key,Number(r[`c_${i}`])||0]));
  await strategyRequest('splitCounts',{sceneId,jid,armyId:a.id,counts,toArmyId:r.to||'',name:r.name});
}
/** Значок армии: картинка (из проектов фракции или свой файл) и цвет каймы. */
async function styleDialog(map,jid,a,sceneId){
  const imgs=[...new Set([...rosterFor(jid).map(e=>e.img),...a.units.map(u=>u.img)].filter(Boolean))];
  const canBrowse=game.user.isGM||game.user.can?.('FILES_BROWSE');
  const r=await DialogV2.input({window:{title:`Значок: ${a.name}`},content:`<div class="kst-form">
    <label>Название <input name="name" value="${esc(a.name)}"></label>
    <label>Цвет каймы <input type="color" name="color" value="${hex6(a.color??colorOf(map,jid))}"></label><label class="kst-check"><input type="checkbox" name="factionColor" ${a.color==null?'checked':''}> цвет фракции</label>
    <div class="kst-imgs"><label><input type="radio" name="img" value="" ${!a.img?'checked':''}> без картинки</label>${imgs.map(src=>`<label><input type="radio" name="img" value="${esc(src)}" ${a.img===src?'checked':''}><img src="${esc(src)}"></label>`).join('')}</div>
    <label>Свой файл (путь) <input name="custom" value="${imgs.includes(a.img)||!a.img?'':esc(a.img)}" placeholder="worlds/…/emblem.webp"></label>
    ${canBrowse?'<p class="kst-note">Путь к файлу можно скопировать из обозревателя файлов Foundry.</p>':''}</div>`,ok:{label:'Сохранить'}});
  if(!r)return;
  await strategyRequest('armyStyle',{sceneId,jid,armyId:a.id,name:r.name,img:r.custom||r.img||'',color:r.factionColor?'':parseInt(String(r.color).slice(1),16)});
}
async function fleetSplitDialog(e,fb){
  const ships=shipsOf(game.journal.get(e.jid)?.getFlag(MOD,'data')).filter(s=>s.fleetId===fb.fleetId&&!s.hulk);
  if(ships.length<2)throw new Error('Во флоте один корабль — делить нечего.');
  const r=await DialogV2.input({window:{title:`Разделить: ${e.name}`},content:`<div class="kst-form"><p>Отмеченные корабли уходят в новый флот в том же секторе.</p>
    ${ships.map(s=>`<label class="kst-check"><input type="checkbox" name="s_${s.id}"> ${esc(s.name)} · прочность ${s.hull}</label>`).join('')}
    <label>Название нового флота <input name="name" value="${esc(e.name)} (звено)"></label></div>`,ok:{label:'Разделить'}});
  if(!r)return;const shipIds=ships.filter(s=>r[`s_${s.id}`]).map(s=>s.id);if(!shipIds.length)throw new Error('Отметьте корабли.');
  await strategyRequest('orbitSplit',{...fb,shipIds,name:r.name});
}
async function heroEditDialog(hb,h){
  const r=await DialogV2.input({window:{title:`Герой: ${h.name}`},content:`<div class="kst-form"><label>Имя на карте <input name="name" value="${esc(h.name)}"></label>
    <label>Роль <select name="role">${Object.entries(ROLES).map(([k,v])=>`<option value="${k}" ${h.role===k?'selected':''}>${esc(v.label)}</option>`).join('')}</select></label>
    <div class="kst-row">${[0,1,2].map(i=>`<select name="a${i}"><option value="">—</option>${Object.entries(ACTIONS).map(([k,v])=>`<option value="${k}" ${h.customActions[i]===k?'selected':''}>${esc(v.label)}</option>`).join('')}</select>`).join('')}</div>
    <label>Бонус армии (своя роль) <select name="passive"><option value="">нет</option>${Object.entries(PASSIVES).map(([k,v])=>`<option value="${k}" ${h.customPassive===k?'selected':''}>${esc(v)}</option>`).join('')}</select></label>
    <label>Портрет (путь) <input name="img" value="${esc(h.img)}"></label></div>`,ok:{label:'Сохранить'}});
  if(!r)return;
  await strategyRequest('heroEdit',{...hb,patch:{name:r.name,role:r.role,customActions:[r.a0,r.a1,r.a2].filter(Boolean),customPassive:r.passive,img:r.img}});
}
/** Резерв фракции → армия; набор по ростеру сразу в армию. Только на своей базе или посадочной площадке (ведущий — везде). */
async function buyDialog(map,jid,a,sceneId){
  const list=rosterFor(jid);if(!list.length)throw new Error('Ростер армии пуст: создайте проекты отрядов в листе фракции, раздел «Армия».');
  const supply=Number(game.journal.get(jid)?.getFlag(MOD,'data')?.resources?.supplyPoints)||0;
  const r=await DialogV2.input({window:{title:`Отряды для «${a.name}»`},content:`<div class="kst-form"><p>Снабжение: <b>${supply}</b>. Отряды прибывают на главную базу или посадочную площадку, где стоит армия.</p>
    <table class="kst-units"><tr><th>Проект</th><th>В резерве</th><th>Цена</th><th>Из резерва</th><th>Набрать</th><th>В резерв</th></tr>${list.map(e=>{const inArmy=a.units.filter(u=>u.designId===e.designId).length;return `<tr><td>${esc(e.name)}</td><td>${e.reserve}</td><td>${e.free?'бесплатно':e.price}</td>
      <td><input type="number" name="d_${e.designId}" min="0" max="${e.reserve}" value="0" ${e.reserve?'':'disabled'}></td><td><input type="number" name="b_${e.entryId}" min="0" max="200" value="0"></td><td><input type="number" name="r_${e.designId}" min="0" max="${inArmy}" value="0" ${inArmy?'':'disabled'}></td></tr>`;}).join('')}</table>
    <p class="kst-note">«Из резерва» — уже набранные отряды фракции. «Набрать» — новые по ростеру (бесплатно или за снабжение). «В резерв» — отряды этой армии уходят в резерв.</p></div>`,ok:{label:'Готово'}});
  if(!r)return;
  for(const e of list){const d=Number(r[`d_${e.designId}`])||0,n=Number(r[`b_${e.entryId}`])||0,back=Number(r[`r_${e.designId}`])||0;
    if(back>0)await strategyRequest('embark',{sceneId,jid,armyId:a.id,unitIds:a.units.filter(u=>u.designId===e.designId).slice(0,back).map(u=>u.id)});
    if(d>0)await strategyRequest('deploy',{sceneId,jid,armyId:a.id,designId:e.designId,count:d});
    if(n>0)await strategyRequest('buy',{sceneId,jid,armyId:a.id,entryId:e.entryId,count:n});}
}
async function battleDialog(scene,map,b){
  if(!b)return;
  const r=await DialogV2.input({window:{title:'Итог битвы'},content:`<div class="kst-form"><p>${esc(map.regions.find(x=>x.id===b.region)?.name||'')}: ${b.sides.map(s=>esc(jidName(s.jid))).join(' против ')}</p>
    <label>Победитель <select name="winner"><option value="">ничья — все остаются</option>${b.sides.map(s=>`<option value="${s.jid}">${esc(jidName(s.jid))}</option>`).join('')}</select></label>
    ${b.sides.map(s=>`<label>Потери ${esc(jidName(s.jid))}, % хитов каждого отряда <input type="number" name="l_${s.jid}" min="0" max="100" value="0"></label>`).join('')}
    <p class="kst-note">Проигравшие отступают в соседний свободный гекс, окружённые сдаются.</p></div>`,ok:{label:'Записать итог'}});
  if(!r)return;
  const losses=Object.fromEntries(b.sides.map(s=>[s.jid,(Number(r[`l_${s.jid}`])||0)/100]));
  await strategyRequest('battleResult',{sceneId:scene.id,battleId:b.id,winner:r.winner||'',losses});
}

let panel;
const ensure=()=>panel||(panel=new StrategyPanel());
/** Открыть панель с выбранной армией (из листа фракции). */
export function selectArmy(jid,id){const p=ensure();p.ui.jid=jid;p.ui.tab='armies';p.ui.sel={jid,id};}
export function openStrategyPanel(){const p=ensure();if(p.minimized)p.maximize();return p.render({force:true});}
/** Карта перерисовывается при любом изменении данных — даже при закрытой панели. */
/** Перерисовка с задержкой: разрешение хода пишет десятки флагов подряд — карта перерисуется один раз. */
let refreshTimer=null;
const refresh=()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{const p=ensure();if(p.rendered)p.render();else if(mapOf(canvas?.scene))p.draw();},40);};
setTextureListener(()=>{clearTimeout(refresh._t);refresh._t=setTimeout(()=>{if(mapOf(canvas?.scene))ensure().draw();},50);});
Hooks.on('updateScene',(s,ch)=>{if(s.id===canvas?.scene?.id&&ch.flags?.[MOD])refresh();});
Hooks.on('updateJournalEntry',(j,ch)=>{if(ch.flags?.[MOD])refresh();});
Hooks.on('canvasReady',()=>{
  if(!partOn('campaign')){clearStrategy();return;}
  if(mapOf(canvas.scene)){ensure().draw();if(!panel.rendered)openStrategyPanel();}
  else{clearStrategy();if(game.user.isGM&&canvas.scene?.getFlag(MOD,LINK))openStrategyPanel();else if(panel?.rendered)panel.render();}
});
Hooks.on('getSceneControlButtons',controls=>{
  if(!controls.tokens?.tools)return;
  controls.tokens.tools.korStrategy={name:'korStrategy',title:'Стратегическая карта',icon:'fa-solid fa-map-location-dot',order:Object.keys(controls.tokens.tools).length,button:true,visible:partOn('campaign'),onChange:()=>openStrategyPanel()};
});
