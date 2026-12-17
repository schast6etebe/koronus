import {partOn} from '../../core/parts.mjs';
import * as G from './ground.mjs';
import {exchangeRates,orkExchange,brawlError} from './ork-army.mjs';
import {traitsFor,traitPicks,TRAIT_ITEMS,TRAIT_SECTIONS} from './dynasty-traits.mjs';
/** Текущий ход стратегической карты (наибольший среди сцен); undefined — карты нет. */
const strategyTurn=()=>{const t=(game.scenes?.contents||[]).map(sc=>Number(sc.getFlag?.('koronus','strategy')?.turn)).filter(Number.isFinite);return t.length?Math.max(...t):undefined;};
import {frozenProfit as frozenProfitOf} from '../../strategy/relation-effects.mjs';
import {churchView} from './church.mjs';
import {RELATION_FACTIONS,RELATION_GROUPS,RELATION_LEVELS,RELATION_EFFECTS,FACTION_BY_KEY,relationOf,activeEffects,levelLabel,supplyPercent,reminders,RELATION_HEROES,heroLimit,RELATION_UNITS,pendingGrants,chaosDiscount,CHAOS_ASTARTES,CHAOS_ENGINES,chaosBetrayal} from './relations.mjs';
import {groundView} from './ground-view.mjs';
import {raidTransfer,RESOURCE_LABELS,freshDynasty,routeJumps,visitSystem,setRouteState,updateRouteNode,removeRouteNode,moveRouteNode,toCount,toResource,uid,linkedActors,validateMembership,desiredShares,ROUTE_STATUSES,factionType,factionLabel,FACTION_TYPES,ORK_WAAAGH_TIERS,CHAOS_TAINT_TIERS,CHAOS_GODS,chaosUnlockedTier,favorLevel,orkUpgradeSlots} from './model.mjs';
import {restrictedFactionChanges} from './access.mjs';
import {createDesign,addComponent,removeComponent,setSlot,updateDesignInfo,setDesignLimits,copyDesign,deleteDesign,addToRoster,changeCount,setCount,setFree,setAvailability,setShipyardSettings,restrictedShipyardChanges,shipyardOf,computeDesign,SLOTS,setQuality,setBayCraft,qualityOptions,QUALITY,COMPONENT_BY_ID} from './ships.mjs';
import {shipyardView} from './shipyard-view.mjs';
import {captureViewState,restoreViewState} from './view-state.mjs';
import {armyContext,armyAction,commanderChoices,dynastyMembers,mapScenes} from './army-ui.mjs';
import {SHIP_ROLE_BY_KEY,DYNASTY_ROLES,RANK_LABELS,rolesView,addNpc,removeNpc,addCustomRole,removeCustomRole,saveRoles} from './roles.mjs';
import {fleetCards,fleetTransferView,fleetReserveView} from './fleet-view.mjs';
import {chroniclesView,upsertChronicle,dateFields,nowOf,setNow,advanceNow,KIND_LABELS} from './calendar.mjs';
import {heroesView,saveHero,addDeed,removeDeed,toggleNpcHero,heroOf,stylesView} from './heroes-tab.mjs';
import {ROLES as MAP_ROLES,ACTIONS as MAP_ACTIONS,PASSIVES as MAP_PASSIVES} from '../../strategy/heroes.mjs';
import {overviewView,WARRANT_STATUS,WARRANT_AGE} from './overview.mjs';
import {armiesView} from './army-view.mjs';
import {worldsView,worldForm,bindWorldForm,upsertWorld,deleteWorld,toggleWorldLock,canEditWorld} from './worlds.mjs';
import {shipName} from './ship-names.mjs';
import {rearmShip,syncInstances,createFleet,renameFleet,deleteFleet,transferShips,pickShips,moveFleet,setRepairing,processGlobalTurn,fleetView,fleetsOf,shipsOf,fleetSettings,shipMax,setMainShip,makeElite,navyLoan,writeOffShips,startWriteOff} from './fleets.mjs';
import {dynastyOriginProfit,dynastyOriginShips} from '../../origins/profit.mjs';

const MOD='koronus';
const ROUTE_ICONS={start:'fa-flag',current:'fa-location-crosshairs',supply:'fa-boxes-stacked',raided:'fa-fire',captured:'fa-skull',other:'fa-circle-question'};
const SCOPE=MOD;
const readable = d => game.user?.isGM || d.testUserPermission(game.user,'OBSERVER');
const editable = d => game.user?.isGM || d.testUserPermission(game.user,'OWNER');
// Keep the legacy 'dynasty' document flag; existing campaign saves remain readable.
const dynasties = () => (game.journal?.contents||[]).filter(j=>j.getFlag(SCOPE,'kind')==='dynasty');
const gmIds=()=>game.users.filter(u=>u.isGM).map(u=>u.id);
const factionAvailable=(type)=>dynasties().some(j=>factionType(j.getFlag(SCOPE,'data'))===type || (type==='orks'&&j.name==='Орки') || (type==='chaos'&&j.name==='Хаос'));
const n = str => String(str??'').trim();
const safe = (str,max=250) => n(str).slice(0,max);
const positive = value => Math.max(0,Number(value)||0);
const statusName=s => ROUTE_STATUSES.find(v=>v.id===s)?.label||s;
const labelForId=(collection,id)=>collection?.get(id)?.name||'Не выбрано';
let windowApp;

