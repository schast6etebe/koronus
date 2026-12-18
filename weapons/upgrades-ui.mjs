import {WEAPON_UPGRADES,upgradeIds,upgradeIssue,toggleUpgrade,effectiveWeapon} from './upgrades.mjs';
import {record,saveWeapon,serial} from './runtime.mjs';
import {featureDialog} from '../features/dialog.mjs';
const esc=s=>foundry.utils.escapeHTML(String(s??''));
export function upgradeMarkup(w){
  const ids=upgradeIds(w),effective=effectiveWeapon(w);
  return `<div class="kor-weapon-properties"><p class="kor-upgrade-limit"><b>Правило книг:</b> не больше 4 улучшений на оружии (5 — для героев династии с отношениями +2 с джокаэро). Сейчас: ${ids.length}.${ids.length>4?' <b>Больше лимита — согласуйте с ведущим.</b>':''}</p><p>Улучшения из базовой книги, «Сквозь шторм» и «Чёрных рынков» дополняют свойства оружия. Установку в мире подтверждает ведущий; описание каждого улучшения видно при наведении.</p><p>Итог: ${effective.weight??'—'} кг · ${effective.range} м · магазин ${effective.ammoMax} · ББ ${effective.penetration} · ${esc(effective.damage)}.</p><div class="kor-property-grid">${WEAPON_UPGRADES.map(u=>{const active=ids.has(u.id),issue=active?'':upgradeIssue(w,u.id);return `<button type="button" data-upgrade="${u.id}" aria-pressed="${active}" ${issue?'disabled':''} title="${esc(issue||u.description)}">${esc(u.name)}</button>`;}).join('')}</div><p>Часть особых действий требует решения ведущего. Числовые изменения, указанные в строке «Итог», применяются автоматически.</p></div>`;
}
/** Подключает кнопки улучшений к элементу root: окно целиком или его вкладка. */
export function bindUpgrades(actor,id,root){
  root.addEventListener('click',async event=>{
    const button=event.target.closest('[data-upgrade]');if(!button||button.disabled||!actor.isOwner)return;
    button.disabled=true;
    try{await serial(async()=>{
      const w=record(actor).weapons.find(row=>row.id===id);if(!w)throw Error('Оружие не найдено.');
      const next=toggleUpgrade(w,button.dataset.upgrade);
      if(upgradeIds(next).has('compact'))next.ammo=Math.min(next.ammo,effectiveWeapon(next).ammoMax);
      await saveWeapon(actor,next);
      root.querySelector('.kor-weapon-properties').outerHTML=upgradeMarkup(next);
    });}catch(error){button.disabled=false;ui.notifications.error(error.message||String(error));}
  });
}
export async function openUpgrades(actor,id){
  const weapon=record(actor).weapons.find(w=>w.id===id);if(!weapon)return;
  return foundry.applications.api.DialogV2.wait({
    ...featureDialog(`Улучшения · ${weapon.name}`),content:upgradeMarkup(weapon),
    buttons:[{action:'close',label:'Готово',default:true}],
    render:(_event,dialog)=>bindUpgrades(actor,id,dialog.element)
  });
}
