import {STAT_KEYS,STAT_NAMES,editAdvance,statSources,editSkill} from '../character/scripts/progression.mjs';
import {CATALOG} from '../character/scripts/skills-catalog.mjs';
import {originEffects} from '../origins/catalog.mjs';
import {talents} from './talents.mjs';
import {canonical,repeatable,talentEntries,talentRank} from '../talents/model.mjs';

// The journal follows spent XP, as requested. The thresholds come from table 2-2.
export const RANK_THRESHOLDS=Object.freeze([0,7000,10000,13000,17000,21000,25000,30000]);
export function rankForXp(used){let rank=1;for(let i=1;i<RANK_THRESHOLDS.length;i++)if(Number(used)>=RANK_THRESHOLDS[i])rank=i+1;return rank;}
export function rankGroups(actor){
 const used=Number(actor.system.experience?.used)||0,history=actor.getFlag?.('koronus','xpHistory')||[];
 return Array.from({length:rankForXp(used)},(_,i)=>({rank:i+1,threshold:RANK_THRESHOLDS[i],entries:history.filter(row=>(Number(row.rank)||1)===i+1).slice().reverse()}));
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const value=(form,key)=>form?.get?.(key)??form?.object?.[key]??form?.[key];
const options=[...Object.keys(STAT_KEYS).map(k=>['stat.'+k,STAT_NAMES[k]]),...CATALOG.filter(s=>s.group!=='other').map(s=>['skill.'+s.key,s.name])];

export async function purchase(actor){
 const xp=actor.system.experience,rank=rankForXp(xp.used);
 const form=await foundry.applications.api.DialogV2.input({window:{title:'Трата опыта',resizable:true},position:{width:530},
  content:`<div class="gwcs-combat-form"><label>Тип записи<select name="type"><option value="manual">Запись без автоматического эффекта</option><option value="talent">Талант из книги</option><option value="stat">Характеристика +5</option><option value="skill">Следующая ступень умения</option></select></label><label>Название записи<input name="label" maxlength="140" placeholder="Например, особое обучение"></label><label>Талант<input name="talent" list="kor-xp-talents" placeholder="Точное название из книги"></label><datalist id="kor-xp-talents">${talents.map(t=>`<option value="${esc(t.name)}">${esc(t.name)}</option>`).join('')}</datalist><label>Специализация таланта (если требуется)<input name="specialization" maxlength="80"></label><label class="checkbox"><input type="checkbox" name="askGM"> Просить разрешение ГМ (если требования таланта не выполнены)</label><label>Характеристика<select name="stat">${Object.keys(STAT_KEYS).map(k=>`<option value="${k}">${esc(STAT_NAMES[k])}</option>`).join('')}</select></label><label>Умение<select name="skill">${CATALOG.filter(s=>s.group!=='other').map(s=>`<option value="${esc(s.key)}">${esc(s.name)}</option>`).join('')}</select></label><label>Цена, ОО<input name="cost" type="number" min="0" step="1" value="100" required></label><label>Записать в ранг<select name="rank">${Array.from({length:rank},(_,i)=>`<option value="${i+1}" ${i+1===rank?'selected':''}>${i+1} ранг</option>`).join('')}</select></label><p>Цена задаётся игроком. Новый ранг открывается после покупки. Покупки можно записывать и в прежние ранги.</p></div>`,ok:{label:'Потратить опыт'}});
 if(!form)return;
 return applyPurchase(actor,form);
}
/** Применить трату опыта (форма диалога или готовый объект {type,cost,rank,label,talent,specialization,skill,stat}). */
export async function applyPurchase(actor,form){
 const xp=actor.system.experience,rank=rankForXp(xp.used);
 const cost=Number(value(form,'cost')),available=Number(xp.total)-Number(xp.used);
 if(!Number.isSafeInteger(cost)||cost<0||cost>available)throw Error(`Проверьте цену и остаток опыта: доступно ${available} ОО.`);
 const chosenRank=Number(value(form,'rank')||1);
 if(!Number.isInteger(chosenRank)||chosenRank<1||chosenRank>rank)throw Error('Этот ранг ещё не открыт.');
 // Compatibility with earlier purchase callers using choice=stat.ag.
 const legacy=value(form,'choice'),type=legacy?String(legacy).split('.')[0]:value(form,'type')||'manual';
 const key=legacy?String(legacy).split('.').slice(1).join('.'):value(form,type);
 let delta={},label=String(value(form,'label')||'').trim(),source='Запись игрока',grantId=null;
 if(type==='stat'){
  if(!Object.hasOwn(STAT_KEYS,key))throw Error('Неизвестная характеристика.');
  const current=statSources(actor.system,{},key);
  if(current.steps===null||current.steps>=4)throw Error('Достигнут предел повышения характеристики.');
  delta=editAdvance(actor.system,{},key,current.steps+1);label=label||STAT_NAMES[key]+' +5';source='Характеристика';
 }else if(type==='skill'){
  const skill=actor.system.skills?.[key];if(!skill||!options.some(([id])=>id==='skill.'+key))throw Error('Неизвестное умение.');
  if(skill.advance>=3)throw Error('Навык уже на уровне +20.');
  const granted=originEffects(actor).skills.filter(s=>s===key).length;
  delta=editSkill(actor.system,key,{kind:'tier',level:skill.advance+1-granted});label=label||options.find(([id])=>id==='skill.'+key)[1];source='Умение';
 }else if(type==='talent'){
  const name=String(value(form,'talent')||'').trim(),definition=talents.find(t=>canonical(t.name)===canonical(name));
  if(!definition)throw Error('Выберите точное название таланта из справочника.');
  const specialization=String(value(form,'specialization')||'').trim();
  if(definition.specialized&&!specialization)throw Error('Для этого таланта укажите специализацию.');
  const fullName=definition.name+(specialization?` (${specialization})`:'');
  if(talentEntries(actor).some(t=>canonical(t.name)===canonical(fullName))&&!repeatable.has(canonical(definition.name)))throw Error('Этот талант уже есть у персонажа.');
  // Требования: игрок берёт талант, только если выполняет их; иначе — с разрешения ведущего (флажок в окне траты опыта).
  // 0.118.2: покупка из таблицы рода деятельности уже проверена по строке этой таблицы.
  if(!globalThis.game?.user?.isGM&&!value(form,'approvedByGM')&&!value(form,'tableChecked')){const R=await import('../origins/requirements.mjs'),req=await R.talentRequirement(definition.name),chk=R.checkRequirements(actor,req);
    if(req&&!chk.ok){if(value(form,'askGM')){const {requestTalentApproval}=await import('../origins/career-advances-ui.mjs');await requestTalentApproval(actor,{talent:definition.name,specialization,cost,rank:chosenRank,label:label||fullName,req,check:R.requirementLabel(chk)});throw Error('Запрос отправлен ведущему: талант появится после его одобрения.');}
      throw Error(`Требования «${definition.name}» не выполнены (${R.requirementLabel(chk)}). Отметьте «Просить разрешение ГМ», чтобы отправить запрос.`);}}
  grantId='xp-'+(globalThis.foundry?.utils?.randomID?.()||Date.now().toString(36));
  delta[`flags.koronus.talents.${grantId}`]={...definition,id:grantId,name:fullName,specialization,rank:repeatable.has(canonical(definition.name))?talentRank(actor,definition.name)+1:1,source:'Покупка за ОО'};
  label=label||fullName;source='Талант';
 }else if(type==='manual'){
  if(!label||label.length>140)throw Error('Введите название записи до 140 символов.');
 }else throw Error('Неизвестный вид траты опыта.');
 const history=actor.getFlag?.('koronus','xpHistory');
 await actor.update({...delta,'system.experience.used':Number(actor._source?.system?.experience?.used??xp.used)+cost,
  'flags.koronus.xpHistory':[...(Array.isArray(history)?history:[]),{id:globalThis.foundry?.utils?.randomID?.()||Date.now().toString(36),at:Date.now(),rank:chosenRank,label,cost,source,grantId,type,key:type==='stat'||type==='skill'?key:'',...(value(form,'via')?{via:String(value(form,'via'))}:{}),...(value(form,'altRank')?{altRank:String(value(form,'altRank'))}:{}),...(value(form,'elite')?{elite:String(value(form,'elite'))}:{})}]});
}

// ---------- правка и удаление записей траты опыта ----------
const historyOf=actor=>{const h=actor.getFlag?.('koronus','xpHistory');return Array.isArray(h)?h.map(r=>({...r})):[];};
/** Что повышала запись: новые записи хранят type/key, у старых — угадываем по названию и источнику. */
export function entryEffect(row){
 if(row.type==='talent'||row.grantId)return {type:'talent',key:row.grantId||''};
 if(row.type==='stat'||row.source==='Характеристика'){
  const key=row.key||Object.keys(STAT_KEYS).find(k=>row.label===STAT_NAMES[k]+' +5');return key?{type:'stat',key}:{type:'unknown'};}
 if(row.type==='skill'||row.source==='Умение'){
  const key=row.key||options.find(([id,name])=>id.startsWith('skill.')&&name===row.label)?.[0]?.slice(6);return key?{type:'skill',key}:{type:'unknown'};}
 return {type:'manual'};
}
/** Изменения актёра для отката эффекта записи. Возвращает {delta, note}. */
export function revertDelta(actor,row){
 const eff=entryEffect(row),delta={};
 if(eff.type==='talent'){if(eff.key&&actor.getFlag?.('koronus','talents')?.[eff.key])delta[`flags.koronus.talents.-=${eff.key}`]=null;
  return {delta,note:eff.key?'':'Талант этой старой записи не найден — уберите его вручную.'};}
 if(eff.type==='stat'){const cur=statSources(actor.system,{},eff.key);
  if(!cur||cur.steps===null||cur.steps<1)return {delta,note:`${STAT_NAMES[eff.key]}: повышений нет — откатите вручную, если нужно.`};
  return {delta:editAdvance(actor.system,{},eff.key,cur.steps-1),note:''};}
 if(eff.type==='skill'){const skill=actor.system.skills?.[eff.key],granted=originEffects(actor).skills.filter(s=>s===eff.key).length;
  const level=(Number(skill?.advance)||0)-1-granted;
  if(!skill||level<0)return {delta,note:'Ступень умения не снята: её даёт происхождение или умение уже на нуле.'};
  return {delta:editSkill(actor.system,eff.key,{kind:'tier',level}),note:''};}
 if(eff.type==='unknown')return {delta,note:'Неизвестно, что повышала эта старая запись — эффект откатите вручную.'};
 return {delta,note:''};
}
const usedOf=actor=>Number(actor._source?.system?.experience?.used??actor.system.experience?.used)||0;
export async function deleteXpEntry(actor,id){
 const history=historyOf(actor),row=history.find(r=>r.id===id);if(!row)throw Error('Запись не найдена.');
 const ok=await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить запись опыта?'},content:`<p>«${esc(row.label)}» — ${Number(row.cost)||0} ОО вернутся в остаток, эффект записи (талант, характеристика, ступень умения) будет снят.</p>`});
 if(!ok)return;
 const {delta,note}=revertDelta(actor,row);
 await actor.update({...delta,'system.experience.used':Math.max(0,usedOf(actor)-(Number(row.cost)||0)),'flags.koronus.xpHistory':history.filter(r=>r.id!==id)});
 if(note)ui.notifications.warn(note);
}
export async function editXpEntry(actor,id){
 const history=historyOf(actor),row=history.find(r=>r.id===id);if(!row)throw Error('Запись не найдена.');
 const xp=actor.system.experience,rank=Math.max(rankForXp(xp.used),Number(row.rank)||1);
 const form=await foundry.applications.api.DialogV2.input({window:{title:'Изменить запись опыта'},content:`<div class="gwcs-combat-form"><label>Название<input name="label" maxlength="140" value="${esc(row.label)}"></label><label>Цена, ОО<input name="cost" type="number" min="0" step="1" value="${Number(row.cost)||0}"></label><label>Ранг<select name="rank">${Array.from({length:rank},(_,i)=>`<option value="${i+1}" ${i+1===(Number(row.rank)||1)?'selected':''}>${i+1} ранг</option>`).join('')}</select></label><p>Изменение цены пересчитает потраченный опыт на разницу. Эффект записи не меняется — чтобы убрать его, удалите запись.</p></div>`,ok:{label:'Сохранить'}});
 if(!form)return;
 const label=String(value(form,'label')||'').trim(),cost=Number(value(form,'cost')),newRank=Number(value(form,'rank'))||1;
 if(!label)throw Error('Введите название.');
 if(!Number.isSafeInteger(cost)||cost<0)throw Error('Цена — целое число не меньше нуля.');
 const used=usedOf(actor)+cost-(Number(row.cost)||0);
 if(used>Number(xp.total))throw Error(`Не хватает опыта: всего ${xp.total} ОО.`);
 Object.assign(row,{label,cost,rank:newRank});
 await actor.update({'system.experience.used':Math.max(0,used),'flags.koronus.xpHistory':history});
}
