// Ресурсы «раз за сцену / игровую встречу»: в кампании это одна игровая сессия.
// Ведущий начинает новую сессию кнопкой в режиме «Коронус» и может вручную вернуть потраченное.
import {hasTalent} from './model.mjs';

export const SESSION_RESOURCES={
  wholeGreater:'Целое больше суммы его частей',
  techTriumph:'Торжество технологий',
  unityRitual:'Ритуал единения',
};
export function currentSession(){
  try{return Number(globalThis.game?.settings?.get('koronus','session'))||1;}catch{return 1;}
}
export function sessionUsed(actor,key){const u=actor?.getFlag?.('koronus','sessionUses');return !!u&&typeof u==='object'&&Number(u[key])===currentSession();}
export async function markSessionUse(actor,key){
  const uses={...(actor.getFlag('koronus','sessionUses')||{}),[key]:currentSession()};
  await actor.setFlag('koronus','sessionUses',uses);
}
export async function restoreSessionUse(actor,key){
  const uses={...(actor.getFlag('koronus','sessionUses')||{})};delete uses[key];
  await actor.update({'flags.koronus.-=sessionUses':null});if(Object.keys(uses).length)await actor.setFlag('koronus','sessionUses',uses);
}

/** Временно полученные таланты («Целое больше суммы его частей») — до конца сессии. */
export function borrowedTalents(actor){
  const s=currentSession();
  const list=actor?.getFlag?.('koronus','borrowedTalents');
  return (Array.isArray(list)?list:[]).filter(t=>Number(t.session)===s).map(t=>({name:t.name,borrowed:true,from:t.from}));
}

/** «Пророческие сны»: после сна один переброс проваленного теста в течение суток. */
export function dreamReady(actor){
  const f=actor?.getFlag?.('koronus','propheticDream');if(!f||typeof f!=='object')return false;
  const _f=f,now=Number(globalThis.game?.time?.worldTime)||0;
  return !!(f&&!f.used&&now<=Number(f.until));
}
export function dreamArmed(actor){return dreamReady(actor)&&!!actor.getFlag('koronus','propheticDream')?.armed;}

export function registerSession(){
  globalThis.game?.settings?.register?.('koronus','session',{name:'Номер игровой сессии',scope:'world',config:false,type:Number,default:1});
}

export const SESSION_ACTIONS={
  'Пророческие сны':{id:'propheticDream',activation:'free',label:'Пророческие сны · после сна: один переброс проваленного теста в ближайшие 24 часа (взвести перед броском)'},
  'Целое больше суммы его частей':{id:'wholeGreater',activation:'free',label:'Целое больше суммы его частей · очко судьбы: взять талант союзника-цели или отдать ему свой до конца сессии'},
  'Торжество технологий':{id:'techTriumph',activation:'full',label:'Торжество технологий · тест Пользования техники −20: качество оружия +1 ступень (раз за сессию)'},
};

const QUALITY=['poor','common','good','best'],QUALITY_RU={poor:'низкое',common:'обычное',good:'хорошее',best:'лучшее'};
export async function runSessionAction(actor,id,log,c={},{featureCheck,spendAction}){
  if(id==='propheticDream'){
    const f=actor.getFlag('koronus','propheticDream'),now=Number(globalThis.game?.time?.worldTime)||0;
    if(dreamReady(actor)){
      await actor.setFlag('koronus','propheticDream',{...f,armed:!f.armed});
      log.lines.push(f.armed?'Пророческие сны: переброс снят со взвода.':'Пророческие сны: следующий проваленный тест будет переброшен.');
      return log;
    }
    await actor.setFlag('koronus','propheticDream',{until:now+86400,used:false,armed:false});
    log.lines.push('Пророческие сны: после сна — один переброс проваленного теста в ближайшие 24 часа. Нажмите кнопку ещё раз, чтобы взвести его перед броском. Ведущий может описать видение.');
    return log;
  }
  if(id==='wholeGreater'){
    if(sessionUsed(actor,'wholeGreater'))throw Error('Уже использовано в этой сессии.');
    const other=c.allyUuid?await globalThis.fromUuid(c.allyUuid):null,ally=other?.actor||other;
    if(!ally)throw Error('Отметьте союзника целью (T).');
    if(!c.talent)throw Error('Выберите талант.');
    const {payFate}=await import('../combat/fate.mjs');
    if(!(await payFate(actor,{log})))return log;
    const giver=c.direction==='give'?actor:ally,taker=c.direction==='give'?ally:actor;
    const list=[...(taker.getFlag('koronus','borrowedTalents')||[]).filter(t=>Number(t.session)===currentSession()),{name:c.talent,from:giver.name,session:currentSession()}];
    await taker.setFlag('koronus','borrowedTalents',list);
    await markSessionUse(actor,'wholeGreater');
    log.lines.push(`Целое больше суммы его частей: ${taker.name} получает талант «${c.talent}» от ${giver.name} до конца сессии (требования не проверяются).`);
    return log;
  }
  if(id==='techTriumph'){
    if(sessionUsed(actor,'techTriumph'))throw Error('Уже использовано в этой сессии.');
    const {record,saveWeapon}=await import('../weapons/runtime.mjs');
    const w=record(actor).weapons.find(x=>x.id===c.weaponId);if(!w)throw Error('Выберите оружие.');
    const q=QUALITY.indexOf(w.quality||'common');if(q>=QUALITY.length-1)throw Error('Качество уже лучшее.');
    if(globalThis.game?.combat?.started)await spendAction(actor,2,false,false,false,'Торжество технологий');
    await markSessionUse(actor,'techTriumph');
    const r=await featureCheck(actor,{skill:'techUse',purpose:'talent:techTriumph'},log,{modifier:-20,label:'Торжество технологий: Пользование техники −20'});
    if(!r.success){log.lines.push('Торжество технологий: не удалось.');return log;}
    const next=QUALITY[q+1];await saveWeapon(actor,{...w,quality:next});
    log.lines.push(`Торжество технологий: «${w.name}» — качество ${QUALITY_RU[w.quality||'common']} → ${QUALITY_RU[next]}. Сколько займёт работа — решает ведущий.`);
    return log;
  }
  return null;
}

