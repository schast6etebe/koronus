import {malignancies} from './effects.mjs';
import {corruptionState} from './runtime.mjs';
import {request} from '../weapons/runtime.mjs';
import {STAT_OPTIONS} from '../character/scripts/progression.mjs';
const esc=value=>foundry.utils.escapeHTML(String(value??''));
export function corruptionPanel(actor,editable){
 const state=corruptionState(actor),available=STAT_OPTIONS.filter(stat=>!state.usedStats.includes(stat.id));
 const options=available.map(stat=>`<option value="${stat.id}">${esc(stat.name)}</option>`).join('');
 const contextButtons=(actor.getFlag('koronus','aversionExposure')?.active?'<button type="button" data-corruption-context="endAversion">Раздражитель исчез</button>':'')+(malignancies(actor).includes('Кровожадность')?'<button type="button" data-corruption-context="mercy">Кровожадность · пощадить противника</button>':'');
 const unresolved=game.user.isGM?state.history.filter(row=>row.malignancy?.name==='Спорный диапазон').map(row=>`<fieldset><legend>ГМ · спорный результат ${row.malignancy.roll}</legend><select data-malignancy-choice="${row.threshold}"><option>Вкус пепла</option><option>Кровожадность</option></select><button type="button" data-resolve-malignancy="${row.threshold}">Применить решение ГМ</button></fieldset>`).join(''):'';
 return `${unresolved}${contextButtons}<p>Каждые 10 очков порчи: тест СВ на осквернение. На 30/60/90 дополнительно проверяются две характеристики против мутации. Результаты и выбранные характеристики сохраняются.</p>${state.pending.map(row=>`<fieldset data-corruption-check="${row.id}"><legend>${row.kind==='mutation'?'Мутация':'Осквернение'} · ${row.threshold} порчи</legend>${row.kind==='mutation'?`<label>Первая характеристика<select data-corruption-first>${options}</select></label><label>Вторая характеристика<select data-corruption-second><option value="">Выберите другую характеристику</option>${options}</select></label><small>Ранее использованные характеристики исключены.</small>`:''}<button type="button" data-corruption-roll ${editable?'':'disabled'}>Бросить ${row.kind==='mutation'?'два теста':'тест Силы воли'}</button></fieldset>`).join('')}${state.history.length?`<details><summary>История проверок · ${state.history.length}</summary>${state.history.map(row=>`<p><b>${row.kind==='mutation'?'Мутация':'Осквернение'} · ${row.threshold}</b>: ${(row.tests||[]).map(t=>`${esc(STAT_OPTIONS.find(s=>s.id===t.stat)?.name)} ${t.rolled}/${t.target} — ${t.success?'успех':'провал'}`).join('; ')}${row.malignancy?`<br>${esc(row.malignancy.name)}: ${esc(row.malignancy.description)}${row.malignancy.loss?` Потеря: ${row.malignancy.loss}.`:''}`:''}${row.mutation?`<br>Мутация: ${esc(row.mutation.name||'требуется решение ведущего')} (${row.mutation.roll}).`:''}</p>`).join('')}</details>`:''}`;
}
export function bindCorruptionPanel(actor,dialog){
 for(const button of dialog.element.querySelectorAll('[data-resolve-malignancy]'))button.addEventListener('click',async()=>{try{const threshold=Number(button.dataset.resolveMalignancy),name=dialog.element.querySelector(`[data-malignancy-choice="${threshold}"]`).value;await request(actor,null,'corruption:context',{operation:'resolveMalignancy',threshold,name});await dialog.close();}catch(error){ui.notifications.warn(error.message);}});
 for(const button of dialog.element.querySelectorAll('[data-corruption-context]'))button.addEventListener('click',async()=>{try{await request(actor,null,'corruption:context',{operation:button.dataset.corruptionContext});await dialog.close();}catch(error){ui.notifications.warn(error.message);}});
 for(const button of dialog.element.querySelectorAll('[data-corruption-roll]'))button.addEventListener('click',async()=>{
  const row=button.closest('[data-corruption-check]');button.disabled=true;
  try{
   const entry=corruptionState(actor).pending.find(p=>p.id===row.dataset.corruptionCheck);
   if(entry?.kind==='mutation'){
    const first=row.querySelector('[data-corruption-first]')?.value,second=row.querySelector('[data-corruption-second]')?.value;
    if(!first||!second||first===second)throw Error('Выберите две разные характеристики.');
   }
   await request(actor,null,'corruption:check',{id:row.dataset.corruptionCheck,first:row.querySelector('[data-corruption-first]')?.value,second:row.querySelector('[data-corruption-second]')?.value});
   await dialog.close();
  }catch(error){button.disabled=false;ui.notifications.warn(error.message);}
 });
}
