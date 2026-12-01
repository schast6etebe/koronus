import './faith-runtime.mjs';
import {refreshRiteFear} from '../combat/fear.mjs';
import { availableActions } from "./model.mjs";
import { hasCondition, removeCondition, canAct } from "../weapons/states.mjs";
import {
  record,
  saveWeapon,
  registerFeatureAction,
  createEventLog,
  spendAction,
} from "../weapons/runtime.mjs";
import { equipmentAction, featureCheck } from "../features/runtime.mjs";
import {center,scale} from '../play/geometry.mjs';
import {effectiveStat,protectionFor,modifiersFor,requireResolved} from '../features/model.mjs';
import {test} from '../weapons/rules.mjs';
import {commandWindow} from '../combat/outnumber.mjs';
export async function useTalent(actor, c, event, author) {
  const action = availableActions(actor).find((x) => x.id === c.id);
  if (!action) throw Error("У персонажа нет этой способности.");
  if (c.id === "frenzy")
    return equipmentAction(
      actor,
      { operation: "frenzy" },
      event,
      author || game.user,
    );
  const log = createEventLog();
  if (c.id !== "ironJaw") canAct(actor);
  const roll = (stat, modifier = 0) =>
    featureCheck(actor, { stat, modifier, purpose: "talent:" + c.id }, log, {
      label: action.name,
    });
  {const {runExpansionAction}=await import('./expansion.mjs');
   const done=await runExpansionAction(actor,c.id,log,{spendAction,featureCheck,effectiveStat});if(done)return done;
   const {runSessionAction}=await import('./session.mjs');const sdone=await runSessionAction(actor,c.id,log,c,{spendAction,featureCheck});if(sdone)return sdone;
   const {runGroupAction}=await import('./group.mjs');const gdone=await runGroupAction(actor,c.id,log,{spendAction,featureCheck,effectiveStat});if(gdone)return gdone;
   const {runCombatExtraAction}=await import('./expansion.mjs');const xdone=await runCombatExtraAction(actor,c.id,log,c,{spendAction,featureCheck,effectiveStat});if(xdone)return xdone;
   const {runMechAction}=await import('./mechanicus.mjs');const mdone=await runMechAction(actor,c.id,log,c,{spendAction,featureCheck,effectiveStat});if(mdone)return mdone;
   const {runAltRankAction}=await import('./alt-ranks.mjs');const adone=await runAltRankAction(actor,c.id,log,c,{spendAction,featureCheck,effectiveStat});if(adone)return adone;
   const {runTauAction}=await import('./tau.mjs');const tdone=await runTauAction(actor,c.id,log,c,{spendAction,featureCheck,effectiveStat});if(tdone)return tdone;}
  if(c.id==='glowSquigs'){
    const {eatSquigs}=await import('../psychic/ork-talents.mjs');
    await eatSquigs(actor,log,f=>log.roll(f));
    return log;
  }
  if(c.id==='masterCommander'){
    const combat=game.combat;
    if(!combat?.started)throw Error('Направлять союзников можно в начатом бою.');
    if(combat.combatant?.actor?.uuid!==actor.uuid)throw Error('Дождитесь своего хода.');
    await spendAction(actor,1,false,false,false,'Первый после Императора');
    await actor.setFlag('koronus','masterCommander',commandWindow(combat));
    log.lines.push('Первый после Императора: частичное действие. До начала следующего хода персонажа противники не получают бонуса численного превосходства против его союзников. При отражении абордажа оруженосцы получают +10 — учтите в бою кораблей.');
    return log;
  }
  if(c.id==='flagellant'){
    if(game.combat?.started)throw Error('Двадцать минут самоистязания нужно завершить вне боя.');
    const day=Math.floor((Number(game.time?.worldTime)||0)/86400);
    if(actor.getFlag('koronus','flagellantDay')===day)throw Error('Ритуал уже отмечен сегодня.');
    await actor.update({'system.wounds.value':Number(actor.system.wounds.value)-1,'flags.koronus.flagellantDay':day});
    log.lines.push('Двадцать минут самоистязания завершены: 1 рана без брони и БВ. По книге эту рану нельзя намеренно лечить; соблюдение контролируют игрок и ГМ. Сегодня +10 к СВ против контроля разума и осквернения, Неистовство доступно свободным действием.');return log;
  }
  if(c.id==='feedbackScreech'){
    const tokens=Array.from(game.scenes||[]).flatMap(scene=>Array.from(scene.tokens||[])).filter(token=>token.actor?.uuid===actor.uuid);
    const source=actor.token||(tokens.length===1?tokens[0]:null);
    if(!source){log.lines.push('Резонансный визг: токен источника не определён; в нарративе ГМ определяет слышащих в пределах 30 м.');return log;}
    const combat=game.combat;
    await spendAction(actor,0,false,false,false,'Резонансный визг');
    const radius=30,px=scale(source.parent),origin=center(source);
    log.lines.push(`Резонансный визг: радиус ${radius} м от ${actor.name}. Книга не указывает расход ЧД; действие не списывает ЧД.`);
    for(const token of Array.from(source.parent.tokens||[])){
      const target=token.actor;if(!target||token.uuid===source.uuid)continue;
      if(Math.hypot(center(token).x-origin.x,center(token).y-origin.y)>radius*px)continue;
      if(hasCondition(target,'deaf')||protectionFor(target,'sonic')){log.lines.push(`${target.name}: не слышит визг или защищён.`);continue;}
      const base=effectiveStat(target,'wp').value,mod=requireResolved(modifiersFor(target,{stat:'wp',purpose:'feedbackScreech'})).value;
      const die=await log.roll('1d100'),result=test(die.total,base+mod);
      log.lines.push(`${target.name}: Сила воли ${die.total}/${result.target} — ${result.success?'устоял':'провал; теряет 1 ЧД в следующем ходе'}.`);
      if(!result.success&&combat?.started){
        const members=Array.from(combat.turns||combat.combatants||[]),index=members.findIndex(member=>member.actor?.uuid===target.uuid);
        if(index>=0){const round=(Number(combat.round)||0)+(index<=(Number(combat.turn)||0)?1:0);
          await target.setFlag('koronus','screechDebtTurn',`${combat.id}:${round}:${members[index].id||target.uuid}`);}
      }
    }
    return log;
  }
  if(c.id==='riteFear'||c.id==='riteAwe'){
    const kind=c.id==='riteFear'?'Страх (1)':'−10 к следующему тесту умения; Сила воли снимает воздействие';
    const state=actor.getFlag('koronus',c.id)||{};
    if(state.active){
      const scene=Array.from(game.scenes||[]).find(s=>s.id===state.sceneId);
      if(scene&&state.templateId)await scene.deleteEmbeddedDocuments('MeasuredTemplate',[state.templateId]);
      await actor.setFlag('koronus',c.id,null);
      log.lines.push(`${action.name}: инфразвук прекращён; область снята.`);return log;
    }
    const now=Number(game.time?.worldTime)||0;
    if(state.startedAt==null){
      if(game.combat?.started)throw Error('Двухминутный ритуал начните вне боя; провести его мгновенно в бою нельзя.');
      await actor.setFlag('koronus',c.id,{startedAt:now});
      log.lines.push(`${action.name}: песнопение начато. Через 2 минуты игрового времени нажмите способность снова, чтобы включить инфразвук.`);return log;
    }
    if(now-state.startedAt<120)throw Error(`До завершения ритуала осталось ${Math.ceil(120-(now-state.startedAt))} секунд игрового времени.`);
    const tokens=Array.from(game.scenes||[]).flatMap(s=>Array.from(s.tokens||[])).filter(t=>t.actor?.uuid===actor.uuid);
    const source=actor.token||(tokens.length===1?tokens[0]:null),scene=source?.parent;
    if(!source||!scene)throw Error('Для отображения зоны поставьте ровно один токен персонажа на сцену.');
    const position=center(source),[template]=await scene.createEmbeddedDocuments('MeasuredTemplate',[{
      t:'circle',x:position.x,y:position.y,distance:50,fillColor:c.id==='riteFear'?'#7d1732':'#d7b04b',
      flags:{koronus:{talentRite:{actorUuid:actor.uuid,id:c.id,effect:kind}}}
    }]);
    await actor.setFlag('koronus',c.id,{active:true,sceneId:scene.id,templateId:template?.id,startedAt:state.startedAt});
    if(c.id==='riteFear')await refreshRiteFear(scene);
    log.lines.push(`${action.name}: зона 50 м от токена. Эффект: ${kind}. Персонаж не может говорить. Проверки и известные эффекты применяются к людям в зоне автоматически; область видна на сцене.`);
    return log;
  }
  if (c.id === "ironJaw" || c.id === "rapidReaction") {
    const status = c.id === "ironJaw" ? "stunned" : "surprised";
    if (!hasCondition(actor, status))
      throw Error("Соответствующее состояние отсутствует.");
    const ids = Array.from(actor.effects || [])
      .filter((e) => !e.disabled && e.statuses?.has(status))
      .map((e) => e.id)
      .sort()
      .join(":");
    const key = "talentAttempt" + c.id;
    if (ids && actor.getFlag("koronus", key) === ids)
      throw Error("Для этого состояния проверка уже выполнена.");
    if (ids) await actor.setFlag("koronus", key, ids);
    if ((await roll(c.id === "ironJaw" ? "t" : "ag")).success)
      await removeCondition(actor, status);
  } else if (c.id === "leap") {
    if (!hasCondition(actor, "prone")) throw Error("Персонаж уже стоит.");
    await spendAction(actor, 0);
    await removeCondition(actor, "prone");
    log.lines.push("Подскок: персонаж встал свободным действием.");
  } else if (c.id === "foresight") {
    await actor.setFlag("koronus", "foresightReady", true);
    log.lines.push(
      "Дальновидность: 10 минут анализа завершены. +10 к следующей проверке Интеллекта, включая умения на Интеллект.",
    );
  } else if (c.id === "meditation" || c.id === "electrical") {
    if (Number(actor.system.fatigue?.value) <= 0)
      throw Error("Усталость отсутствует.");
    if (
      game.combat?.started &&
      game.combat.combatants?.some((x) => x.actor?.uuid === actor.uuid)
    )
      throw Error("Завершите минуту / десять минут отдыха вне текущего боя.");
    const r = await roll(
      c.id === "meditation" ? "wp" : "t",
      c.id === "electrical" ? 10 : 0,
    );
    if (r.success) {
      const loss = c.id === "electrical" ? 1 + r.degrees : 1;
      await actor.update({
        "system.fatigue.value": Math.max(0, actor.system.fatigue.value - loss),
      });
      log.lines.push(`Снято до ${loss} уровней усталости.`);
    }
  } else if (c.id === "autosanguine") {
    if(game.combat?.started&&game.combat.combatants?.some(x=>x.actor?.uuid===actor.uuid))throw Error('День лечения нужно завершить вне боя.');
    const now=Number(game.time?.worldTime)||0;
    if((Number(actor.getFlag('koronus','prosanguineDisabledUntil'))||0)>now)throw Error('Автосангвинация перегружена до истечения недели игрового времени.');
    const day=Math.floor(now/86400);
    if(actor.getFlag('koronus','autosanguineLastDay')===day)throw Error('Лечение Автосангвинацией уже учтено за этот игровой день.');
    const old=Number(actor.system.wounds.value)||0,max=Number(actor.system.wounds.max)||0;
    const restored=Math.max(0,Math.min(2,max-old));
    if(!restored)throw Error('Раны уже полностью восстановлены.');
    await actor.update({'flags.koronus.autosanguineLastDay':day,'system.wounds.value':old+restored});
    log.lines.push(`Автосангвинация: за день лечения восстановлено ${restored} ран. При лечении персонаж считается легко раненым.`);
  } else if (c.id === "prosanguine") {
    if(game.combat?.started&&game.combat.combatants?.some(x=>x.actor?.uuid===actor.uuid))
      throw Error('Для медитации нужны 10 минут вне боя.');
    const now=Number(game.time?.worldTime)||0,lockedUntil=Number(actor.getFlag('koronus','prosanguineDisabledUntil'))||0;
    if(lockedUntil>now)throw Error('Просангвинация перегружена до истечения недели игрового времени.');
    const r=await featureCheck(actor,{skill:'techUse',purpose:'prosanguine'},log,{label:'Просангвинация'});
    if(r.rolled>=96){
      await actor.setFlag('koronus','prosanguineDisabledUntil',now+7*24*60*60);
      log.lines.push('Результат 96+: аугментации перегружены; Автосангвинация и Просангвинация недоступны одну игровую неделю.');
    }else if(r.success){
      const amount=(await log.roll('1d5')).total,old=Number(actor.system.wounds.value)||0,max=Number(actor.system.wounds.max)||0;
      const restored=Math.max(0,Math.min(amount,max-old));
      if(restored)await actor.update({'system.wounds.value':old+restored});
      log.lines.push(`Просангвинация: бросок 1к5 = ${amount}, восстановлено ${restored} ран.`);
    }
  } else if (c.id === "unjam") {
    const w = record(actor).weapons.find(
      (w) => w.id === c.weaponId && w.jammed && w.carried,
    );
    if (!w) throw Error("Выберите заклинившее оружие при себе.");
    const stamp = game.combat?.started
      ? `${game.combat.id}:${game.combat.round}`
      : null;
    if (stamp && actor.getFlag("koronus", "technicalKnockRound") === stamp)
      throw Error("Ритуал освобождения уже использован в этом раунде.");
    await spendAction(actor, 1);
    await saveWeapon(actor, { ...w, jammed: false });
    if (stamp) await actor.setFlag("koronus", "technicalKnockRound", stamp);
    log.lines.push(`${w.name}: осечка устранена за 1 ЧД.`);
  }
  return log;
}
registerFeatureAction("talent:use", useTalent, { preflight: () => {} });
Hooks.on('updateToken',(token,changes)=>{
  if(game.users.activeGM?.id!==game.user?.id)return;
  if(!('x' in changes||'y' in changes)||!token.actor)return;
  for(const id of ['riteFear','riteAwe']){
    const state=token.actor.getFlag('koronus',id);
    if(state?.startedAt!=null&&!state.active){void token.actor.setFlag('koronus',id,null);continue;}
    if(!state?.active||state.sceneId!==token.parent?.id||!state.templateId)continue;
    const template=token.parent.templates?.get?.(state.templateId)||Array.from(token.parent.templates||[]).find(t=>t.id===state.templateId);
    if(template){const pos=center(token);void template.update({x:pos.x,y:pos.y});}
  }
});
