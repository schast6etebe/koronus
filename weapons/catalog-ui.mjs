// Окно «Добавить оружие»: поиск, фильтры с числом позиций, предпросмотр характеристик и счётчик уже имеющегося.
import {BOOK_WEAPONS,weaponFromBook} from './catalog.mjs';
import {readCombat} from '../character/scripts/combat.mjs';
import {serial} from './runtime.mjs';
import {catalogEntries,catalogFacets,filterCatalog,ownedCounts,entryPreview,statLine,FAMILY_LABELS,KIND_LABELS} from './catalog-model.mjs';

const esc=s=>foundry.utils.escapeHTML(String(s??''));
const ENTRIES=catalogEntries(BOOK_WEAPONS);
/** Фильтры запоминаются до перезагрузки страницы: удобно добавлять несколько похожих единиц подряд. */
const remembered={query:'',weaponClass:'',book:'',family:'',kind:'',missing:false};
const FILTERS=[['weaponClass','Все классы',v=>v,'Класс оружия'],['book','Все источники',v=>v,'Источник'],['family','Все виды',v=>FAMILY_LABELS[v]||v||'Другое','Вид оружия']];

export async function openWeaponCatalog(actor,openCustom){
  if(!actor.isOwner)return ui.notifications.warn('Нет прав на создание оружия.');
  const state={...remembered};let selected=null,owned=ownedCounts(readCombat(actor.getFlag('koronus','combatData')).weapons);
  const content=`<div class="kor-wcat">
    <div class="kor-wcat-left">
      <input type="search" data-cat-search placeholder="Название, вид или источник" value="${esc(state.query)}">
      <div class="kor-wcat-filters">
        ${FILTERS.map(([key,,,title])=>`<select data-cat-filter="${key}" aria-label="${title}" title="${title}"></select>`).join('')}
        <select data-cat-filter="kind" aria-label="Стрелковое или холодное" title="Стрелковое или холодное"><option value="">Любое оружие</option>${Object.entries(KIND_LABELS).map(([v,n])=>`<option value="${v}">${n}</option>`).join('')}</select>
        <label class="checkbox"><input type="checkbox" data-cat-missing> только то, чего нет</label>
        <button type="button" data-cat-reset>Сбросить</button>
      </div>
      <p class="kor-wcat-count" data-cat-count></p>
      <div class="kor-wcat-list" role="listbox" aria-label="Оружие из книг"></div>
      <button type="button" class="kor-wcat-custom" data-cat-custom><b>Создать оружие вручную</b><small>Пустая карточка с настройками</small></button>
    </div>
    <aside class="kor-wcat-preview" data-cat-preview></aside>
  </div>`;
  await foundry.applications.api.DialogV2.wait({
    classes:['kor-wcat-dialog'],window:{title:'Добавить оружие · книги Rogue Trader',resizable:true},
    position:{width:Math.min(1040,(globalThis.innerWidth||1200)-40),height:Math.min(780,(globalThis.innerHeight||900)-60)},
    content,buttons:[{action:'close',label:'Закрыть',default:true}],
    render:(_event,dialog)=>{
      const root=dialog.element,list=root.querySelector('.kor-wcat-list'),preview=root.querySelector('[data-cat-preview]'),search=root.querySelector('[data-cat-search]'),count=root.querySelector('[data-cat-count]');
      const missing=root.querySelector('[data-cat-missing]');missing.checked=state.missing;
      const filters=()=>({...state,owned});
      const renderFilters=()=>{
        const facets=catalogFacets(ENTRIES,filters());
        for(const [key,all,label] of FILTERS){
          const select=root.querySelector(`[data-cat-filter="${key}"]`);
          const total=facets[key].reduce((n,f)=>n+f.n,0);
          select.innerHTML=`<option value="">${all} (${total})</option>`+facets[key].map(f=>`<option value="${esc(f.value)}">${esc(label(f.value))} (${f.n})</option>`).join('');
          select.value=facets[key].some(f=>f.value===state[key])?state[key]:'';state[key]=select.value;
        }
        root.querySelector('[data-cat-filter="kind"]').value=state.kind;
      };
      const renderList=()=>{
        const top=list.scrollTop,found=filterCatalog(ENTRIES,filters());
        count.textContent=found.length===ENTRIES.length?`Всего ${found.length} позиций`:`Найдено ${found.length} из ${ENTRIES.length}`;
        list.innerHTML=found.length?found.map(({index,entry})=>`<button type="button" role="option" data-cat-index="${index}" class="kor-wcat-row${index===selected?' selected':''}" aria-selected="${index===selected}"><b>${esc(entry.name)}</b>${owned[entry.name]?`<em title="Уже есть у персонажа">есть ×${owned[entry.name]}</em>`:''}<small>${esc(statLine(entry))}</small></button>`).join(''):'<p class="kor-wcat-empty">Ничего не найдено. Ослабьте фильтры или нажмите «Сбросить».</p>';
        list.scrollTop=top;
      };
      const renderPreview=()=>{
        if(selected===null){preview.innerHTML='<p class="kor-wcat-hint">Выберите оружие в списке: здесь появятся характеристики, свойства и источник. Двойной щелчок по строке добавляет оружие сразу.</p>';return;}
        const entry=BOOK_WEAPONS[selected],p=entryPreview(entry),have=owned[entry.name]||0;
        preview.innerHTML=`<h4>${esc(p.name)}</h4><p class="kor-wcat-meta">${esc(p.meta)}</p><p class="kor-wcat-source">${esc(p.source)}</p>
          <dl class="kor-wcat-stats">${p.rows.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
          ${p.traits.length?`<div class="kor-wcat-traits">${p.traits.map(t=>`<span title="${esc(t.detail)}">${esc(t.name)}</span>`).join('')}</div>`:'<p class="kor-wcat-meta">Особых свойств нет.</p>'}
          ${p.notes?`<p class="kor-wcat-notes">${esc(p.notes)}</p>`:''}
          ${p.needsAmmo?'<p class="kor-wcat-notes">Снаряд выбирается после добавления: вкладка «Боеприпасы» в окне оружия.</p>':''}
          <div class="kor-wcat-add"><button type="button" data-cat-add><i class="fa-solid fa-plus"></i> Добавить в имущество</button>${have?`<span>Уже есть: ×${have}</span>`:''}</div>`;
      };
      const addSelected=async()=>{
        const definition=BOOK_WEAPONS[selected];if(!definition)return;
        const button=preview.querySelector('[data-cat-add]');if(button)button.disabled=true;
        try{
          const weapon=weaponFromBook(definition,foundry.utils.randomID());
          await serial(async()=>{const data=readCombat(actor.getFlag('koronus','combatData'));data.weapons.push(weapon);await actor.update({'flags.koronus.combatData':data});});
          owned[definition.name]=(owned[definition.name]||0)+1;
          ui.notifications.info(`${definition.name}: добавлено в имущество. Возьмите оружие в руки перед атакой.`);
          renderList();
        }catch(error){ui.notifications.error(error.message||String(error));}
        finally{renderPreview();}
      };
      const refresh=()=>{renderFilters();renderList();};
      search.addEventListener('input',()=>{state.query=search.value;remembered.query=state.query;refresh();});
      for(const select of root.querySelectorAll('[data-cat-filter]'))select.addEventListener('change',()=>{state[select.dataset.catFilter]=select.value;Object.assign(remembered,state);refresh();});
      missing.addEventListener('change',()=>{state.missing=missing.checked;remembered.missing=state.missing;refresh();});
      root.querySelector('[data-cat-reset]').addEventListener('click',()=>{Object.assign(state,{query:'',weaponClass:'',book:'',family:'',kind:'',missing:false});Object.assign(remembered,state);search.value='';missing.checked=false;refresh();});
      root.querySelector('[data-cat-custom]').addEventListener('click',async()=>{await dialog.close();await openCustom();});
      list.addEventListener('click',event=>{const row=event.target.closest('[data-cat-index]');if(!row)return;selected=Number(row.dataset.catIndex);renderList();renderPreview();});
      list.addEventListener('dblclick',event=>{const row=event.target.closest('[data-cat-index]');if(!row)return;selected=Number(row.dataset.catIndex);addSelected();});
      preview.addEventListener('click',event=>{if(event.target.closest('[data-cat-add]'))addSelected();});
      // Страховка вёрстки: высота списка по высоте окна, чтобы поиск и фильтры всегда были на виду, а прокручивался только список.
      const fit=()=>{const room=root.getBoundingClientRect().bottom-list.getBoundingClientRect().top-120;list.style.maxHeight=`${Math.max(160,Math.floor(room))}px`;preview.style.maxHeight=`${Math.max(200,Math.floor(root.getBoundingClientRect().bottom-preview.getBoundingClientRect().top-70))}px`;};
      try{new ResizeObserver(fit).observe(root);}catch{}
      refresh();renderPreview();fit();search.focus();
    }
  });
}
