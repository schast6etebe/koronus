// Данные карточки оружия на листе: шкала патронов, выбор типа патронов и снаряда, список улучшений. Чистые функции.
import {AMMUNITION,ammoChoices,specialRoundChoices} from './ammunition.mjs';
import {reserveCount,stockKey,profileKey,roundsKey} from './stock.mjs';
import {WEAPON_UPGRADES,upgradeIds} from './upgrades.mjs';

export const DEFAULT_PROFILE='__default__';
const ammoName=id=>AMMUNITION.find(a=>a.id===id)?.name||'';

/**
 * Боезапас и выбор типа патронов для карточки. Для оружия без выбора (options пуст) показывается только шкала.
 * mode: 'rounds' — штатные или особые патроны обычного оружия; 'launcher' — снаряд пусковой установки.
 */
export function weaponAmmoView(w,data){
  if(!w||w.kind!=='ranged')return null;
  const max=Math.max(0,Number(w.ammoMax)||0),ammo=Math.max(0,Number(w.ammo)||0);
  const view={id:w.id,ammo,max,pct:max>0?Math.max(0,Math.min(100,Math.round(ammo*100/max))):0,low:max>0&&ammo>0&&ammo<=Math.ceil(max*.25),empty:ammo<=0,
    reserve:reserveCount(data,stockKey(w)),mode:'plain',options:[],hasChoice:false,loaded:'',selectedLabel:''};
  if(w.bookFamily==='launcher'){
    const choices=ammoChoices(w),plain=!w.needsAmmoProfile&&!w.ammoProfile;
    const selected=w.nextAmmoProfile||w.ammoProfile||(plain?DEFAULT_PROFILE:choices[0]?.id||'');
    const loadedId=w.ammoProfile||(plain?DEFAULT_PROFILE:'');
    view.mode='launcher';view.loaded=w.ammoProfile?ammoName(w.ammoProfile):plain?'Штатный снаряд':'не заряжено';
    view.options=[...(plain?[{id:DEFAULT_PROFILE,label:'Штатный снаряд',reserve:reserveCount(data,stockKey(w))}]:[]),
      ...choices.map(a=>({id:a.id,label:a.name,reserve:reserveCount(data,stockKey(w,a.id)),notes:a.notes||''}))]
      .map(o=>({...o,selected:o.id===selected,loaded:o.id===loadedId&&ammo>0,
        // Сменить вид снаряда можно только на пустом магазине.
        disabled:ammo>0&&Boolean(w.ammoProfile)&&o.id!==w.ammoProfile,
      }));
  }else if(!w.grenadeAmmoId&&!w.natural){
    const rounds=specialRoundChoices(w),cur=w.specialRounds||'',selected=w.nextSpecialRounds??cur;
    view.mode='rounds';view.loaded=cur?ammoName(cur):'Штатные патроны';
    view.options=[{id:'',label:'Штатные патроны',reserve:reserveCount(data,roundsKey(w)),notes:''},
      ...rounds.filter(a=>reserveCount(data,profileKey(a.id))>0||a.id===cur).map(a=>({id:a.id,label:a.name,reserve:reserveCount(data,profileKey(a.id)),notes:a.notes||''}))]
      .map(o=>({...o,selected:o.id===selected,loaded:o.id===cur,disabled:false}));
    // Особые патроны есть в справочнике, но запаса нет — выбирать нечего.
    if(view.options.length<2&&!cur)view.options=[];
  }
  view.hasChoice=view.options.length>1;
  const chosen=view.options.find(o=>o.selected);view.selectedLabel=chosen?.label||view.loaded;
  return view;
}
/** Контекст быстрой перезарядки по выбору на карточке. */
export function quickReloadContext(w,value){
  if(w.bookFamily==='launcher')return {ammoProfile:value===DEFAULT_PROFILE?'':String(value||'')};
  return {specialRounds:String(value||'')};
}
/** Установленные улучшения: название и описание для плашек на карточке. */
export function upgradeChips(w){
  return [...upgradeIds(w)].map(id=>WEAPON_UPGRADES.find(u=>u.id===id)).filter(Boolean).map(u=>({id:u.id,name:u.name,detail:u.description||''}));
}
