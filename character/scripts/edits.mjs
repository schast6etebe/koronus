/** Confirmed Rogue Trader 3rd v0.9.28 actor fields. No custom mirror values. */
export const CHARACTERISTIC_KEYS = Object.freeze([
  'weaponSkill', 'ballisticSkill', 'strength', 'toughness', 'agility',
  'intelligence', 'perception', 'willpower', 'fellowship'
]);
const allowedExact = Object.freeze({
  'system.wounds.value': {min:-100, max:100000},
  'system.fatigue.value': {min:0,max:10000},
  'system.fate.value': {min:0,max:1000},
  'system.fate.max': {min:0,max:1000},
  'system.insanity': {min:0,max:1000},
  'system.corruption': {min:0,max:1000},
  'system.psy.rating': {min:0,max:1000},
});
export const ORIGIN_FIELDS = Object.freeze([
  ['homeWorld','Родной мир'],['birthright','Право рождения'],
  ['lureOfTheVoid','Зов Пустоты'],['trialsAndTravails','Испытания'],
  ['motivation','Мотивация'],['career','Карьера'],['legacy','Наследие (необязательно)'],
  ['owHome','Родной мир полка'],['owCommander','Командир полка'],['owType','Тип полка'],['owTraining','Доктрина подготовки'],['owEquipment','Доктрина снаряжения'],['owDrawback','Недостаток полка']
]);
const MAX_NOTE_LENGTH = 20000;

/** Build a document update ONLY for an existing, supported path. Throw on invalid input. */
export function buildActorEdit(system, path, raw) {
  if(typeof path!=='string' || !path.startsWith('system.'))throw new Error('Недопустимое поле персонажа.');
  let config=allowedExact[path];
  if(!config) {
    const stat=path.match(/^system\.characteristics\.([A-Za-z]+)\.(base|modifier)$/);
    if(stat && CHARACTERISTIC_KEYS.includes(stat[1]))config=stat[2]==='base'?{min:0,max:1000}:{min:-1000,max:1000};
  }
  if(!config) {
    const skill=path.match(/^system\.skills\.([A-Za-z][A-Za-z0-9]*)\.modifier$/);
    if(skill && Object.hasOwn(system?.skills||{},skill[1]))config={min:-1000,max:1000};
  }
  if(config) {
    if(!existsOnSystem(system,path.slice(7)))throw new Error('Поле отсутствует в данной версии системы.');
    const valueText=String(raw??'').trim();
    if(!/^-?\d+$/.test(valueText))throw new Error('Нужно целое число.');
    const value=Number(valueText);
    if(!Number.isSafeInteger(value) || value<config.min || value>config.max)throw new Error(`Допустимый диапазон: ${config.min}…${config.max}.`);
    return {[path]:value};
  }
  const origin=path.match(/^system\.bio\.originPath\.([A-Za-z]+)\.value$/);
  if(origin && ORIGIN_FIELDS.some(([key])=>key===origin[1])) {
    if(!existsOnSystem(system,path.slice(7)))throw new Error('Поле происхождения не найдено.');
    return {[path]:String(raw??'').slice(0,1000)};
  }
  if(path==='system.bio.notes') {
    if(!existsOnSystem(system,'bio.notes'))throw new Error('Поле заметок не найдено.');
    return {[path]:String(raw??'').slice(0,MAX_NOTE_LENGTH)};
  }
  throw new Error('Редактирование этого поля пока не поддерживается.');
}
function existsOnSystem(obj,path){
  return path.split('.').reduce((node,k)=>node !== null && typeof node==='object' && Object.hasOwn(node,k)?node[k]:undefined,obj)!==undefined;
}
