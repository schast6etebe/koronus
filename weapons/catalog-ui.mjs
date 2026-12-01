import {BOOK_WEAPONS,weaponFromBook} from './catalog.mjs';
import {readCombat} from '../character/scripts/combat.mjs';

const esc=s=>foundry.utils.escapeHTML(String(s??''));
export async function openWeaponCatalog(actor,openCustom){
  if(!actor.isOwner)return ui.notifications.warn('Нет прав на создание оружия.');
  const rows=BOOK_WEAPONS.map((w,index)=>`<button type="button" data-book-weapon="${index}" data-search="${esc(`${w.name} ${w.family} ${w.weaponClass} ${w.book||'Базовая книга'}`.toLocaleLowerCase('ru'))}"><b>${esc(w.name)}</b><small>${esc(w.book||'Базовая книга')} · ${w.kind==='melee'?'Холодное':'Стрелковое'} · ${esc(w.damage)} · ББ ${w.penetration}${w.kind==='ranged'?` · ${w.rangeMultiplier?'БС×'+w.rangeMultiplier:w.range+' м'} · ${w.rate}`:''}</small></button>`).join('');
  await foundry.applications.api.DialogV2.wait({
    window:{title:'Добавить оружие · книги Rogue Trader',resizable:true},position:{width:670,height:720},
    content:`<div class="kor-weapon-catalog"><label>Поиск оружия<input type="search" data-book-search placeholder="Название или тип"></label><div class="kor-weapon-catalog-list"><button type="button" data-book-custom><b>Создать оружие вручную</b><small>Пустая карточка с настройками</small></button>${rows}</div></div>`,
    buttons:[{action:'close',label:'Закрыть',default:true}],
    render:(_event,dialog)=>{
      const root=dialog.element,input=root.querySelector('[data-book-search]');
      input.addEventListener('input',()=>{const query=input.value.trim().toLocaleLowerCase('ru');for(const button of root.querySelectorAll('[data-book-weapon]'))button.hidden=!button.dataset.search.includes(query);});
      root.querySelector('[data-book-custom]').addEventListener('click',async()=>{await dialog.close();await openCustom();});
      root.querySelector('.kor-weapon-catalog-list').addEventListener('click',async event=>{
        const button=event.target.closest('[data-book-weapon]');if(!button||button.disabled)return;
        button.disabled=true;
        try{
          const definition=BOOK_WEAPONS[Number(button.dataset.bookWeapon)];if(!definition)throw Error('Шаблон не найден.');
          const weapon=weaponFromBook(definition,foundry.utils.randomID());
          const data=readCombat(actor.getFlag('koronus','combatData'));data.weapons.push(weapon);
          await actor.update({'flags.koronus.combatData':data});dialog.close();
          ui.notifications.info(`${definition.name}: добавлено в имущество. Возьмите оружие в руки перед атакой.`);
        }catch(error){button.disabled=false;ui.notifications.error(error.message||String(error));}
      });
    }
  });
}
