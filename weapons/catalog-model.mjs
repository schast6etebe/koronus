// Каталог оружия: фильтры, поиск и карточка предпросмотра. Чистые функции (список оружия передаётся параметром).
import {PROPERTY_BY_ID} from './registry.mjs';

/** Названия видов оружия для выбора (по полю family в справочнике). */
export const FAMILY_LABELS={
  natural:'Естественное',laser:'Лазерное',stub:'Автоматическое (стаб)',bolt:'Болтерное',melta:'Мельта',plasma:'Плазменное',flame:'Огнемёты',
  primitive:'Примитивное',launcher:'Пусковые установки',exotic:'Экзотическое',chain:'Цепное',power:'Силовое',shocking:'Шоковое',
  force:'Психосиловое',ork:'Орочье',grenade:'Гранаты и метательное',tau:'Тау',
};
export const BASE_BOOK='Базовая книга';
export const KIND_LABELS={ranged:'Стрелковое',melee:'Холодное'};
export const bookOf=entry=>entry.book||BASE_BOOK;
const lower=s=>String(s??'').toLocaleLowerCase('ru');
const familyOf=entry=>FAMILY_LABELS[entry.family]||entry.family||'Другое';

/** Список для окна: порядковый номер в справочнике и строка поиска. Порядок справочника не меняется. */
export function catalogEntries(list){
  return list.map((entry,index)=>({index,entry,name:entry.name,searchText:lower(`${entry.name} ${familyOf(entry)} ${entry.weaponClass} ${bookOf(entry)} ${KIND_LABELS[entry.kind]||''}`)}));
}
/** Дальность метательного оружия считается от Бонуса Силы владельца; 0 — по особому правилу заряда. */
export const rangeText=(entry,short=false)=>entry.rangeMultiplier===undefined?`${entry.range} м`
  :entry.rangeMultiplier>0?`${short?'Бон. Силы':'Бонус Силы'} × ${entry.rangeMultiplier}`:'по правилу заряда';
/** Одна строка характеристик для списка. */
export function statLine(entry){
  const range=entry.kind==='ranged'?rangeText(entry,true):'';
  return [entry.damage,`ББ ${entry.penetration}`,range,entry.kind==='ranged'?entry.rate:''].filter(Boolean).join(' · ');
}
/** Варианты фильтров с числом подходящих позиций. Каждый фильтр считается с учётом остальных. */
export function catalogFacets(entries,filters={}){
  const count=(skip,pick)=>{
    const map=new Map();
    for(const e of filterCatalog(entries,{...filters,[skip]:''})){const v=pick(e.entry);map.set(v,(map.get(v)||0)+1);}
    return [...map.entries()].sort((a,b)=>String(a[0]).localeCompare(String(b[0]),'ru')).map(([value,n])=>({value,n}));
  };
  return {
    weaponClass:count('weaponClass',e=>e.weaponClass),
    book:count('book',bookOf),
    family:count('family',e=>e.family||''),
  };
}
/** Фильтр списка: поиск по словам, класс, источник, вид, «только то, чего у меня нет». Название — по алфавиту. */
export function filterCatalog(entries,{query='',weaponClass='',book='',family='',kind='',missing=false,owned={}}={}){
  const words=lower(query).split(/\s+/).filter(Boolean);
  return entries.filter(({entry,searchText})=>{
    if(weaponClass&&entry.weaponClass!==weaponClass)return false;
    if(book&&bookOf(entry)!==book)return false;
    if(family&&(entry.family||'')!==family)return false;
    if(kind&&entry.kind!==kind)return false;
    if(missing&&owned[entry.name])return false;
    return words.every(w=>searchText.includes(w));
  }).sort((a,b)=>a.name.localeCompare(b.name,'ru'));
}
/** Сколько единиц каждого книжного оружия уже есть у персонажа (по названию шаблона). */
export function ownedCounts(weapons=[]){
  const result={};
  for(const w of weapons){const key=w.bookTemplate||'';if(key)result[key]=(result[key]||0)+1;}
  return result;
}
/** Данные карточки предпросмотра: подписанные числа, свойства с описаниями, заметки. */
export function entryPreview(entry){
  const ranged=entry.kind==='ranged';
  const rows=[['Урон',`${entry.damage}${entry.damageType?` · ${entry.damageType}`:''}`],['Пробивание',String(entry.penetration)]];
  if(ranged){
    rows.push(['Дальность',rangeText(entry)],['Темп огня',entry.rate],
      ['Магазин',entry.ammoMax?String(entry.ammoMax):'—'],['Перезарядка',entry.reload!=null?`${entry.reload} ЧД`:'—']);
  }else rows.push(['Дальность','1 клетка']);
  rows.push(['Вес',entry.weight!=null?`${entry.weight} кг`:'не указан']);
  const traits=(entry.traits||[]).map(id=>({id,name:PROPERTY_BY_ID[id]?.name||id,detail:PROPERTY_BY_ID[id]?.descriptionRu||''}));
  const meta=[KIND_LABELS[entry.kind],entry.weaponClass,familyOf(entry)].filter(Boolean).join(' · ');
  return {name:entry.name,meta,source:`${bookOf(entry)}${entry.bookTable?` · таблица ${entry.bookTable}`:''}`,rows,traits,notes:entry.notes||'',
    needsAmmo:Boolean(entry.needsAmmoProfile??(entry.family==='launcher'&&!entry.book||entry.name==='Гравитонная пушка'))};
}