class DynastySheet extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id:'gw-dynasty-sheet',
    classes:['gw-dynasties-sheet'],
    window:{title:'Galactic Warfare — Фракции',resizable:true,icon:'fa-solid fa-users'},
    position:{width:1050,height:740},
    actions:{run:this.onAction}
  };
  static PARTS={body:{template:`systems/koronus/factions/templates/sheet.hbs`}};
  constructor(options={}) {super(options);this.selectedId=null;this.activeTab='main';this.selectedRouteId=null;this.shipDesignId=null;this.shipPicking=false;this.fleetPanel='roster';this.fleetPage='fleets';}

  get current() {
    const allowed=dynasties().filter(readable);
    const selected=allowed.find(j=>j.id===this.selectedId);
    return selected||allowed[0]||null;
  }
  async _prepareContext(options) {
    const base=await super._prepareContext(options);
    const journal=this.current;
    const raw=journal?.getFlag(SCOPE,'data');
    const data=raw?foundry.utils.deepClone(raw):null;
    if(data&&factionType(data)==='rogue-trader'){const slot=G.dynastySlotFor(journal);if(slot)data.dynastySlot=slot;}
    const type=factionType(data);const isTrader=type==='rogue-trader';
    const all=dynasties().filter(readable).map(j=>({id:j.id,name:j.name,typeLabel:factionLabel(j.getFlag(SCOPE,'data')),selected:j.id===journal?.id}));
    const userIds=data?.userIds||[];
    const leader=game.actors?.get(data?.leaderActorId);
    const crew=(data?.crewActorIds||[]).map(id=>game.actors?.get(id)).filter(Boolean);
    const originProfit=isTrader?dynastyOriginProfit(data,id=>game.actors?.get(id)):0;
    const owner=journal && editable(journal);
    const present=data?.route?.find(node=>node.id===this.selectedRouteId)||null;
    const allTabs=[
      ['main','Обзор','fa-solid fa-house'],['team','Участники','fa-solid fa-users'],['heroes','Герои','fa-solid fa-user-shield'],
      ['fleet','Флот','fa-solid fa-rocket'],['forces','Армия','fa-solid fa-shield-halved'],
      ['worlds','Владения','fa-solid fa-globe'],['route','Путь','fa-solid fa-route'],
      ['resources','Ресурсы','fa-solid fa-coins'],['specials','Особенности','fa-solid fa-star'],
      ['chronicles','Хроники','fa-solid fa-book-open'],['relations','Отношения','fa-solid fa-people-arrows']
    ];
    const factionTabs=['main','team','heroes','fleet','forces','resources','specials','chronicles','relations'];
    if(!allTabs.some(([id])=>id===this.activeTab)||(!isTrader && !factionTabs.includes(this.activeTab))) this.activeTab='main';
    // 0.119.0: выключенные части системы прячут свои вкладки.
    const offTab=id=>(id==='forces'&&!partOn('ground'))||(id==='heroes'&&!partOn('campaign'));
    if(offTab(this.activeTab))this.activeTab='main';
    const tabs=allTabs.filter(([id])=>(isTrader||factionTabs.includes(id))&&!offTab(id)).map(([id,label,icon])=>({id,label,icon,active:this.activeTab===id}));
    return {...base,systemVersion:game.system?.version||"",hasDynasty:!!journal,journalName:journal?.name,canEdit:!!owner,isGM:game.user.isGM,allDynasties:all,tabs,
      isTrader, isOrks:type==='orks', isChaos:type==='chaos', factionType:type, factionLabel:factionLabel(data),
      needsExpansion:game.user.isGM&&(!factionAvailable('orks')||!factionAvailable('chaos')),
      factionTypes:FACTION_TYPES,
      memberList:userIds.map(id=>({id,name:labelForId(game.users,id),isGM:!!game.users.get(id)?.isGM})),
      selectableUsers:game.user.isGM?game.users.filter(u=>!userIds.includes(u.id)).map(u=>({id:u.id,name:u.name,isGM:u.isGM})):[],
      data,hasMembers:userIds.length>0,leaderName:leader?.name||'Не назначен',crewNames:crew.map(x=>x.name),crewMembers:crew.map(x=>({id:x.id,name:x.name,canCommand:!!x.getFlag(SCOPE,'canCommand')})),leaderCanCommand:!!leader?.getFlag?.(SCOPE,'canCommand'),
      userNames:userIds.map(id=>labelForId(game.users,id)),legacyFleetCount:(data?.fleet||[]).reduce((s,f)=>s+positive(f.count),0),
      fleetCount:(data?.fleet||[]).reduce((s,f)=>s+positive(f.count),0)+shipyardOf(data).roster.reduce((s,r)=>s+positive(r.count),0),
      routeCount:data?routeJumps(data):0,routeNodes:(data?.route||[]).map((n,i)=>({...n,selected:n.id===this.selectedRouteId,label:i?`Прыжок ${i}`:'Старт',icon:ROUTE_ICONS[n.status]||ROUTE_ICONS.other,statusLabel:ROUTE_STATUSES.find(x=>x.id===n.status)?.label||(n.status==='start'?'Стартовая система':'')})),statuses:ROUTE_STATUSES.map(x=>({...x,selected:present?.status===x.id})),
      routeEditing:present||null,routeEditingStart:present?.id==='start',
      goalArrived:!!data?.arrived,
      allUsers:game.user.isGM?game.users.map(u=>({id:u.id,name:u.name,checked:userIds.includes(u.id)})):[],
      actors:game.user.isGM?game.actors.contents.map(a=>({id:a.id,name:a.name,leader:a.id===data?.leaderActorId,crew:(data?.crewActorIds||[]).includes(a.id)})):[],
      selectedRouteId:this.selectedRouteId,
      dateNow:new Date().toLocaleDateString('ru-RU'),
      canManageDiplomacy:game.user.isGM,
      orkWaaaghLevel:Number(data?.orkMechanics?.waaaghLevel||1),
      dynastyTraits:data&&factionType(data)==='rogue-trader'?traitsFor(data):null,
      traitEditor:data&&isTrader&&game.user.isGM?traitEditorContext(data):null,
      orkExchange:data&&factionType(data)==='orks'?exchangeRates(data,strategyTurn()):null,
      orkBrawl:data&&factionType(data)==='orks'?(game.scenes?.contents||[]).flatMap(sc=>{const m=sc.getFlag?.('koronus','strategy');if(!m?.grid)return [];
        return (journal?.getFlag('koronus','strategy')?.[sc.id]?.armies||[]).filter(a=>a.units?.length).map(a=>{const why=brawlError(a,m.turn);return {value:`${sc.id}|${a.id}`,label:`${a.name} · ${sc.name} — ${why||'готова к драке'}`,ready:!why};});}):[],
      orkUpgradeSlots:orkUpgradeSlots(data?.orkMechanics?.waaaghLevel),
      originShips:isTrader?dynastyOriginShips(data,id=>game.actors?.get(id)):{points:0,noConversion:false},
      profitTotal:Math.max(0,(Number(data?.resources?.profitFactor)||0)-frozenProfitOf(data)+originProfit),originProfit,profitFrozen:frozenProfitOf(data),
      resourceValues:{profitFactor:Number(data?.resources?.profitFactor)||0,supplyPoints:Number(data?.resources?.supplyPoints)||0,teeth:Number(data?.resources?.teeth)||0,orkMetal:Number(data?.resources?.orkMetal)||0,sacrifices:Number(data?.resources?.sacrifices)||0,chaosMetal:Number(data?.resources?.chaosMetal)||0},
      orkWaaaghTiers:ORK_WAAAGH_TIERS.map(t=>({...t,active:t.level<=Number(data?.orkMechanics?.waaaghLevel||1),current:t.level===Number(data?.orkMechanics?.waaaghLevel||1)})),
      chaosTaintLevel:Number(data?.chaosMechanics?.taintLevel||0),
      chaosFillPercent:Math.max(0, Math.min(100, (Number(data?.chaosMechanics?.taintLevel||0)/10000)*100)),
      chaosActiveTier:chaosUnlockedTier(data?.chaosMechanics?.taintLevel),
      chaosGodFavors:CHAOS_GODS.map(g=>({...g,level:favorLevel(data?.chaosMechanics?.godFavors,g.id)})),
      chaosTaintTiers:CHAOS_TAINT_TIERS.map(t=>({...t,active:Number(data?.chaosMechanics?.taintLevel||0)>=t.threshold,current:(chaosUnlockedTier(data?.chaosMechanics?.taintLevel)===t.tier)})),
      armies:data&&this.activeTab==='fleet'&&this.fleetPage==='fleets'?fleetView(data,{isGM:game.user.isGM}):null,
      overview:data&&this.activeTab==='main'?overviewContext(journal,data,Math.max(0,(Number(data?.resources?.profitFactor)||0)-frozenProfitOf(data)+originProfit)):null,
      heroesx:data&&this.activeTab==='heroes'?heroesContext(journal,data):null,isHeroes:this.activeTab==='heroes',
      chron:data&&this.activeTab==='chronicles'?chroniclesView(data):null,
      team:data&&this.activeTab==='team'?teamContext(data):null,
      worldCards:data&&this.activeTab==='worlds'?worldsView(data,{isGM:game.user.isGM,canEdit:!!owner}):null,
      fleetx:data&&this.activeTab==='fleet'?fleetContext(data,this.fleetPage||'fleets'):null,
      campaignTurn:Number(game.settings.get(SCOPE,'campaignTurn'))||0,canUndoTurn:game.user.isGM&&!!game.settings.get(SCOPE,'globalTurnBackup')?.turn,
      shipyard:data?shipyardView(data,{isGM:game.user.isGM,canEdit:!!owner,designId:this.shipDesignId,picking:this.shipPicking}):null,
      ground:data?groundView(data,{isGM:game.user.isGM,canEdit:!!owner,designId:this.groundDesignId,picking:this.groundPicking,deployed:G.deployedCounts(journal?.getFlag(SCOPE,'strategy'))}):null,
      forces:data&&this.activeTab==='forces'?armyContext(journal,data,{page:this.forcesPage||'armies',sceneId:this.transferScene,isGM:game.user.isGM,canEdit:!!owner}):null,
      isMain:this.activeTab==='main',isTeam:this.activeTab==='team',isFleet:this.activeTab==='fleet',isForces:this.activeTab==='forces',
      isWorlds:this.activeTab==='worlds',isRoute:this.activeTab==='route',isResources:this.activeTab==='resources',isSpecials:this.activeTab==='specials',
      isChronicles:this.activeTab==='chronicles',isDiplomacy:this.activeTab==='diplomacy',isRelations:this.activeTab==='relations',relations:this.activeTab==='relations'&&data?relationsView(data,game.user.isGM,journal):null,isTree:this.activeTab==='tree'
    };
  }

  static async onAction(event,target) {event.preventDefault();await this.runAction(target);}
  // Перерисовка после покупки/добавления не должна сбрасывать прокрутку и раскрытые разделы.
  async _preRender(context,options){await super._preRender?.(context,options);this._viewState=captureViewState(this.element,this.activeTab,this.current?.id);}
  _onRender(context,options){
    super._onRender?.(context,options);
    const vs=this._viewState;this._viewState=null;
    if(vs&&vs.tab===this.activeTab&&vs.jid===this.current?.id){restoreViewState(this.element,vs);requestAnimationFrame(()=>restoreViewState(this.element,vs,{scrollOnly:true}));}
    // 0.121.0: плитки-иконки раскрывают свою панель ниже; открытая панель запоминается между перерисовками.
    this._folds??={};
    const applyFold=group=>{const open=this._folds[group]||null;
      for(const t of this.element.querySelectorAll(`[data-fold="${group}"]`))t.classList.toggle('open',t.dataset.foldId===open);
      for(const p of this.element.querySelectorAll(`[data-fold-panel="${group}"]`))p.hidden=p.dataset.foldId!==open;};
    const groups=new Set([...this.element.querySelectorAll('[data-fold]')].map(t=>t.dataset.fold));
    for(const g of groups)applyFold(g);
    for(const t of this.element.querySelectorAll('[data-fold]'))t.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();
      const g=t.dataset.fold;this._folds[g]=this._folds[g]===t.dataset.foldId?null:t.dataset.foldId;applyFold(g);});
    // Сводка «Обзора»: раскрытые строки остаются раскрытыми после перерисовки.
    this._sumOpen??=new Set();
    for(const d of this.element.querySelectorAll('details[data-sum]')){d.open=this._sumOpen.has(d.dataset.sum);
      d.addEventListener('toggle',()=>{if(d.open)this._sumOpen.add(d.dataset.sum);else this._sumOpen.delete(d.dataset.sum);});}
    // Поиск плиток (отношения): скрывает несовпадающие плитки и пустые группы.
    for(const inp of this.element.querySelectorAll('[data-tile-search]')){const root=inp.closest('[data-tile-root]')||this.element;
      const run=()=>{const q=inp.value.trim().toLowerCase();this._tileQuery=inp.value;
        for(const t of root.querySelectorAll('[data-tile-text]'))t.hidden=!!q&&!t.dataset.tileText.includes(q);
        for(const g of root.querySelectorAll('[data-tile-group]'))g.hidden=!!q&&![...g.querySelectorAll('[data-tile-text]')].some(t=>!t.hidden);};
      if(this._tileQuery){inp.value=this._tileQuery;run();}
      inp.addEventListener('input',run);}
    // Поиск по шаблонам корпусов: разделы свёрнуты, при поиске раскрываются только разделы с совпадениями.
    const hullSearch=this.element.querySelector('[data-hull-search]');
    if(hullSearch){const filter=()=>{const q=hullSearch.value.trim().toLowerCase();let any=false;
      for(const g of this.element.querySelectorAll('[data-hull-group]')){let n=0;
        for(const card of g.querySelectorAll('[data-hull-text]')){const ok=!q||card.dataset.hullText.includes(q);card.hidden=!ok;if(ok)n++;}
        g.hidden=!!q&&!n;g.open=!!q&&n>0;if(n)any=true;}
      const empty=this.element.querySelector('[data-hull-empty]');if(empty)empty.hidden=!q||any;};
      hullSearch.addEventListener('input',filter);}
    // Компактные списки: поиск по названию и «отметить все» (только видимые и доступные строки).
    for(const inp of this.element.querySelectorAll('[data-list-filter]')){const card=inp.closest('.gwd-card');
      inp.addEventListener('input',()=>{const q=inp.value.trim().toLowerCase();for(const row of card.querySelectorAll('.gwd-row'))row.hidden=!!q&&!String(row.dataset.rowText||'').toLowerCase().includes(q);});}
    for(const all of this.element.querySelectorAll('[data-check-all]')){const card=all.closest('.gwd-card');
      all.addEventListener('change',()=>{for(const row of card.querySelectorAll('.gwd-row:not([hidden])'))for(const c of row.querySelectorAll('input[type=checkbox]:not([disabled])'))c.checked=all.checked;});}
    // Ctrl+C/V/X/A в полях текста не должны перехватываться горячими клавишами Foundry (копирование токенов и т. п.).
    for(const el of this.element.querySelectorAll('textarea,input[type=text],input:not([type])'))el.addEventListener('keydown',ev=>{if(ev.ctrlKey||ev.metaKey)ev.stopPropagation();});
    for(const el of this.element.querySelectorAll('[data-change-op]'))el.addEventListener('change',()=>this.runAction({dataset:{...el.dataset,op:el.dataset.changeOp},value:el.value,closest:sel=>el.closest(sel)}));
  }
  async runAction(target) {
    const op=target.dataset.op;
    try {
      if(await armyAction(this,op,target))return;
      if(op==='tab'){this.activeTab=target.dataset.tab;return this.render();}
      if(op==='select'){this.selectedId=target.value||target.dataset.id;this.selectedRouteId=null;this.shipDesignId=null;this.shipPicking=false;this.groundDesignId=null;this.groundPicking=false;return this.render();}
      if(op==='pick-route'){this.selectedRouteId=target.dataset.id;return this.render();}
      if(op==='role-info'){
        const f=String(target.dataset.field||''),key=target.dataset.key,esc=foundry.utils.escapeHTML,data=this.current?.getFlag(SCOPE,'data')||{};
        const r=f.startsWith('ship:')?SHIP_ROLE_BY_KEY[key]:f.startsWith('dyn:')?DYNASTY_ROLES.find(x=>x.key===key):(data.customRoles||[]).find(x=>x.id===key);
        if(!r)return;const view=rolesView(data,{members:dynastyMembers(data),crew:(data.crewActorIds||[]).map(id=>game.actors?.get(id)).filter(Boolean).map(a=>({id:a.id,name:a.name}))});
        const row=[...view.ship,...view.dynasty,...view.custom].find(x=>x.field===f);
        const p=(l,t)=>t?`<p><b>${l}</b> ${esc(t)}</p>`:'';
        return foundry.applications.api.DialogV2.prompt({window:{title:r.title},position:{width:520},content:`<div class="gwd-role-info">${r.rank?`<p class="gwd-muted">${RANK_LABELS[r.rank]} · «Сквозь шторм»</p>`:''}
          ${p('',r.desc||r.hint||'Своя должность династии.')}${p('Преимущество.',r.benefit)}${p('Важные умения:',r.skills)}${p('Кто обычно занимает:',r.career)}${p('Сейчас:',row?.shown||'никто')}</div>`,ok:{label:'Закрыть'}}).catch(()=>null);
      }
      if(op==='fl-page'){this.fleetPage=target.dataset.page;await this.ensureInstances();return this.render();}
      if(op==='fleet-view'){this.fleetPanel=target.dataset.view;if(this.fleetPanel==='armies')await this.ensureInstances();return this.render();}
      if(op==='global-turn')return this.globalTurn();
      if(op==='global-turn-undo')return this.undoGlobalTurn();
      if(op==='ship-new'){this.shipPicking=true;this.shipDesignId=null;return this.render();}
      if(op==='ship-close'){this.shipPicking=false;this.shipDesignId=null;return this.render();}
      if(op==='ship-open'){this.shipPicking=false;this.shipDesignId=target.dataset.id;return this.render();}
      if(op==='ship-ability')return this.shipAbility(target);
      if(op==='ship-img')return this.shipImage(target);
      if(op==='ground-new'){this.groundPicking=true;this.groundDesignId=null;return this.render();}
      if(op==='ground-close'){this.groundPicking=false;this.groundDesignId=null;return this.render();}
      if(op==='ground-open'){this.groundPicking=false;this.groundDesignId=target.dataset.id;return this.render();}
      if(op==='ground-img')return this.groundImage(target);
      if(op==='ground-map'){const sc=game.scenes.get(target.dataset.scene);if(!sc)return;await sc.view();const {openStrategyPanel,selectArmy}=await import('../../strategy/panel.mjs');selectArmy(this.current?.id,target.dataset.army);return openStrategyPanel();}
      if(op==='open-actor'){
        const actor=game.actors?.get(target.dataset.id);
        if(actor?.testUserPermission(game.user,'OBSERVER')) return actor.sheet?.render({force:true});
        return ui.notifications.warn('Нет доступа к листу этого персонажа.');
      }
      if(op==='create-defaults')return this.createDefaults();
      if(op==='expand-factions')return this.expandFactions();
      if(op==='create-single')return this.createOne(target);
      if(op==='faction-new')return this.newFactionDialog();
      if(op==='faction-delete')return this.deleteFaction();
      const doc=this.current;
      if(op==='acquire' && doc && readable(doc))return game.koronus.acquisition(doc);
      if(!doc||!editable(doc))return ui.notifications.warn('Недостаточно прав для редактирования.');
      if(op==='members')return this.saveMembers(doc,target);
      if(op==='member-add')return this.addMember(doc,target);
      if(op==='member-remove')return this.removeMember(doc,target);
      const data=foundry.utils.deepClone(doc.getFlag(SCOPE,'data')||freshDynasty(doc.name));
      if(factionType(data)==='rogue-trader'){const slot=G.dynastySlotFor(doc);if(slot)data.dynastySlot=slot;}
      const form=target.closest('form');const fd=form?new FormData(form):null;
      const get=(key)=>fd?.get(key);
      if(op==='identity'){
        const name=safe(get('dynastyName'),110);if(!name)throw new Error('Введите название династии.');
        await doc.update({name});data.name=name;
      } else if(op==='resources') {
        const type=factionType(data);
        data.resources={...(data.resources||{})};
        if(type==='rogue-trader'){
          data.resources.profitFactor=toResource(get('profitFactor'));
          data.resources.supplyPoints=toResource(get('supplyPoints'));
        } else if(type==='orks'){
          data.resources.teeth=toResource(get('teeth'));
          data.resources.orkMetal=toResource(get('orkMetal'));
        } else if(type==='chaos'){
          data.resources.sacrifices=toResource(get('sacrifices'));
          data.resources.chaosMetal=toResource(get('chaosMetal'));
        }

      } else if(op==='fleet-add') {
        const type=safe(get('shipType'),100);if(!type)throw new Error('Укажите вид корабля.');
        data.fleet.push({id:uid(),type,count:toCount(get('shipCount')),notes:safe(get('shipNotes'),550)});
      } else if(op==='fleet-del'){
        data.fleet=data.fleet.filter(f=>f.id!==target.dataset.id);
      } else if(op==='fleet-loan'||op==='fleet-writeoff'||op==='ship-main'||op==='ship-elite') {
        const esc=foundry.utils.escapeHTML;
        if(op==='fleet-loan'){if(!game.user.isGM)throw new Error('Корабль флота выдаёт ведущий.');const d=navyLoan(data,{hullId:get('loanHull'),pf:get('loanPf')});ui.notifications.info(`${d.name}: корабль прибыл в резерв.`);}
        else if(op==='fleet-writeoff'){const need=Number(data.shipyard?.writeOff?.need)||0,ships=shipsOf(data).filter(s=>!s.transit);
          const r=await foundry.applications.api.DialogV2.input({window:{title:`Списать кораблей: ${need}`},content:`<p>Космодесант: в общей войне погибли ${need} кораблей. Отметьте, какие.</p>${ships.map(s=>`<label class="checkbox"><input type="checkbox" name="s-${s.id}"> ${esc(s.name)}</label>`).join('')}`,ok:{label:'Списать'}}).catch(()=>null);
          if(!r)return;const left=writeOffShips(data,Object.keys(r).filter(k=>k.startsWith('s-')&&r[k]).map(k=>k.slice(2)));if(left)ui.notifications.warn(`Осталось списать: ${left}.`);}
        else if(op==='ship-main'){if(!game.user.isGM)throw new Error('Только ведущий.');const id=target.dataset.ship;setMainShip(data,data.shipyard?.mainShipId===id?null:id);}
        else if(op==='ship-elite'){if(!game.user.isGM)throw new Error('Только ведущий.');const ship=shipsOf(data).find(x=>x.id===target.dataset.ship);
          const r=await foundry.applications.api.DialogV2.input({window:{title:'Элита Коронуса'},content:`<p>Узлы — высшего качества, экипаж — 60. Корпус «на класс больше» меняет ведущий в проекте.</p><label>Уникальные улучшения (по согласованию) <textarea name="notes" rows="4">${esc(ship?.eliteNotes||'')}</textarea></label>`,ok:{label:ship?.elite?'Сохранить':'Сделать элитой'}}).catch(()=>null);
          if(!r)return;makeElite(data,target.dataset.ship,{notes:r.notes});}
        syncInstances(data);
      } else if(op.startsWith('ship-')) {
        const isGM=game.user.isGM,by=game.user.name,designId=target.dataset.id||this.shipDesignId;
        if(op==='ship-create'){const d=createDesign(data,{hullId:target.dataset.hull,author:by,isGM:game.user.isGM});this.shipDesignId=d.id;this.shipPicking=false;}
        else if(op==='ship-info')updateDesignInfo(data,designId,{name:get('shipName')??undefined,notes:get('shipNotes')??undefined},{isGM});
        else if(op==='ship-add-part')addComponent(data,this.shipDesignId,target.dataset.component,{isGM});
        else if(op==='ship-remove')removeComponent(data,this.shipDesignId,target.dataset.row,{isGM});
        else if(op==='ship-slot')setSlot(data,this.shipDesignId,target.dataset.row,target.dataset.slot,{isGM});
        else if(op==='ship-quality'){const q=await this.askQuality(data,target.dataset.row);if(!q)return;setQuality(data,this.shipDesignId,target.dataset.row,q,{isGM});}
        else if(op==='ship-craft')setBayCraft(data,this.shipDesignId,target.dataset.row,target.value,{isGM});
        else if(op==='ship-limits'){const weapons={};for(const s of Object.keys(SLOTS))weapons[s]=get('limSlot-'+s);setDesignLimits(data,designId,{space:get('limSpace'),power:get('limPower'),hull:get('limHull'),weapons},{isGM});}
        else if(op==='ship-copy'){const c=copyDesign(data,designId,by,{isGM});this.shipDesignId=c.id;}
        else if(op==='ship-delete'){
          const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить проект?'},content:'<p>Проект и его запись в ростере будут удалены.</p>'});
          if(!ok)return;deleteDesign(data,designId,{isGM});this.shipDesignId=null;
        }
        else if(op==='ship-roster')addToRoster(data,designId);
        else if(op==='ship-count'){
          const delta=Number(target.dataset.delta),entry=shipyardOf(data).roster.find(r=>r.id===target.dataset.entry);
          let reason='';
          if(delta<0){const r=await foundry.applications.api.DialogV2.prompt({window:{title:'Потеря корабля'},content:'<label>Причина <input name="reason" placeholder="Бой, авария, передача…"></label>',ok:{callback:(_e,b)=>b.form.elements.reason.value}}).catch(()=>null);if(r===null)return;reason=r;}
          else if(entry&&!entry.free&&!isGM){const design=shipyardOf(data).designs.find(d=>d.id===entry.designId);const cost=computeDesign(design,shipyardOf(data)).supplyCost;
            const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Постройка корабля'},content:`<p>Построить ещё один корабль за ${cost} очков снабжения?</p>`});if(!ok)return;}
          const out=changeCount(data,target.dataset.entry,delta,{isGM,by,reason});
          syncInstances(data);
          if(out.cost)ui.notifications.info(`Построено. Потрачено ${out.cost} очков снабжения.`);
        }
        else if(op==='ship-count-set')setCount(data,target.dataset.entry,target.closest('form')?.querySelector('[name="shipCountSet"]')?.value,{isGM,by});
        else if(op==='ship-free'){const entry=shipyardOf(data).roster.find(r=>r.id===target.dataset.entry);setFree(data,target.dataset.entry,!entry?.free,{isGM});}
        else if(op==='ship-avail'){const yard=shipyardOf(data),{componentAvailable,COMPONENT_BY_ID}=await import('./ships.mjs');setAvailability(data,target.dataset.component,!componentAvailable(yard,COMPONENT_BY_ID[target.dataset.component]),{isGM});}
        else if(op==='ship-settings')setShipyardSettings(data,{supplyPerShipPoint:get('supplyPerShipPoint'),supplyBase:get('supplyBase')},{isGM});
        else if(op==='ship-repair'){const ship=shipsOf(data).find(x=>x.id===target.dataset.ship);setRepairing(data,[ship.id],!ship.repairing);}
        else if(op==='ship-unit-edit'){if(!(await this.editShipUnit(data,target.dataset.ship)))return;}
        else return;
        if(['ship-count','ship-count-set','ship-delete','ship-roster'].includes(op))syncInstances(data);
      } else if(op.startsWith('ground-')) {
        const isGM=game.user.isGM,by=game.user.name,id=target.dataset.id;
        const count=()=>Number(target.closest('form')?.querySelector('[name="groundCount"]')?.value||1);
        if(op==='ground-create'){const d=G.createDesign(data,{templateId:target.dataset.template,author:by,isGM});this.groundPicking=false;this.groundDesignId=d.id;}
        else if(op==='ground-template')G.updateDesign(data,id,{templateId:target.dataset.template},{isGM});
        else if(op==='ground-info')G.updateDesign(data,id,{name:get('groundName')??undefined,notes:get('groundNotes')??undefined,improvements:get('groundImprovements')??undefined,features:get('groundFeatures')??undefined,gear:get('groundGear')??undefined,blessing:get('groundBlessing')??undefined,model:fd?.has?.('groundModel')?get('groundModel'):undefined,elite:fd?.has?.('groundElite')?get('groundElite'):undefined,secondary:fd?.has?.('groundSecondary0')?[get('groundSecondary0'),get('groundSecondary1')].filter(x=>x!=null):undefined},{isGM});
        else if(op==='ground-copy'){const c=G.copyDesign(data,id,by);this.groundDesignId=c.id;}
        else if(op==='ground-delete'){if(!(await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить проект отряда?'},content:'<p>Проект и его запись в ростере будут удалены.</p>'})))return;G.deleteDesign(data,id,{isGM});this.groundDesignId=null;}
        else if(op==='ground-roster'){G.addToRoster(data,id);this.groundDesignId=null;}
        else if(op==='ground-add'){const entry=G.barracksOf(data).roster.find(r=>r.id===target.dataset.entry),n=count();
          if(entry&&!entry.free&&!isGM){const d=G.barracksOf(data).designs.find(x=>x.id===entry.designId),cost=G.designPriceOf(data,d)*n;
            if(!(await foundry.applications.api.DialogV2.confirm({window:{title:'Набор отрядов'},content:`<p>Набрать ${n} отр. за ${cost} очков снабжения?</p>`})))return;}
          const out=G.addUnits(data,target.dataset.entry,n,{isGM,by,deployed:G.deployedUnits(doc)});if(out.cost)ui.notifications.info(`Набрано. Потрачено ${out.cost} очков снабжения.`);}
        else if(op==='ground-remove'){const r=await foundry.applications.api.DialogV2.prompt({window:{title:'Списание из резерва'},content:'<label>Причина <input name="reason" placeholder="Потери, роспуск…"></label>',ok:{callback:(_e,b)=>b.form.elements.reason.value}}).catch(()=>null);if(r===null)return;
          G.removeReserve(data,target.dataset.entry,count(),{by,reason:r});}
        else if(op==='ground-free'){const e=G.barracksOf(data).roster.find(r=>r.id===target.dataset.entry);G.setFree(data,target.dataset.entry,!(e?.free!==false),{isGM});}
        else if(op==='ground-avail'){const b=G.barracksOf(data);G.setAvailability(data,target.dataset.template,b.availability[target.dataset.template]===false,{isGM});}
        else if(op==='ground-prices'){const prices={};for(const el of target.closest('form').querySelectorAll('input[name^="price-"]'))prices[el.name.slice(6)]=el.value;G.setPrices(data,prices,{isGM});}
        else return;
      } else if(op.startsWith('army-')||op.startsWith('fl-')||op==='ship-rename'||op==='fleet-settings') {
        const isGM=game.user.isGM;
        if(op==='fl-new'){const esc=foundry.utils.escapeHTML,nodes=(data.route||[]);if(!nodes.length)throw new Error('Сначала добавьте систему во вкладке «Путь».');
          const content=`<div class="kor-auto"><label class="kor-auto-row"><span><b>Название</b></span><input name="name" maxlength="80" placeholder="Например, Боевая группа «Меч»" autofocus></label><label class="kor-auto-row"><span><b>Система</b></span><select name="loc">${nodes.map(n=>`<option value="${esc(n.id)}">${esc(n.name)}${['supply','start'].includes(n.status)?' · снабжение':''}</option>`).join('')}</select></label></div>`;
          const r=await foundry.applications.api.DialogV2.input({window:{title:'Новый флот'},position:{width:420},content,ok:{label:'Создать'}});if(!r)return;
          const v=k=>r?.get?.(k)??r?.object?.[k]??r?.[k];const f=createFleet(data,{name:v('name'),location:String(v('loc'))});this._folds??={};if(f?.id)this._folds.fleet=f.id;}
        else if(op==='army-create'){if(!get('fleetLocation'))throw new Error('Укажите систему, где стоит армия.');createFleet(data,{name:get('fleetName'),location:String(get('fleetLocation'))});}
        else if(op==='army-rename'){const f=fleetsOf(data).find(x=>x.id===target.dataset.id);const name=await this.askText('Название армии',f?.name);if(name==null)return;renameFleet(data,f.id,name);}
        else if(op==='army-delete'){const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Распустить армию?'},content:'<p>Корабли перейдут в резерв.</p>'});if(!ok)return;deleteFleet(data,target.dataset.id);}
        else if(op==='army-move'){const r=await this.askMove(data,target.dataset.id);if(!r)return;moveFleet(data,target.dataset.id,r.location,{turns:isGM?r.turns:undefined});}
        else if(op==='army-transfer'){const r=await this.askTransfer(data,target.dataset.from||null);if(!r)return;
          const ids=pickShips(data,{fromFleetId:target.dataset.from||null,designId:r.designId,count:r.count});const out=transferShips(data,ids,r.to||null,{turns:isGM?r.turns:undefined});
          ui.notifications.info(`Переброшено сразу: ${out.instant}; ушли в варп: ${out.warp}.`);}
        else if(op==='fl-transfer'||op==='fl-assign'){
          const box=target.closest('[data-loc-group]'),ids=[...box.querySelectorAll('input[data-ship-check]:checked')].map(x=>x.value),to=box.querySelector('select[data-ship-to]')?.value;
          if(!ids.length)throw new Error('Отметьте корабли галочками.');if(!to)throw new Error('Выберите, куда перебросить.');
          let dest=to;
          if(to==='new'){const name=await this.askText('Новый флот','');if(name==null)return;dest=createFleet(data,{name,location:box.dataset.locGroup}).id;}
          const out=transferShips(data,ids,to==='reserve'?null:dest,{turns:1});
          ui.notifications.info(`Переброшено сразу: ${out.instant}${out.warp?`; через резерв в варпе: ${out.warp} (прибудут через глобальный ход)`:''}.`);}
        else if(op==='ship-rename'){const sh=shipsOf(data).find(x=>x.id===target.dataset.ship);if(!sh)throw new Error('Корабль не найден.');
          const r=await foundry.applications.api.DialogV2.input({window:{title:'Название корабля'},content:`<div class="gwd-world-name-row"><input name="name" maxlength="80" value="${foundry.utils.escapeHTML(sh.name)}"><button type="button" class="gwd-icon-btn" data-ship-roll title="Случайное"><i class="fa-solid fa-dice"></i></button></div>`,ok:{label:'Сохранить'},
            render:(ev,d)=>{const el=d?.element||d;el?.querySelector?.('[data-ship-roll]')?.addEventListener('click',()=>{el.querySelector('input[name=name]').value=shipName(new Set(shipsOf(data).map(x=>x.name)));});}});
          if(!r?.name)return;sh.name=String(r.name).trim().slice(0,80);}
        else if(op==='fl-commander'){const f=fleetsOf(data).find(x=>x.id===target.dataset.id);if(!f)throw new Error('Флот не найден.');f.commanderActorId=String(target.value||'');}
        else if(op==='army-repair'){const ids=shipsOf(data).filter(x=>x.fleetId===target.dataset.id).map(x=>x.id);setRepairing(data,ids,true);}
        else if(op==='fleet-settings'){if(!isGM)throw new Error('Только ведущий.');const n=k=>Number(get(k));
          data.shipyard.fleetSettings={crewRating:n('crewRating'),warpTurns:Math.max(1,n('warpTurns')),repairOutside:n('repairOutside'),repairStep:Math.max(1,n('repairStep')),repairCostPercent:n('repairCostPercent')};}
      } else if(op.startsWith('hero-')){
        const key=target.dataset.key;
        const HT=await import('./heroes-tab.mjs'),actorOf=k=>String(k||'').startsWith('a:')?game.actors.get(String(k).slice(2)):null;
        if(op==='hero-save')saveHero(data,key,{style:get('heroStyle')??undefined,customStyle:get('heroCustom')??undefined,title:get('heroTitle')??undefined,motto:get('heroMotto')??undefined,story:get('heroStory')??undefined},{relationHero:!!actorOf(key)?.getFlag(SCOPE,'relationHero'),isGM:game.user.isGM});
        else if(op==='hero-tpl-add')HT.addStyleTemplate(data,{name:get('tplName'),skills:[get('tplSkill0'),get('tplSkill1'),get('tplSkill2')]});
        else if(op==='hero-tpl-del'){if(Object.values(data.heroes||{}).some(h=>h.style==='tpl:'+target.dataset.id))throw new Error('Шаблон занят героем — сначала смените ему стиль.');HT.removeStyleTemplate(data,target.dataset.id);}
        else if(op==='hero-elite'||op==='hero-command'){if(!game.user.isGM)throw new Error('Это отмечает ведущий.');const a=actorOf(key);if(!a)throw new Error('У героя нет листа.');
          const flag=op==='hero-elite'?'eliteCommander':'canCommand';await a.setFlag(SCOPE,flag,!a.getFlag(SCOPE,flag));if(op==='hero-elite'&&a.getFlag(SCOPE,'eliteCommander')&&!a.getFlag(SCOPE,'canCommand'))await a.setFlag(SCOPE,'canCommand',true);return this.render();}
        else if(op==='hero-npc-create'){if(!game.user.isGM)throw new Error('НПС-героя создаёт ведущий.');const style=get('npcStyle');if(!style)throw new Error('Выберите стиль.');
          const {rollNpcHero,skillPatch}=await import('./npc-hero-gen.mjs'),{explorer}=await import('../../core/catalog.mjs'),FD=await import('../../core/folders.mjs');
          const role=style.startsWith('tpl:')?null:style,tpl=style.startsWith('tpl:')?(data.styleTemplates||[]).find(t=>'tpl:'+t.id===style):null;
          const gen=rollNpcHero(style,{role:role||'commander',actions:tpl?.actions});const nm=String(get('npcHeroName')||'').trim()||gen.name;
          const [actor]=await Actor.createDocuments([{name:nm,type:'npc',img:gen.img,folder:await FD.folderId('Actor',FD.PATHS.factionHeroes(doc.name)),
            ownership:{default:0,...Object.fromEntries((data.userIds||[]).map(id=>[id,2]))},prototypeToken:{name:nm,texture:{src:gen.img}},
            system:{characteristics:gen.characteristics,skills:skillPatch(gen.skills,explorer().skills),wounds:{value:gen.wounds,max:gen.wounds},fatigue:{value:0},fate:{value:gen.fate,max:gen.fate}},
            flags:{[SCOPE]:{npcHero:true,npcHeroJid:doc.id}}}]);
          data.crewActorIds=[...new Set([...(data.crewActorIds||[]),actor.id])];toggleNpcHero(data,'a:'+actor.id);heroOf(data,'a:'+actor.id).style=style;}
        else if(op==='hero-deed')addDeed(data,key,{text:get('deedText'),date:{y:get('y'),d:get('d'),c:get('c')}});
        else if(op==='hero-deed-del')removeDeed(data,key,target.dataset.id);
        else if(op==='hero-npc'){const k=get('heroNpc');if(!k)throw new Error('Выберите НПС.');toggleNpcHero(data,k);}
        else if(op==='hero-npc-remove')toggleNpcHero(data,key);
      } else if(['npc-add','npc-del','roles-save','role-add','role-del','team-lock'].includes(op)){
        const isGM=game.user.isGM;
        if(op==='team-lock'){if(!isGM)throw new Error('Замок ставит только ведущий.');data.teamLocked=!data.teamLocked;}
        else if(op==='npc-add')addNpc(data,{name:get('npcName'),notes:get('npcNotes')},{isGM});
        else if(op==='npc-del')removeNpc(data,target.dataset.id,{isGM});
        else if(op==='role-add')addCustomRole(data,get('roleTitle'),{isGM});
        else if(op==='role-del')removeCustomRole(data,target.dataset.id,{isGM});
        else if(op==='roles-save')saveRoles(data,Object.fromEntries(fd?fd.entries():[]),{isGM});
      } else if(op==='world-new'||op==='world-edit'){
        const cur=op==='world-edit'?(data.worlds||[]).find(w=>w.id===target.dataset.id):null;
        if(cur&&!canEditWorld(cur,game.user.isGM))throw new Error('Мир закрыт ведущим.');
        const r=await foundry.applications.api.DialogV2.input({window:{title:cur?`Мир: ${cur.name}`:'Новый мир'},position:{width:600},content:worldForm(cur,foundry.utils.escapeHTML),ok:{label:'Сохранить'},render:(ev,d)=>bindWorldForm(d?.element||d?.[0]||d||ev?.target?.element)});
        if(!r)return;if(!String(r.name||'').trim())throw new Error('Укажите название мира.');
        upsertWorld(data,{...r,id:cur?.id},{isGM:game.user.isGM});
      } else if(op==='world-del'){
        const w=(data.worlds||[]).find(x=>x.id===target.dataset.id);
        if(!(await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить мир?'},content:`<p>Удалить «${foundry.utils.escapeHTML(w?.name||'')}»?</p>`})))return;
        deleteWorld(data,target.dataset.id,{isGM:game.user.isGM});
      } else if(op==='world-lock'){
        toggleWorldLock(data,target.dataset.id,{isGM:game.user.isGM});
      } else if(op==='forces-save'){
        data.forcesNotes=safe(get('forcesNotes'),10000);
      } else if(op==='warrant-save'){
        if(!game.user.isGM)throw new Error('Патент меняет ведущий.');
        const st=String(get('warrantStatus')||''),age=String(get('warrantAge')||'');
        data.warrant={status:WARRANT_STATUS[st]?st:'valid',age:WARRANT_AGE[age]?age:'inherited',notes:safe(get('warrantNotes'),500)};
      } else if(op==='traits-save'){
        if(!game.user.isGM)throw new Error('Особенности фракции выбирает ведущий.');
        if(factionType(data)!=='rogue-trader')throw new Error('Особенности династий — только для вольных торговцев.');
        data.traitPicks=fd.getAll('traitPick').map(String).filter(id=>TRAIT_ITEMS.some(t=>t.id===id));
        data.uniqueUnits=fd.getAll('uniqueUnit').map(String).filter(id=>G.UNIQUE_UNITS.some(t=>t.id===id));
      } else if(op==='specials-save'){
        data.specialRules=safe(get('specialRules'),15000);
      } else if(op==='route-add'){
        visitSystem(data,get('systemName'),get('systemNotes'));
      } else if(op==='route-del'){
        const id=String(target.dataset.id||'');const n=data.route.find(r=>r.id===id);
        if(!(await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить систему из пути?'},content:`<p>Удалить «${foundry.utils.escapeHTML(n?.name||'')}»? Флоты в ней перейдут в предыдущую систему.</p>`})))return;
        removeRouteNode(data,id);this.selectedRouteId=null;
      } else if(op==='route-move'){
        moveRouteNode(data,String(target.dataset.id),Number(target.dataset.dir));
      } else if(op==='route-save'){
        const id=String(get('nodeId')||'');if(!data.route.some(r=>r.id===id))throw new Error('Система не найдена.');
        updateRouteNode(data,id,{name:get('routeName')??undefined,notes:get('routeNotes')??undefined});
        if(id==='start'){}else{
        const prevStatus=data.route.find(r=>r.id===id)?.status,nextStatus=String(get('routeStatus'));
        if(nextStatus==='raided'&&prevStatus!=='raided'&&game.user.isGM){
          const others=(game.journal?.contents||[]).filter(j=>j.getFlag(SCOPE,'kind')==='dynasty'&&j.id!==doc.id);
          const r=await foundry.applications.api.DialogV2.input({window:{title:'Разорение системы снабжения'},content:`<label>Кто разорил <select name="raider"><option value="">никто из фракций — ресурсы просто потеряны</option>${others.map(j=>`<option value="${j.id}">${foundry.utils.escapeHTML(j.name)}</option>`).join('')}</select></label>
            <label>Доля ресурсов, % <input type="number" name="pct" min="0" max="100" value="25"></label><p class="notes">Эта доля снабжения и фракционных ресурсов (кроме фактора прибыли) уходит разорителю.</p>`,ok:{label:'Разорить'}}).catch(()=>null);
          if(r===null)return;
          const raiderJ=r.raider?game.journal.get(r.raider):null,raider=raiderJ?foundry.utils.deepClone(raiderJ.getFlag(SCOPE,'data')||{}):{resources:{}};
          const moved=raidTransfer(data,raider,r.pct),text=Object.entries(moved).map(([k,v])=>`${RESOURCE_LABELS[k]||k} ${v}`).join(', ')||'ничего';
          if(raiderJ){raider.chronicles=[{id:uid(),text:`Разорена система «${data.route.find(n=>n.id===id)?.name}» фракции ${doc.name}: добыча — ${text}.`,author:'Ведущий',at:new Date().toLocaleString('ru-RU')},...(raider.chronicles||[])];await raiderJ.setFlag(SCOPE,'data',raider);}
          data.chronicles=[{id:uid(),text:`Система «${data.route.find(n=>n.id===id)?.name}» разорена${raiderJ?` фракцией ${raiderJ.name}`:''}: потеряно — ${text}.`,author:'Ведущий',at:new Date().toLocaleString('ru-RU')},...(data.chronicles||[])];
          ui.notifications.info(`Разорение: ${text}.`);}
        setRouteState(data,id,nextStatus);}
        const node=data.route.find(r=>r.id===id);node.name=safe(get('routeName'),140)||node.name;node.notes=safe(get('routeNotes'),2000);
        this.selectedRouteId=null;
      } else if(op==='arrive'){
        data.arrived=!data.arrived;
        if(data.arrived) {
          for(const node of data.route)if(node.status==='current')node.status='supply';
        } else if(data.route.length>1&&!data.route.some(n=>n.status==='current')) {
          data.route.at(-1).status='current';
        }
      } else if(op==='chronicle-add'){
        upsertChronicle(data,{title:get('chronicleTitle'),text:get('chronicleText'),kind:get('chronicleKind'),date:{y:get('y'),d:get('d'),c:get('c')},author:game.user.name});
      } else if(op==='chronicle-edit'){
        const e=(data.chronicles||[]).find(x=>x.id===target.dataset.id);if(!e)throw new Error('Запись не найдена.');
        const esc=foundry.utils.escapeHTML,kinds=Object.entries(KIND_LABELS).map(([k,l])=>`<option value="${k}" ${k===(e.kind||'event')?'selected':''}>${l}</option>`).join('');
        const r=await foundry.applications.api.DialogV2.input({window:{title:'Запись хроники'},position:{width:560},content:`<div class="gwd-world-form"><label>Заголовок <input name="title" maxlength="120" value="${esc(e.title||'')}"></label>
          <label>Вид <select name="kind">${kinds}</select></label>${dateFields(e.date||nowOf(data))}<label>Текст <textarea name="text" rows="6">${esc(e.text||'')}</textarea></label></div>`,ok:{label:'Сохранить'}});
        if(!r)return;upsertChronicle(data,{id:e.id,title:r.title,text:r.text,kind:r.kind,date:{y:r.y,d:r.d,c:r.c}});
      } else if(op==='chronicle-del'){
        data.chronicles=data.chronicles.filter(e=>e.id!==target.dataset.id);
      } else if(op==='calendar-now'){
        const r=await foundry.applications.api.DialogV2.input({window:{title:'Дата кампании'},content:dateFields(nowOf(data)),ok:{label:'Сохранить'}});if(!r)return;setNow(data,{y:r.y,d:r.d,c:r.c});
      } else if(op==='calendar-step'){
        advanceNow(data,Number(target.dataset.n)||1);
      } else if(op==='relation-save'){
        if(!game.user.isGM)throw new Error('Отношения меняет только ведущий.');
        const key=target.dataset.key;if(!FACTION_BY_KEY[key])throw new Error('Неизвестная фракция.');
        const level=Math.max(-3,Math.min(3,Math.trunc(Number(get('level-'+key))||0)));
        const before=foundry.utils.deepClone(data);
        data.relations={...(data.relations||{}),[key]:{...(data.relations?.[key]||{}),level,link:!!get('link-'+key),notes:safe(get('notes-'+key),2000)}};
        if(chaosBetrayal(before,data)){
          const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Космодесант станет −3'},content:`<p>Связь или положительное отношение с <b>${FACTION_BY_KEY[key].name}</b> — это предательство в глазах ордена.</p><p>Космодесант станет <b>−3</b>: отряды, корабли и брат-космодесантник уйдут, а орден получит право на карательную экспедицию.</p><p>Продолжить?</p>`});
          if(!ok)return;
          const {astartesBetrayal}=await import('./relation-heroes.mjs');const lines=await astartesBetrayal(doc,data);
          await ChatMessage.create({speaker:{alias:doc.name},content:`<p><b>Орден отворачивается от «${foundry.utils.escapeHTML(doc.name)}».</b> Отношения с Космодесантом: −3.</p>${lines.length?`<ul>${lines.map(l=>`<li>${foundry.utils.escapeHTML(l)}</li>`).join('')}</ul>`:''}`});
        }
        {const CH=await import('./church.mjs'),fx=CH.relationChangeEffects(before,data);
         if(fx.length)await ChatMessage.create({speaker:{alias:doc.name},content:`<p><b>Экклезиархия и Инквизиция</b></p><ul>${fx.map(l=>`<li>${foundry.utils.escapeHTML(l)}</li>`).join('')}</ul>`});}
        if(relationOf(data,'astartes').level<=-2){const need=startWriteOff(data);
          if(need)await ChatMessage.create({speaker:{alias:doc.name},content:`<p>Космодесант: «цена союза» — в общей войне погибли ${need} кораблей династии. Спишите их во вкладке «Флот → Армии».</p>`});}
        if(factionType(data)==='rogue-trader'){
          const grants=pendingGrants(data);
          if(grants.length){
            const chaosJ=game.journal.find(j=>j.getFlag(SCOPE,'kind')==='dynasty'&&factionType(j.getFlag(SCOPE,'data')||{})==='chaos');
            if(!chaosJ)ui.notifications.warn('Фракция Хаоса не найдена — подкрепления не выданы.');
            else{const cd=foundry.utils.deepClone(chaosJ.getFlag(SCOPE,'data'));const lines=[];
              for(const g of grants){G.grantUnits(cd,g.templateId,g.n,{reason:g.title});const r=data.relations[g.key];data.relations[g.key]={...r,granted:{...(r.granted||{}),[g.level]:true}};lines.push(`${g.title}: +${g.n} × ${G.templateById(g.templateId)?.name||g.templateId}`);}
              await chaosJ.setFlag(SCOPE,'data',cd);
              await ChatMessage.create({whisper:game.users.filter(u=>u.isGM).map(u=>u.id),speaker:{alias:chaosJ.name},content:`<p>Подкрепления Хаосу из-за отношений «${doc.name}» (один раз):</p><ul>${lines.map(l=>`<li>${l}</li>`).join('')}</ul><p>Отряды в резерве казармы «${chaosJ.name}».</p>`});}
          }
        }
      } else if(op.startsWith('church-')||op.startsWith('inq-')){
        const CH=await import('./church.mjs'),gmOnly=['church-faith','church-faith-set','inq-susp','inq-susp-set','inq-toggle','inq-protect','inq-trigger'];
        if(gmOnly.includes(op)&&!game.user.isGM)throw new Error('Это меняет только ведущий.');
        const {mapScenes}=await import('./army-ui.mjs'),scenes=mapScenes(),temples=scenes.reduce((t,sc)=>t+(sc.map.regions||[]).filter(r=>r.owner===doc.id&&r.building==='temple').length,0);
        const say=async lines=>{if(lines.length)await ChatMessage.create({speaker:{alias:doc.name},whisper:[...new Set([...(data.userIds||[]),...game.users.filter(u=>u.isGM).map(u=>u.id)])],content:`<ul>${lines.map(l=>`<li>${foundry.utils.escapeHTML(l)}</li>`).join('')}</ul>`});};
        if(op==='church-faith'){const d=Number(target.dataset.delta)||0;if(d>0)CH.addFaith(data,d,{temples});else CH.addFaith(data,d);}
        else if(op==='church-faith-set')CH.setFaith(data,get('church-faith'));
        else if(op==='inq-susp')await say(CH.changeSuspicion(data,Number(target.dataset.delta)||0,target.dataset.why||'решение ведущего').lines);
        else if(op==='inq-susp-set')await say(CH.setSuspicion(data,get('inq-suspicion')));
        else if(op==='inq-toggle'){data.inquisition={...(data.inquisition||{}),enabled:!CH.inqEnabled(data)};}
        else if(op==='inq-protect'){if(data.inquisition?.protected)throw new Error('Фракцию под защитой выбирают один раз.');const k=get('inq-protected');if(!FACTION_BY_KEY[k])throw new Error('Выберите фракцию.');
          data.inquisition={...(data.inquisition||{}),protected:k};const before=foundry.utils.deepClone(data);await say(CH.relationChangeEffects(before,data));}
        else if(op==='church-donate'){const sc=strategyCycleKey();await say(CH.donate(data,sc));}
        else if(op==='church-miracle'){
          const m=CH.MIRACLE_BY_ID[target.dataset.id],why=CH.miracleBlock(data,target.dataset.id);if(why)throw new Error(why);
          const own=scenes.filter(sc=>sc.map.participants?.length?sc.map.participants.includes(doc.id):true);
          if(!own.length)throw new Error('Чудеса работают на стратегической карте — нет сцены с картой.');
          const {forceOf}=await import('../../strategy/runtime.mjs'),esc=foundry.utils.escapeHTML;
          const opts=own.map(sc=>{const arm=forceOf(doc.id,sc.id).armies.filter(a=>(a.units||[]).some(u=>u.status!=='destroyed'&&u.hp>0));return {sc,arm};});
          const sceneSel=`<label>Карта <select name="sceneId">${opts.map(o=>`<option value="${o.sc.id}">${esc(o.sc.name)}</option>`).join('')}</select></label>`;
          const cityOpts=m.target==='armyOrCity'?opts.flatMap(o=>(o.sc.map.regions||[]).filter(r=>r.owner===doc.id&&r.capital>=0).map(r=>`<option value="${o.sc.id}|city:${r.id}">${esc(o.sc.name)} · город «${esc(r.name)}»</option>`)).join(''):'';
          const armySel=m.target==='army'||m.target==='armyOrCity'?`<label>${cityOpts?'Армия или город':'Армия'} <select name="armyId">${opts.flatMap(o=>o.arm.map(a=>`<option value="${o.sc.id}|${a.id}">${esc(o.sc.name)} · ${esc(a.name)}</option>`)).join('')}${cityOpts}</select></label>`:sceneSel;
          if((m.target==='army'&&!opts.some(o=>o.arm.length))||(m.target==='armyOrCity'&&!opts.some(o=>o.arm.length)&&!cityOpts))throw new Error('Нет армий с отрядами.');
          const res=await foundry.applications.api.DialogV2.input({window:{title:m.name},content:`<p>${esc(m.text)}</p><p>Цена: <b>${m.cost}</b> веры (есть ${CH.faithOf(data)}).</p>${armySel}`});
          if(!res)return;
          const [sceneId,pick]=m.target==='army'||m.target==='armyOrCity'?String(res.armyId).split('|'):[res.sceneId,''];
          const regionId=pick?.startsWith('city:')?pick.slice(5):'',armyId=regionId?'':pick;
          const {strategyRequest}=await import('../../strategy/runtime.mjs');await strategyRequest('miracle',{sceneId,jid:doc.id,id:m.id,armyId,regionId});
          return;}
        else if(op==='church-dedicate'){const own=scenes[0];if(!own)throw new Error('Нет сцены с картой.');
          const {strategyRequest}=await import('../../strategy/runtime.mjs');await strategyRequest('dedicate',{sceneId:own.id,jid:doc.id,to:target.dataset.to});return;}
        else throw new Error('Неизвестное действие.');
      } else if(op==='relation-service'){
        if(!game.user.isGM)throw new Error('Нарративные возможности применяет ведущий.');
        const key=target.dataset.key,lvl=Number(target.dataset.level),e=RELATION_EFFECTS[key]?.[String(lvl)];if(!e)throw new Error('Возможность не найдена.');
        if(e.once==='expedition'){if(data.relations?.[key]?.expeditionUsed)throw new Error('Уже применено в этой экспедиции.');data.relations={...data.relations,[key]:{...data.relations[key],expeditionUsed:true}};}
        if(e.once==='game'){if(data.relations?.[key]?.gameUsed)throw new Error('Уже применено — раз за игру.');data.relations={...data.relations,[key]:{...data.relations[key],gameUsed:true}};}
        if(e.once==='cycle'){const c=strategyCycleKey();if(data.relations?.[key]?.cycleUsed===c)throw new Error('Уже применено в этом цикле стратегической карты.');data.relations={...data.relations,[key]:{...data.relations[key],cycleUsed:c}};}
        await ChatMessage.create({speaker:{alias:FACTION_BY_KEY[key].name},content:`<p><b>${e.service||e.title}</b> — ${doc.name}</p><p>${e.text}</p><p><i>Последствия определяет ведущий.</i></p>`});
      } else if(op==='relation-expedition-reset'){
        if(!game.user.isGM)throw new Error('Только ведущий.');
        const key=target.dataset.key;data.relations={...data.relations,[key]:{...data.relations?.[key],expeditionUsed:false}};
      } else if(op==='relation-hero'){
        if(!game.user.isGM)throw new Error('Нанимает ведущий: попросите его в игре.');
        const {hireRelationHero}=await import('./relation-heroes.mjs');let price=0;
        if(RELATION_HEROES[target.dataset.type]?.price){const r=await foundry.applications.api.DialogV2.input({window:{title:'Цена героя'},content:'<label>Цена в очках снабжения <input name="price" type="number" min="0" value="100"></label>',ok:{label:'Нанять'}}).catch(()=>null);if(!r)return;price=Number(r.price)||0;}
        await hireRelationHero(doc,data,target.dataset.type,{price});
      } else if(op==='diplomacy-add'){
        if(!game.user.isGM)throw new Error('Редактировать дипломатию может только ведущий.');
        const faction=safe(get('factionName'),150);if(!faction)throw new Error('Укажите фракцию.');
        data.diplomacy.push({id:uid(),faction,relationship:safe(get('relationship'),70),notes:safe(get('relationNotes'),2000)});
      } else if(op==='diplomacy-del'){
        if(!game.user.isGM)throw new Error('Редактировать дипломатию может только ведущий.');
        data.diplomacy=data.diplomacy.filter(e=>e.id!==target.dataset.id);
      } else if(op==='ork-exchange'){
        if(factionType(data)!=='orks')throw new Error('Обменник есть только у орков.');
        const r=orkExchange(data,target.dataset.give,get('exchangeAmount'),strategyTurn());
        ui.notifications.info((r.give==='metal'?`Обмен: −${r.spend} металла, +${r.got} зубов.`:`Обмен: −${r.spend} зубов, +${r.got} металла.`)+` Настроение барыги: ×${r.mood}.`);
      } else if(op==='ork-brawl'){
        const [sceneId,armyId]=String(get('brawlArmy')||'').split('|');if(!armyId)throw new Error('Выберите армию.');
        const {strategyRequest}=await import('../../strategy/runtime.mjs');await strategyRequest('orkBrawl',{sceneId,jid:doc.id,armyId});return;
      } else if(op==='ork-rates'){
        if(!game.user.isGM)throw new Error('Курс обменника меняет только ведущий.');
        const n=k=>Math.max(0.01,Math.round((Number(get(k))||0)*100)/100);
        data.orkMechanics={...(data.orkMechanics||{}),exchange:{...(data.orkMechanics?.exchange||{}),metalToTeeth:n('metalToTeeth'),teethToMetal:n('teethToMetal')}};
      } else if(op==='ork-waaagh'){
        if(!game.user.isGM)throw new Error('Только ведущий может изменять уровень ВАААГХ!.');
        if(factionType(data)!=='orks')throw new Error('Эта механика доступна только Оркам.');
        const lvl=Math.max(1, Math.min(10, Number(get('waaaghLevel')||1)));
        data.orkMechanics={...(data.orkMechanics||{}), waaaghLevel:lvl};
      } else if(op==='chaos-taint'){
        if(!game.user.isGM)throw new Error('Скверну изменяет только ведущий.');
        if(factionType(data)!=='chaos')throw new Error('Эта механика доступна только Хаосу.');
        const lvl=Number(get('taintLevel'));
        if(!Number.isInteger(lvl)||lvl<0||lvl>10000)throw new Error('Скверна должна быть целым числом от 0 до 10000.');
        data.chaosMechanics={...(data.chaosMechanics||{}), taintLevel:lvl};
      } else if(op==='chaos-favor'){
        if(!game.user.isGM)throw new Error('Благосклонность богов изменяет только ведущий.');
        if(factionType(data)!=='chaos')throw new Error('Эта механика только для Хаоса.');
        const form=target.closest('form');
        const favorInput=new FormData(form);
        const favors={...(data.chaosMechanics?.godFavors||{})};
        for(const god of CHAOS_GODS){
          const value=Number(favorInput.get(`favor-${god.id}`));
          if(!Number.isInteger(value)||value<0||value>3)throw new Error(`Уровень ${god.name} должен быть от 0 до 3.`);
          favors[god.id]=value;
        }
        data.chaosMechanics={...(data.chaosMechanics||{}),godFavors:favors};
      } else if(op==='tree-add'){
        const title=safe(get('devTitle'),150);if(!title)throw new Error('Укажите название улучшения.');
        data.development.push({id:uid(),title,description:safe(get('devNotes'),2000),unlocked:false});
      } else if(op==='tree-toggle'){
        const item=data.development.find(x=>x.id===target.dataset.id);if(item)item.unlocked=!item.unlocked;
      } else if(op==='tree-del'){
        data.development=data.development.filter(e=>e.id!==target.dataset.id);
      } else return;
      await doc.setFlag(SCOPE,'data',data);
      if(/-save$|-info$|-prices$/.test(op))ui.notifications.info('Сохранено.');
      return this.render();
    } catch(err){console.error(`${MOD} | ${op}`,err);ui.notifications.error(`Фракции: ${err.message||err}`);}
  }

  async ensureInstances(){
    const doc=this.current;if(!doc||!game.user.isGM&&!editable(doc))return;
    const data=foundry.utils.deepClone(doc.getFlag(SCOPE,'data'));const before=JSON.stringify(data.shipyard?.ships||[]);
    syncInstances(data);if(JSON.stringify(data.shipyard.ships)!==before)await doc.setFlag(SCOPE,'data',data);
  }
  async askText(title,value=''){
    const r=await foundry.applications.api.DialogV2.prompt({window:{title},content:`<input name="v" value="${foundry.utils.escapeHTML(value||'')}" maxlength="80">`,ok:{callback:(_e,b)=>b.form.elements.v.value}}).catch(()=>null);
    return r;
  }
  async askMove(data,fleetId){
    const f=fleetsOf(data).find(x=>x.id===fleetId);const nodes=(data.route||[]).filter(n=>n.id!==f?.location);
    if(!nodes.length)throw new Error('В пути фракции нет других систем.');
    const turns=game.user.isGM?`<label>Ходов в варпе <input name="turns" type="number" min="1" max="20" value="${fleetSettings(data).warpTurns}"></label>`:`<p>Переход займёт ${fleetSettings(data).warpTurns} глоб. ход(а).</p>`;
    const r=await foundry.applications.api.DialogV2.input({window:{title:`Варп-переход: ${f?.name}`},content:`<label>Система назначения <select name="location">${nodes.map(n=>`<option value="${n.id}">${foundry.utils.escapeHTML(n.name)}</option>`).join('')}</select></label>${turns}`,ok:{label:'Уйти в варп'}});
    return r?{location:r.location,turns:Number(r.turns)||undefined}:null;
  }
  async askTransfer(data,from){
    const pool=shipsOf(data).filter(s=>(s.fleetId||null)===(from||null)&&!s.transit&&!s.hulk);
    if(!pool.length)throw new Error('Здесь нет кораблей для переброски.');
    const y=shipyardOf(data),by={};for(const s of pool)by[s.designId]=(by[s.designId]||0)+1;
    const esc=foundry.utils.escapeHTML;
    const designs=Object.entries(by).map(([id,n])=>`<option value="${id}">${esc(y.designs.find(d=>d.id===id)?.name||'—')} · ${n}</option>`).join('');
    const targets=[{id:'',name:'Резерв'},...fleetsOf(data)].filter(f=>(f.id||null)!==(from||null)).map(f=>`<option value="${f.id}">${esc(f.name)}</option>`).join('');
    const turns=game.user.isGM?`<label>Ходов в варпе (если системы разные) <input name="turns" type="number" min="1" max="20" value="${fleetSettings(data).warpTurns}"></label>`:'';
    const r=await foundry.applications.api.DialogV2.input({window:{title:'Переброска кораблей'},content:`<label>Тип кораблей <select name="designId">${designs}</select></label><label>Количество <input name="count" type="number" min="1" value="1"></label><label>Куда <select name="to">${targets}</select></label>${turns}<p>Сначала уходят самые целые корабли. Если армии в разных системах, корабли идут через варп.</p>`,ok:{label:'Перебросить'}});
    return r?{designId:r.designId,count:Number(r.count),to:r.to,turns:Number(r.turns)||undefined}:null;
  }
  async editShipUnit(data,shipId){
    if(!game.user.isGM)throw new Error('Только ведущий.');
    const ship=shipsOf(data).find(x=>x.id===shipId);if(!ship)throw new Error('Корабль не найден.');
    const max=shipMax(data,ship),esc=foundry.utils.escapeHTML;
    const r=await foundry.applications.api.DialogV2.input({window:{title:`Корабль: ${ship.name}`},content:`<label>Название <input name="name" value="${esc(ship.name)}"></label>
      <label>Прочность (макс. ${max}) <input name="hull" type="number" value="${ship.hull}"></label><label>Экипаж, % <input name="crew" type="number" min="0" max="100" value="${ship.crew}"></label>
      <label>Боевой дух <input name="morale" type="number" min="0" max="100" value="${ship.morale}"></label>
      <label>Рейтинг экипажа (пусто — как у фракции) <input name="crewRating" type="number" min="0" max="100" value="${ship.crewRating??''}"></label>
      <label class="checkbox"><input type="checkbox" name="hulk" ${ship.hulk?'checked':''}> Остов</label><label class="checkbox"><input type="checkbox" name="fix" > Починить все узлы</label><label class="checkbox"><input type="checkbox" name="rearm" > Пополнить торпеды, нова-снаряды, мины, авиакрыло и контрмеры</label>`,ok:{label:'Сохранить'}});
    if(!r)return false;
    ship.name=String(r.name||ship.name).slice(0,80);ship.hull=Math.min(max,Math.trunc(Number(r.hull)));ship.crew=Math.max(0,Math.min(100,Number(r.crew)||0));ship.morale=Math.max(0,Math.min(100,Number(r.morale)||0));
    ship.crewRating=r.crewRating===''||r.crewRating==null?null:Number(r.crewRating);ship.hulk=!!r.hulk;ship.crippled=ship.hull<=0;if(r.fix)ship.components={};if(r.rearm)rearmShip(ship);
    return true;
  }
  /** Отменить последний глобальный ход: вернуть данные всех фракций к снимку и счётчик хода назад. */
  async undoGlobalTurn(){
    if(!game.user.isGM)throw new Error('Отменять ход может только ведущий.');
    const b=game.settings.get(SCOPE,'globalTurnBackup')||{};if(!b.turn||!b.factions)throw new Error('Нечего отменять: снимка последнего хода нет.');
    const ok=await foundry.applications.api.DialogV2.confirm({window:{title:`Отменить глобальный ход ${b.turn}?`},content:`<p>Все фракции вернутся к состоянию перед ходом ${b.turn} (${foundry.utils.escapeHTML(b.at||'')}): варп-переходы, ремонт, отдых и лечение резервов.</p><p><b>Изменения во фракциях, сделанные после хода, тоже откатятся.</b> Армии на стратегических картах не затрагиваются.</p>`});
    if(!ok)return;
    for(const [jid,data] of Object.entries(b.factions)){const j=game.journal.get(jid);if(j)await j.setFlag(SCOPE,'data',data);}
    await game.settings.set(SCOPE,'campaignTurn',Math.max(0,b.turn-1));await game.settings.set(SCOPE,'globalTurnBackup',{});
    await ChatMessage.create({content:`<h3>Глобальный ход ${b.turn} отменён</h3><p>Фракции возвращены к состоянию до хода.</p>`,whisper:game.users.filter(u=>u.isGM).map(u=>u.id)});
    return this.render();
  }
  async globalTurn(){
    if(!game.user.isGM)throw new Error('Глобальный ход объявляет ведущий.');
    const turn=(Number(game.settings.get(SCOPE,'campaignTurn'))||0)+1;
    const ok=await foundry.applications.api.DialogV2.confirm({window:{title:`Глобальный ход ${turn}`},content:'<p>Обработать варп-переходы, ремонт и отдых резервов всех фракций?</p>'});
    if(!ok)return;
    const report=[];
    await game.settings.set(SCOPE,'globalTurnBackup',{turn,at:new Date().toLocaleString('ru-RU'),factions:Object.fromEntries(dynasties().map(j=>[j.id,foundry.utils.deepClone(j.getFlag(SCOPE,'data')||{})]))});
    for(const journal of dynasties()){
      const data=foundry.utils.deepClone(journal.getFlag(SCOPE,'data')||{});
      const lines=[...(data.shipyard?processGlobalTurn(data,{turn}):[]),...(data.barracks?G.reserveTurn(data):[])];if(!lines.length)continue;
      data.chronicles=[{id:uid(),title:`Глобальный ход ${turn}`,text:lines.join('\n'),author:'Ведущий',date:nowOf(data),kind:'event',at:new Date().toLocaleString('ru-RU')},...(data.chronicles||[])];
      await journal.setFlag(SCOPE,'data',data);report.push(`<h4>${foundry.utils.escapeHTML(journal.name)}</h4><p>${lines.map(l=>foundry.utils.escapeHTML(l)).join('<br>')}</p>`);
    }
    await game.settings.set(SCOPE,'campaignTurn',turn);
    await ChatMessage.create({content:`<h3>Глобальный ход ${turn}</h3>${report.join('')||'<p>Перемещений и ремонта не было.</p>'}`,whisper:game.users.filter(u=>u.isGM).map(u=>u.id)});
    return this.render();
  }
  /** Качество узла: уровень, затем столбцы таблиц 1-4/1-5. */
  async askQuality(data,rowUid){
    const d=shipyardOf(data).designs.find(x=>x.id===this.shipDesignId),row=d?.components.find(r=>r.uid===rowUid),c=COMPONENT_BY_ID[row?.componentId];if(!c)return null;
    const {DialogV2}=foundry.applications.api,esc=foundry.utils.escapeHTML;
    const level=await DialogV2.wait({window:{title:`Качество: ${c.name}`},content:`<p>Качество меняет энергию, пространство, цену в ОК и боевой дух (таблицы 1-4, 1-5 «Линейного флота Коронуса»). Боевой дух низкого и высшего качества — 1к5, бросается один раз.</p>`,
      buttons:Object.entries(QUALITY).map(([k,v])=>({action:k,label:v,default:k===(row.quality?.level||'common')}))});
    if(!level)return null;
    const opt=qualityOptions(c,level);if(!opt.count)return {level,pick:[]};
    const r=await DialogV2.input({window:{title:`${QUALITY[level]} качество: выберите ${opt.count===1?'одно':opt.count}`},content:`<div class="gwd-form">${Object.entries(opt.options).map(([k,v])=>`<label class="checkbox"><input type="checkbox" name="${k}" ${row.quality?.pick?.includes(k)?'checked':''}> ${esc(v)}</label>`).join('')}</div>`,ok:{label:'Применить'}});
    if(!r)return null;
    return {level,pick:Object.keys(opt.options).filter(k=>r[k])};
  }
  async groundImage(target){
    const doc=this.current;if(!doc||!editable(doc))return ui.notifications.warn('Недостаточно прав для редактирования.');
    const data=foundry.utils.deepClone(doc.getFlag(SCOPE,'data'));const design=G.barracksOf(data).designs.find(d=>d.id===target.dataset.id);if(!design)return;
    const Picker=foundry.applications?.apps?.FilePicker?.implementation||globalThis.FilePicker;
    new Picker({type:'image',current:design.img||'',callback:async path=>{
      try{const fresh=foundry.utils.deepClone(doc.getFlag(SCOPE,'data'));G.updateDesign(fresh,design.id,{img:path},{isGM:game.user.isGM});await doc.setFlag(SCOPE,'data',fresh);this.render();}
      catch(err){ui.notifications.error(`Фракции: ${err.message}`);}
    }}).render(true);
  }
  async shipImage(target){
    const doc=this.current;if(!doc||!editable(doc))return ui.notifications.warn('Недостаточно прав для редактирования.');
    const data=foundry.utils.deepClone(doc.getFlag(SCOPE,'data'));const design=shipyardOf(data).designs.find(d=>d.id===target.dataset.id);if(!design)return;
    const Picker=foundry.applications?.apps?.FilePicker?.implementation||globalThis.FilePicker;
    new Picker({type:'image',current:design.img||'',callback:async path=>{
      try{const fresh=foundry.utils.deepClone(doc.getFlag(SCOPE,'data'));updateDesignInfo(fresh,design.id,{img:path},{isGM:game.user.isGM});await doc.setFlag(SCOPE,'data',fresh);this.render();}
      catch(err){ui.notifications.error(`Фракции: ${err.message}`);}
    }}).render(true);
  }
  async shipAbility(target){
    const data=this.current?.getFlag(SCOPE,'data');const yard=shipyardOf(data);const design=yard.designs.find(d=>d.id===target.dataset.id);if(!design)return;
    const ability=computeDesign(design,yard).abilities[Number(target.dataset.index)];if(!ability)return;
    const esc=foundry.utils.escapeHTML;
    await ChatMessage.create({speaker:{alias:design.name},content:`<div class="gwd-ship-chat"><h3>${esc(design.name)}</h3><p><b>${esc(ability.name)}</b></p><p>${esc(ability.text)}</p><p><small>${esc(ability.source)}</small></p></div>`});
  }
  /** 0.120.1: «+ Фракция» в шапке окна — название и тип в маленьком окне. */
  async newFactionDialog(){
    if(!game.user.isGM)throw new Error('Создавать фракции может только ведущий.');
    const esc=foundry.utils.escapeHTML;
    const content=`<div class="kor-auto"><label class="kor-auto-row"><span><b>Название</b></span><input name="name" maxlength="100" autofocus></label><label class="kor-auto-row"><span><b>Тип</b></span><select name="type">${FACTION_TYPES.map(t=>`<option value="${t.id}">${esc(t.label)}</option>`).join('')}</select></label><p class="kor-auto-note">Особенности и уникальные отряды вольных торговцев отмечаются потом во вкладке «Особенности».</p></div>`;
    const r=await foundry.applications.api.DialogV2.input({window:{title:'Новая фракция'},position:{width:420},content,ok:{label:'Создать'}});
    if(!r)return;
    const v=k=>r?.get?.(k)??r?.object?.[k]??r?.[k];
    const name=safe(v('name'),100),type=String(v('type')||'rogue-trader');
    if(!name)throw new Error('Укажите название.');
    if(dynasties().some(j=>j.name===name))throw new Error('Фракция с таким названием уже существует.');
    const journal=await this.createFaction(name,type);this.selectedId=journal.id;this.activeTab='main';return this.render();
  }
  /** 0.120.1: удалить выбранную фракцию (запись журнала) после подтверждения ведущего. */
  async deleteFaction(){
    if(!game.user.isGM)throw new Error('Удалять фракции может только ведущий.');
    const doc=this.current;if(!doc)return;
    const esc=foundry.utils.escapeHTML;
    const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить фракцию'},content:`<p>Удалить фракцию <b>${esc(doc.name)}</b>?</p><p>Её флот, армии, владения, ресурсы и хроники пропадут. Отменить нельзя. Персонажи игроков и их листы не удаляются.</p>`,yes:{label:'Удалить'},no:{label:'Отмена'}});
    if(!ok)return;
    await doc.delete();this.selectedId=null;ui.notifications.info(`Фракция «${doc.name}» удалена.`);return this.render();
  }
  async createOne(target) {
    if(!game.user.isGM)throw new Error('Создавать фракции может только ведущий.');
    const form=target.closest('form');
    const name=safe(form?.querySelector('input[name="newDynastyName"]')?.value,100);
    const type=form?.querySelector('select[name="newFactionType"]')?.value || 'rogue-trader';
    if(!name)throw new Error('Укажите название.');
    if(dynasties().some(j=>j.name===name))throw new Error('Фракция с таким названием уже существует.');
    const journal=await this.createFaction(name,type);
    this.selectedId=journal.id;return this.render();
  }
  async createFaction(name,type,{blank=true}={}) {
    // 0.120.0: новая фракция вольных торговцев начинается без особенностей и уникальных отрядов — их отмечает ведущий.
    const data=freshDynasty(name,type);if(blank&&type==='rogue-trader'){data.traitPicks=[];data.uniqueUnits=[];}
    return JournalEntry.create({name,folder:await (await import('../../core/folders.mjs')).folderId('JournalEntry',(await import('../../core/folders.mjs')).PATHS.factionJournals()),ownership:{default:0},flags:{[SCOPE]:{kind:'dynasty',data}}});
  }
  async createDefaults() {
    if(!game.user.isGM)throw new Error('Только ведущий может создавать фракции.');
    let last;
    // In an existing world never recreate the three trader dynasties: they may have been renamed.
    if(!dynasties().length) {
      for(const name of DYNASTY_DEFAULT_NAMES) last=await this.createFaction(name,'rogue-trader',{blank:false});
    }
    await this.expandFactions(false);
    if(last)this.selectedId=last.id;
    ui.notifications.info('Базовые фракции созданы. Существующие листы и сохранения сохранены.');
    return this.render();
  }
  async expandFactions(shouldRender=true) {
    if(!game.user.isGM)throw new Error('Только ведущий может добавлять фракции.');
    let created=0;
    for(const [name,type] of [['Орки','orks'],['Хаос','chaos']]) {
      const existing=dynasties().find(j=>factionType(j.getFlag(SCOPE,'data'))===type || j.name===name);
      if(existing) {
        const d=existing.getFlag(SCOPE,'data')||freshDynasty(existing.name,type);
        if(factionType(d)!==type) await existing.setFlag(SCOPE,'data',{...d,factionType:type});
      } else {await this.createFaction(name,type);created++;}
    }
    if(shouldRender){ui.notifications.info(created?`Добавлено фракций: ${created}`:'Орки и Хаос уже существуют.');return this.render();}
  }
  async addMember(journal,target){
    if(!game.user.isGM)throw new Error('Назначать участников может только ведущий.');
    const form=target.closest('form');const id=String(form?.querySelector('select[name="memberToAdd"]')?.value||'');
    const user=game.users.get(id);if(!user)throw new Error('Выберите пользователя в списке.');
    const data=foundry.utils.deepClone(journal.getFlag(SCOPE,'data')||freshDynasty(journal.name));
    data.userIds=[...new Set([...(data.userIds||[]),id])];
    return this.applyMembers(journal,data);
  }
  async removeMember(journal,target){
    if(!game.user.isGM)throw new Error('Назначать участников может только ведущий.');
    const data=foundry.utils.deepClone(journal.getFlag(SCOPE,'data')||freshDynasty(journal.name));
    data.userIds=(data.userIds||[]).filter(id=>id!==target.dataset.id);
    return this.applyMembers(journal,data);
  }
  async saveMembers(journal,target) {
    if(!game.user.isGM)throw new Error('Назначать участников может только ведущий.');
    const form=target.closest('form');const fd=new FormData(form);
    const data=foundry.utils.deepClone(journal.getFlag(SCOPE,'data')||freshDynasty(journal.name));
    data.leaderActorId=String(fd.get('leaderActorId')||'');
    data.crewActorIds=[...new Set(fd.getAll('crewActorIds').map(String))].filter(id=>id&&id!==data.leaderActorId);
    return this.applyMembers(journal,data);
  }
  async applyMembers(journal,updated){
    const old=foundry.utils.deepClone(journal.getFlag(SCOPE,'data')||freshDynasty(journal.name));
    updated.userIds=[...new Set(updated.userIds||[])];
    if(updated.userIds.some(id=>!game.users.get(id)))throw new Error('Неизвестный пользователь Foundry.');
    for(const id of linkedActors(updated))if(!game.actors?.get(id))throw new Error('Не найден назначенный персонаж.');
    validateMembership(journal.id,updated,dynasties().map(j=>({id:j.id,data:j.getFlag(SCOPE,'data')||freshDynasty(j.name)})),gmIds());
    // GM access is implicit in Foundry, so do not modify GM actor ownership.
    const desired=desiredShares(updated,gmIds());
    const snapshots=foundry.utils.deepClone(old.sharedAccess||{});
    const modifiedActors=[...new Set([...Object.keys(snapshots),...Object.keys(desired)])];
    for(const actorId of modifiedActors) {
      const actor=game.actors.get(actorId);if(!actor)continue;
      const perms={...actor.ownership};let dirty=false;
      const previous=snapshots[actorId]||{};
      const targetUsers=desired[actorId]||{};
      for(const [userId,original] of Object.entries(previous)) {
        if(userId in targetUsers)continue;
        if(Number(perms[userId]??0)===2){
          if(original===null)delete perms[userId];else perms[userId]=original;
          dirty=true;
        }
        delete previous[userId];
      }
      for(const userId of Object.keys(targetUsers)) {
        if(!(userId in previous))previous[userId]=Object.hasOwn(perms,userId)?perms[userId]:null;
        if(Number(perms[userId]??0)<2){perms[userId]=2;dirty=true;}
      }
      if(dirty)await actor.update({ownership:perms});
      if(Object.keys(previous).length)snapshots[actorId]=previous;else delete snapshots[actorId];
    }
    updated.sharedAccess=snapshots;
    await journal.update({ownership:{default:0,...Object.fromEntries(updated.userIds.filter(id=>!game.users.get(id)?.isGM).map(id=>[id,3]))}});
    await journal.setFlag(SCOPE,'data',updated);
    ui.notifications.info('Участники фракции и доступ к листам героев обновлены.');
    return this.render();
  }

}

function openDynasties(){
  if(!windowApp)windowApp=new DynastySheet();
  return windowApp.render({force:true});
}

Hooks.on('preUpdateJournalEntry',(document,changes,options,userId)=>{
  if(document.getFlag?.(MOD,'kind')!=='dynasty')return;
  const user=game.users?.get?.(userId);
  if(!user || user.isGM)return;
  const current=document.getFlag(MOD,'data')||{};
  const proposed=changes?.flags?.[MOD]?.data || changes?.[`flags.${MOD}.data`];
  const violations=[...restrictedFactionChanges(current,proposed),...restrictedShipyardChanges(current,proposed),...G.restrictedGroundChanges(current,proposed)];
  const prefix=`flags.${MOD}.data.`;
  for(const key of Object.keys(changes||{})){
    if(!key.startsWith(prefix))continue;
    const root=key.slice(prefix.length).split('.')[0];
    if(['relations','orkMechanics','chaosMechanics','diplomacy','userIds','leaderActorId','crewActorIds','sharedAccess','factionType'].includes(root))violations.push(root);
  }
  if(violations.length){
    if(userId===game.user?.id)ui.notifications.warn('Эти показатели может менять только ведущий.');
    console.warn('GW Factions: blocked restricted non-GM edit',violations);
    return false;
  }
});
Hooks.once('init',()=>{
  game.settings.register(SCOPE,'campaignTurn',{name:'Глобальный ход кампании',scope:'world',config:false,type:Number,default:0});
  // Снимок фракций до последнего глобального хода — для отмены по ошибке.
  game.settings.register(SCOPE,'globalTurnBackup',{name:'Отмена глобального хода',scope:'world',config:false,type:Object,default:{}});
  const load=foundry.applications?.handlebars?.loadTemplates||globalThis.loadTemplates;
  load?.({gwdShipGroup:'systems/koronus/factions/templates/partials/ship-group.hbs'});
});
/** Три династии Вольных торговцев по порядку: Рогал, Фон Манибег, Дон Карреон. */
const DYNASTY_DEFAULT_NAMES=['Династия Рогал','Династия Фон Манибег','Династия Дон Карреон'];
const OLD_DYNASTY_NAMES={'Вольные торговцы I':0,'Вольные торговцы II':1,'Вольные торговцы III':2,'Династия 1':0,'Династия 2':1,'Династия 3':2};
/** Переименовать династии со стандартными старыми именами (свои названия игроков не трогаем). */
async function renameDefaultDynasties(){
  if(!game.user.isGM||game.users.activeGM?.id!==game.user.id)return;
  for(const j of dynasties()){const k=OLD_DYNASTY_NAMES[j.name];if(k===undefined)continue;
    const name=DYNASTY_DEFAULT_NAMES[k];if(dynasties().some(x=>x.name===name))continue;
    await j.update({name});const d=j.getFlag(SCOPE,'data');if(d&&d.name!==name)await j.setFlag(SCOPE,'data',{...d,name});}
}
Hooks.once('ready',()=>{
  const module=game.koronus.factions;
  void renameDefaultDynasties().catch(console.error);
  module.api={open:openDynasties,list:()=>dynasties().filter(readable)};
  // Кнопка «Фракции» — на левой панели, в режиме «Коронус» (ui/controls.mjs). Верх экрана занимает полоса инициативы.
  document.getElementById('gw-dynasty-launcher')?.remove();
  Hooks.on('createJournalEntry',journal=>{if(journal.getFlag(SCOPE,'kind')==='dynasty'&&windowApp?.rendered)windowApp.render();});
  Hooks.on('updateJournalEntry',journal=>{if(journal.getFlag(SCOPE,'kind')==='dynasty'&&windowApp?.rendered)windowApp.render();});
  Hooks.on('deleteJournalEntry',journal=>{if(journal.getFlag(SCOPE,'kind')==='dynasty'&&windowApp?.rendered)windowApp.render();});
  console.log(`${MOD} | v0.5.2 — Фракции готовы`);
});

/** Цикл стратегической карты (активной сцены или первой с картой) — для «раз за цикл». */
function strategyCycleKey(){const sc=[globalThis.canvas?.scene,...(game.scenes?.contents||[])].find(x=>x?.getFlag?.(SCOPE,'strategy'));if(!sc)return 'none';
  const m=sc.getFlag(SCOPE,'strategy');return `${sc.id}:${Math.floor((Number(m.turn)||0)/Math.max(1,Number(m.cycle?.length)||10))}`;}
function relationsView(data,isGM,journal){
  const others=(game.journal?.contents||[]).filter(j=>j.getFlag(SCOPE,'kind')==='dynasty'&&j.id!==journal?.id).map(j=>j.getFlag(SCOPE,'data')||{});
  const heroesHired=type=>game.actors.filter(a=>a.getFlag(SCOPE,'relationHero')?.type===type&&a.getFlag(SCOPE,'relationHero')?.jid===journal?.id).length;
  const groups=Object.entries(RELATION_GROUPS).map(([g,label])=>({label,rows:RELATION_FACTIONS.filter(f=>f.group===g).map(f=>{
    const r=relationOf(data,f.key),fx=RELATION_EFFECTS[f.key];
    const effects=activeEffects(f.key,r.level).map(e=>({...e,levelText:(e.level>0?'+':'')+e.level,serviceKey:e.n&&isGM?f.key:null,resettable:e.once==='expedition',onceText:e.n?({expedition:'раз за экспедицию',game:'раз за игру',cycle:'раз за цикл карты'}[e.once]||''):'',used:(e.once==='expedition'&&!!data.relations?.[f.key]?.expeditionUsed)||(e.once==='game'&&!!data.relations?.[f.key]?.gameUsed)||(e.once==='cycle'&&data.relations?.[f.key]?.cycleUsed===strategyCycleKey())}));
    const heroes=Object.entries(RELATION_HEROES).filter(([,h])=>h.faction===f.key).map(([type,h])=>{const lim=heroLimit(data,type),have=heroesHired(type);return {type,label:h.label,level:h.level,open:lim>0,have,limitText:lim===Infinity?'без лимита':lim,canHire:isGM&&lim>have};});
    const units=RELATION_UNITS.filter(u=>u.faction===f.key).map(u=>({...u,open:r.level>=u.level}));
    return {key:f.key,name:f.name,icon:REL_ICONS[f.key]||'fa-flag',search:f.name.toLowerCase(),level:r.level,levelText:(r.level>0?'+':'')+r.level,levelLabel:levelLabel(r.level),link:r.link,notes:r.notes,spec:fx?.spec||'',hasEffects:!!fx,
      tone:r.level>0?'pos':r.level<0?'neg':'zero',levels:RELATION_LEVELS.map(l=>({...l,text:`${l.value>0?'+':''}${l.value} ${l.label}`,selected:l.value===r.level})),
      effects,heroes,units,hasExtras:heroes.length||units.length,isGM};
  })}));
  const supply=supplyPercent(data,others);
  let chaosGains=null;
  if(factionType(data)==='chaos'){
    const dyn=G.worldDynasties();
    const rows=dyn.map(d=>({name:d.name,levels:['chaos','traitorAstartes','darkMechanicum'].map(k=>{const l=relationOf(d,k).level;return `${FACTION_BY_KEY[k].name}: ${l>0?'+':''}${l} ${levelLabel(l)}`;}).join(' · ')}));
    const astartes=chaosDiscount(CHAOS_ASTARTES[0],dyn).pct,engines=chaosDiscount('chaos-defiler',dyn).pct,helbrute=chaosDiscount('chaos-helbrute',dyn).pct;
    chaosGains={rows,discountText:`Скидки на найм: Астартес −${astartes}%, демонические машины −${engines}%, Хеллбрут −${helbrute}%.`};
  }
  let church=null;{const temples=(game.scenes?.contents||[]).reduce((t,sc)=>t+((sc.getFlag?.(SCOPE,'strategy')?.regions)||[]).filter(r=>r.owner===journal?.id&&r.building==='temple').length,0);
    church=churchView(data,{temples});church.victories=Number(data.church?.victories)||0;church.rerolls=Number(data.church?.rerolls)||0;
    church.canSpend=isGM||(data.userIds||[]).includes(game.user.id);church.donated=data.church?.donatedCycle===strategyCycleKey();}
  return {church,chaosGains,groups,reminders:reminders(data),supplyPct:supply.pct,supplyText:supply.pct?`${supply.pct>0?'+':''}${supply.pct}% к пополнению цикла (${supply.lines.join('; ')})`:'',isGM};
}

/** Данные страниц вкладки «Флот». */
function fleetContext(data,page){
  const actorInfo=id=>{const a=game.actors?.get(id);return a?{name:a.name,img:a.img,canCommand:!!a.getFlag(SCOPE,'canCommand')}:null;};
  const out={page,isFleets:page==='fleets',isTransfer:page==='transfer',isTemplates:page==='templates',isReserve:page==='reserve'};
  if(out.isFleets)out.fleets=fleetCards(data,{actorInfo,commanders:commanderChoices(data)});
  if(out.isTransfer)out.locations=fleetTransferView(data);
  if(out.isReserve)Object.assign(out,fleetReserveView(data));
  return out;
}

/** Данные вкладки «Участники». */
function teamContext(data){
  const members=dynastyMembers(data);
  const crew=(data?.crewActorIds||[]).map(id=>game.actors?.get(id)).filter(Boolean).map(a=>({id:a.id,name:a.name,img:a.img,canCommand:!!a.getFlag(SCOPE,'canCommand')}));
  const players=(data?.userIds||[]).map(id=>game.users?.get(id)).filter(Boolean).map(u=>({id:u.id,name:u.name,isGM:u.isGM,color:u.color?.css||u.color||'#888',count:members.filter(m=>m.player===u.name).length}));
  const roles=rolesView(data,{members,crew});
  return {members,crew,players,roles,locked:!!data?.teamLocked,npcCount:crew.length+(roles.npcs?.length||0),houseCount:(roles.dynasty?.length||0)+(roles.custom?.length||0)};
}

/** Данные вкладки «Герои»: члены династии всегда, НПС — по выбору. */
function heroesContext(journal,data){
  const sys=a=>a?.testUserPermission?.(game.user,'OBSERVER')?a.system:null;
  const people=dynastyMembers(data).map(m=>({key:`a:${m.id}`,name:m.name,img:m.img,player:m.player,isLeader:m.isLeader,system:sys(game.actors.get(m.id))}));
  const crew=(data?.crewActorIds||[]).map(id=>game.actors?.get(id)).filter(Boolean),npcs=data?.npcs||[];
  const npcInfo=k=>{if(k.startsWith('a:')){const a=game.actors?.get(k.slice(2));return a?{key:k,name:a.name,img:a.img,npc:true,system:sys(a)}:null;}const n=npcs.find(x=>`n:${x.id}`===k);return n?{key:k,name:n.name,img:'',npc:true,player:n.notes||''}:null;};
  const chosen=new Set(data?.heroNpcs||[]);
  for(const k of chosen){const p=npcInfo(k);if(p&&!people.some(x=>x.key===k))people.push(p);}
  const candidates=[...crew.map(a=>({key:`a:${a.id}`,name:a.name})),...npcs.map(n=>({key:`n:${n.id}`,name:n.name}))].filter(c=>!chosen.has(c.key)&&!people.some(p=>p.key===c.key));
  const strategy=journal?.getFlag(SCOPE,'strategy')||{},armies=[],mapHeroes=[];
  for(const [sceneId,f] of Object.entries(strategy)){const sc=game.scenes?.get(sceneId);if(!sc)continue;
    for(const a of f?.armies||[])armies.push({name:a.name,commanderActorId:a.commanderActorId,scene:sc.name});
    for(const h of f?.heroes||[])mapHeroes.push({actorId:h.actorId,role:MAP_ROLES[h.role]?.label||h.role||'герой',wounded:(Number(h.woundedUntil)||0)>(Number(sc.getFlag(SCOPE,'strategy')?.turn)||0)});}
  const fleets=(data?.shipyard?.fleets||[]).map(f=>({name:f.name,commanderActorId:f.commanderActorId}));
  for(const p of people){const a=p.key.startsWith('a:')?game.actors?.get(p.key.slice(2)):null;if(!a)continue;p.canCommand=!!a.getFlag(SCOPE,'canCommand');p.elite=!!a.getFlag(SCOPE,'eliteCommander');
    const rh=a.getFlag(SCOPE,'relationHero');if(rh?.type&&MAP_ROLES[rh.type]){p.relationRole=MAP_ROLES[rh.type].label;p.relationSkills=[...MAP_ROLES[rh.type].actions.map(k=>MAP_ACTIONS[k]?.label||k),...(MAP_ROLES[rh.type].passive?[MAP_PASSIVES[MAP_ROLES[rh.type].passive]?.split(':')[0]||'']:[])];}}
  return {heroes:heroesView(data,people,{armies,fleets,mapHeroes},{isGM:game.user.isGM}),candidates,now:nowOf(data),styles:stylesView(data),isGM:game.user.isGM};
}

/** Данные витрины «Обзор». */
function overviewContext(journal,data,profit){
  const actorInfo=id=>{const a=game.actors?.get(id);return a?{name:a.name,img:a.img,canCommand:!!a.getFlag(SCOPE,'canCommand')}:null;};
  const armies=armiesView(journal?.getFlag(SCOPE,'strategy')||{},mapScenes(),{actorInfo}).flatMap(g=>g.armies);
  const fleets=fleetCards(data,{actorInfo});
  const heroes=dynastyMembers(data).map(m=>({name:m.name,img:m.img,isLeader:m.isLeader}));
  const lead=game.actors?.get(data?.leaderActorId);
  const v=overviewView({data,name:journal?.name||'',armies,fleets,heroes,leader:lead?{name:lead.name,img:lead.img}:null,profit,showArmies:partOn('ground')});
  if(v.warrant&&game.user.isGM)v.warrantForm={status:Object.entries(WARRANT_STATUS).map(([id,s])=>({id,label:s.label,selected:id===v.warrant.status})),
    age:Object.entries(WARRANT_AGE).map(([id,label])=>({id,label,selected:id===v.warrant.age})),notes:v.warrant.notes};
  return v;
}

/** 0.120.0: галочки особенностей и уникальных отрядов для ведущего (заполнены выбором или старым слотом). */
function traitEditorContext(data){
  const picks=new Set(traitPicks(data));
  const units=Array.isArray(data.uniqueUnits)?new Set(data.uniqueUnits):new Set(G.UNIQUE_UNITS.filter(t=>t.dynasty===data.dynastySlot).map(t=>t.id));
  const sections=Object.entries(TRAIT_SECTIONS).map(([id,name])=>({name,traits:TRAIT_ITEMS.filter(t=>t.section===id).map(t=>({id:t.id,label:t.label,on:picks.has(t.id)}))}));
  const KINDS={lightInfantry:'Лёгкая пехота',infantry:'Пехота',heavyInfantry:'Тяжёлая пехота',lightVehicle:'Лёгкая техника',heavyTank:'Тяжёлая техника'};
  const unitGroups=Object.entries(KINDS).map(([k,name])=>({name,units:G.UNIQUE_UNITS.filter(t=>t.kind===k).map(t=>({id:t.id,name:t.name,note:t.note||'',on:units.has(t.id)}))})).filter(g=>g.units.length);
  const other=G.UNIQUE_UNITS.filter(t=>!KINDS[t.kind]);if(other.length)unitGroups.push({name:'Прочие',units:other.map(t=>({id:t.id,name:t.name,note:t.note||'',on:units.has(t.id)}))});
  return {sections,unitGroups,legacy:!Array.isArray(data.traitPicks)};
}

/** 0.121.0: значки сил Простора для плиток «Отношений». */
const REL_ICONS={sslyth:'fa-staff-snake',zoat:'fa-hippo',vespid:'fa-bug',votann:'fa-helmet-safety',eldar:'fa-feather-pointed',orks:'fa-hand-fist',tau:'fa-circle-dot',
  kroot:'fa-crow',stryxis:'fa-mask',necrons:'fa-skull',drukhari:'fa-khanda',jokaero:'fa-screwdriver-wrench',chaos:'fa-star-of-life',traitorAstartes:'fa-skull-crossbones',
  darkMechanicum:'fa-gears',administratum:'fa-scroll',arbites:'fa-gavel',astropaths:'fa-eye',madmen:'fa-face-dizzy',military:'fa-person-military-rifle',savages:'fa-fire',
  imperialGuard:'fa-shield-halved',navy:'fa-rocket',astartes:'fa-shield',mechanicus:'fa-gear',inquisition:'fa-magnifying-glass',ecclesiarchy:'fa-church',
  navigators:'fa-compass',psykers:'fa-brain',nobility:'fa-crown',rogueTraders:'fa-scale-balanced',merchants:'fa-coins',voidborn:'fa-user-astronaut',scholars:'fa-book',
  commoners:'fa-people-group',underworld:'fa-user-ninja',mercenaries:'fa-sack-dollar',renegades:'fa-user-slash',pirates:'fa-anchor',middleClass:'fa-house-user',
  hivers:'fa-building',sororitas:'fa-cross'};
