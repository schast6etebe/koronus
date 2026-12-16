/** 0.116.0: свои умения игрока (изученные умения, уникальные знания) — хранятся во флаге customSkills.
 * Запись: {id, name, stat, advanced, stage, section}. Базовое: 0 — половина характеристики, 1 изучено, 2 +10, 3 +20.
 * Продвинутое: 0 — нельзя бросать, 1 базовый (½), 2 изучено, 3 +10, 4 +20. */
export const OWN_STATS=Object.freeze({ws:'Ближний бой',bs:'Дальний бой',s:'Сила',t:'Выносливость',ag:'Ловкость',int:'Интеллект',per:'Восприятие',wp:'Сила воли',fel:'Товарищество'});
export const OWN_SECTIONS=Object.freeze(['core','extra']);
const validId=id=>typeof id==='string'&&/^own_[a-z0-9]{8,32}$/.test(id);
const clean=name=>{const t=String(name??'').trim().replace(/\s+/g,' ');if(t.length<2||t.length>60||/[<>\u0000-\u001f]/u.test(t))throw new Error('Название умения: от 2 до 60 символов, без HTML.');return t;};
export function readOwnSkills(list){
  return (Array.isArray(list)?list:[]).filter(s=>validId(s?.id)&&typeof s?.name==='string'&&OWN_STATS[s.stat]).slice(0,60)
    .map(s=>({id:s.id,name:s.name.slice(0,60),stat:s.stat,advanced:!!s.advanced,section:OWN_SECTIONS.includes(s.section)?s.section:'core',
      stage:Math.max(0,Math.min(s.advanced?4:3,Number(s.stage)||0))}));
}
export function addOwnSkill(list,{name,stat,advanced=false,section='core'},id){
  if(!validId(id))throw new Error('Некорректный идентификатор.');
  if(!OWN_STATS[stat])throw new Error('Выберите характеристику.');
  const next=readOwnSkills(list),n=clean(name);
  if(next.length>=60)throw new Error('Не больше 60 своих умений.');
  if(next.some(s=>s.name.toLocaleLowerCase('ru')===n.toLocaleLowerCase('ru')))throw new Error('Такое умение уже есть.');
  next.push({id,name:n,stat,advanced:!!advanced,section:OWN_SECTIONS.includes(section)?section:'core',stage:0});
  return next;
}
/** Повторный щелчок по текущей ступени снимает её (как у штатных умений). */
export function setOwnStage(list,id,level){
  const next=readOwnSkills(list),s=next.find(x=>x.id===id);if(!s)throw new Error('Умение не найдено.');
  const want=Math.max(0,Math.min(s.advanced?4:3,Number(level)||0));s.stage=want===s.stage?want-1:want;return next;
}
export const removeOwnSkill=(list,id)=>readOwnSkills(list).filter(s=>s.id!==id);
/** Модификатор к проверке характеристики: null — бросать нельзя. */
export function ownSkillModifier(s,statValue){
  const v=Number(statValue)||0,half=-(v-Math.floor(v/2));
  const trained=s.advanced?s.stage-1:s.stage;
  if(s.advanced&&s.stage===0)return null;
  if(trained<=0)return half;
  return (trained-1)*10;
}
export const ownStageLabel=s=>(s.advanced?['не изучено','базовое (½)','изучено','+10','+20']:['½ характеристики','изучено','+10','+20'])[s.stage];
