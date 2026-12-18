import {meleeModes,talentEntries,hasTalent} from '../talents/model.mjs';
import {OUTNUMBER_CHOICES} from '../combat/outnumber.mjs';
// Без токенов численность в ближнем бою задаёт игрок или ведущий; по токенам она считается сама.
const crowdFields=actor=>`<label>Численность в ближнем бою<select name="outnumber">${OUTNUMBER_CHOICES.map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label>`+
  (hasTalent(actor,'Плечом к плечу')?'<label class="checkbox"><input type="checkbox" name="allyDoubleTeam"> Союзник с «Плечом к плечу» атакует ту же цель</label>':'')+
  '<label class="checkbox"><input type="checkbox" name="targetCombatMaster"> У цели «Мастер рукопашной»</label>';
import {gameplayMode} from "../play/mode.mjs";
import { narrativeWeaponContext } from "../play/weapon-ui.mjs";
import { featureDialog } from "../features/dialog.mjs";
import {
  WEAPON_PROPERTIES,
  PROPERTY_BY_ID,
  compatible,
  conflicts,
  effectiveIds,
  toggleProperty,
  stacksOf,
  STACKABLE_PROPERTIES,
  MAX_PROPERTY_STACKS,
  setPropertyStacks,
  grantedBy,
} from "./registry.mjs";
import {WEAPON_UPGRADES} from './upgrades.mjs';
const upgradeName=id=>WEAPON_UPGRADES.find(u=>u.id===id)?.name||id;
import { record, saveWeapon, request, serial } from "./runtime.mjs";
import {fireModes} from "./quick-attack.mjs";
import {ammoChoices,specialRoundChoices} from './ammunition.mjs';
import {reserveCount,stockKey,profileKey,roundsKey} from './stock.mjs';
import {selectedAttackTokens} from "./scene-context.mjs";
import {distanceBand} from './rules.mjs';
/** Отмеченная цель (T), когда своего токена на сцене нет. */
const targetOnlyUuid=()=>{const t=[...(game.user?.targets||[])];return t.length===1&&t[0]?.document?.actor?t[0].document.uuid:'';};
import {effectiveWeapon} from './upgrades.mjs';
import {rollManualParry} from './manual-parry.mjs';
import { CONDITIONS, hasCondition } from "./states.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s));
const value = (r, k) => r?.get?.(k) ?? r?.object?.[k] ?? r?.[k];
const select = (name, title, options) =>
  `<label>${title}<select name="${name}">${options.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join("")}</select></label>`;
