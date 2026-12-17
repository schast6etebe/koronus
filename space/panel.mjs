// Панель космической битвы: управление ведущего и действия выбранного корабля.
import {pcMovement} from './runtime.mjs';
import {pcLimits} from './rules.mjs';
import {spaceRequest,battleOf,shipState,isSpaceShip,battleChoices,liveStats,weaponArcs,arcTo,cellDistance,cellOf,MANEUVERS,HULL_BY_ID} from './runtime.mjs';
import {thresholdEffects,escapeTurns,maxTurn,turnStepOf,freeTurnFrom,EXTENDED} from './rules.mjs';
import {ZONE_TYPES,DENSITY} from './zones-runtime.mjs';
import {maneuverOptions,pcManeuverOptions} from './preview.mjs';
import {showManeuverOptions,showCoverage,clearOverlay,COVERAGE_LEGEND} from './overlay.mjs';
import {groupOfToken,CRAFT,ROLE_LABEL,WARHEADS,GUIDANCE,readyFor} from './ordnance-runtime.mjs';
const {ApplicationV2,DialogV2}=foundry.applications.api;
const esc=s=>foundry.utils.escapeHTML(String(s??''));
const STATE={ok:'',damaged:'повреждён',destroyed:'уничтожен',unpowered:'обесточен',depressurised:'разгерметизирован',fire:'пожар'};
const ARC={prow:'нос',port:'левый борт',starboard:'правый борт',aft:'корма'};
const SLOT={prow:'нос',dorsal:'надпалубное',port:'левый борт',starboard:'правый борт',keel:'киль'};
const STAGE={setup:'Подготовка',deploy:'Расстановка',active:'Бой'};

