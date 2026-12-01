/** Player decisions during a GM-resolved token attack. No automatic timeout. */
const pending=new Map();
const esc=value=>foundry.utils.escapeHTML(String(value??''));
const mainGM=()=>game.users?.activeGM||Array.from(game.users||[]).find(u=>u.active&&u.isGM);
const recipients=actor=>[...new Set([...Array.from(game.users||[]).filter(u=>u.active&&!u.isGM&&actor.testUserPermission?.(u,'OWNER')).map(u=>u.id),mainGM()?.id].filter(Boolean))];

export async function requestTalentChoice(actor,title,description,choices){
  if(!choices.length)throw Error('Нет вариантов решения.');
  const users=recipients(actor);
  if(!users.length)throw Error('Для выбора таланта нужен активный ведущий.');
  const id=foundry.utils.randomID(),offer={id,actorUuid:actor.uuid,title,description,choices,closed:false};
  const answer=new Promise(resolve=>pending.set(id,{resolve,offer,document:null}));
  try{
    const document=await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),whisper:users,
      content:offerContent(offer),flags:{koronus:{talentChoiceOffer:offer}}});
    const state=pending.get(id);if(state)state.document=document;
    return await answer;
  }catch(error){pending.delete(id);throw error;}
}
function offerContent(offer){
  return `<section class="gwcs-chat kor-talent-choice"><h3>${esc(offer.title)}</h3><p>${esc(offer.description)}</p><p>Выберите результат. Ведущий может ответить за игрока.</p>${offer.choices.map(choice=>`<button type="button" data-talent-choice="${esc(choice.id)}">${esc(choice.label)}</button>`).join('')}</section>`;
}
export async function sendTalentChoice(offer,choiceId){
  if(offer.closed||!offer.choices.some(choice=>choice.id===choiceId))throw Error('Этот выбор уже закрыт или недоступен.');
  const gm=mainGM();if(!gm)throw Error('Нужен активный ведущий.');
  return ChatMessage.create({speaker:ChatMessage.getSpeaker(),whisper:[...new Set([gm.id,game.user.id])],
    content:`<p>${esc(offer.title)}: ${esc(offer.choices.find(choice=>choice.id===choiceId).label)}.</p>`,
    flags:{koronus:{talentChoiceReply:{id:offer.id,actorUuid:offer.actorUuid,choiceId}}}});
}
export async function handleTalentChoice(message){
  if(mainGM()?.id!==game.user.id)return false;
  const reply=message.getFlag?.('koronus','talentChoiceReply'),state=pending.get(reply?.id);
  if(!state||reply.actorUuid!==state.offer.actorUuid)return false;
  const actor=await fromUuid(reply.actorUuid);
  if(!actor||!(message.author?.isGM||actor.testUserPermission?.(message.author,'OWNER')))return false;
  const chosen=state.offer.choices.find(choice=>choice.id===reply.choiceId);if(!chosen)return false;
  pending.delete(reply.id);state.resolve(chosen.id);
  if(state.document?.update)try{await state.document.update({'flags.koronus.talentChoiceOffer.closed':true,
    content:`<section class="gwcs-chat"><p>${esc(state.offer.title)}: ${esc(chosen.label)} · ${esc(message.author?.name||'игрок')}.</p></section>`});}catch(error){console.error('koronus | Закрытие выбора таланта',error);}
  return true;
}
async function showPopup(message){
  const offer=message.getFlag?.('koronus','talentChoiceOffer');
  if(!offer||offer.closed||!message.whisper?.includes(game.user.id))return;
  const chosen=await foundry.applications.api.DialogV2.wait({window:{title:offer.title},
    content:`<p>${esc(offer.description)}</p><p>Ведущий тоже может ответить. Закрытие окна оставляет выбор в чате.</p>`,
    buttons:offer.choices.map(choice=>({action:choice.id,label:choice.label,callback:()=>choice.id}))});
  if(!chosen||message.getFlag?.('koronus','talentChoiceOffer')?.closed)return;
  try{await sendTalentChoice(offer,chosen);}catch(error){ui.notifications.warn(error.message);}
}
Hooks.once('ready',()=>{
  Hooks.on('createChatMessage',message=>{
    if(message.getFlag?.('koronus','talentChoiceOffer'))void showPopup(message).catch(console.error);
    if(message.getFlag?.('koronus','talentChoiceReply'))void handleTalentChoice(message).catch(console.error);
  });
  Hooks.on('renderChatMessageHTML',(message,html)=>{
    const offer=message.getFlag?.('koronus','talentChoiceOffer'),root=html?.[0]||html;
    if(!offer||offer.closed||!root?.querySelectorAll)return;
    for(const button of root.querySelectorAll('[data-talent-choice]'))button.addEventListener('click',async()=>{
      button.disabled=true;try{await sendTalentChoice(offer,button.dataset.talentChoice);}catch(error){ui.notifications.warn(error.message);button.disabled=false;}
    });
  });
});
