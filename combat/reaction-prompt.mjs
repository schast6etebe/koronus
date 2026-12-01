/** A reaction belongs to the defender. The GM may answer when its owner is absent. */
const pending = new Map();
const esc = value => foundry.utils.escapeHTML(String(value ?? ''));
const mainGM = () => game.users?.activeGM || Array.from(game.users || []).find(u => u.active && u.isGM);

export function reactionRecipients(actor) {
  const owners = Array.from(game.users || []).filter(u => u.active && !u.isGM && actor.testUserPermission?.(u, 'OWNER'));
  return [...new Set([...owners.map(u => u.id), mainGM()?.id].filter(Boolean))];
}

const setting = (key, fallback) => { try { const v = game.settings.get('koronus', key); return v ?? fallback; } catch { return fallback; } };
/** Есть ли у персонажа активный владелец-игрок (не ведущий). */
export const playerOwned = actor => Array.from(game.users || []).some(u => u.active && !u.isGM && actor.testUserPermission?.(u, 'OWNER'));
/** Автоматическая реакция персонажа ведущего: «ask» — спросить, «none» — без реакции, «auto» — уклонение, иначе парирование. */
export function autoReaction(actor, choices, mode = setting('npcReactions', 'ask')) {
  if (playerOwned(actor) || !['none','auto'].includes(mode)) return null;
  if (mode === 'none') return {kind:'none'};
  const pick = choices.find(c => c.kind === 'dodge') || choices.find(c => c.kind === 'parry');
  return pick ? {kind:pick.kind, weaponId:pick.weaponId || ''} : {kind:'none'};
}
export async function requestReaction(actor, details, choices) {
  if (!choices.length) return {kind:'none'};
  const auto = autoReaction(actor, choices);
  if (auto) return auto;
  const recipients = reactionRecipients(actor);
  if (!recipients.length) return {kind:'none'};
  const id = foundry.utils.randomID();
  const rawSeconds = setting('reactionTimeout', 30), seconds = typeof rawSeconds === 'number' ? Math.max(0, rawSeconds) : 30;
  const offer = {id, actorUuid:actor.uuid, choices, ...details, closed:false, seconds};
  const result = new Promise(resolve => pending.set(id,{resolve,offer,document:null}));
  // Без ответа атака не должна висеть вечно: через N секунд — «без реакции».
  if (seconds) setTimeout(() => void expire(id).catch(() => {}), seconds * 1000)?.unref?.();
  try {
    const document = await ChatMessage.create({
      speaker:ChatMessage.getSpeaker({actor}),whisper:recipients,
      content:offerContent(offer),flags:{koronus:{reactionOffer:offer}},
    });
    const state = pending.get(id);
    if (state) state.document = document;
    return await result;
  } catch(error) {
    pending.delete(id);
    throw error;
  }
}

async function expire(id) {
  const state = pending.get(id);if (!state) return;
  pending.delete(id);state.resolve({kind:'none'});
  if (state.document?.update) await state.document.update({'flags.koronus.reactionOffer.closed':true,
    content:`<section class="gwcs-chat"><p>Реакция ${esc(state.offer.actorName)}: нет ответа ${esc(state.offer.seconds)} с — «без реакции».</p></section>`});
}
/** Ведущий: закрыть все ожидающие реакции «без реакции» (если окно потерялось). */
export async function expireAllReactions() { for (const id of [...pending.keys()]) await expire(id); return true; }
function offerContent(o) {
  return `<section class="gwcs-chat kor-reaction-offer"><h3>Реакция · ${esc(o.actorName)}</h3><p>${esc(o.attackerName)}: ${esc(o.weaponName)} · ${esc(o.hits)} попаданий${o.zones?.length ? ` · ${esc(o.zones.join(', '))}` : ''}.</p><p>Выберите защиту${o.seconds?` (через ${esc(o.seconds)} с — автоматически «без реакции»)`:''}. До ответа урон не применяется. Ведущий тоже может ответить.</p>${o.choices.map(c => `<button type="button" data-reaction-choice="${esc(c.kind)}" data-reaction-weapon="${esc(c.weaponId || '')}">${esc(c.label)}</button>`).join('')}<button type="button" data-reaction-choice="none">Без реакции</button></section>`;
}