class SpacePanel extends ApplicationV2{
  static DEFAULT_OPTIONS={id:'kor-space-panel',classes:['kor-space-panel'],window:{title:'Космическая битва',resizable:true,icon:'fa-solid fa-shuttle-space'},
    position:{width:430,height:'auto',top:80,left:110}};
  selectedToken(){return canvas?.tokens?.controlled?.find(t=>isSpaceShip(t.actor))?.document||null;}
  selectedGroup(){const t=canvas?.tokens?.controlled?.find(t=>groupOfToken(t.document));return t?{token:t.document,group:groupOfToken(t.document)}:null;}
  anyTarget(){return Array.from(game.user.targets||[]).map(t=>t.document)[0]||null;}
  targetToken(){return Array.from(game.user.targets||[]).map(t=>t.document).find(t=>isSpaceShip(t.actor))||null;}
  async _renderHTML(){
    const battle=battleOf(),gm=game.user.isGM,token=this.selectedToken(),parts=[];
    parts.push(`<header class="ksp-head"><b>${battle?STAGE[battle.state]||'Битва':'Битвы нет'}</b><button type="button" class="ksp-help" data-op="manualHelp" title="Что не автоматизировано"><i class="fa-solid fa-circle-question"></i> вручную</button>${game.combat?.started&&battle?.state==='active'?`<span>Раунд ${game.combat.round} · ходит: ${esc(game.combat.combatant?.name||'—')}</span>`:''}</header>`);
    if(gm){
      const b=[];
      if(!battle)b.push(btn('setup','fa-gear','Настроить битву'));
      if(battle?.state==='setup')b.push(btn('spawn','fa-shuttle-space','Вывести корабли'),btn('setup','fa-gear','Изменить стороны'));
      if(battle?.state==='deploy'){b.push(btn('start','fa-dice-d20','Инициатива и начало'));for(const k of ['a','b'])b.push(`<label class="ksp-check"><input type="checkbox" data-op="surprise" data-side="${k}" ${battle.surprise?.[k]?'checked':''}> внезапность ${k.toUpperCase()}</label>`);}
      if(battle?.state==='active')b.push(btn('next','fa-forward-step','Следующий ход'));
      if(battle)b.push(btn('finish','fa-flag-checkered','Завершить битву','danger'));
      parts.push(`<section class="ksp-gm">${b.join('')}</section>`);
      if(battle){const zones=battle.zones||[];
        parts.push(`<details class="ksp-zones"><summary>Зоны поля боя · ${zones.length}</summary><div class="ksp-row">${btn('zoneGenerate','fa-dice','Сгенерировать поле')}${btn('zoneAdd','fa-draw-polygon','Добавить зону')}${zones.length?btn('zoneClear','fa-eraser','Убрать все','danger'):''}</div>
          ${zones.map(z=>`<div class="ksp-zone"><b>${esc(z.name||ZONE_TYPES[z.type]?.label)}</b>${z.hidden?` <em>скрыта</em> ${btn('zoneReveal','fa-eye','Показать','',`data-id="${z.id}"`)}`:''}${z.type==='nebula'?` <small>дальность ≤ ${z.maxRange}</small>`:''}</div>`).join('')}
          <p class="ksp-note">Зоны — рисунки на карте: двигайте и растягивайте их как обычно. Новая зона ставится в центр выбранной цели (T) или карты.</p></details>`);}
    }
    if(token){
      const s=shipState(token.actor),live=liveStats(s),own=token.actor.isOwner,myTurn=game.combat?.started&&game.combat.combatant?.actorId===token.actorId;
      const turn=s.turn?.key===`${game.combat?.id}:${game.combat?.round}`?s.turn:{fired:[]};
      const target=this.targetToken(),tCell=target&&cellOf(target),mCell=cellOf(token);
      const pct=Math.round(100*Math.max(0,s.hull)/s.base.maxHull);
      parts.push(`<section class="ksp-ship"><div class="ksp-title"><b>${esc(s.name)}</b><small>${esc(HULL_BY_ID[shipDesignHull(s)]?.name||'')} · сторона ${s.side.toUpperCase()}${s.hulk?' · остов':s.crippled?' · полуразрушен':''}</small></div>
        <div class="ksp-hp"><i style="width:${pct}%"></i><span>Прочность ${s.hull}/${s.base.maxHull}</span></div>
        <div class="ksp-chips">${chip('Скорость',live.speed)}${chip('Манёвр',live.manoeuvrability)}${chip('Обнаруж.',live.detection)}${chip('Броня',live.prowArmour!==live.armour?`${live.armour}/${live.prowArmour}`:live.armour)}${chip('Щиты',live.shields)}${chip('Турели',live.turrets)}${chip('Экипаж',s.crew+'%')}${chip('Дух',s.morale)}${chip('Рейтинг',s.crewRating)}</div>
        ${(s.zoneNotes||[]).map(n=>`<p class="ksp-note ksp-zone-note"><i class="fa-solid fa-cloud"></i> ${esc(n)}</p>`).join('')}
        ${[...thresholdEffects(s).notes,s.captured?'Экипаж сдался: корабль захвачен':'',(s.repairs||[]).length?`Срочный ремонт: ${s.repairs.length} узл.`:'',s.effects.repel?`Готовы отразить абордаж: +${s.effects.repel}`:'',s.effects.evasive?`Уклонение: ${s.effects.evasive} к стрельбе`:'',live.sensorsDown?'Датчики отключены: −30 к стрельбе':'',s.effects.thrusters==='gone'?'Поворот невозможен':''].filter(Boolean).map(n=>`<p class="ksp-note">${esc(n)}</p>`).join('')}
        <details class="ksp-parts"><summary>Узлы</summary>${s.components.map(c=>`<div class="${c.state!=='ok'?'bad':''}">${esc(c.name)}${c.state!=='ok'?` — <b>${STATE[c.state]}</b>`:''}</div>`).join('')}</details>
        ${own||game.user.isGM?`<div class="ksp-row"><label class="ksp-check"><input type="checkbox" data-op="coverage" ${this.coverage?'checked':''}> Показать секторы огня на карте</label></div>
          ${this.coverage?`<div class="ksp-legend">${COVERAGE_LEGEND.map(([l,c])=>`<span><i style="background:${c}"></i>${l}</span>`).join('')}<small>Яркие клетки — дальность без штрафа, бледные — до двойной (−10). Наведите курсор на орудие, чтобы увидеть только его.</small></div>`:''}`:''}`);
      if(own&&battle?.state==='deploy')parts.push(`<div class="ksp-row">${btn('rotate','fa-rotate-left','Повернуть ←','',`data-delta="-${maxTurn(s.hullClass)}"`)}${btn('rotate','fa-rotate-right','Повернуть →','',`data-delta="${maxTurn(s.hullClass)}"`)}</div><p class="ksp-note">Перетащите корабль в своей трети карты.</p>`);
      if(own&&battle?.state==='active'&&!s.hulk){
        if(!myTurn)parts.push('<p class="ksp-note">Сейчас не ход этого корабля.</p>');
        else{
          if(s.boarding){const foe=game.actors.get(s.boarding.with);
            parts.push(`<div class="ksp-board"><b>Абордаж: сцеплен с ${esc(foe?.name||'—')}</b><small>Схватка проходит в конце раунда. Маневрировать и стрелять нельзя.</small>
              <div class="ksp-row">${btn('breakFree','fa-link-slash','Расцепиться (−20)')}<label class="ksp-check"><input type="checkbox" data-op="boardingMode" ${s.boardingMode==='hull'?'checked':''}> бить по прочности (подрывные заряды), а не по экипажу</label></div></div>`);}
          if(this.maneuverMode?.actorId===token.actorId&&!turn.maneuvered)parts.push(maneuverBlock(this.maneuverMode));
          parts.push(`<div class="ksp-row">${s.boarding?'':turn.maneuvered?'<span class="ksp-done">Манёвр выполнен</span>':this.maneuverMode?.actorId===token.actorId?'':btn('maneuver','fa-route','Манёвр')}${btn('extended','fa-people-group','Длительное действие')}${btn('extinguish','fa-fire-extinguisher','Тушить пожар')}${s.escaping?btn('escape','fa-xmark',`Отменить побег (уйдёт в раунде ${s.escaping.round})`,'','data-cancel="1"'):s.boarding?'':btn('escape','fa-person-running',`Побег (${escapeTurns(s.hullClass)} ход.)`)}${btn('endTurn','fa-hourglass-end','Закончить ход')}</div>`);
          const weapons=s.components.filter(c=>['macro','lance'].includes(c.weapon?.kind));
          parts.push(ordnanceBlock(s,turn,target,mCell,token));
          parts.push(`<div class="ksp-weapons"><h4>Способности: орудия${target?` → ${esc(target.name)}`:' (выберите цель — T)'}</h4>${weapons.map(c=>{
            const arcs=weaponArcs(c.slot,s.hullClass),arc=target?arcTo(mCell,token.rotation,tCell):null,dist=target?cellDistance(mCell,tCell):null;
            const inArc=!target||arcs.includes(arc),inRange=!target||dist<=c.weapon.range*2,fired=turn.fired?.includes(c.uid),usable=c.state==='ok'&&!fired&&inArc&&inRange;
            return `<label class="ksp-weapon ${usable?'':'off'}" data-cover="${c.uid}"><input type="checkbox" data-weapon="${c.uid}" ${usable?'checked':'disabled'}><span><b>${c.weapon.kind==='lance'?'Атака лэнсом':'Залп макробатареи'}: ${esc(c.name)}</b><small>${SLOT[c.slot]} (${arcs.map(a=>ARC[a]).join(', ')}) · сила ${c.weapon.strength}, урон ${esc(c.weapon.damage)}, КУ ${c.weapon.crit}, дальн. ${c.weapon.range}${target?` · цель: ${ARC[arc]}, ${dist} ПЕ`:''}${fired?' · уже стрелял':''}${c.state!=='ok'?` · ${STATE[c.state]}`:''}${target&&!inArc?' · вне сектора':''}${target&&!inRange?' · слишком далеко':''}</small></span></label>`;}).join('')||'<p class="ksp-note">Орудий нет.</p>'}
            <div class="ksp-row">${(()=>{const off=turn.maneuvered&&!s.boarding?'':`disabled title="${s.boarding?'Корабль в абордаже':'Сначала манёвр: по правилам стрелять, таранить и брать на абордаж можно только после манёвра'}"`;return btn('fire','fa-burst','Огонь выбранными','',off)+btn('ram','fa-meteor','Таран','',off)+btn('board','fa-people-arrows','Абордаж','',off);})()}${turn.maneuvered||s.boarding?'':'<p class="ksp-note">Огонь, таран и абордаж — после манёвра.</p>'}</div></div>`);
        }
      }
      parts.push('</section>');
    }else{
      const sel=this.selectedGroup();
      if(sel)parts.push(groupBlock(sel.group,sel.token,this.anyTarget()));
      else parts.push('<p class="ksp-note">Выберите корабль на карте, чтобы увидеть его панель. Жетоны торпед и авиакрыльев тоже выбираются.</p>');
    }
    const el=document.createElement('div');el.className='ksp';el.innerHTML=parts.join('');return el;
  }
  _replaceHTML(result,content){content.replaceChildren(result);
    for(const b of content.querySelectorAll('[data-op]'))b.addEventListener(b.type==='checkbox'?'change':'click',ev=>this.act(ev,b));
    for(const el of content.querySelectorAll('[data-cover]')){
      el.addEventListener('mouseenter',()=>{const t=this.selectedToken();if(t)showCoverage(t,shipState(t.actor),{only:[el.dataset.cover]});});
      el.addEventListener('mouseleave',()=>this.drawOverlays());}
    for(const el of content.querySelectorAll('[data-pick]'))el.addEventListener('click',()=>this.pickManeuver(Number(el.dataset.pick)));
    this.drawOverlays();
  }
  /** Секторы огня выбранного корабля и варианты манёвра — поверх карты. */
  drawOverlays(){
    const token=this.selectedToken();
    if(this.coverage&&token)showCoverage(token,shipState(token.actor));else clearOverlay('coverage');
    const m=this.maneuverMode,turnDone=token&&shipState(token.actor)?.turn?.key===`${game.combat?.id}:${game.combat?.round}`&&shipState(token.actor).turn.maneuvered;
    if(m&&(!token||token.actorId!==m.actorId||turnDone||!game.combat?.started)){this.maneuverMode=null;clearOverlay('maneuver');return;}
    if(m)showManeuverOptions(m.options,{selected:m.selected,onPick:(o,i)=>this.pickManeuver(i)});else clearOverlay('maneuver');
  }
  _onClose(options){super._onClose?.(options);this.maneuverMode=null;clearOverlay('maneuver');clearOverlay('coverage');}
  pickManeuver(i){if(!this.maneuverMode)return;this.maneuverMode.selected=i;this.render();}
  startManeuver(token){
    const s=shipState(token.actor),g=canvas.scene.grid.size,cell=cellOf(token);
    const pc=pcMovement(),args=[s,cell,token.rotation,{zones:battleOf()?.zones||[],cols:Math.floor(canvas.scene.width/g),rows:Math.floor(canvas.scene.height/g)}];
    const options=pc?pcManeuverOptions(...args):maneuverOptions(...args);
    const straight=pc?options.filter(o=>!o.turns.length).sort((a,b)=>b.dist-a.dist)[0]:null;
    this.maneuverMode={actorId:token.actorId,options,pc,limits:pc?pcLimits(s):null,selected:pc?options.indexOf(straight):options.findIndex(o=>o.kind==='standard'&&!o.turns.length&&o.input.full)};
    this.render();
  }
  async act(ev,b){
    const op=b.dataset.op,token=this.selectedToken(),actorId=token?.actorId;
    try{
      if(op==='setup')return setupDialog();
      if(op==='surprise')return spaceRequest('surprise',{side:b.dataset.side,on:b.checked});
      if(['spawn','start','finish'].includes(op)){
        if(op==='finish'){const bt=battleOf(),nm=k=>esc(game.journal.get(bt?.sides?.[k]?.journalId)?.name||k.toUpperCase());
          const r=await DialogV2.input({window:{title:'Завершить битву?'},content:`<p>Состояние кораблей запишется в армии фракций, корабли уйдут с карты.</p>
            <label>Победитель <select name="winner"><option value="">ничья</option><option value="a">${nm('a')}</option><option value="b">${nm('b')}</option></select></label>
            <p class="ksp-note">Сбежавшие корабли победителя остаются в своих армиях, сбежавшие корабли проигравшего (и при ничьей) уходят в резерв фракции.</p>`,ok:{label:'Завершить'}});
          if(!r)return;return spaceRequest(op,{winner:r.winner||''});}
        return spaceRequest(op,{});}
      if(op==='escape')return spaceRequest('escape',{actorId,cancel:b.dataset.cancel==='1'});
      if(op==='next')return game.combat?.nextTurn();
      if(op==='rotate')return spaceRequest('rotate',{actorId,tokenId:token.id,delta:Number(b.dataset.delta)});
      if(op==='maneuver')return this.startManeuver(token);
      if(op==='maneuverCancel'){this.maneuverMode=null;clearOverlay('maneuver');return this.render();}
      if(op==='maneuverGo'){const o=this.maneuverMode?.options[this.maneuverMode.selected];if(!o)throw new Error('Выберите вариант на карте или в списке.');
        const input={...o.input,...(b.dataset.special?{special:b.dataset.special}:{})};this.maneuverMode=null;clearOverlay('maneuver');return spaceRequest('maneuver',{actorId,input});}
      if(op==='maneuverDialog'){this.maneuverMode=null;clearOverlay('maneuver');const input=await maneuverDialog(shipState(token.actor));if(input)return spaceRequest('maneuver',{actorId,input});return this.render();}
      if(op==='coverage'){this.coverage=b.checked;return this.render();}
      if(op==='fire'){const target=this.targetToken();if(!target)throw new Error('Выберите цель клавишей T.');
        const weapons=[...this.element.querySelectorAll('[data-weapon]:checked')].map(i=>i.dataset.weapon);if(!weapons.length)throw new Error('Отметьте орудия.');
        return spaceRequest('fire',{actorId,weapons,targetTokenId:target.id});}
      if(op==='ram'){const target=this.targetToken();if(!target)throw new Error('Выберите цель клавишей T.');return spaceRequest('ram',{actorId,targetTokenId:target.id});}
      if(op==='board'){const target=this.targetToken();if(!target)throw new Error('Выберите цель клавишей T.');return spaceRequest('board',{actorId,targetTokenId:target.id});}
      if(op==='breakFree')return spaceRequest('breakFree',{actorId});
      if(op==='boardingMode')return spaceRequest('boardingMode',{actorId,mode:b.checked?'hull':'crew'});
      if(op==='extended'){const r=await extendedDialog(shipState(token.actor),this.targetToken());if(r)return spaceRequest('extended',{actorId,...r});return;}
      if(op==='extinguish'||op==='endTurn')return spaceRequest(op,{actorId});
      if(op==='zoneGenerate'){const r=await generateDialog();if(r)return spaceRequest('zoneGenerate',r);return;}
      if(op==='zoneAdd'){const t=this.anyTarget(),c=t?cellOf(t):null;const r=await zoneDialog();if(r)return spaceRequest('zoneAdd',{...r,cx:c?.x,cy:c?.y});return;}
      if(op==='zoneClear'){if(await DialogV2.confirm({window:{title:'Убрать все зоны?'},content:'<p>Рисунки зон будут удалены.</p>'}))return spaceRequest('zoneClear',{});return;}
      if(op==='zoneReveal')return spaceRequest('zoneReveal',{id:b.dataset.id});
      if(op==='manualHelp')return manualHelp();
      if(op==='torpedo'){const r=await torpedoDialog(shipState(token.actor),b.dataset.uid);if(r)return spaceRequest('torpedo',{actorId,uid:b.dataset.uid,...r});return;}
      if(op==='nova'){const target=this.anyTarget();if(!target)throw new Error('Выберите точку прицеливания: любой токен в зоне (T).');return spaceRequest('nova',{actorId,uid:b.dataset.uid,targetTokenId:target.id});}
      if(op==='launch'){const r=await launchDialog(shipState(token.actor),this.targetToken());if(r)return spaceRequest('extended',{actorId,action:'launchSquadrons',param:r});return;}
      if(op==='prepare')return spaceRequest('extended',{actorId,action:'prepareSquadrons',skill:null,param:{}});
      if(op==='reload')return spaceRequest('extended',{actorId,action:'reloadTorpedoes',skill:null,param:{}});
      if(op==='flak')return spaceRequest('flak',{actorId,on:b.checked});
      if(op==='countermeasures')return spaceRequest('countermeasures',{actorId});
      if(op==='wingAttack'||op==='wingReturn'){const sel=this.selectedGroup();const target=this.anyTarget();
        if(op==='wingAttack'&&!target)throw new Error('Выберите цель клавишей T.');
        return spaceRequest('wing',{groupId:sel.group.id,action:op==='wingReturn'?'return':'attack',targetTokenId:target?.id});}
      if(op==='steer'){const sel=this.selectedGroup();return spaceRequest('extended',{actorId:sel.group.ownerActorId,action:'steerTorpedoes',skill:null,param:{groupId:sel.group.id,turn:Number(b.dataset.turn)}});}
    }catch(err){ui.notifications.warn(err.message);}
  }
}
/** Список вариантов манёвра: щелчок по строке или по метке на карте выбирает вариант. */
function maneuverBlock(m){
  if(m.pc)return pcManeuverBlock(m);
  return bookManeuverBlock(m);
}
/** 0.125.0: панель ПК-манёвра — без тестов и смены скорости. */
function pcManeuverBlock(m){
  const o=m.options[m.selected],L=m.limits||{};
  return `<div class="ksp-maneuver"><h4>Манёвр: выберите клетку на карте</h4>
    <div class="ksp-legend"><span><i style="background:#6fdc8c"></i>можно</span><span><i style="background:#f09a4a"></i>через явление</span><small>Путь ${L.min}–${L.max} ПЕ. Поворот на 45° после ${L.inertia} ПЕ по прямой (инерция корабля). Тестов нет. «+N» — в клетку можно прийти другим курсом: щёлкните клетку и выберите стрелку курса. Явление на пути срабатывает само.</small></div>
    ${o?`<div class="ksp-pick-info"><b>${esc(o.label)}</b><small>${o.hazards.length?'Через явление: последствия наступят при проходе.':'Корабль точно окажется здесь.'}</small></div>`:''}
    <div class="ksp-row">${btn('maneuverGo','fa-route','Выполнить','',o?'':'disabled')}${btn('maneuverGo','fa-person-running','Уклонение (−10) по этому пути','',o?'data-special="evasive"':'disabled')}</div>
    <div class="ksp-row">${btn('maneuverCancel','fa-xmark','Отмена')}</div></div>`;
}
function bookManeuverBlock(m){
  const o=m.options[m.selected];
  const legend=[['без теста','#6fdc8c'],['+10','#9fe07a'],['+0','#f0d25a'],['−10','#f09a4a'],['−20','#e0534a']];
  return `<div class="ksp-maneuver"><h4>Манёвр: выберите конечную клетку на карте</h4>
    <div class="ksp-legend">${legend.map(([l,c])=>`<span><i style="background:${c}"></i>${l}</span>`).join('')}<small>Одна метка — одна клетка: цвет и стрелка самого лёгкого курса, «+N» — в эту клетку можно прийти и другим курсом. Щёлкните клетку — вокруг появятся стрелки её курсов, выберите нужный. Цвет — сложность теста Пилотирования. Стрелка — курс после манёвра. Красная точка — явление на пути (манёвр на ступень сложнее). Один поворот на базовый угол после половины пути — всегда без теста.</small></div>
    ${o?`<div class="ksp-pick-info"><b>${esc(o.label)}</b><small>${o.dist} ПЕ · ${esc(o.difficulty.label)}${o.firePenalty?` · стрельба ${o.firePenalty}`:''}${o.hazards.length?' · через явление':''}</small>
      <small>${o.kind==='standard'?'Без теста — корабль точно окажется здесь.':`При провале: ${esc(o.fallback||'обычный манёвр')}.${o.input.speedDelta?' Лишние ступени успеха меняют скорость сильнее.':''}`}</small></div>`:''}
    <details class="ksp-options"><summary>Все варианты (${m.options.length})</summary>${m.options.map((x,i)=>`<div class="ksp-option ${i===m.selected?'on':''}" data-pick="${i}"><i style="background:#${x.difficulty.color.toString(16).padStart(6,'0')}"></i>${esc(x.label)} <small>${x.dist} ПЕ · ${esc(x.difficulty.label)}</small></div>`).join('')}</details>
    <div class="ksp-row">${btn('maneuverGo','fa-route','Выполнить','',o?'':'disabled')}${btn('maneuverGo','fa-person-running','Уклонение (−10) по этому пути','',o&&o.kind==='standard'?'data-special="evasive"':'disabled')}${btn('maneuverGo','fa-door-open','Отступление','',o&&o.kind==='standard'?'data-special="disengage"':'disabled')}</div>
    <div class="ksp-row">${btn('maneuverDialog','fa-sliders','Точная настройка…')}${btn('maneuverCancel','fa-xmark','Отмена')}</div></div>`;
}
const ROLE_ICON={fighter:'fa-jet-fighter',bomber:'fa-bomb',assault:'fa-people-carry-box'};
/** Торпеды, нова-орудия, авиакрыло, флак и контрмеры корабля в его ход. */
function ordnanceBlock(s,turn,target,mCell,token){
  const tubes=s.components.filter(c=>c.weapon?.kind==='torpedo'),novas=s.components.filter(c=>c.weapon?.kind==='nova'),bays=s.components.filter(c=>c.weapon?.kind==='bay');
  const flak=s.components.some(c=>c.flak&&c.state==='ok'),cm=s.components.find(c=>c.oneShot==='countermeasures');
  if(!tubes.length&&!novas.length&&!bays.length&&!flak&&!cm)return '';
  const can=turn.maneuvered&&!s.boarding,out=['<div class="ksp-weapons"><h4>Торпеды, нова и авиация</h4>'];
  for(const c of tubes){const fired=turn.fired?.includes(c.uid);
    out.push(`<div class="ksp-weapon ${c.state==='ok'&&c.loaded&&!fired?'':'off'}"><span><b>Торпедный залп: ${esc(c.name)}</b><small>${SLOT[c.slot]||''} · в аппаратах ${c.loaded}/${c.weapon.strength}, в погребах ${c.stock}${fired?' · уже стрелял':''}${c.state!=='ok'?` · ${STATE[c.state]}`:''}</small></span>
      ${btn('torpedo','fa-rocket','Пуск','',`data-uid="${c.uid}" ${can&&c.state==='ok'&&c.loaded&&!fired?'':'disabled'}`)}</div>`);}
  if(tubes.some(c=>c.loaded<c.weapon.strength&&c.stock))out.push(`<div class="ksp-row">${btn('reload','fa-arrows-rotate','Перезарядить (длит., −10)')}</div>`);
  for(const c of novas){const wait=c.lastShot!=null&&game.combat.round-c.lastShot<2,fired=turn.fired?.includes(c.uid);
    const dist=target?cellDistance(mCell,cellOf(target)):null,arc=target?arcTo(mCell,token.rotation,cellOf(target)):null;
    const ok=c.state==='ok'&&c.stock>0&&!wait&&!fired&&(!target||(arc==='prow'&&dist>c.weapon.minRange&&dist<=c.weapon.range));
    out.push(`<div class="ksp-weapon ${ok?'':'off'}"><span><b>Нова-орудие: ${esc(c.name)}</b><small>урон ${esc(c.weapon.damage)}, ${c.weapon.minRange}–${c.weapon.range} ПЕ, −20 · снарядов ${c.stock}${wait?' · перезарядка':''}${target?` · точка: ${ARC[arc]}, ${dist} ПЕ`:''}</small></span>
      ${btn('nova','fa-sun','Огонь','',`data-uid="${c.uid}" ${can&&ok?'':'disabled'}`)}</div>`);}
  if(bays.length){
    out.push(`<div class="ksp-bays">${bays.map(c=>`<div class="${c.state==='ok'?'':'bad'}"><b>${esc(c.name)}</b><small>${esc(CRAFT[c.craft]?.label||c.craft)} · готовы ${c.ready||0}/${c.weapon.strength}, в полёте ${c.out||0}, выбиты ${c.down||0}, всего ${c.squadrons}${c.half?` (неполных ${c.half})`:''}</small></div>`).join('')}</div>`);
    out.push(`<div class="ksp-row">${btn('launch','fa-plane-departure','Вылет (длит.)')}${btn('prepare','fa-screwdriver-wrench','Подготовить эскадрильи (длит., +10)')}</div>`);
  }
  if(flak||cm)out.push(`<div class="ksp-row">${flak?`<label class="ksp-check"><input type="checkbox" data-op="flak" ${s.effects.flak?'checked':''}> флак-турели (+1 турель, −10 обнаружение)</label>`:''}${cm?btn('countermeasures','fa-shield-virus',cm.used?'Контрмеры израсходованы':'Защитные контрмеры','',cm.used?'disabled':''):''}</div>`);
  out.push('</div>');return out.join('');
}
function groupBlock(g,token,target){
  const owner=game.actors.get(g.ownerActorId),myTurn=game.combat?.started&&game.combat.combatant?.actorId===g.ownerActorId,own=owner?.isOwner;
  const info=g.kind==='torpedo'?`${g.count} торпед · ${WARHEADS[g.warhead]?.label} · ${GUIDANCE[g.guidance]?.label} · пролетели ${g.travelled}/${g.range} ПЕ${g.spread?' · веер':''}`
    :`${ROLE_LABEL[g.role]} ×${g.squadrons} («${CRAFT[g.craft]?.label}»)${g.escorts?`, сопровождение ×${g.escorts}`:''} · скорость ${g.speed} ПЕ · ${g.mission==='patrol'?'патруль':`запас хода ${g.turnsLeft}`}`;
  const acts=[];
  if(own&&myTurn&&g.kind==='wing'&&g.mission!=='patrol')acts.push(btn('wingAttack',ROLE_ICON[g.role]||'fa-crosshairs',g.role==='fighter'?'Перехват цели':g.role==='bomber'?'Бомбовый удар':'Высадка','',target?'':'disabled'));
  if(own&&myTurn&&g.kind==='wing')acts.push(btn('wingReturn','fa-plane-arrival','Вернуться на носитель'));
  if(own&&myTurn&&g.kind==='torpedo'&&g.guidance==='remote')acts.push(btn('steer','fa-rotate-left','Довернуть ←','','data-turn="-1"'),btn('steer','fa-rotate-right','Довернуть →','','data-turn="1"'));
  return `<section class="ksp-ship"><div class="ksp-title"><b>${esc(token.name)}</b><small>носитель: ${esc(owner?.name||'—')} · сторона ${g.side.toUpperCase()}</small></div><p class="ksp-note">${esc(info)}</p>
    ${g.kind==='wing'&&g.mission!=='patrol'?'<p class="ksp-note">Перетащите жетон в ход носителя (не дальше скорости), затем выберите цель в 1 ПЕ (T) и атакуйте.</p>':''}
    ${g.kind==='torpedo'?'<p class="ksp-note">Залп летит сам в начале хода носителя и атакует любой корабль в 1 ПЕ.</p>':''}
    ${acts.length?`<div class="ksp-row">${acts.join('')}</div>`:''}</section>`;
}
async function torpedoDialog(s,uid){
  const c=s.components.find(x=>x.uid===uid);
  const r=await DialogV2.input({window:{title:`${s.name}: торпедный залп`},content:`<div class="ksp-form">
    <label>Торпед в залпе (в аппаратах ${c.loaded}) <input name="count" type="number" min="1" max="${c.loaded}" value="${c.loaded}"></label>
    <label>Боеголовка <select name="warhead">${Object.entries(WARHEADS).map(([k,v])=>`<option value="${k}">${esc(v.label)}</option>`).join('')}</select></label>
    <label>Система наведения <select name="guidance">${Object.entries(GUIDANCE).map(([k,v])=>`<option value="${k}">${esc(v.label)} (+${v.bonus})</option>`).join('')}</select></label>
    <label class="ksp-check"><input type="checkbox" name="spread"> Веером: поражает в 2 ПЕ, −20, не больше половины попаданий</label>
    <label>Дальний бой командующего запуском (пусто — экипаж ${s.crewRating}) <input name="skill" type="number" min="0" max="120"></label>
    <p>Залп летит прямо по курсу корабля со скоростью торпед и атакует первый корабль в 1 ПЕ — чужой или свой. Щиты не спасают; турели цели стреляют первыми.</p></div>`,ok:{label:'Пуск'}});
  return r?{count:Number(r.count),warhead:r.warhead,guidance:r.guidance,spread:!!r.spread,skill:r.skill===''?null:Number(r.skill)}:null;
}
async function launchDialog(s,target){
  const roles=Object.keys(ROLE_LABEL).filter(role=>readyFor(s,role)>0);
  if(!roles.length)throw new Error('Готовых к вылету эскадрилий нет: подготовьте их длительным действием.');
  const r=await DialogV2.input({window:{title:`${s.name}: вылет авиакрыла`},content:`<div class="ksp-form">
    <label>Эскадрильи <select name="role">${roles.map(k=>`<option value="${k}">${ROLE_LABEL[k]} (готово ${readyFor(s,k)})</option>`).join('')}</select></label>
    <label>Задача истребителей <select name="mission"><option value="intercept">Перехват</option><option value="patrol">Боевой пустотный патруль (охраняет цель T или свой корабль)</option></select></label>
    <label>Сколько эскадрилий <input name="count" type="number" min="1" value="1"></label>
    <label>Истребители сопровождения (для бомбардировщиков и баркасов) <input name="escorts" type="number" min="0" value="0"></label>
    <label>Командование ведущего атаку (пусто — экипаж ${s.crewRating}) <input name="skill" type="number" min="0" max="120"></label>
    <p>Перехватчики летают 4 хода, бомбардировщики 6, баркасы 4; патруль — сколько угодно. Охраняемый корабль: ${target?esc(target.name):'свой'}.</p></div>`,ok:{label:'Вылет'}});
  if(!r)return null;
  return {role:r.role,mission:r.role==='fighter'?r.mission:undefined,count:Number(r.count),escorts:Number(r.escorts),skill:r.skill===''?null:r.skill,guardTokenId:target?.id};
}
async function generateDialog(){
  const r=await DialogV2.input({window:{title:'Сгенерировать поле боя'},content:`<div class="ksp-form">
    <label>Плотность <select name="density">${Object.entries(DENSITY).map(([k,v])=>`<option value="${k}" ${k==='medium'?'selected':''}>${v.label} (${v.count})</option>`).join('')}</select></label>
    ${Object.entries(ZONE_TYPES).filter(([k])=>k!=='custom').map(([k,v])=>`<label class="ksp-check"><input type="checkbox" name="t_${k}" checked> ${esc(v.label)}</label>`).join('')}
    <label class="ksp-check"><input type="checkbox" name="clear" checked> Убрать прежние зоны</label>
    <p>Явления базовой книги («Небесные явления», «Звёздные феномены в бою») ложатся в среднюю треть карты, не задевая расстановку. Гравитационные приливы скрыты от игроков.</p></div>`,ok:{label:'Создать'}});
  if(!r)return null;
  return {density:r.density,clear:!!r.clear,types:Object.keys(ZONE_TYPES).filter(k=>r['t_'+k])};
}
async function zoneDialog(){
  const r=await DialogV2.input({window:{title:'Новая зона'},content:`<div class="ksp-form">
    <label>Тип <select name="type">${Object.entries(ZONE_TYPES).map(([k,v])=>`<option value="${k}">${esc(v.label)}</option>`).join('')}</select></label>
    <label>Радиус, ПЕ <input name="r" type="number" min="1" max="15" value="3"></label>
    <label>Название (необязательно) <input name="name"></label>
    <fieldset><legend>Своя зона — домашнее правило</legend>
      <label>Манёвренность <input name="manoeuvrability" type="number" value="0"></label><label>Обнаружение <input name="detection" type="number" value="0"></label>
      <label>Броня <input name="armour" type="number" value="0"></label><label>Стрельба из зоны <input name="gunnery" type="number" value="0"></label>
      <label>Авгуры (штраф) <input name="augur" type="number" max="0" value="0"></label><label>Предел дальности стрельбы, ПЕ (0 — нет) <input name="maxRange" type="number" min="0" value="0"></label>
      <label class="ksp-check"><input type="checkbox" name="test"> Манёвр через зону на ступень сложнее</label><label>Урон при провале манёвра (например 1d10) <input name="damage"></label></fieldset>
    <p>${Object.values(ZONE_TYPES).map(t=>`<b>${esc(t.label)}</b>: ${esc(t.rule)}${t.manual?` <i>Вручную: ${esc(t.manual)}</i>`:''}`).join('<br>')}</p></div>`,ok:{label:'Добавить'}});
  if(!r)return null;
  return {type:r.type,r:Number(r.r),name:r.name,mods:{manoeuvrability:r.manoeuvrability,detection:r.detection,armour:r.armour,gunnery:r.gunnery,augur:r.augur,maxRange:r.maxRange,test:!!r.test,damage:r.damage}};
}
/** Что система не считает сама: правила остаются за столом. */
export const MANUAL_RULES=[
  ['Торпедоносцы','запуск торпед с бомбардировщиков, запас «самолётных» торпед'],
  ['Удалённо управляемые торпеды','перехват управления противником (−40)'],
  ['Взрыв торпедных аппаратов и нова-боеприпасов','шанс взрыва при повреждении узла'],
  ['Эльдары','солнечные паруса, переброс Пилотирования, стрельба посреди манёвра, «Путь Воина», «Минимальный экипаж»'],
  ['Укрытие и внезапность','прятаться за планетой, в астероидах или туманности; внезапность первого раунда ставит ведущий галочкой'],
  ['Тихий ход','бонусы и штрафы тихого хода (туманность +30, глушители, мины −40)'],
  ['Глава IV','армады, эскадры и планетарная война'],
  ['Особенности с пометкой «вручную»','торговые задачи, варп-путешествия, ремонт вне боя — смотрите особенности корабля'],
];
async function manualHelp(){
  await DialogV2.prompt({window:{title:'Не автоматизировано'},content:`<div class="ksp-form"><p>Эти правила книги система не считает — их применяют ведущий и игроки:</p><ul>${MANUAL_RULES.map(([a,b])=>`<li><b>${esc(a)}</b> — ${esc(b)}</li>`).join('')}</ul></div>`,ok:{label:'Понятно'}});
}
const btn=(op,icon,label,cls='',attrs='')=>`<button type="button" class="ksp-btn ${cls}" data-op="${op}" ${attrs}><i class="fa-solid ${icon}"></i> ${esc(label)}</button>`;
const chip=(l,v)=>`<span><small>${esc(l)}</small>${esc(v)}</span>`;
const shipDesignHull=s=>{for(const j of game.journal.contents){const d=j.getFlag('koronus','data')?.shipyard?.designs?.find(x=>x.id===s.designId);if(d)return d.hullId;}return null;};

