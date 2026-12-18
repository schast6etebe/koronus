// Общее окно оружия: особые свойства, улучшения и боеприпасы во вкладках. Поиск и фильтр «только выбранные» — для длинных списков.
import {record,saveWeapon,serial} from './runtime.mjs';
import {propertyMarkup,bindProperties,weaponAction} from './ui.mjs';
import {upgradeMarkup,bindUpgrades} from './upgrades-ui.mjs';
import {upgradeIds} from './upgrades.mjs';
import {quickReloadContext,weaponAmmoView,DEFAULT_PROFILE} from './card-model.mjs';
import {ammoPaneMarkup,tabLabels,matchesFilter} from './setup-markup.mjs';
import {featureDialog} from '../features/dialog.mjs';
const esc=s=>foundry.utils.escapeHTML(String(s??''));

const findWeapon=(actor,id)=>record(actor).weapons.find(w=>w.id===id);
const hasAmmoTab=(actor,w)=>Boolean(weaponAmmoView(w,record(actor))?.options.length);

export async function openWeaponSetup(actor,id,tab='traits'){
  const first=findWeapon(actor,id);if(!first)return;
  let active=tab;
  const content=()=>{
    const w=findWeapon(actor,id)||first,tabs=tabLabels(w,{upgrades:upgradeIds(w).size,hasAmmo:hasAmmoTab(actor,w)});
    return `<div class="kor-setup">
      <nav class="kor-setup-tabs" aria-label="Разделы окна оружия">${tabs.map(t=>`<button type="button" data-setup-tab="${t.id}"><i class="fa-solid ${t.icon}"></i> ${esc(t.label)}</button>`).join('')}</nav>
      <div class="kor-setup-filter"><input type="search" data-setup-search placeholder="Найти по названию"><label class="checkbox"><input type="checkbox" data-setup-selected> только выбранные</label></div>
      <section data-setup-pane="traits">${propertyMarkup(w)}</section>
      <section data-setup-pane="upgrades" hidden>${upgradeMarkup(w)}</section>
      <section data-setup-pane="ammo" hidden>${ammoPaneMarkup(w,record(actor))}</section>
    </div>`;
  };
  let hookId=null;
  const run=async dialog=>{
    // Окно может перерисоваться: обработчики вешаем один раз.
    if(dialog.element.dataset.setupBound)return;
    dialog.element.dataset.setupBound='1';
    const root=dialog.element,pane=name=>root.querySelector(`[data-setup-pane="${name}"]`);
    const search=root.querySelector('[data-setup-search]'),only=root.querySelector('[data-setup-selected]');
    const scroller=()=>root.querySelector('.dialog-content')||root;
    const applyFilter=()=>{
      const grid=pane(active)?.querySelector('.kor-property-grid');
      const filterable=active==='traits'||active==='upgrades';
      root.querySelector('.kor-setup-filter').hidden=!filterable;
      if(!grid)return;
      for(const item of grid.children){
        const button=item.matches('button')?item:item.querySelector('button[aria-pressed]');
        item.hidden=!matchesFilter({text:item.textContent||'',pressed:button?.getAttribute('aria-pressed')==='true'},search.value,only.checked);
      }
    };
    const show=name=>{
      const tabs=[...root.querySelectorAll('[data-setup-tab]')];
      if(!tabs.some(t=>t.dataset.setupTab===name))name='traits';
      active=name;
      for(const t of tabs)t.setAttribute('aria-pressed',String(t.dataset.setupTab===name));
      for(const p of root.querySelectorAll('[data-setup-pane]'))p.hidden=p.dataset.setupPane!==name;
      applyFilter();
    };
    // Три вкладки обновляются вместе: улучшение может выдать свойство, а перезарядка меняет запас.
    const refresh=()=>{
      const w=findWeapon(actor,id);
      if(!w){dialog.close();return;}
      const top=scroller().scrollTop;
      pane('traits').innerHTML=propertyMarkup(w);pane('upgrades').innerHTML=upgradeMarkup(w);pane('ammo').innerHTML=ammoPaneMarkup(w,record(actor));
      const hasAmmo=hasAmmoTab(actor,w),tabs=tabLabels(w,{upgrades:upgradeIds(w).size,hasAmmo});
      root.querySelector('.kor-setup-tabs').innerHTML=tabs.map(t=>`<button type="button" data-setup-tab="${t.id}"><i class="fa-solid ${t.icon}"></i> ${esc(t.label)}</button>`).join('');
      show(active);scroller().scrollTop=top;
    };
    bindProperties(actor,id,pane('traits'));
    bindUpgrades(actor,id,pane('upgrades'));
    root.addEventListener('click',async event=>{
      const tabButton=event.target.closest('[data-setup-tab]');
      if(tabButton){show(tabButton.dataset.setupTab);return;}
      const reload=event.target.closest('[data-setup-reload]'),choose=event.target.closest('[data-setup-pick]');
      if(reload&&!reload.disabled){
        const w=findWeapon(actor,id);if(!w)return;
        reload.disabled=true;
        try{await weaponAction(actor,id,'reload',{reload:quickReloadContext(w,reload.dataset.setupReload)});}
        finally{refresh();}
        return;
      }
      if(choose&&!choose.disabled&&actor.isOwner){
        choose.disabled=true;
        try{await serial(async()=>{
          const w=findWeapon(actor,id);if(!w)return;
          w.nextAmmoProfile=choose.dataset.setupPick===DEFAULT_PROFILE?'':choose.dataset.setupPick;
          await saveWeapon(actor,w);
        });}catch(error){ui.notifications.error(error.message||String(error));}
        finally{refresh();}
      }
    });
    search.addEventListener('input',applyFilter);only.addEventListener('change',applyFilter);
    hookId=Hooks.on('updateActor',doc=>{if(doc.id===actor.id)refresh();});
    show(active);
  };
  try{
    await foundry.applications.api.DialogV2.wait({
      ...featureDialog(`Оружие · ${first.name}`),content:content(),
      buttons:[{action:'close',label:'Готово',default:true}],render:(_event,dialog)=>run(dialog),
    });
  }finally{if(hookId!==null)Hooks.off('updateActor',hookId);}
}
