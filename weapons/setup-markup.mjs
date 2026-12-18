// Разметка общего окна «Свойства и улучшения»: вкладки и вкладка боеприпасов. Без обращения к Foundry, чтобы проверять тестами.
import {weaponAmmoView} from './card-model.mjs';
import {roundsSummary} from './round-effects.mjs';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const SETUP_TABS=[['traits','Особые свойства','fa-gears'],['upgrades','Улучшения','fa-screwdriver-wrench'],['ammo','Боеприпасы','fa-box']];

/** Почему кнопка «Зарядить» у варианта недоступна; пустая строка — доступна. */
export function reloadBlock(view,option){
  if(option.disabled)return 'Сменить вид снаряда можно после опустошения магазина.';
  if(option.loaded&&view.ammo>=view.max)return 'Эти боеприпасы уже заряжены, магазин полон.';
  if(option.reserve<1)return 'Нет такого запаса при себе. Добавьте его в «Снаряжение → Боеприпасы».';
  return '';
}
/** Вкладка боеприпасов: каждый вариант отдельной строкой с запасом, описанием и кнопкой «Зарядить». */
export function ammoPaneMarkup(w,data){
  const view=weaponAmmoView(w,data);
  if(!view||!view.options.length)return '<div class="kor-setup-ammo"><p class="kor-setup-hint">У этого оружия нет выбора боеприпасов. Запас патронов ведётся в «Снаряжение → Боеприпасы».</p></div>';
  const launcher=view.mode==='launcher';
  const rows=view.options.map(o=>{
    const block=reloadBlock(view,o),summary=o.id&&!launcher?roundsSummary(o.id,w.weaponClass):'';
    const info=[summary,o.notes].filter(Boolean).join(' ');
    return `<article class="kor-setup-ammo-row${o.loaded?' loaded':''}${o.selected&&!o.loaded?' selected':''}${o.reserve<1&&!o.loaded?' empty':''}">
      <div class="kor-setup-ammo-main"><b>${esc(o.label)}</b><span>${o.loaded?'<em>заряжено</em> · ':''}${o.selected&&!o.loaded?'<em>выбрано следующим</em> · ':''}запас ${o.reserve}</span></div>
      ${info?`<details class="kor-setup-ammo-info"><summary>Эффект</summary><p>${esc(info)}</p></details>`:''}
      <div class="kor-setup-ammo-actions"><button type="button" data-setup-reload="${esc(o.id)}" ${block?'disabled':''} title="${esc(block||'Перезарядка: 1 ЧД. Остаток магазина другого типа вернётся в запас.')}"><i class="fa-solid fa-rotate"></i> Зарядить</button>${launcher&&!o.loaded&&!o.selected&&!o.disabled?`<button type="button" data-setup-pick="${esc(o.id)}" title="Запомнить выбор: этот снаряд будет заряжен при следующей перезарядке (без траты действия)">Выбрать на потом</button>`:''}</div>
    </article>`;
  }).join('');
  return `<div class="kor-setup-ammo"><p class="kor-setup-hint">Заряжено <b>${view.ammo} / ${view.max}</b>: ${esc(view.loaded)}. Запас при себе: ${view.reserve}. Смена вида — это перезарядка (1 ЧД); остаток магазина возвращается в запас, а новый берётся из «Снаряжение → Боеприпасы». Эффект особых боеприпасов показывается при атаке; применяет ведущий.</p><div class="kor-setup-ammo-list">${rows}</div></div>`;
}
/** Названия вкладок со счётчиками. */
export function tabLabels(w,{upgrades=0,hasAmmo=false}={}){
  return SETUP_TABS.filter(([id])=>id!=='ammo'||hasAmmo).map(([id,label,icon])=>({id,icon,label:id==='upgrades'&&upgrades?`${label} · ${upgrades}`:label}));
}
/** Подходит ли кнопка свойства или улучшения под строку поиска и фильтр «только выбранные». */
export function matchesFilter({text='',pressed=false},query='',onlySelected=false){
  if(onlySelected&&!pressed)return false;
  const q=String(query||'').trim().toLocaleLowerCase('ru');
  return !q||String(text).toLocaleLowerCase('ru').includes(q);
}
