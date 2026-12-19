import {readCombat} from '../character/scripts/combat.mjs';
import {EQUIPMENT_CATEGORIES} from '../equipment/catalog.mjs';
import {addStock,cleanStock,stockChoices,stockLabel} from './stock.mjs';
import {serial} from './runtime.mjs';
const esc=s=>foundry.utils.escapeHTML(String(s??''));
const val=(r,k)=>r?.get?.(k)??r?.object?.[k]??r?.[k];
export function ammunitionPanel(actor,edit=true){
 const data=readCombat(actor.getFlag('koronus','combatData')),cat='ammunition';
 const tabs=EQUIPMENT_CATEGORIES.map(c=>`<button type="button" data-action="gwEquipmentCategory" data-category="${c.id}" aria-pressed="${c.id===cat}">${esc(c.name)}</button>`).join('');
 const choices=stockChoices(data);
 const rows=cleanStock(data.ammunition).map(row=>{const profile=choices.find(x=>x.key===row.key);return `<article class="kor-armor-item"><b>${esc(stockLabel(row.key,data))}</b><span> · ${row.quantity} шт. · ${row.carried?'При себе':'Оставлены'} · ${row.unitWeight==null?'вес не указан':`${Math.round(row.unitWeight*row.quantity*100)/100} кг`}</span>${profile?.notes?`<details><summary>Правило боеприпаса</summary><p>${esc(profile.notes)}</p>${profile.applies?`<p>Подходит: ${esc(profile.applies)}</p>`:''}</details>`:''}${edit?`<button type="button" data-action="gwAmmunitionManage" data-operation="adjust" data-key="${esc(row.key)}">Изменить количество</button><button type="button" data-action="gwAmmunitionManage" data-operation="remove" data-key="${esc(row.key)}" title="Удалить запас"><i class="fa-solid fa-trash"></i> Удалить</button><button type="button" data-action="gwAmmunitionManage" data-operation="carry" data-key="${esc(row.key)}">${row.carried?'Оставить':'Взять с собой'}</button><button type="button" data-action="gwAmmunitionManage" data-operation="weight" data-key="${esc(row.key)}">Вес за штуку</button><button type="button" data-action="gwAmmunitionManage" data-operation="transfer" data-key="${esc(row.key)}">Передать</button>`:''}</article>`;}).join('');
 return `<nav class="kor-category-tabs">${tabs}</nav><p>Запас списывается только при завершении перезарядки. Заряженные патроны видны на карточке оружия. Оставленные боеприпасы нельзя использовать, пока не взяли их с собой.</p><div class="gwcs-combat-toolbar">${edit?'<button type="button" data-action="gwAmmunitionManage" data-operation="add">Добавить боеприпасы</button>':''}</div>${cleanStock(data.ammunition).length>1?'<input type="search" class="kor-card-filter" data-card-filter placeholder="Поиск по имуществу" aria-label="Поиск по имуществу">':''}<div data-card-list class="kor-category-panel kor-category-ammunition">${rows||'<p>Запасов пока нет. Добавьте боеприпасы из списка.</p>'}</div>`;
}
export async function manageAmmunition(actor,operation,key){
 if(!actor.isOwner)return;
 const data=readCombat(actor.getFlag('koronus','combatData'));
 let apply;
 if(operation==='add'){
  const choices=stockChoices(data);if(!choices.length)return ui.notifications.warn('Сначала добавьте оружие или выберите гранату/ракету.');
  const result=await foundry.applications.api.DialogV2.input({window:{title:'Добавить боеприпасы',resizable:true},position:{width:520},content:`<label>Поиск<input type="search" data-stock-search placeholder="Название оружия, гранаты или ракеты"></label><label>Вид боеприпаса<select name="key">${choices.map(c=>`<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('')}</select></label><label>Количество, шт.<input name="quantity" type="number" min="1" step="1" value="1"></label><p>Вес снаряда из книги подставляется автоматически, если известен. Для обычных патронов укажите массу вручную через «Вес за штуку».</p>`,ok:{label:'Добавить'},render:(_event,dialog)=>{
    const input=dialog.element.querySelector('[data-stock-search]'),select=dialog.element.querySelector('[name="key"]');
    input?.addEventListener('input',()=>{const query=input.value.trim().toLocaleLowerCase('ru'),previous=select.value;select.innerHTML=choices.filter(c=>c.name.toLocaleLowerCase('ru').includes(query)).map(c=>`<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('');if([...select.options].some(o=>o.value===previous))select.value=previous;});
  }});
  if(!result)return;apply=fresh=>addStock(fresh,val(result,'key'),val(result,'quantity'));
 }else{
  const row=data.ammunition.find(x=>x.key===key);if(!row)return;
  if(operation==='remove'){
   if(!(await foundry.applications.api.DialogV2.confirm({window:{title:'Удалить боеприпасы?'},content:`<p>Удалить запас «${esc(stockLabel(key,data))}» (${row.quantity} шт.)?</p>`})))return;
   apply=fresh=>{fresh.ammunition=fresh.ammunition.filter(x=>x.key!==key);};
  }
  else if(operation==='carry')apply=fresh=>{const current=fresh.ammunition.find(x=>x.key===key);if(current)current.carried=!current.carried;};
  else if(operation==='transfer'){
   if(row.quantity<1)return ui.notifications.warn('Нет боеприпасов для передачи.');
   const targets=Array.from(game.actors||[]).filter(a=>a.id!==actor.id&&a.system?.characteristics);
   if(!targets.length)return ui.notifications.warn('Нет другого персонажа для передачи.');
   const result=await foundry.applications.api.DialogV2.input({window:{title:`Передать · ${stockLabel(key,data)}`},position:{width:440},content:`<label>Получатель<select name="recipient">${targets.map(a=>`<option value="${esc(a.uuid)}">${esc(a.name)}</option>`).join('')}</select></label><label>Количество<input name="quantity" type="number" min="1" max="${row.quantity}" step="1" value="1"></label>`,ok:{label:'Передать'}});
   if(!result)return;const target=targets.find(a=>a.uuid===val(result,'recipient')),n=Number(val(result,'quantity'));
   if(!target||!Number.isInteger(n)||n<1||n>row.quantity)return ui.notifications.warn('Укажите получателя и допустимое количество.');
   return serial(async()=>{
    const source=readCombat(actor.getFlag('koronus','combatData')),current=source.ammunition.find(x=>x.key===key);
    if(!current||current.quantity<n)throw Error('Запас изменился; проверьте количество и повторите передачу.');
    const received=readCombat(target.getFlag('koronus','combatData'));
    let destination=received.ammunition.find(x=>x.key===key);
    if(!destination){destination={key,quantity:0,carried:true,unitWeight:current.unitWeight};received.ammunition.push(destination);}destination.quantity+=n;
    destination.carried=true;
    await target.update({'flags.koronus.combatData':received});
    try{current.quantity-=n;await actor.update({'flags.koronus.combatData':source});}
    catch(error){destination.quantity-=n;await target.update({'flags.koronus.combatData':received});throw error;}
   });
  }
  else if(operation==='adjust'||operation==='weight'){
   const field=operation==='adjust'?'quantity':'unitWeight',label=operation==='adjust'?'Количество, шт.':'Вес одной штуки, кг';
   const result=await foundry.applications.api.DialogV2.input({window:{title:stockLabel(key,data)},position:{width:400},content:`<label>${label}<input name="value" type="number" min="0" step="${field==='quantity'?'1':'0.001'}" value="${row[field]??''}"></label><p>Ноль в количестве означает, что запас исчерпан.</p>`,ok:{label:'Сохранить'}});
   if(!result)return;const n=Number(val(result,'value'));if(!Number.isFinite(n)||n<0||field==='quantity'&&!Number.isInteger(n))return ui.notifications.warn('Укажите неотрицательное число.');apply=fresh=>{const current=fresh.ammunition.find(x=>x.key===key);if(current)current[field]=n;};
  }
 }
 try{await serial(async()=>{const fresh=readCombat(actor.getFlag('koronus','combatData'));apply?.(fresh);await actor.update({'flags.koronus.combatData':fresh});});}
 catch(error){ui.notifications.warn(error.message||String(error));}
}