export async function sendReactionReply(offer, kind, weaponId='') {
  if (offer.closed || !['none',...offer.choices.map(c => c.kind)].includes(kind)) throw Error('Предложение реакции уже закрыто или действие недоступно.');
  if (!game.user.isGM && !offer.actorUuid) throw Error('Неизвестен защищающийся персонаж.');
  const gm = mainGM();
  if (!gm) throw Error('Для обработки защиты нужен ведущий.');
  return ChatMessage.create({speaker:ChatMessage.getSpeaker(),whisper:[...new Set([gm.id,game.user.id])],
    content:`<p>Реакция: ${esc(kind==='dodge'?'Уклониться':kind==='parry'?'Парировать':'Без реакции')}.</p>`,
    flags:{koronus:{reactionReply:{id:offer.id,actorUuid:offer.actorUuid,kind,weaponId}}},
  });
}

export async function handleReactionReply(message) {
  if (mainGM()?.id !== game.user.id) return false;
  const reply = message.getFlag?.('koronus','reactionReply');
  const state = pending.get(reply?.id);
  if (!state || reply.actorUuid !== state.offer.actorUuid) return false;
  const actor = await fromUuid(reply.actorUuid);
  if (!actor || !(message.author?.isGM || actor.testUserPermission?.(message.author,'OWNER'))) return false;
  const permitted = reply.kind === 'none' || state.offer.choices.some(c => c.kind===reply.kind && (reply.kind!=='parry' || c.weaponId===reply.weaponId));
  if (!permitted) return false;
  pending.delete(reply.id);
  state.resolve({kind:reply.kind,weaponId:reply.weaponId || ''});
  if (state.document?.update) try { await state.document.update({'flags.koronus.reactionOffer.closed':true,
    content:`<section class="gwcs-chat"><p>Реакция ${esc(state.offer.actorName)}: ${esc(reply.kind==='dodge'?'уклонение':reply.kind==='parry'?'парирование':'не заявлена')} · ${esc(message.author.name || 'игрок')}.</p></section>`}); }
  catch(error) { console.error('koronus | Не удалось закрыть запрос реакции',error); }
  return true;
}

async function showReactionPopup(message) {
  const offer = message.getFlag?.('koronus','reactionOffer');
  if (!offer || offer.closed || !message.whisper?.includes(game.user.id)) return;
  const buttons = [...offer.choices.map(c => ({action:`${c.kind}:${c.weaponId||''}`,label:c.label,callback:()=>c})),
    {action:'none',label:'Без реакции',callback:()=>({kind:'none'})}];
  const chosen = await foundry.applications.api.DialogV2.wait({window:{title:`Реакция · ${offer.actorName}`},
    content:`<p>${esc(offer.attackerName)} попал из «${esc(offer.weaponName)}». Попаданий: ${esc(offer.hits)}${offer.zones?.length?`. Зоны: ${esc(offer.zones.join(', '))}`:''}.</p><p>Ведущий может ответить вместо игрока. Закрытие окна оставит запрос в чате.</p>`,buttons});
  if (message.getFlag?.('koronus','reactionOffer')?.closed) return;
  // Закрыл окно — значит «без реакции», если отвечать больше некому (нет игрока-владельца) или закрыл сам владелец.
  let pick = chosen;
  if (!pick) { const actor = await fromUuid(offer.actorUuid).catch(() => null); if (!game.user.isGM || !actor || !playerOwned(actor)) pick = {kind:'none'}; else return; }
  try { await sendReactionReply(offer,pick.kind,pick.weaponId); }
  catch(error) { ui.notifications.warn(error.message); }
}

Hooks.once('ready',() => {
  Hooks.on('createChatMessage',message => {
    if(message.getFlag?.('koronus','reactionOffer')) void showReactionPopup(message).catch(error=>console.error('koronus | Окно реакции',error));
    if(message.getFlag?.('koronus','reactionReply')) void handleReactionReply(message).catch(error=>console.error('koronus | Ответ на реакцию',error));
  });
  Hooks.on('renderChatMessageHTML',(message,html) => {
    const offer=message.getFlag?.('koronus','reactionOffer'),root=html?.[0]||html;
    if(!offer || offer.closed || !root?.querySelectorAll) return;
    for(const button of root.querySelectorAll('[data-reaction-choice]')) button.addEventListener('click',async() => {
      button.disabled=true;
      try { await sendReactionReply(offer,button.dataset.reactionChoice,button.dataset.reactionWeapon); }
      catch(error) {ui.notifications.warn(error.message);button.disabled=false;}
    });
  });
});
