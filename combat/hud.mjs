import {originEffects} from '../origins/catalog.mjs';
import '../mutations/model.mjs';
import {fearStates,fearRestriction,fearLimit,ritualCommunication} from './fear-state.mjs';
import {request} from '../weapons/runtime.mjs';
import {grappleState} from './grapple-state.mjs';
import {grappleDialog} from './grapple-ui.mjs';
import {availableActions} from '../talents/model.mjs';
import {talentAction} from '../talents/ui.mjs';
import './actions.mjs';
import {sendCombatAction, activeTalents} from './actions.mjs';
import {turnState, reactionSlot} from './state.mjs';
import {reactionBonuses} from './traits.mjs';
import {actionEconomy, actionPointCost} from '../features/action-economy.mjs';
import {record} from '../weapons/runtime.mjs';
import {weaponAction,meleeSeriesAction} from '../weapons/ui.mjs';
import {fireModeOptions} from '../character/scripts/combat.mjs';
import {gameplayMode} from '../play/mode.mjs';
import {ammoChoices} from '../weapons/ammunition.mjs';
import {reserveCount,stockKey} from '../weapons/stock.mjs';
import {dualPistols} from '../weapons/quick-attack.mjs';
import {maneuverSource} from './maneuvers.mjs';
import {counterReady} from './counter.mjs';
import {psynisciencePlan} from './psyniscience.mjs';
import {allOutBlocks,furiousReady,chargeLabel,chargeBonus} from './assault.mjs';
import {selectedAttackTokens} from '../weapons/scene-context.mjs';
import {meleeModes,hasTalent} from '../talents/model.mjs';
import {movement} from '../features/model.mjs';
import {useFate} from './fate.mjs';
import {canSuppress,suppressionCost,requestSuppression,pinnedActionLimit} from './suppression.mjs';
import {hasMarkerlight,priorityFireReady} from '../talents/tau.mjs';
import {companionsOf,companionInfo} from '../character/companions.mjs';
import {hasCondition} from '../weapons/states.mjs';
import {fateUses} from '../talents/faith.mjs';
import {forceReady} from '../weapons/force.mjs';
import {equipmentPanel} from '../equipment/panels.mjs';
import {gearAction} from '../features/ui.mjs';
import {cyberPanel, cyberUiAction} from '../cyber/ui.mjs';
import {psychicView, castDialog, sendPsychic} from '../psychic/ui.mjs';
import {navigatorView,useNavigatorPower,navigatorOperation} from '../navigator/ui.mjs';
import {COMBAT_POWER_IDS} from '../psychic/catalog.mjs';
import {hasCombatFormation, requestFormation, requestInitiative} from '../character/scripts/initiative.mjs';
const esc = s => foundry.utils.escapeHTML(String(s ?? ''));
let root, selected, weapons = {}, ammoSelections={}, busy = false, pendingId, timer, collapsed = false, position;
const storageKey = () => `koronus.hud.${game.world?.id}.${game.user?.id}`;
const save = () => {try{localStorage.setItem(storageKey(),JSON.stringify({position,collapsed,weapons,ammoSelections}));}catch{}};
const participants = () => Array.from(game.combat?.combatants || []).filter(c => c.actor && ['acolyte','npc'].includes(c.actor.type) && (game.user.isGM || c.actor.testUserPermission(game.user,'OWNER')));
const current = () => participants().find(c => c.id === selected) || participants()[0];
const select = (name, label, values) => `<label>${esc(label)}<select name="${name}">${values.map(([id,text])=>`<option value="${esc(id)}">${esc(text)}</option>`).join('')}</select></label>`;
const val = (r,k) => r?.get?.(k) ?? r?.object?.[k] ?? r?.[k] ?? r?.querySelector?.(`[name="${k}"]`)?.value;
const dialog = (title,content) => foundry.applications.api.DialogV2.input({window:{title},position:{width:360},content,ok:{label:'Выполнить'}});
const button = (op,label,disabled=false,title='') => `<button type="button" data-op="${op}" ${disabled?'disabled':''} title="${esc(title||label)}">${label}</button>`;
export function abilities(actor) {
  const fear=fearStates(actor),fearAbilities=fear.filter(s=>s.recoverable&&!s.recovered).map(s=>({key:'fear:'+s.id,kind:'fear',id:s.id,label:'Оправиться от шока',title:s.description}));
  if(game.user.isGM&&fear.length)for(const [id,label] of [['sceneEnd','Завершить сцену · снять шок'],['rest','Завершить отдых · снять шок'],['trapped','Паника · изменить возможность бегства']])fearAbilities.push({key:'fear:'+id,kind:'fearGM',id,label});
  if(game.user.isGM&&fear.some(s=>!s.recovered&&['mania','hallucinations'].includes(s.mode)))fearAbilities.push({key:'fear:forcedAttack',kind:'fearGM',id:'forcedAttack',label:'Шок · назначить вынужденную атаку',title:'Выберите оружие и токен цели; действие выполняет ведущий'});
  if(grappleState(actor))return [...fearAbilities,... [{key:"grapple",kind:"grapple",label:"Действия в захвате",title:"Контроль, освобождение, перехват, урон и толчок"}]];
  const hasToken=actor.token||Array.from(game.scenes||[]).some(scene=>Array.from(scene.tokens||[]).some(token=>token.actor?.uuid===actor.uuid));
  const result=[...fearAbilities,...(hasToken?[{key:"grapple",kind:"grapple",label:"Захват",title:"Безоружная атака по соседнему токену; цель получает реакцию"}]:[])];
  const thrown=record(actor).weapons.filter(w=>w.kind==='ranged'&&w.weaponClass==='Метательное'&&w.carried&&!w.destroyed);
  const pending=actor.getFlag('koronus','weaponPendingDamage');
  for(const w of thrown){
    result.push({key:`throw:${w.id}`,kind:'throwWeapon',id:w.id,label:`Метнуть · ${w.name}`,title:`Метательное оружие при персонаже; в руки брать не нужно. Готово ${w.ammo}/${w.ammoMax}. Запас ${reserveCount(record(actor),stockKey(w))}.`});
    if(w.ammo<1)result.push({key:`throwReload:${w.id}`,kind:'throwReload',id:w.id,label:`Подготовить · ${w.name}`,title:'Пополнить из боеприпасов при персонаже по стоимости перезарядки'});
    if(pending?.weaponId===w.id&&pending.hits&&!pending.consumed)result.push({key:`throwDamage:${w.id}`,kind:'throwDamage',id:w.id,label:`Урон · ${w.name}`,title:'Отдельный урон за каждое попадание; ЧД не расходуется'});
  }
  const mutationNames=originEffects(actor).mutations;
  if(mutationNames.includes('Крылья'))result.push({key:'mutation:fly',kind:'mutation',id:'fly',label:'Крылья · полёт'});
  if(mutationNames.includes('Порождение тьмы'))result.push({key:'mutation:phase',kind:'mutation',id:'phase',label:actor.getFlag('koronus','phased')?'Фазовое · стать телесным':'Фазовое · стать бестелесным'});
  if(mutationNames.includes('Ядовитая кровь'))result.push({key:'mutation:blood',kind:'mutation',id:'blood',label:'Ядовитая кровь · контакт с целью',title:'Применяйте только после фактического контакта с кровью; это не свободная атака'});
  const collect=(html,selector,kind,excluded)=>{
    const t=document.createElement('template');t.innerHTML=html;
    for(const b of t.content.querySelectorAll(selector)){
      if(excluded.includes(b.dataset.operation))continue;
      const source=b.closest('article')?.querySelector('h4')?.textContent||'';
      const key=`${kind}:${b.dataset.id}:${b.dataset.operation}`;
      if(!result.some(x=>x.key===key))result.push({key,kind,id:b.dataset.id,operation:b.dataset.operation,label:`${source} · ${b.textContent.trim()}`,disabled:b.disabled,title:b.title});
    }
  };
  for(const cat of ['general','tool','drug','wearable'])collect(equipmentPanel(actor,cat,true),'[data-action="gwGearAction"]','gear',['transfer','refill','equip']);
  collect(cyberPanel(actor,true),'[data-action="gwCyberAction"]','cyber',['install','requestInstall','complete','state','critical','load','unload','loadOil','interlock']);
  for(const item of ((Number(actor.system.psy?.rating)||0)>=1?psychicView(actor).items:[]).filter(item=>item.mapped&&COMBAT_POWER_IDS.has(item.powerId)))result.push({key:`psy:${item.id}`,kind:'psy',id:item.id,label:item.name,title:item.description});
  for(const cast of (Number(actor.system.psy?.rating)||0)>=1?psychicView(actor).casts:[]){
    if(cast.followup)result.push({key:`followup:${cast.id}`,kind:'followup',id:cast.id,label:cast.name+' · действие силы'});
    result.push({key:`end:${cast.id}`,kind:'psyEnd',id:cast.id,operation:cast.bond?'bondBreak':'end',label:cast.name+' · завершить'});
  }
  for(const power of navigatorView(actor).filter(p=>p.mode!=='info'||p.id==='abyss'))result.push({key:`navigator:${power.id}`,kind:'navigator',id:power.id,label:`Навигатор · ${power.name}`,title:`${power.actionName}; ${power.modeName}. ${power.description}`});
  if(actor.getFlag?.('koronus','navigatorCloud'))result.push({key:'navigatorOp:endCloud',kind:'navigatorOp',id:'endCloud',label:'Навигатор · снять «Мглу в Варпе»'});
  if(actor.getFlag?.('koronus','navigatorGaze'))result.push({key:'navigatorOp:releaseGaze',kind:'navigatorOp',id:'releaseGaze',label:'Навигатор · отпустить взором'});
  if(actor.getFlag?.('koronus','navigatorEbbSource')){result.push({key:'navigatorOp:sustainEbb',kind:'navigatorOp',id:'sustainEbb',label:'Навигатор · поддержать «Приливы и отливы» (1 ЧД)'});result.push({key:'navigatorOp:endEbb',kind:'navigatorOp',id:'endEbb',label:'Навигатор · прекратить «Приливы и отливы»'});}
  if(Array.from(game.scenes||[]).some(sc=>(sc.getFlag?.('koronus','navigatorDoldrums')||[]).some(e=>e.actorUuid===actor.uuid)))result.push({key:'navigatorOp:dispelDoldrums',kind:'navigatorOp',id:'dispelDoldrums',label:'Навигатор · развеять «Тишину в Эфире»'});
  if(actor.getFlag?.('koronus','navigatorCurse'))result.push({key:'navigatorOp:removeCurse',kind:'navigatorOp',id:'removeCurse',label:'Дурной глаз · сбросить проклятие (очко судьбы)'});
  {const sec=actor.getFlag?.('koronus','navigatorSecrets');if(sec?.count>0)for(let n=1;n<=Math.min(3,sec.count);n++)result.push({key:`navigatorOp:secrets:${n}`,kind:'navigatorOp',id:'secrets',count:n,label:`Прозрение · потратить ${n} секр. (+${10*n} к следующему тесту)`,title:'За каждый секрет после первого — к10: на 7–10 (адепт и мастер 9–10) вместо бонуса −10.'});}
  for(const t of availableActions(actor))result.push({key:`mechanical:${t.id}`,kind:'mechanical',id:t.id,label:t.name,title:t.label});
  for(const t of activeTalents(actor))result.push({key:`talent:${t.id}`,kind:'talent',id:t.id,label:t.name,title:t.notes});
  if(record(actor).weapons.some(w=>w.kind==='melee'&&w.carried&&w.equipped&&!w.destroyed))
    for(const [style,label] of meleeModes(actor).filter(([id])=>id==='swift'||id==='lightning'))
      result.push({key:`multiattack:${style}`,kind:'multiattack',id:style,label,title:'Отдельные атаки по таланту; стоимость полного действия'});
  const pistols=record(actor).weapons.filter(w=>w.carried&&w.equipped&&!w.destroyed);
  if(pistols.length===2){try{dualPistols(actor,pistols[0],pistols[1]);result.push({key:'dualattack',kind:'dualattack',id:pistols[0].id,label:'Множественные атаки · два оружия',title:'Полное действие. Два отдельных теста; штраф −20, с Амбидекстрией −10. Акимбо дополнительно снижает штраф только для двух пистолетов.'});}catch{}}
  if(hasTalent(actor,'Верный удар'))result.push({key:'surestrike',kind:'surestrike',label:actor.getFlag('koronus','sureStrikeEnabled')?'Верный удар · подготовлен':'Верный удар · подготовить',title:'Следующий успешный удар по токену: выбрать исходную зону или зону с переставленными цифрами броска.'});
  if(hasTalent(actor,'Разоружение'))result.push({key:'disarm',kind:'disarm',label:'Разоружение',title:'Полное действие в ближнем бою: встречная проверка Ближнего боя. При победе оружие падает, при преимуществе 3+ ступени его можно отнять.'});
  const stored=actor.getFlag('koronus','armedManeuver'),live=game.combat?.started&&stored?.combatId===game.combat.id&&stored.turn===turnState(actor,game.combat).turn;
  const armed=live?stored:null; // Подготовка прошлого хода или боя не считается.
  if(record(actor).weapons.some(w=>w.kind==='melee'&&w.carried&&w.equipped&&!w.destroyed))result.push({key:'charge',kind:'maneuver',id:'charge',label:armed?.kind==='charge'?`${chargeLabel(actor)} · подготовлен`:chargeLabel(actor),title:`Полное действие. Нажмите до перемещения, передвиньте токен не меньше чем на 4 м по прямой к цели, выберите её и нажмите «Атака». +${chargeBonus(actor)} к Ближнему бою.`});
  if(hasTalent(actor,'Огневая поддержка')&&record(actor).weapons.some(w=>w.kind==='ranged'&&w.carried&&w.equipped&&!w.destroyed))result.push({key:'supportFire',kind:'supportFire',label:'Огневая поддержка · выстрел (реакция)',title:'Вне своего хода: одиночный выстрел −20 по врагу, совершающему натиск на дружественного тау в 20 м. Выберите цель-токен.'});
  if(game.combat?.started&&psynisciencePlan(actor))result.push({key:'psyniscience',kind:'psyniscience',label:`Психическое чутьё · ${psynisciencePlan(actor).label}`,title:'Тест умения «Психическое чутьё». «Чутьё Варпа» делает его частичным действием, «Глубокое чутьё Варпа» — свободным.'});
  for(const use of fateUses(actor))result.push({key:'fate:'+use.id,kind:'fate',id:use.id,burn:use.burn,label:`${use.burn?'🔥 ':'✦ '}${use.label}`,title:use.title+' Цели (союзники, демон) выбирайте прицелом Foundry (T).',disabled:use.disabled});
  const force=forceReady(actor);
  if(force)result.push({key:'forceChannel',kind:'forceChannel',label:`${force.source} · влить силу (½)`,title:`Частичное действие: состязание Силы воли с ${force.targetName}; при успехе +1к10 энергетического урона за ступень, без брони и БВ.`});
  const counter=counterReady(actor);
  if(counter)result.push({key:'counter',kind:'counter',id:counter.weaponId,label:'Контратака · свободная атака −20',title:`Сразу после успешного парирования: атака тем же оружием по ${counter.targetName||'парированному противнику'}, −20. Реакция и ЧД не тратятся.`});
  const furious=furiousReady(actor);
  if(furious)result.push({key:'furious',kind:'furious',id:furious.weaponId,label:`${furious.talent} · доп. атака`,title:`Потратить реакцию на ещё одну атаку тем же оружием с бонусом +${furious.bonus}.`});
  if(hasTalent(actor,'Стрельба от бедра'))result.push({key:'hip',kind:'maneuver',id:'hip',label:armed?.kind==='hip'?'Стрельба от бедра · подготовлена':'Стрельба от бедра',title:'Нажмите до перемещения. Передвиньте токен, затем сделайте один одиночный выстрел. Полное действие.'});
  if(hasTalent(actor,'Удар и отскок')){
    const ready=actor.getFlag('koronus','assassinStrikeReady'),stamp=`${game.combat?.id}:${game.combat?.round}`;
    result.push({key:'assassinStrike',kind:'assassinStrike',label:'Удар и отскок',title:'После атаки в ближнем бою: тест Акробатики; при успехе свободное движение до половинной скорости один раз за раунд.',
      disabled:ready?.turn!==turnState(actor,game.combat).turn||actor.getFlag('koronus','assassinStrikeUsed')===stamp});
  }
  if(hasMarkerlight(actor))result.push({key:'markerlight',kind:'markerlight',label:'Целеуказатель · подсветить цель',title:'Частичное действие, Дальний бой +20: цель (T) помечена до начала вашего следующего хода — стрелковые атаки по ней как после полного прицеливания.'});
  if(companionsOf(actor).some(a=>companionInfo(a).group==='drone'))result.push({key:'droneControl',kind:'droneControl',label:'Управление дронами',title:'Раз за раунд, частичное или реакция: Пользование техники +20 — дроны до конца раунда используют ваш Дальний бой.'});
  if(priorityFireReady(actor))result.push({key:'priorityFire',kind:'note',label:'Первоочередная цель: атака свободна',title:'Следующая атака этого дрона в этом раунде — свободным действием, даже вне хода.'});
  if(game.user.isGM&&hasCondition(actor,'pinned'))result.push({key:'pinRecover',kind:'pinRecover',label:'Подавление · тест снятия',title:'Тест Силы воли (+30, если по персонажу не стреляли) — обычно бросается сам в конце хода.'});
  if(hasCombatFormation(actor))result.push({key:'formation',kind:'formation',label:'Предложить боевое построение'});
  return result;
}
const pendingDamage=(actor,w)=>{const p=actor.getFlag('koronus','weaponPendingDamage');return !!(w&&p?.weaponId===w.id&&p.hits&&!p.consumed);};
/** Быстрая атака как в компьютерной игре: кнопка на каждый режим огня или приём; ⚙ — полный диалог с прицельным выстрелом и модификатором. */
function quickAttackRow(actor,w,disabled,remaining,economy){
  if(!w)return '<p class="kor-hud-note">Возьмите оружие в руки — «Смена оружия» в «Ещё действиях».</p>';
  let modes=[];
  if(w.kind==='ranged')modes=fireModeOptions(w).map(([id,n])=>({id,label:id==='single'?'Выстрел':id==='semi'?`Короткая ×${n}`:`Длинная ×${n}`,full:id!=='single',title:id==='single'?'Одиночный выстрел · 1 ЧД':`${id==='semi'?'Короткая':'Длинная'} очередь (${n}) · 2 ЧД`}));
  else modes=meleeModes(actor,{tokens:true}).filter(([id])=>['single','allOut','stun','takedown'].includes(id)).map(([id,label])=>({id,label:id==='single'?'Удар':label.replace(/\s*·.*$/,''),full:id!=='single',title:label}));
  return `<div class="kor-hud-attacks">${modes.map(m=>`<button type="button" class="kor-hud-attack" data-op="quickAttack" data-mode="${esc(m.id)}" ${disabled||(m.full&&remaining<economy.full)?'disabled':''} title="${esc(m.title)} — цель отмечается клавишей T">${m.id==='single'?`<i class="fa-solid fa-${w.kind==='melee'?'khanda':'crosshairs'}"></i> `:''}${esc(m.label)}</button>`).join('')}${canSuppress(w)?`<button type="button" class="kor-hud-attack" data-op="suppress" ${disabled||remaining<(suppressionCost(actor)===1?economy.half:economy.full)?'disabled':''} title="Огонь на подавление: ${suppressionCost(actor)===1?'частичное':'полное'} действие, длинная очередь в область 45° на направление отмеченной цели (T). Все в области — тест Силы воли −20 или «Подавлен»."><i class="fa-solid fa-person-rifle"></i> Подавить</button>`:''}${button('attack','<i class="fa-solid fa-gear"></i>',disabled,'Атака с настройками: прицельный выстрел, модификатор ведущего, снаряд')}</div>`;
}
export function renderCombatHUD() {
  if(!game.user)return;
  const list=participants();
  if(!list.length){root?.remove();root=null;return;}
  if(!list.some(c=>c.id===selected))selected=(list.find(c=>c.id===game.combat.combatant?.id)||list[0]).id;
  const member=current(),actor=member.actor,combat=game.combat,state=turnState(actor,combat,actionPointCost),economy=actionEconomy();
  const ownTurn=member.initiative!=null&&combat.started&&combat.combatant?.id===member.id,remaining=Math.max(0,Math.min(economy.budget,economy.half*Math.min(fearLimit(actor,state.turn),pinnedActionLimit(actor)))-state.spent),bonuses=reactionBonuses(actor);
  const equipped=record(actor).weapons.filter(w=>w.carried&&w.equipped&&!w.destroyed);
  const weapon=equipped.find(w=>w.id===weapons[actor.uuid])||equipped[0];
  if(weapon)weapons[actor.uuid]=weapon.id;
  const ammoOptions=weapon?.bookFamily==='launcher'?ammoChoices(weapon):[];
  const ammoSelection=weapon?ammoSelections[actor.uuid+':'+weapon.id]||weapon.nextAmmoProfile||weapon.ammoProfile||(!weapon.needsAmmoProfile?'__default__':ammoOptions[0]?.id):'';
  const open=new Set(Array.from(root?.querySelectorAll('details[open]')||[]).map(d=>d.dataset.group));
  const scroll=root?.querySelector('.kor-hud-body')?.scrollTop||0;
  if(!root){root=document.createElement('section');root.id='koronus-combat-hud';root.setAttribute('aria-label','Боевые действия персонажа');document.body.append(root);root.addEventListener('click',onClick);root.addEventListener('change',onChange);root.addEventListener('pointerdown',drag);}
  const actionDisabled=busy||!ownTurn||!!grappleState(actor),items=abilities(actor),fear=fearStates(actor);
  const reactionLabels=grappleState(actor)||fearRestriction(actor)?[]:[...(!state.reaction?['обычная']:[]),...(bonuses.parry&&!state.extraParry?['доп. парирование']:[]),...(bonuses.dodge&&!state.extraDodge?['доп. уклонение']:[]),...(bonuses.extra&&!state.extraNymune?['нимуны']:[])];
  const status=member.initiative==null?'Выбор инициативы':!combat.started?'Ожидание начала боя':ownTurn?'Ваш ход':'Ожидание хода';
  const frenzy=(actor.getFlag('koronus','featureState')?.sessions||[]).some(s=>s.featureId==='frenzy'&&Number(s.start)<=Number(game.time?.worldTime||0)&&Number(s.end)>Number(game.time?.worldTime||0));
  root.innerHTML=`<header class="kor-hud-header"><strong>${status}</strong><button type="button" data-op="collapse" aria-label="${collapsed?'Развернуть':'Свернуть'}" aria-expanded="${!collapsed}">${collapsed?'▸':'⌄'}</button></header>
    <div class="kor-hud-body" ${collapsed?'hidden':''}>
    ${fear.length?'<details data-group="shock"><summary>Шок · '+fear.length+'</summary>'+fear.map(s=>'<p>'+esc(s.description||s.mode)+'</p>').join('')+'</details>':''}
    ${ritualCommunication(actor)?'<div class="kor-hud-pending">Ритуал активен · общение недоступно</div>':''}
    ${frenzy?'<div class="kor-hud-frenzy" title="Неистовство действует: бонусы и ограничения применяются автоматически">✦ НЕИСТОВСТВО ✦</div>':''}
    ${list.length>1?`<select class="kor-hud-actor" data-actor aria-label="Участник боя">${list.map(c=>`<option value="${esc(c.id)}" ${c.id===selected?'selected':''}>${esc(c.name||c.actor.name)}</option>`).join('')}</select>`:`<div class="kor-hud-actor-name">${esc(actor.name)}</div>`}
    ${member.initiative==null?button('initiative',member.getFlag('koronus','initiativePending')?'Выбрать бонус и бросить':'Бросить инициативу',busy):''}
    <div class="kor-hud-resources"><span>Действия</span>${[1,2].map(n=>`<i class="kor-hud-diamond ${remaining>=n*economy.half?'lit':''}" aria-label="${remaining>=n*economy.half?'Доступно':'Потрачено'} 1 ЧД"></i>`).join('')}<span class="kor-hud-reaction" title="${esc(reactionLabels.join(', ')||'Реакций не осталось')}"><i class="${reactionLabels.length?'lit':''}"></i> Реакция${reactionLabels.length>1?' ×'+reactionLabels.length:''}</span></div>
    <details data-group="fate" ${open.has('fate')?'open':''}><summary>Очки судьбы · ${Number(actor.system.fate?.value)||0} / ${Number(actor.system.fate?.max)||0}</summary><div class="kor-hud-fate"><span>Редкий ресурс персонажа</span>${button('spendFate','Потратить',busy||(Number(actor.system.fate?.value)||0)<1)}${button('burnFate','Сжечь навсегда',busy||(Number(actor.system.fate?.max)||0)<1,'Потребуется два подтверждения; максимум уменьшается навсегда')}</div></details>
    <div class="kor-hud-weapon"><i class="fa-solid fa-${weapon?.kind==='melee'?'khanda':'gun'}"></i><select data-weapon aria-label="Текущее оружие" ${!weapon?'disabled':''}>${equipped.map(w=>`<option value="${esc(w.id)}" ${w.id===weapon?.id?'selected':''}>${esc(w.name)}</option>`).join('')||'<option>Нет оружия в руках</option>'}</select></div>
    ${ammoOptions.length?`<label class="kor-hud-ammo">Снаряд <select data-ammo aria-label="Снаряд для перезарядки">${!weapon.needsAmmoProfile&&!weapon.ammoProfile?`<option value="__default__" ${ammoSelection==='__default__'?'selected':''}>Штатный снаряд · запас ${reserveCount(record(actor),stockKey(weapon))}</option>`:''}${ammoOptions.map(a=>`<option value="${esc(a.id)}" ${a.id===ammoSelection?'selected':''}>${esc(a.name)}${a.id===weapon.ammoProfile?' · заряжен':''} · запас ${reserveCount(record(actor),stockKey(weapon,a.id))}</option>`).join('')}</select></label><small>В магазине: ${weapon.ammo}/${weapon.ammoMax}. Другой снаряд зарядите через «Перезарядка».</small>`:weapon?.kind==='ranged'?`<small>В магазине: ${weapon.ammo}/${weapon.ammoMax} · запас ${reserveCount(record(actor),stockKey(weapon))}</small>`:''}
    ${quickAttackRow(actor,weapon,actionDisabled||!weapon||state.attacked||remaining<economy.half,remaining,economy)}
    <div class="kor-hud-grid">${pendingDamage(actor,weapon)?button('damage','<i class="fa-solid fa-burst"></i> Урон',busy,'Урон за попадания последней атаки; ЧД не расходуется'):''}${weapon?.kind==='ranged'&&weapon.ammo<weapon.ammoMax?button('reload',`<i class="fa-solid fa-rotate"></i> Перезарядка ${weapon.ammo}/${weapon.ammoMax}`,actionDisabled):''}${weapon?.jammed?button('clearJam','⚠ Устранить осечку',actionDisabled):''}
    ${button('aim1','<i class="fa-solid fa-bullseye"></i> Цель +10',actionDisabled||!weapon||remaining<economy.half,'Прицеливание: 1 ЧД, +10 к следующей атаке')}${button('aim2','Цель +20',actionDisabled||!weapon||remaining<economy.full,'Прицеливание: 2 ЧД, +20 к следующей атаке')}
    ${button('moveHalf','<i class="fa-solid fa-person-walking"></i> Шаг',actionDisabled||remaining<economy.half,'Частичное движение · 1 ЧД')}${button('moveFull','Полное движение',actionDisabled||remaining<economy.full,'Полное движение · 2 ЧД')}${movement(actor).run>0?button('moveRun','<i class="fa-solid fa-person-running"></i> Бег',actionDisabled||remaining<economy.full,'Бег · 2 ЧД'):''}</div>
    <details data-group="actions" ${open.has('actions')?'open':''}><summary>Ещё действия</summary><div class="kor-hud-grid">${button('ready','Смена оружия',actionDisabled)}${button('disengage','Отступление',actionDisabled||remaining<economy.full)}${button('move','Движение…',actionDisabled||remaining<economy.half,'Выбор вида движения, включая спринт')}${button('reload','Перезарядка',actionDisabled||weapon?.kind!=='ranged')}${button('spend','Потратить ЧД',actionDisabled||remaining<economy.half)}</div>
      <p class="kor-hud-note">Реакцию на попадание система предлагает сама: окно «Уклониться / Парировать / Без реакции» появится, когда по вам попадут, и только если реакция ещё есть. Кнопки ниже — для заявки вручную по слову ведущего.</p>
      <div class="kor-hud-grid">${button('parry','Парировать вручную',busy||!!grappleState(actor)||!combat.started||ownTurn||!weapon||allOutBlocks(actor,state)||!reactionSlot(state,'parry',bonuses))}${button('dodge','Уклониться вручную',busy||!!grappleState(actor)||!combat.started||ownTurn||allOutBlocks(actor,state)||!reactionSlot(state,'dodge',bonuses))}</div></details>
    <details data-group="abilities" ${open.has('abilities')?'open':''}><summary>Способности · ${items.length}</summary><div class="kor-hud-abilities">${items.map((a,i)=>`<button type="button" data-ability="${i}" ${a.disabled||busy||(['throwWeapon','throwReload'].includes(a.kind)&&(actionDisabled||state.attacked&&a.kind==='throwWeapon'||remaining<economy.half))||(a.kind==='multiattack'&&(actionDisabled||weapon?.kind!=='melee'))||(a.kind==='maneuver'&&(actionDisabled||remaining<economy.full||weapon?.kind!==(a.id==='charge'?'melee':'ranged')))?'disabled':''} title="${esc(a.title||a.label)}">${esc(a.label)}</button>`).join('')||'<p>Активируемых способностей нет.</p>'}</div></details>
    ${actor.getFlag('koronus','armedManeuver')?.turn===state.turn?`<small class="kor-hud-pending">${actor.getFlag('koronus','armedManeuver').kind==='charge'?chargeLabel(actor):'Стрельба от бедра'}: переместите токен, выберите цель и нажмите «Атака». ${button('cancelManeuver','Отменить',busy)}</small>`:''}
    ${actor.getFlag('koronus','freeMoveAllowance')?.turn===state.turn?`<small class="kor-hud-pending">Удар и отскок: свободное движение до ${actor.getFlag('koronus','freeMoveAllowance').maximum} м. ${button('finishFreeMove','Завершить',busy)}</small>`:''}
    ${actor.getFlag('koronus','weaponAim')?`<small>Прицеливание: +${Number(actor.getFlag('koronus','weaponAim').bonus)||0}</small>`:''}
    ${weapon?.reloadRemaining?`<small>Перезарядка: осталось ${weapon.reloadRemaining} ЧД</small>`:''}
    ${game.user.isGM?button('undo','Отменить последнее списание',busy||!combat.started||!state.history.length,'Вернуть ЧД выбранному участнику'):''}
    <small class="kor-hud-pending" role="status">${busy?'Ожидание расчёта…':''}</small></div>`;
  root.querySelector('.kor-hud-body').scrollTop=scroll;
  if(position){root.style.left=Math.max(0,Math.min(position.x,innerWidth-root.offsetWidth))+'px';root.style.top=Math.max(0,Math.min(position.y,innerHeight-50))+'px';root.style.bottom='auto';}
}
function onChange(event){
  if(event.target.matches('[data-actor]'))selected=event.target.value;
  if(event.target.matches('[data-weapon]')){weapons[current().actor.uuid]=event.target.value;save();}
  if(event.target.matches('[data-ammo]')){const actor=current()?.actor,weaponId=weapons[actor?.uuid];if(actor&&weaponId){ammoSelections[actor.uuid+':'+weaponId]=event.target.value;save();}}
  renderCombatHUD();
}
/** Одна точка запуска способностей: боевое окно токена и вкладка «Способности» листа. */
/** Таланты за очко судьбы: цели берутся из прицела Foundry. */
async function fateTalentAction(actor,ability){
  if(ability.burn){
    const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Сжечь очко судьбы?'},content:`<p>${ability.label.replace(/^\S+ /,'')}: максимум очков судьбы «${actor.name}» уменьшится навсегда${ability.id==='wrathBurn'?' — при следующем успешном попадании':''}.</p>`});
    if(!ok)return null;
  }
  const marked=Array.from(game.user?.targets||[]).map(t=>t.document||t).filter(t=>t?.actor);
  const pair=selectedAttackTokens(actor)||{};
  return request(actor,null,'talent:fate',{id:ability.id,targets:marked.map(t=>t.actor.uuid),source:pair.source,target:pair.target});
}
export async function runAbility(actor,ability,w){
  let message;
      if(ability.kind==='throwWeapon')message=await weaponAction(actor,ability.id,'attack');
      if(ability.kind==='throwReload')message=await weaponAction(actor,ability.id,'reload');
      if(ability.kind==='throwDamage')message=await weaponAction(actor,ability.id,'damage');
      if(ability.kind==='mechanical')message=await talentAction(actor,ability.id);
      if(ability.kind==='multiattack')message=await meleeSeriesAction(actor,w?.id,ability.id);
      if(ability.kind==='mutation'){const tokens=selectedAttackTokens(actor)||{};let units=1;if(ability.id==='fly'){const answer=await dialog('Полёт',select('units','Действие',[[1,'Половинное движение · 1 ЧД'],[2,'Полное движение · 2 ЧД']]));if(!answer)return;units=Number(val(answer,'units'))||1;}message=await request(actor,null,'combat:mutation',{operation:ability.id,units,...tokens});}
      if(ability.kind==='fear')message=await request(actor,null,'combat:fear',{id:ability.id});
      if(ability.kind==='fearGM')message=await request(actor,null,'combat:fear',{operation:ability.id,weaponId:w?.id,...(selectedAttackTokens(actor)||{})});
      if(ability.kind==='grapple')message=await grappleDialog(actor);
      if(ability.kind==='dualattack')message=await weaponAction(actor,ability.id,'dualAttack');
      if(ability.kind==='surestrike')await actor.setFlag('koronus','sureStrikeEnabled',!actor.getFlag('koronus','sureStrikeEnabled'));
      if(ability.kind==='disarm'){
        const tokens=selectedAttackTokens(actor);if(!tokens)throw Error('Выберите соседний токен целью.');
        const target=await fromUuid(tokens.target),arms=record(target?.actor).weapons.filter(item=>item.carried&&item.equipped&&!item.destroyed);
        if(!arms.length)throw Error('У цели нет оружия в руках.');
        const answer=await dialog('Разоружение',select('targetWeaponId','Выбить оружие',arms.map(item=>[item.id,item.name]))+'<label>Модификатор ГМ<input name="modifier" type="number" placeholder="0"></label>');
        if(answer)message=await sendCombatAction(actor,'disarm',{...tokens,targetWeaponId:val(answer,'targetWeaponId'),modifier:Number(val(answer,'modifier'))||0});
      }
      if(ability.kind==='maneuver'){
        const source=maneuverSource(actor,globalThis.canvas?.scene?.id);if(!source)throw Error('На текущей сцене нет токена этого персонажа.');
        message=await sendCombatAction(actor,'armManeuver',{kind:ability.id,weaponId:w?.id,source:source.uuid});
      }
      if(ability.kind==='assassinStrike')message=await sendCombatAction(actor,'assassinStrike');
      if(ability.kind==='forceChannel')message=await request(actor,null,'weapon:forceChannel',{});
      if(ability.kind==='fate')message=await fateTalentAction(actor,ability);
      if(ability.kind==='psyniscience')message=await sendCombatAction(actor,'psyniscience');
      if(ability.kind==='markerlight'){const t=selectedAttackTokens(actor);if(!t)throw Error('Отметьте цель (T) на сцене.');message=await request(actor,null,'tau:markerlight',t);}
      if(ability.kind==='droneControl')message=await request(actor,null,'tau:droneControl',{});
      if(ability.kind==='pinRecover'){const {pinningRecovery}=await import('./suppression.mjs');const {createEventLog}=await import('../weapons/runtime.mjs');const log=createEventLog();await pinningRecovery(actor,log);await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`<p>${log.lines.join('</p><p>')}</p>`,rolls:log.rolls});}
      if(ability.kind==='supportFire'){const weapon=(w?.kind==='ranged'?w:null)||record(actor).weapons.find(x=>x.kind==='ranged'&&x.carried&&x.equipped&&!x.destroyed);if(!weapon)throw Error('Возьмите дальнобойное оружие в руки.');message=await request(actor,weapon,'attack',{attackStyle:'supportFire',fireMode:'single',modifier:0,...(selectedAttackTokens(actor)||{})});}
      if(ability.kind==='counter'){const weapon=record(actor).weapons.find(x=>x.id===ability.id);if(!weapon)throw Error('Оружие парирования не найдено.');message=await request(actor,weapon,'attack',{attackStyle:'counter',modifier:0,...(selectedAttackTokens(actor)||{})});}
      if(ability.kind==='furious'){const weapon=record(actor).weapons.find(x=>x.id===ability.id);if(!weapon)throw Error('Оружие атаки не найдено.');message=await request(actor,weapon,'attack',{attackStyle:'furious',modifier:0,...(selectedAttackTokens(actor)||{})});}
      if(ability.kind==='gear')message=await gearAction(actor,ability.id,ability.operation);
      if(ability.kind==='cyber')message=await cyberUiAction(actor,ability.id,ability.operation);
      if(ability.kind==='psy')message=await castDialog(actor,ability.id);
      if(ability.kind==='navigator')message=await useNavigatorPower(actor,ability.id);
      if(ability.kind==='navigatorOp')message=await navigatorOperation(actor,ability.id,{count:ability.count});
      if(ability.kind==='followup')message=await castDialog(actor,null,{castId:ability.id});
      if(ability.kind==='psyEnd')message=await sendPsychic(actor,{operation:ability.operation,castId:ability.id});
      if(ability.kind==='talent'&&!game.combat?.started){
        const t=activeTalents(actor).find(t=>t.id===ability.id);
        return ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`<section class="gwcs-chat"><h3>${esc(actor.name)} · ${esc(t?.name||ability.label)}</h3><p>${esc(t?.notes||'Результат определяет ведущий.')}</p><p>Вне начатого боя действие не списывает ЧД.</p></section>`});
      }
      if(ability.kind==='talent'){
        const t=activeTalents(actor).find(t=>t.id===ability.id);
        if(await foundry.applications.api.DialogV2.confirm({window:{title:t.name},content:`<p>${esc(t.notes||'Результат определяет ведущий.')}</p><p>Стоимость: ${esc({half:'1 ЧД',full:'2 ЧД',free:'свободное действие',reaction:'реакция'}[t.activation])}</p>`}))message=await sendCombatAction(actor,'talent',{id:t.id});
      }
      if(ability.kind==='formation')await requestFormation(actor);
  return message;
}
async function onClick(event){
  const b=event.target.closest('button');if(!b||b.disabled)return;
  const op=b.dataset.op;if(op==='collapse'){collapsed=!collapsed;save();renderCombatHUD();return;}
  if(busy)return;
  const actor=current()?.actor;if(!actor)return;
  const w=record(actor).weapons.find(w=>w.id===weapons[actor.uuid]);
  const ability=b.dataset.ability!=null?abilities(actor)[Number(b.dataset.ability)]:null;
  busy=true;renderCombatHUD();let message;
  try{
    if(ability){
      message=await runAbility(actor,ability,w);
    }else if(op==='initiative')await requestInitiative(actor);
    else if(op==='spendFate'||op==='burnFate')await useFate(actor,{burn:op==='burnFate'});
    else if(op==='suppress')message=await requestSuppression(actor,w);
    else if(op==='quickAttack'){
      const tokens=selectedAttackTokens(actor);
      // Без выбранной цели или в повествовательном режиме нужен полный диалог.
      if(!tokens||gameplayMode()==='narrative')message=await weaponAction(actor,w?.id,'attack',{ammoProfile:w?.ammoProfile});
      else if(w.kind==='ranged')message=await request(actor,w,'attack',{ammoProfile:w.ammoProfile||'',fireMode:b.dataset.mode,calledZone:'',modifier:0,...tokens});
      else message=await request(actor,w,'attack',{attackStyle:b.dataset.mode,calledZone:'',modifier:0,targetGroup:'',...tokens});
    }
    else if(op==='aim1'||op==='aim2')message=await sendCombatAction(actor,'aim',{weaponId:w?.id,units:op==='aim1'?1:2});
    else if(op==='moveHalf'||op==='moveFull'||op==='moveRun')message=await sendCombatAction(actor,'move',{mode:{moveHalf:'half',moveFull:'full',moveRun:'run'}[op],sprint:false});
    else if(['attack','damage','reload','clearJam'].includes(op))message=await weaponAction(actor,w?.id,op,{ammoProfile:ammoSelections[actor.uuid+':'+w?.id]||w?.nextAmmoProfile||w?.ammoProfile});
    else if(['spend','undo','disengage','finishFreeMove','cancelManeuver'].includes(op))message=await sendCombatAction(actor,op);
    else if(op==='aim'){
      const r=await dialog('Прицеливание',select('units','Время',[[1,'1 ЧД · +10'],[2,'2 ЧД · +20']]));
      if(r)message=await sendCombatAction(actor,op,{weaponId:w?.id,units:Number(val(r,'units'))});
    }else if(op==='move'){
      const speeds=movement(actor),r=await dialog('Движение',select('mode','Перемещение',[['half',`Частичное · 1 ЧД · ${speeds.half??'?'} м`],['full',`Полное · 2 ЧД · ${speeds.full??'?'} м`],...(speeds.run>0?[['run',`Бег · 2 ЧД · ${speeds.run} м`]]:[]),...(speeds.sprintAvailable?[['sprint',`Спринт · 2 ЧД · ${speeds.run*2} м`]]:[])])+'<p>Списание за объявленное перемещение. Токен передвигается вручную.</p>');
      if(r)message=await sendCombatAction(actor,op,{mode:val(r,'mode')==='sprint'?'run':val(r,'mode'),sprint:val(r,'mode')==='sprint'});
    }else if(op==='ready'){
      const all=record(actor).weapons.filter(w=>w.carried&&!w.destroyed);
      if(!all.length)throw Error('Нет оружия при персонаже.');
      const r=await dialog('Смена оружия',select('weaponId','Подготовить оружие',all.map(w=>[w.id,w.name]))+select('method','Способ',[['stowDraw','Убрать прежнее и достать новое'],['dropDraw','Бросить прежнее и достать новое'],['draw','Только достать'],['stow','Только убрать']])+'<p>Подготовка и убирание — по 1 ЧД. «Быстрое выхватывание» делает доставание пистолета, лёгкого или одноручного холодного оружия свободным. Экипировку измените вручную.</p>');
      if(r)message=await sendCombatAction(actor,op,{weaponId:val(r,'weaponId'),method:val(r,'method')});
    }else if(['dodge','parry'].includes(op)){
      const r=await dialog(op==='parry'?'Парирование':'Уклонение','<label>Модификатор ГМ<input name="modifier" type="number" placeholder="0"></label><p>Расходуется реакция. Результат относится к объявленной атаке.</p>');
      if(r)message=await sendCombatAction(actor,op,{weaponId:w?.id,modifier:Number(val(r,'modifier'))||0});
    }
  }catch(e){ui.notifications.warn(e.message);}
  finally{
    const state=message?.getFlag?.('koronus','weaponRequestState');
    pendingId=message?.getFlag?.('koronus','weaponRequest')&&!['done','error','awaitingContext'].includes(state)?message.id:null;
    busy=!!pendingId;clearTimeout(timer);
    if(busy)timer=setTimeout(()=>{busy=false;pendingId=null;renderCombatHUD();},20000);
    renderCombatHUD();
  }
}
function drag(event){
  if(!event.target.closest('.kor-hud-header')||event.target.closest('button')||event.button!==0)return;
  event.preventDefault();const rect=root.getBoundingClientRect(),dx=event.clientX-rect.left,dy=event.clientY-rect.top;
  const move=e=>{position={x:Math.max(0,Math.min(e.clientX-dx,innerWidth-root.offsetWidth)),y:Math.max(0,Math.min(e.clientY-dy,innerHeight-50))};root.style.left=position.x+'px';root.style.top=position.y+'px';root.style.bottom='auto';};
  const up=()=>{document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);save();};
  document.addEventListener('pointermove',move);document.addEventListener('pointerup',up);
}
Hooks.once('ready',()=>{
  try{const saved=JSON.parse(localStorage.getItem(storageKey())||'{}');position=saved.position;collapsed=!!saved.collapsed;weapons=saved.weapons||{};ammoSelections=saved.ammoSelections||{};}catch{}
  for(const name of ['createCombat','updateCombat','deleteCombat','createCombatant','updateCombatant','deleteCombatant','updateActor','createItem','updateItem','deleteItem','createActiveEffect','updateActiveEffect','deleteActiveEffect','renderCombatTracker','canvasReady','updateUser'])Hooks.on(name,renderCombatHUD);
  // Новый ход: панель переключается на того, кто ходит (если он в списке пользователя).
  Hooks.on('updateCombat',(combat,change)=>{if(!('turn' in change||'round' in change))return;const c=participants().find(c=>c.id===combat.combatant?.id);if(c)selected=c.id;renderCombatHUD();});
  Hooks.on('controlToken',(token,controlled)=>{if(controlled){const c=participants().find(c=>c.actor.uuid===token.actor?.uuid);if(c)selected=c.id;}renderCombatHUD();});
  Hooks.on('updateChatMessage',message=>{if(message.id===pendingId&&['done','error','awaitingContext'].includes(message.getFlag('koronus','weaponRequestState'))){busy=false;pendingId=null;clearTimeout(timer);}renderCombatHUD();});
  window.addEventListener('resize',renderCombatHUD);renderCombatHUD();
});