const targetZones=[['','Обычная атака'],['head','Голова'],['body','Корпус'],['leftArm','Левая рука'],['rightArm','Правая рука'],['leftLeg','Левая нога'],['rightLeg','Правая нога']];
export function propertyState(p, w) {
  let reason = compatible(p, w)
    ? ""
    : "Только " +
      (p.apply === "melee" ? "холодное" : "стрелковое") +
      " оружие.";
  if (
    w.quality === "best" &&
    ["reliable", "unreliable", "overheat"].includes(p.id)
  )
    reason = "Высшее качество исключает осечки и перегрев.";
  const granted=grantedBy(w,p.id);
  if(granted.length&&!w.traits.includes(p.id))return {disabled:true,pressed:true,granted,reason:`Даёт улучшение «${granted.map(upgradeName).join('», «')}». Выдавать вручную не нужно; снимите улучшение, чтобы убрать свойство.`};
  if(granted.length)reason='';
  if(p.id==='primitive'&&w.upgrades?.includes('mono'))reason='Монозаточка убирает «Примитивное». Снимите улучшение, чтобы вернуть свойство.';
  const inherited =
    (w.quality === "poor" && p.id === "unreliable") ||
    (w.quality === "good" &&
      p.id === "reliable" &&
      effectiveIds(w).has("reliable"));
  if (inherited && !w.traits.includes(p.id))
    reason =
      "Свойство обеспечено качеством оружия. Измените качество, чтобы убрать его эффект.";
  return {
    disabled: !!reason,
    pressed: inherited || (!reason && (w.traits.includes(p.id)||p.id==='gyroStabilized'&&w.gyroStabilized)),
    reason,
  };
}
export function propertyMarkup(w) {
  const ups=(w.upgrades||[]).map(id=>WEAPON_UPGRADES.find(u=>u.id===id)).filter(Boolean);
  const upBlock=ups.length?`<div class="kor-weapon-upgrades-note"><b>Улучшения на оружии</b>${ups.map(u=>`<p><b>${esc(u.name)}</b> — ${esc(u.description||'')}</p>`).join('')}<p>Свойства, которые даёт улучшение, отмечены «(улучшение)» и включены автоматически.</p></div>`:'';
  return `<div class="kor-weapon-properties">${upBlock}<p>Качество: ${esc({ poor: "низкое", common: "обычное", good: "хорошее", best: "высшее" }[w.quality])}. Надёжность от качества применяется автоматически и не складывается с такой же особенностью.</p><p>Нажатие сразу сохраняет свойство. Недоступные свойства сохраняются в данных, но не действуют для этого типа оружия.</p><p>Спаренное, Разрывающее, Точное, Взрыв и Шквальное можно взять до ×4 (своё правило): эффект и минусы складываются. Такое оружие помечается особой рамкой.</p>${effectiveIds(w).has("flame")&&effectiveIds(w).has("twinLinked")?"<p><b>Спаренный огнемёт:</b> каждый стак усиливает прежние эффекты. ×1: уклониться и не загореться −10. ×2: −20, +2 урона. ×3: −30, +4 урона, конус +25%. ×4: −40, +6 урона, конус +50%, шире на 15°.</p>":""}${effectiveIds(w).has("storm") && effectiveIds(w).has("twinLinked") ? "<p><b>Шквальное + Спаренное:</b> сначала обычные попадания ×2 с пределом очереди, затем ровно +1 попадание при 2+ степенях успеха. Это +1 повторно не удваивается.</p>" : ""}<div class="kor-property-grid">${WEAPON_PROPERTIES.map(
    (p) => {
      const state = propertyState(p, w);
      const n=stacksOf(w,p.id),stack=STACKABLE_PROPERTIES.has(p.id)&&w.traits.includes(p.id)
        ?`<span class="kor-property-stack" title="Своё правило: свойство можно взять до ×${MAX_PROPERTY_STACKS}, эффекты и минусы складываются."><button type="button" data-stack="${p.id}" data-delta="-1" ${n<=1?'disabled':''} aria-label="Меньше">−</button><b>×${n}</b><button type="button" data-stack="${p.id}" data-delta="1" ${n>=MAX_PROPERTY_STACKS?'disabled':''} aria-label="Больше">+</button></span>`:'';
      return `<span class="kor-property-item${stack?' kor-has-stack':''}" title="${esc(p.detail)} ${esc(state.reason)}"><button type="button" data-property="${p.id}" aria-pressed="${state.pressed}" ${state.disabled ? "disabled" : ""} title="${esc(p.detail)} ${esc(state.reason)}"><i class="fa-solid fa-${p.icon}"></i> ${esc(p.name)}${state.granted?' <small>(улучшение)</small>':''}</button>${stack}</span>`;
    },
  ).join(
    "",
  )}</div><label>Радиус взрыва, м<input name="radius" type="number" min="1" max="999" value="${w.propertyParameters.radius}"></label>${effectiveIds(w).has('proven')?`<label>Проверенное (X) · X<input name="proven" type="number" min="2" max="10" value="${Number(w.propertyParameters.proven)||2}"></label>`:''}${effectiveIds(w).has('overcharge')?`<label>Перегрузка (X) · X<input name="overcharge" type="number" min="1" max="99" value="${Number(w.propertyParameters.overcharge)||6}"></label>`:''}<p>Сбалансированное/Несбалансированное, Точное/Неточное и Надёжное/Ненадёжное исключают друг друга: выбор нового свойства снимает противоположное.</p>${effectiveIds(w).has("flame") && effectiveIds(w).has("blast") ? "<p>Огненное + Взрыв: стрелковая атака по точке, круг взрыва, энергетический урон и поджог. Конус не применяется.</p>" : ""}</div>`;
}
/** Подключает кнопки свойств к элементу root: окно целиком или его вкладка. */
export function bindProperties(actor, id, root) {
  root.addEventListener("click", async (event) => {
    const stackBtn = event.target.closest("[data-stack]");
    if (stackBtn && !stackBtn.disabled && actor.isOwner) {
      await serial(async () => {
        const current = record(actor).weapons.find((w) => w.id === id);
        if (!current) return;
        const id2 = stackBtn.dataset.stack, next = setPropertyStacks(current, id2, stacksOf(current, id2) + Number(stackBtn.dataset.delta));
        current.propertyStacks = next.propertyStacks;
        await saveWeapon(actor, current);
        const pane = root.closest(".dialog-content") || root.querySelector(".dialog-content"), scroll = pane?.scrollTop || 0;
        root.querySelector(".kor-weapon-properties").outerHTML = propertyMarkup(current);
        if (pane) pane.scrollTop = scroll;
      }).catch((e) => ui.notifications.error(e.message));
      return;
    }
    const button = event.target.closest("[data-property]");
    if (!button || button.disabled || !actor.isOwner) return;
    button.disabled = true;
    try {
      await serial(async () => {
        const current = record(actor).weapons.find((w) => w.id === id);
        if (!current) return;
        const changed=toggleProperty(
          current,
          button.dataset.property,
        );
        current.traits=changed.traits;
        current.gyroStabilized=changed.gyroStabilized;
        await saveWeapon(actor, current);
        const pane = root.closest(".dialog-content") || root.querySelector(".dialog-content"),
          scroll = pane?.scrollTop || 0;
        root.querySelector(".kor-weapon-properties").outerHTML =
          propertyMarkup(current);
        if (pane) pane.scrollTop = scroll;
      });
    } catch (e) {
      ui.notifications.error(e.message);
    } finally {
      button.disabled = false;
    }
  });
  root.addEventListener("change", (event) => {
    if (!['radius','proven','overcharge'].includes(event.target.name) || !actor.isOwner) return;
    const key=event.target.name,number=Number(event.target.value),limits={radius:[1,999],proven:[2,10],overcharge:[1,99]};
    serial(async () => {
      const current = record(actor).weapons.find((w) => w.id === id);
      current.propertyParameters[key]=Math.max(limits[key][0],Math.min(limits[key][1],Number.isFinite(number)?Math.trunc(number):limits[key][0]));
      await saveWeapon(actor, current);
    }).catch((error) => ui.notifications.error(error.message));
  });
}
export function openProperties(actor, id) {
  const w = record(actor).weapons.find((w) => w.id === id);
  if (!w) return;
  return foundry.applications.api.DialogV2.wait({
    ...featureDialog(`Особые свойства · ${w.name}`),
    content: propertyMarkup(w),
    buttons: [{ action: "close", label: "Готово", default: true }],
    render: (_event, dialog) => bindProperties(actor, id, dialog.element),
  });
}
export async function weaponAction(actor, id, action, options={}) {
  const w = record(actor).weapons.find((w) => w.id === id);
  if (!w) return;
  try {
    if(action==='parry')return await rollManualParry(actor,w);
    // Быстрая перезарядка с карточки: тип патронов или снаряд уже выбран, окно не нужно.
    if(action==='reload'&&options.reload)return await request(actor,w,'reload',options.reload);
    if(action==='dualAttack'){
      const {dualWeapons}=await import('./quick-attack.mjs');
      const choices=record(actor).weapons.filter(other=>{try{dualWeapons(actor,w,other);return true;}catch{return false;}});
      if(!choices.length)throw Error('Нет второго подходящего оружия в руках или нужных специализаций «Парного оружия».');
      const modeSelect=(name,gun)=>`<label>${esc(gun.name)} · режим<select name="${name}">${fireModes(gun).map(([mode,n])=>`<option value="${mode}">${mode==='single'?'Один удар / выстрел':mode==='semi'?'Короткая очередь':'Длинная очередь'} · ${n}</option>`).join('')}</select></label>`;
      const {twinStrikeTalent}=await import('./quick-attack.mjs');
      const twin=choices.map(g=>twinStrikeTalent(actor,w,g)).find(Boolean);
      const twinField=twin?`<label class="checkbox"><input type="checkbox" name="twinStrike" checked> ${twin}: один тест на оба оружия без −20 (подходящая пара, одиночный удар/выстрел)</label>`:'';
      const result=await foundry.applications.api.DialogV2.input({...featureDialog('Множественные атаки · два оружия',{compact:true}),
        content:`${twinField}<label>Второе оружие<select name="offhandId">${choices.map(gun=>`<option value="${esc(gun.id)}">${esc(gun.name)}</option>`).join('')}</select></label>${modeSelect('fireMode',w)}<div data-offhand-modes>${modeSelect('offhandMode',choices[0])}</div><label>Модификатор ГМ<input name="modifier" type="number" min="-100" max="100" placeholder="0"></label><p>Полное действие; два отдельных теста. Режим каждого пистолета выбирается независимо. С токенами урон применяется автоматически, без токенов — кнопкой «Урон».</p>`,
        render:(_event,dialog)=>dialog.element.querySelector('[name="offhandId"]').addEventListener('change',event=>{dialog.element.querySelector('[data-offhand-modes]').innerHTML=modeSelect('offhandMode',choices.find(g=>g.id===event.target.value));}),ok:{label:'Атаковать обоими'}});
      if(!result)return;
      return request(actor,w,'attack',{attackStyle:'dual',twinStrike:!!value(result,'twinStrike')&&!!twinStrikeTalent(actor,w,record(actor).weapons.find(g=>g.id===value(result,'offhandId'))),offhandId:value(result,'offhandId'),fireMode:value(result,'fireMode')||'single',offhandMode:value(result,'offhandMode')||'single',modifier:Number(value(result,'modifier'))||0,...((await import('./scene-context.mjs')).selectedDualTokens(actor)||{})});
    }
    if(action==='reload'&&w.kind==='ranged'&&w.bookFamily!=='launcher'&&!w.grenadeAmmoId){
      // 0.116.0: выбор типа патронов (штатные или особые из запаса).
      const data=record(actor),rounds=specialRoundChoices(w).filter(a=>reserveCount(data,profileKey(a.id))>0||a.id===w.specialRounds);
      if(rounds.length){
        const cur=w.nextSpecialRounds??w.specialRounds??'';
        const list=[['',`Штатные патроны · запас ${reserveCount(data,roundsKey(w))}`],...rounds.map(a=>[a.id,`${a.name} · запас ${reserveCount(data,profileKey(a.id))}`])];
        const result=await foundry.applications.api.DialogV2.input({window:{title:`Перезарядить · ${w.name}`},position:{width:520},
          content:`<p>Заряжено ${w.ammo}/${w.ammoMax}${w.specialRounds?` (особые: ${esc(rounds.find(a=>a.id===w.specialRounds)?.name||w.specialRounds)})`:''}. При смене типа остаток магазина вернётся в запас.</p><label>Патроны<select name="specialRounds">${list.map(([id,label])=>`<option value="${esc(id)}" ${id===cur?'selected':''}>${esc(label)}</option>`).join('')}</select></label><p class="hint">Эффект особых патронов показывается при атаке; применяет ведущий.</p>`,
          ok:{label:'Перезарядить'}});
        if(!result)return;
        return request(actor,w,'reload',{specialRounds:value(result,'specialRounds')||''});
      }
    }
    if(action==='reload'&&w.bookFamily==='launcher'){
      const choices=ammoChoices(w);
      const selected=options.ammoProfile||w.nextAmmoProfile||w.ammoProfile||(!w.needsAmmoProfile?'__default__':choices[0]?.id);
      const list=[...(!w.needsAmmoProfile&&!w.ammoProfile?[['__default__',`Штатный снаряд · запас ${reserveCount(record(actor),stockKey(w))}`]]:[]),...choices.map(a=>[a.id,`${a.name} · запас ${reserveCount(record(actor),stockKey(w,a.id))}`])];
      const result=await foundry.applications.api.DialogV2.input({window:{title:`Зарядить · ${w.name}`},position:{width:520},content:`<p>Заряжено ${w.ammo}/${w.ammoMax}. Запас списывается после завершения перезарядки. Сменить вид снаряда можно после опустошения магазина.</p><label>Снаряд<select name="ammoProfile">${list.map(([id,label])=>`<option value="${esc(id)}" ${id===selected?'selected':''}>${esc(label)}</option>`).join('')}</select></label>`,ok:{label:'Начать / продолжить перезарядку'}});
      if(!result)return;
      return request(actor,w,'reload',{ammoProfile:value(result,'ammoProfile')==='__default__'?'':value(result,'ammoProfile')||selected});
    }
    if(action==='attack'&&w.kind==='ranged'){
      const modes=fireModes(w),current=modes.some(([id])=>id===w.mode)?w.mode:modes[0]?.[0];
      const ammunition=w.bookFamily==='launcher'?ammoChoices(w):[];
      const loaded=w.ammoProfile||'';
      // Дистанция: по токенам (цель отмечена клавишей T) — считается сама; без токенов — выберите полосу.
      const pairTok=selectedAttackTokens(actor);let rangeInfo='';
      if(pairTok){try{const a=fromUuidSync(pairTok.source),b=fromUuidSync(pairTok.target),sc=b?.parent,px=(sc?.grid?.size||100)/(sc?.grid?.distance||1),gs=sc?.grid?.size||100;
        const cx=t=>t.x+(t.width||1)*gs/2,cy=t=>t.y+(t.height||1)*gs/2,d=Math.hypot(cx(a)-cx(b),cy(a)-cy(b))/px,band=distanceBand(effectiveWeapon(w),d);
        const lbl={point:'в упор +30',short:'близко +10',normal:'обычная 0',long:'далеко −10',extreme:'предельная −30'}[band];
        rangeInfo=`<p class="kor-range-info"><b>Цель: ${esc(b.name)}</b> · ${d.toFixed(1)} м — ${lbl}. Поправка за дистанцию и зоны попаданий посчитаются сами.</p>`;}catch{rangeInfo='';}}
      const {RANGE_BANDS}=await import('./quick-attack.mjs');
      const bandSelect=pairTok?rangeInfo:`<p class="kor-range-info">${targetOnlyUuid()?'Цель отмечена, но вашего токена на сцене нет — урон применится к цели, дистанцию укажите сами:':'Цель на сцене не отмечена (клавиша T) — укажите дистанцию сами; урон потом — кнопкой «Урон» на листе цели:'}</p><label>Дистанция<select name="rangeBand">${RANGE_BANDS.map(([id,n,m])=>`<option value="${id}" ${id==='normal'?'selected':''}>${esc(n)} · ${m>0?'+':''}${m}</option>`).join('')}</select></label>`;
      // Зоны стрельбы на сцене, пока открыто окно атаки.
      let ringsShown=false;try{const {showRangeRings}=await import('./range-rings.mjs');const own=pairTok?fromUuidSync(pairTok.source):(canvas?.tokens?.controlled||[]).find(t=>t.actor?.uuid===actor.uuid)||actor.getActiveTokens?.()[0];if(own)ringsShown=showRangeRings(own,w);}catch{}
      const result=await foundry.applications.api.DialogV2.input({
        ...featureDialog(`Атака · ${w.name}`,{compact:true}),
        content:`<div class="kor-weapon-attack">${bandSelect}${ammunition.length?`<label>Снаряд<select name="ammoProfile">${!w.needsAmmoProfile&&!loaded?`<option value="__default__">Штатный снаряд · заряжен</option>`:''}${ammunition.map(a=>`<option value="${esc(a.id)}" ${a.id===(options.ammoProfile||loaded)?'selected':''}>${esc(a.name)}${a.id===loaded?' · заряжен':''} · запас ${reserveCount(record(actor),stockKey(w,a.id))}</option>`).join('')}</select></label><p>Другой снаряд сначала зарядите кнопкой «Перезарядка». Выбор в атаке не заменяет перезарядку.</p>`:''}<label>Режим стрельбы<select name="fireMode">${modes.map(([id,n])=>`<option value="${esc(id)}" ${id===current?'selected':''}>${id==='single'?'Одиночный выстрел (1)':id==='semi'?`Короткая очередь (${n})`:`Длинная очередь (${n})`}</option>`).join('')}</select></label>${hasTalent(actor,'Снайпер')||hasTalent(actor,'Орлиный глаз')?select('calledZone','Точечная атака · полное действие',targetZones):''}<label>Модификатор ГМ<input name="modifier" type="number" step="1" min="-100" max="100" placeholder="0"></label><p>Если ГМ не назначил модификатор, оставьте поле пустым. Остальные ситуативные поправки равны 0.</p></div>`,
        ok:{label:'Бросить атаку'},
      }).finally(async()=>{if(ringsShown){const {clearRangeRings}=await import('./range-rings.mjs');clearRangeRings();}});
      if(!result)return;
      const chosen=value(result,'ammoProfile')==='__default__'?'':value(result,'ammoProfile')||'';
      if(ammunition.length&&chosen!==loaded)throw Error('Этот снаряд ещё не заряжен. Зарядите его кнопкой «Перезарядка» перед атакой.');
      return await request(actor,w,'attack',{ammoProfile:chosen,fireMode:value(result,'fireMode'),calledZone:value(result,'calledZone')||'',rangeBand:value(result,'rangeBand')||'',modifier:Number(value(result,'modifier'))||0,...(selectedAttackTokens(actor)||{targetOnly:targetOnlyUuid()})});
    }
    if(action==='damage')return await request(actor,w,'damage');
    if(action==='attack'&&w.kind!=='ranged'){
      const hated=talentEntries(actor).filter(t=>t.base==='ненависть');
      const hatred=hated.length?`<label>Ненависть: группа противника<select name="targetGroup"><option value="">Не применяется</option>${hated.map(t=>`<option value="${esc(t.spec)}">${esc(t.spec)}</option>`).join('')}</select></label>`:'';
      const form=await foundry.applications.api.DialogV2.input({
        ...featureDialog(`Атака · ${w.name}`,{compact:true}),
        content:`${hatred}<label>Приём<select name="attackStyle">${meleeModes(actor,{tokens:!!selectedAttackTokens(actor)}).map(([id,label])=>`<option value="${esc(id)}">${esc(label)}</option>`).join('')}</select></label>${hasTalent(actor,'Точный удар')?select('calledZone','Точечная атака · полное действие',targetZones):''}${selectedAttackTokens(actor)?'':crowdFields(actor)}<label>Модификатор ГМ<input name="modifier" type="number" min="-100" max="100" placeholder="0"></label>`,ok:{label:'Бросить атаку'}});
      if(!form)return;
      return await request(actor,w,'attack',{targetGroup:value(form,'targetGroup')||'',attackStyle:value(form,'attackStyle')||'single',calledZone:value(form,'calledZone')||'',modifier:Number(value(form,'modifier'))||0,outnumber:value(form,'outnumber')||'',allyDoubleTeam:!!value(form,'allyDoubleTeam'),targetCombatMaster:!!value(form,'targetCombatMaster'),...(selectedAttackTokens(actor)||{targetOnly:targetOnlyUuid()})});
    }
    if (["damage", "reload", "clearJam"].includes(action))
      return await request(actor, w, action);
    if (gameplayMode() === "narrative") {
      const c = await narrativeWeaponContext(actor, w, action);
      if (c) return await request(actor, w, action, c);
      return;
    }
    const targets = [...game.user.targets];
    const target = targets[0]?.document;
    if (targets.length !== 1 || !target?.actor)
      throw new Error(
        "Выберите ровно одну цель штатным инструментом Foundry (T). Для области это центр взрыва или направление конуса.",
      );
    if (action === "aim") {
      const form = await foundry.applications.api.DialogV2.input({
        window: { title: "Прицеливание" },
        content: select("aim", "Время", [
          ["10", "Частичное действие (+10)"],
          ["20", "Полное действие (+20)"],
        ]),
        ok: { label: "Прицелиться" },
      });
      if (form)
        return await request(actor, w, "aim", {
          target: target.uuid,
          aim: Number(value(form, "aim")),
        });
      return;
    }
    return;
  } catch (e) {
    ui.notifications.warn(e.message);
  }
}

