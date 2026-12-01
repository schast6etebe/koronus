// Психические фамильяры («Руководство по силам Варпа», с. 95–97): психические особенности, действующие рядом с хозяином.
import {companionsOf,companionInfo} from '../character/companions.mjs';
import {effectiveStat,tokenDocument} from '../features/model.mjs';
export const FAMILIAR_TRAITS=Object.freeze({
  lightningRod:{name:'Громоотвод',auto:false,rule:'Феномены и прорывы Варпа хозяина (в пределах бонуса СВ в м) считаются вызванными фамильяром — ведущий применяет их к фамильяру.'},
  empathy:{name:'Эмпатия',auto:false,rule:'Хозяин-псайкер может применять «Чтение ауры» через пси-контакт со слугой.'},
  amplifier:{name:'Телепатический усилитель',auto:true,rule:'+10 к тестам сотворения приёмов Телепатии, пока фамильяр в пределах бонуса СВ хозяина (м).'},
  sinEater:{name:'Пожиратель грехов',auto:true,rule:'Рядом с хозяином: каждое получение порчи хозяином уменьшается на 1, это очко получает фамильяр.'},
  focus:{name:'Усиленный психофокус',auto:true,rule:'+10 к тестам сотворения, пока фамильяр — психофокус хозяина (в пределах бонуса СВ, м).'},
  wards:{name:'Встроенные обереги',auto:false,rule:'Игнорирует «Психическое присутствие», +20 к защите от психосил.'},
  source:{name:'Психический источник',auto:true,rule:'Хозяин поддерживает до двух приёмов без штрафа к пси-рейтингу и феноменам.'},
  detector:{name:'Пси-детектор',auto:false,rule:'Умение «Психическое чутьё»; при помощи хозяину — +1 ступень.'},
  psyker:{name:'Псайкер',auto:false,rule:'ПР 1 и два приёма доступной дисциплины (выдаёт ведущий на листе фамильяра).'},
  tuned:{name:'Тонкая настройка',auto:true,rule:'+1 к пси-рейтингу хозяина для выбранной дисциплины, пока фамильяр рядом.'},
});
const isUntouchable=a=>Array.from(a?.items||[]).some(i=>/^неприкасаем/i.test(String(i.name||'')));
export {isUntouchable};
/** Фамильяр хозяина в пределах бонуса СВ (м); без сцены — считается рядом. */
export function nearFamiliar(owner){
  const f=companionsOf(owner).find(x=>companionInfo(x)?.group==='familiar');if(!f)return null;
  const t=tokenDocument(f),o=tokenDocument(owner);
  if(o&&!t)return null;
  if(t&&o){if(t.parent?.id!==o.parent?.id)return null;const sc=t.parent,size=Number(sc.grid?.size)||100,dist=Number(sc.grid?.distance)||1;
    if(Math.hypot(t.x-o.x,t.y-o.y)/size*dist>effectiveStat(owner,'wp').bonus+0.01)return null;}
  return f;
}
export function familiarTraits(owner){const f=nearFamiliar(owner);return f?{actor:f,traits:companionInfo(f).familiarTraits||[],tuned:companionInfo(f).tunedDiscipline||null}:{actor:null,traits:[]};}
/** Модификатор теста сотворения от фамильяра. */
export function familiarFocusBonus(owner,p){const {traits}=familiarTraits(owner);let n=0;const why=[];
  if(traits.includes('amplifier')&&p.discipline==='telepathy'){n+=10;why.push('телепатический усилитель');}
  if(traits.includes('focus')){n+=10;why.push('усиленный психофокус');}
  return {value:n,why};}
export function familiarRatingBonus(owner,p){const f=familiarTraits(owner);return f.traits.includes('tuned')&&f.tuned===p.discipline?1:0;}
export const familiarSource=owner=>familiarTraits(owner).traits.includes('source');