async function maneuverDialog(s){
  const live=liveStats(s),step=turnStepOf(s),angles=[...new Set([1,2,3].map(k=>Math.min(180,k*step)))];
  const dir=(name,label,list)=>`<label>${label} <select name="${name}"><option value="0">Без поворота</option>${list.flatMap(a=>[`<option value="-${a}">Влево ${a}°</option>`,`<option value="${a}">Вправо ${a}°</option>`]).join('')}</select></label>`;
  const ladder=Object.entries(MANEUVERS).filter(([k])=>!['evasive','disengage'].includes(k)).map(([,v])=>`<li><b>${esc(v.label)}</b> (${v.test==null?'без теста':v.test>=0?`+${v.test}`:v.test}) — ${esc(v.hint)}</li>`).join('');
  const r=await DialogV2.input({window:{title:`${s.name}: манёвр`},content:`<div class="ksp-form">
    <label>Скорость <select name="full"><option value="1">Полная (${live.speed} ПЕ)</option><option value="0">Половинная (${Math.floor(live.speed/2)} ПЕ)</option></select></label>
    ${live.canTurn?`${dir('d1','Первый поворот',angles)}<label>…после ПЕ пути <input name="at1" type="number" min="1" value="${freeTurnFrom(live.speed)}"></label>
    ${dir('d2','Второй поворот',[step])}<label>…после ПЕ пути <input name="at2" type="number" min="1" value="${live.speed}"></label>`:'<p>Манёвровые двигатели уничтожены: поворот невозможен.</p>'}
    ${s.base?.noSpeedChange?'':'<label>Смена скорости <select name="speedDelta"><option value="0">Нет</option><option value="1">Разогнаться</option><option value="-1">Сбросить ход</option></select></label>'}
    <label>Особый манёвр <select name="special"><option value="">Нет</option><option value="evasive">Уклонение (−10)</option><option value="disengage">Отступление (+0)</option></select></label>
    <p>Тест: Пилотирование экипажа ${s.crewRating} + манёвренность ${live.manoeuvrability}. Сложность определяется по пути:</p><ul>${ladder}</ul>
    <p>Провал — базовый поворот в ту же сторону после половины пути, без смены скорости.</p></div>`,ok:{label:'Выполнить'}});
  if(!r)return null;
  const turns=[[r.d1,r.at1],[r.d2,r.at2]].filter(([d])=>Number(d)).map(([d,at])=>({at:Number(at)||1,delta:Number(d)}));
  return {full:r.full==='1',turns,speedDelta:Number(r.speedDelta)||0,special:r.special||null};
}
async function extendedDialog(s,target){
  const weapons=s.components.filter(c=>c.weapon),broken=s.components.filter(c=>['damaged','unpowered','depressurised'].includes(c.state));
  const servitors=s.components.some(c=>c.id==='murderServitors'&&c.state==='ok');
  const r=await DialogV2.input({window:{title:`${s.name}: длительное действие`},content:`<div class="ksp-form">
    <label>Действие <select name="action">${Object.entries(EXTENDED).map(([k,v])=>`<option value="${k}">${esc(v.label)} — ${esc(v.skill)}${v.mod?` (${v.mod})`:''}</option>`).join('')}</select></label>
    <label>Значение умения персонажа (пусто — экипаж ${s.crewRating}) <input name="skill" type="number" min="0" max="120"></label>
    <label>Орудие («Захват цели», «До седьмого пота!») <select name="weapon">${weapons.map(c=>`<option value="${c.uid}">${esc(c.name)}</option>`).join('')||'<option value="">—</option>'}</select></label>
    <label>Узел («Срочный ремонт») <select name="component">${broken.map(c=>`<option value="${c.uid}">${esc(c.name)}</option>`).join('')||'<option value="">нет повреждённых</option>'}</select></label>
    <label>Показатель («Помощь машинному духу») <select name="stat"><option value="manoeuvrability">Манёвренность</option><option value="detection">Обнаружение</option></select></label>
    ${servitors?'<label>Крит «Ударил-отступил» (сервиторы-убийцы, 1–6) <input name="crit" type="number" min="1" max="6" value="6"></label>':''}
    <p>Цель (ауспиции, помехи, «Ударил-отступил», связь): ${target?esc(target.name):'не выбрана — нажмите T на вражеском корабле'}. Каждое действие — один раз за ход корабля; «Полный вперёд!» — до манёвра.</p></div>`,ok:{label:'Выполнить'}});
  if(!r)return null;
  return {action:r.action,skill:r.skill===''?null:Number(r.skill),param:{weapon:r.weapon,component:r.component,stat:r.stat,crit:Number(r.crit)||undefined,targetTokenId:target?.id}};
}
async function setupDialog(){
  const choices=battleChoices();
  if(choices.length<2)throw new Error('Нужны две фракции с армиями кораблей (Фракции → Флот → Армии).');
  const side=k=>`<fieldset><legend>Сторона ${k.toUpperCase()}</legend><label>Фракция <select name="j${k}">${choices.map((f,i)=>`<option value="${f.id}" ${i===(k==='a'?0:1)?'selected':''}>${esc(f.name)}</option>`).join('')}</select></label>
    ${choices.map(f=>`<div class="ksp-fleets" data-journal="${f.id}">${f.fleets.filter(x=>x.count).map(x=>`<label class="ksp-check"><input type="checkbox" name="f${k}" value="${f.id}:${x.id}"> ${esc(f.name)} · ${esc(x.name)} (${x.count})</label>`).join('')}</div>`).join('')}</fieldset>`;
  const r=await DialogV2.wait({window:{title:'Космическая битва: стороны'},content:`<form class="ksp-form">${side('a')}${side('b')}<p>Отмечайте армии только выбранной фракции. Сцена должна иметь квадратную сетку: 1 клетка = 1 ПЕ.</p></form>`,
    buttons:[{action:'ok',label:'Сохранить',default:true,callback:(_e,button)=>{const f=new FormData(button.form);const pick=k=>{const j=f.get('j'+k);return {journalId:j,fleetIds:f.getAll('f'+k).map(String).filter(v=>v.startsWith(j+':')).map(v=>v.split(':')[1])};};return {a:pick('a'),b:pick('b')};}},{action:'cancel',label:'Отмена'}]});
  if(r&&r!=='cancel')return spaceRequest('setup',{sides:r});
}

let panel;
export function openSpacePanel(){if(!panel)panel=new SpacePanel();return panel.render({force:true});}
const refresh=()=>{if(panel?.rendered)panel.render();};
for(const h of ['controlToken','targetToken','updateActor','updateCombat','updateToken','deleteToken','updateScene','deleteCombat'])Hooks.on(h,()=>refresh());
Hooks.on('getSceneControlButtons',controls=>{
  if(!controls.tokens?.tools)return;
  controls.tokens.tools.korSpace={name:'korSpace',title:'Космическая битва',icon:'fa-solid fa-shuttle-space',order:Object.keys(controls.tokens.tools).length,button:true,visible:true,onChange:()=>openSpacePanel()};
});
Hooks.on('canvasReady',()=>{if(battleOf()&&!game.user.isGM&&canvas.scene.tokens.some(t=>isSpaceShip(t.actor)&&t.actor.isOwner))openSpacePanel();});