/** HUD shortcut: the talent already defines the number of separate melee attacks. */
export async function meleeSeriesAction(actor,id,style){
  const weapon=record(actor).weapons.find(w=>w.id===id);
  if(!weapon||weapon.kind!=='melee')throw Error('Для серии атак выберите холодное оружие.');
  if(!meleeModes(actor).some(([key])=>key===style)||style==='single')throw Error('У персонажа нет этого таланта.');
  return request(actor,weapon,'attack',{attackStyle:style,modifier:0,...(selectedAttackTokens(actor)||{})});
}
export async function openConditions(actor) {
  const immunities = { ...CONDITIONS, toxic: { name: "Иммунитет к ядам" } };
  const current = Object.keys(CONDITIONS).filter((id) =>
    hasCondition(actor, id),
  );
  const actions = [
    ["escape", "Освободиться от пут"],
    ["extinguish", "Сбить пламя"],
    ...(game.user.isGM ? [["round", "Следующий раунд вне боя"]] : []),
  ];
  const res = await foundry.applications.api.DialogV2.input({
    window: { title: "Состояния оружия · " + actor.name },
    content: `<div class="kor-input"><p>${current.map((id) => CONDITIONS[id].name).join(", ") || "Нет состояний оружия"}</p>${select("action", "Действие", actions)}${select(
      "escape",
      "Освобождение",
      [
        ["agility", "Ловкость"],
        ["strength", "Сила"],
      ],
    )}${
      game.user.isGM
        ? `<fieldset><legend>Иммунитеты (решение ведущего по профилю цели)</legend>${Object.entries(
            immunities,
          )
            .map(
              ([id, c]) =>
                `<label><input type="checkbox" name="immune-${id}" ${actor.getFlag("koronus", "weaponImmunities")?.includes(id) ? "checked" : ""}>${c.name}</label>`,
            )
            .join(
              "",
            )}<button type="button" data-save-immunities>Сохранить иммунитеты</button></fieldset>`
        : ""
    }</div>`,
    render: (_event, dialog) => {
      dialog.element
        .querySelector("[data-save-immunities]")
        ?.addEventListener("click", async () => {
          if (!game.user.isGM) return;
          const ids = Object.keys(immunities).filter(
            (id) =>
              dialog.element.querySelector(`[name="immune-${id}"]`).checked,
          );
          await actor.setFlag("koronus", "weaponImmunities", ids);
          ui.notifications.info("Иммунитеты сохранены.");
        });
    },
    ok: { label: "Выполнить действие" },
  });
  if (!res) return;
  try {
    return await request(actor, null, value(res, "action"), {
      escape: value(res, "escape"),
    });
  } catch (e) {
    ui.notifications.warn(e.message);
  }
}
