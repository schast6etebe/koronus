/** User-defined language/vehicle specialties are stored in flags, not unrecognized RT skill schema keys. */
export const CUSTOM_GROUPS=Object.freeze(['speakLanguage','drive']);
const validId=id=>typeof id==='string'&&/^custom_[a-z0-9]{12,32}$/.test(id);
export function validateCustomName(name){
  const text=String(name??'').trim().replace(/\s+/g,' ');
  if(text.length<2||text.length>70||/[<>\u0000-\u001f]/u.test(text))throw new Error('Название: от 2 до 70 символов, без HTML.');
  return text;
}
export function readCustomGroups(flags={}){
  const result={speakLanguage:[],drive:[]};
  for(const group of CUSTOM_GROUPS){
    const arr=flags?.[group];
    if(!Array.isArray(arr))continue;
    result[group]=arr.filter(entry=>validId(entry?.id)&&typeof entry?.name==='string')
      .slice(0,40).map(entry=>({id:entry.id,name:entry.name.slice(0,70),stage:Math.max(0,Math.min(4,Number(entry.stage)||0))}));
  }
  return result;
}
export function addCustomGroupEntry(flags,group,name,id){
  if(!CUSTOM_GROUPS.includes(group)||!validId(id))throw new Error('Некорректная группа или идентификатор.');
  const next=readCustomGroups(flags);
  const clean=validateCustomName(name);
  if(next[group].length>=40)throw new Error('Не больше 40 пользовательских записей в группе.');
  if(next[group].some(x=>x.name.toLocaleLowerCase('ru')===clean.toLocaleLowerCase('ru')))
    throw new Error('Такая запись уже существует.');
  next[group].push({id,name:clean,stage:0});
  return next;
}
export function setCustomGroupStage(flags,group,id,stage){
  const next=readCustomGroups(flags);
  if(!CUSTOM_GROUPS.includes(group))throw new Error('Неизвестная группа.');
  const record=next[group].find(x=>x.id===id);
  if(!record)throw new Error('Запись не найдена.');
  const n=Number(stage);
  if(!Number.isInteger(n)||n<0||n>4)throw new Error('Недопустимая ступень.');
  record.stage=n;
  return next;
}
export function removeCustomGroupEntry(flags,group,id){
  const next=readCustomGroups(flags);
  if(!CUSTOM_GROUPS.includes(group))throw new Error('Неизвестная группа.');
  next[group]=next[group].filter(x=>x.id!==id);
  return next;
}