/** Запросить параметры у игрока перед отправкой (вызывается из интерфейса талантов). */
export async function sessionActionContext(actor,id){
  const D=foundry.applications.api.DialogV2,esc=s=>String(s??'').replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
  if(id==='wholeGreater'){
    const ally=Array.from(globalThis.game.user.targets||[])[0]?.actor;if(!ally)throw Error('Отметьте союзника целью (T).');
    const {talentEntries}=await import('./model.mjs');
    const mine=talentEntries(actor).map(t=>t.name),theirs=talentEntries(ally).map(t=>t.name);
    const r=await D.prompt({window:{title:'Целое больше суммы его частей'},content:`<p>Союзник: <b>${esc(ally.name)}</b>. Стоит очко судьбы.</p>
      <label><input type="radio" name="dir" value="take" checked> Взять талант союзника: <select name="take">${theirs.map(n=>`<option>${esc(n)}</option>`).join('')}</select></label><br>
      <label><input type="radio" name="dir" value="give"> Отдать свой талант: <select name="give">${mine.map(n=>`<option>${esc(n)}</option>`).join('')}</select></label>`,ok:{label:'Применить',callback:(e,b)=>{const f=b.form.elements,dir=f.dir.value;return {direction:dir,talent:f[dir].value,allyUuid:ally.uuid};}}});
    return r;
  }
  if(id==='techTriumph'){
    const {record}=await import('../weapons/runtime.mjs');const list=record(actor).weapons.filter(w=>w.quality!=='best'&&!w.natural);
    if(!list.length)throw Error('Нет оружия, которое можно улучшить.');
    return D.prompt({window:{title:'Торжество технологий'},content:`<label>Оружие <select name="w">${list.map(w=>`<option value="${w.id}">${esc(w.name)} (${QUALITY_RU[w.quality||'common']})</option>`).join('')}</select></label>`,ok:{label:'Тест Пользования техники −20',callback:(e,b)=>({weaponId:b.form.elements.w.value})}});
  }
  return {};
}

/** «Ритуал единения»: первое за сессию критическое ранение без временных последствий при союзнике с талантом в 20 м. */
export async function unityRitualCritical(target,log){
  if(!hasTalent(target,'Ритуал единения')||sessionUsed(target,'unityRitual'))return false;
  const token=target.token||target.getActiveTokens?.()[0]?.document,scene=token?.parent;
  const near=scene?Array.from(scene.tokens||[]).some(t=>t.id!==token.id&&t.actor&&t.disposition===token.disposition&&hasTalent(t.actor,'Ритуал единения')&&Math.hypot(t.x-token.x,t.y-token.y)/(Number(scene.grid?.size)||100)*(Number(scene.grid?.distance)||1)<=20):false;
  if(!near)return false;
  await markSessionUse(target,'unityRitual');
  log.lines.push(`Ритуал единения: первое за сессию критическое ранение ${target.name} — временные последствия и связанные тесты не применяются; постоянные остаются.`);
  return true;
}

/** Окно ведущего «Сессия». */
export async function openSessionDialog(){
  const game=globalThis.game;if(!game.user.isGM)throw Error('Только ведущий.');
  const s=currentSession(),D=foundry.applications.api.DialogV2;
  const used=game.actors.contents.flatMap(a=>Object.entries(a.getFlag('koronus','sessionUses')||{}).filter(([,v])=>Number(v)===s).map(([k])=>({a,k})));
  const content=`<p>Текущая сессия: <b>№${s}</b>. Ресурсы «раз за сцену / игровую встречу» восстанавливаются с новой сессией.</p>
    ${used.length?`<p>Потрачено в этой сессии (отметьте, чтобы вернуть):</p>${used.map(({a,k},i)=>`<label style="display:block"><input type="checkbox" name="r${i}"> ${a.name}: ${SESSION_RESOURCES[k]||k}</label>`).join('')}`:'<p>В этой сессии ничего не потрачено.</p>'}`;
  const r=await D.wait({window:{title:'Игровая сессия'},content,buttons:[{action:'new',label:'Начать новую сессию',callback:()=>'new'},{action:'restore',label:'Вернуть отмеченное',callback:(e,b)=>used.filter((_,i)=>b.form.elements['r'+i]?.checked)},{action:'close',label:'Закрыть'}]});
  if(r==='new'){await game.settings.set('koronus','session',s+1);await ChatMessage.create({speaker:{alias:'Сессия'},content:`<p>Началась игровая сессия №${s+1}. Ресурсы «раз за сцену» восстановлены, временные таланты сняты.</p>`});}
  else if(Array.isArray(r))for(const {a,k} of r)await restoreSessionUse(a,k);
  return r;
}
