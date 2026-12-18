// 0.130.0: элитные наборы улучшений «Сквозь шторм» (гл. II, стр. 93–97): Агент Трона, Дозволенный ксенос,
// Космический ужас, Ритуал двойного естества. Берутся сразу (как альтернативные ранги), ведущему уходит сообщение;
// набор можно удалить — опыт за него и за строки его таблицы возвращается, выданные им таланты снимаются.
import {insanitySource} from '../insanity/points.mjs';
import {talents} from '../core/talents.mjs';
import {canonical} from '../talents/model.mjs';
import {applyPurchase,rankForXp} from '../core/advance.mjs';
const MOD='koronus';
export const VIA_ELITE='Элитный набор';
const S='Сквозь шторм';
const r=(name,cost,type,req='')=>({name,cost,type,req});
const LORES=['Варп','Демонология','Ересь','Ксеносы','Мутанты','Псайкеры'];
export const THRONE_SERVICES=['Адептус Арбитрес','Адептус Механикус','Администратум','Военные','Инквизиция','Правительство','Экклезиархия'];
export const ELITE_PACKAGES=Object.freeze([
 {id:'throneAgent',name:'Агент Трона',source:S,page:94,cost:600,
  requires:'Человек без мутаций.',
  effect:'Особенность «Символ власти» и талант «Связи» — специализация указывает, кому служит персонаж. Открывается таблица «Улучшения агента Трона».',
  special:'«Обыденное» и «Запретное знание» из таблицы можно брать только связанные с организацией, которой служит персонаж (следит ведущий).',
  grants:['Символ власти'],choose:{talent:'Связи',label:'Кому служит персонаж',options:THRONE_SERVICES},
  rows:[r('Запретное знание (Инквизиция)',300,'Умение'),r('Запретное знание (Инквизиция)+10',500,'Умение','Запретное знание (Инквизиция)'),
   r('Запугивание',300,'Умение'),r('Запугивание+10',500,'Умение','Запугивание'),r('Командование',300,'Умение'),r('Командование+10',500,'Умение','Командование'),
   r('Обман',300,'Умение'),r('Обман+10',500,'Умение','Обман'),
   ...['Адептус Арбитрес','Адептус Астра Телепатика','Адептус Механикус','Администратум','Имперская Гвардия','Имперский Флот','Навис Нобилите','Экклезиархия'].map(x=>r(`Обыденное знание (${x})`,200,'Умение')),
   r('Обыденное знание (Выберите одно)+10',300,'Умение','Обыденное знание (То же)'),
   r('Сбор информации',300,'Умение'),r('Сбор информации+10',500,'Умение','Сбор информации'),r('Учёное знание (Бюрократия)',300,'Умение'),r('Учёное знание (Правосудие)',300,'Умение'),
   r('Шифры (Выберите один) (×3)',300,'Умение'),r('Аура власти',500,'Талант','Товарищество 30')]},
 {id:'sanctionedXenos',name:'Дозволенный ксенос',source:S,page:95,cost:800,
  requires:'Только персонаж-ксенос. Нужен человек, готовый провести ритуал, и покровитель-человек (расспросы, испытание чистоты, тест приобретения как для очень редкой услуги). Ксенос получает вечную видимую отметину.',
  effect:'Особенность «Дозволенный ксенос».',grants:['Дозволенный ксенос'],rows:[]},
 {id:'cosmicHorror',name:'Космический ужас',source:S,page:96,cost:400,
  requires:'Решает ведущий: встреча с ужасом должна была дать не меньше 5 очков порчи, осквернение или психическое расстройство.',
  effect:'Особенность «Нечестивое озарение» и 2к10 очков порчи или безумия (по решению ведущего). Открывается таблица «Улучшения встретившегося с космическим ужасом».',
  grants:['Нечестивое озарение'],scar:'2d10',
  rows:[...LORES.map(x=>r(`Запретное знание (${x})`,200,'Умение')),...LORES.map(x=>r(`Запретное знание (${x})+10`,300,'Умение',`Запретное знание (${x})`)),
   ...LORES.map(x=>r(`Запретное знание (${x})+20`,400,'Умение',`Запретное знание (${x})+10`)),
   r('Могучий разум',500,'Талант','Сила воли 30, Сопротивляемость (Психические приёмы)'),r('Паранойя',200,'Талант'),r('Пугающий голос',200,'Талант'),
   r('Связи (Безумцы)',200,'Талант'),r('Сопротивляемость (Психические приёмы)',200,'Талант'),r('Тёмная душа',500,'Талант'),r('Потустороннее',800,'Особенность')]},
 {id:'binaryCortex',name:'Ритуал двойного естества',source:S,page:97,cost:1000,
  requires:'Особенность «Имплантаты Механикус», хорошая репутация в Адептус Механикус; другой техножрец, согласный на обряд; месяцы хирургических операций.',
  effect:'Особенность «Церебральный дуализм» и талант «Хорошая репутация (Адептус Механикус)», даже без выполненных требований. Создаётся лист второго разума.',
  grants:['Церебральный дуализм','Хорошая репутация (Адептус Механикус)'],partner:true,rows:[]},
]);
export const ELITE_BY_ID=Object.fromEntries(ELITE_PACKAGES.map(p=>[p.id,p]));
/** Взятые наборы персонажа: [{id, rank, spec?}]. */
export const elitesOf=actor=>(actor?.getFlag?.(MOD,'elitePackages')||[]).filter(x=>ELITE_BY_ID[x.id]);
const findDef=name=>{const b=name.replace(/\s*\(.*$/,'');return talents.find(t=>canonical(t.name)===canonical(b));};

/** Купить набор: списать опыт, выдать особенности/таланты, отметить набор. Возвращает строку для чата. */
export async function buyElite(actor,id,{spec='',scarTo='corruption',scarRoll=null}={}){
  const p=ELITE_BY_ID[id];if(!p)throw Error('Неизвестный элитный набор.');
  if(elitesOf(actor).some(x=>x.id===id))throw Error(`Набор «${p.name}» уже взят.`);
  if(p.choose&&!spec)throw Error(`${p.choose.label}: выберите вариант.`);
  const rank=rankForXp(Number(actor.system?.experience?.used)||0);
  await applyPurchase(actor,{type:'manual',cost:p.cost,rank,label:`Элитный набор «${p.name}»`,via:VIA_ELITE,elite:id});
  const names=[...p.grants,...(p.choose?[`${p.choose.talent} (${spec})`]:[])],delta={},got=[];
  for(const name of names){const def=findDef(name);if(!def)continue;const s=/\(([^()]+)\)/.exec(name)?.[1]||'';
    const tid='elite-'+(globalThis.foundry?.utils?.randomID?.()||Date.now().toString(36)+got.length);
    delta[`flags.${MOD}.talents.${tid}`]={...def,id:tid,name:def.name+(s?` (${s})`:''),specialization:s,rank:1,source:`Элитный набор «${p.name}»`,elite:id};got.push(def.name+(s?` (${s})`:''));}
  let scar='';
  if(p.scar){const n=Number(scarRoll)||0,key=scarTo==='insanity'?'insanity':'corruption';
    if(n>0){delta[`system.${key}`]=(key==='insanity'?insanitySource(actor):Number(actor.system?.[key])||0)+n;scar=` ${key==='insanity'?'Безумие':'Порча'} +${n} (2к10).`;}}
  delta[`flags.${MOD}.elitePackages`]=[...elitesOf(actor),{id,rank,...(spec?{spec}:{})}];
  await actor.update(delta);
  return `Получено: ${got.join(', ')}.${scar}`;
}
/** Записи опыта и таланты, полученные через набор. */
export function eliteGrants(actor,id){
  const history=actor.getFlag?.(MOD,'xpHistory')||[];
  return {rows:history.filter(h=>h.elite===id),talents:Object.values(actor.getFlag?.(MOD,'talents')||{}).filter(t=>t?.elite===id)};
}
