/** Read-only adapters: no changes to Rogue Trader actor data models. */
const statKeys = [
  ['ws','Навык ближнего боя','WS',['ws','weaponSkill','weapon_skill','weapon']],
  ['bs','Навык стрельбы','BS',['bs','ballisticSkill','ballistic_skill','ballistic']],
  ['s','Сила','S',['s','str','strength']],
  ['t','Стойкость','T',['t','toughness','tou']],
  ['ag','Ловкость','Ag',['ag','agi','agility']],
  ['int','Интеллект','Int',['int','intelligence']],
  ['per','Восприятие','Per',['per','perception']],
  ['wp','Сила воли','WP',['wp','willpower','willPower']],
  ['fel','Общительность','Fel',['fel','fellowship']]
];

export const CHARACTERISTICS = statKeys;
export const TABS = [
  {id:'overview',name:'Сводка',icon:'fa-solid fa-chess-king'},
  {id:'skills',name:'Умения',icon:'fa-solid fa-snowflake'},
  {id:'combat',name:'Снаряжение',icon:'fa-solid fa-khanda'},
  {id:'talents',name:'Таланты',icon:'fa-solid fa-star-of-life'},
  {id:'psychic',name:'Псайкана',icon:'fa-solid fa-eye'},
  {id:'navigator',name:'Навигатор',icon:'fa-solid fa-compass'},
  {id:'journal',name:'Журнал',icon:'fa-solid fa-book-open'}
];

const skillLabel = {
  awareness:'Внимательность', barter:'Торговля', carouse:'Кутёж', charm:'Обаяние', climb:'Лазание', command:'Командование',
  concealment:'Скрытность', contortionist:'Гибкость', deceive:'Обман', disguise:'Маскировка', dodge:'Уклонение', evaluate:'Оценка',
  gamble:'Азартные игры', inquiry:'Расспросы', intimidate:'Запугивание', logic:'Логика', scrutiny:'Проницательность',
  search:'Поиск', silentmove:'Тихое перемещение', swim:'Плавание', acrobatics:'Акробатика', blather:'Красноречие',
  chemuse:'Химия', commerce:'Коммерция', demolition:'Подрывное дело', interrogation:'Допрос', invocation:'Воззвание',
  literacy:'Грамотность', medicae:'Медицина', psyniscience:'Псайкана (теория)', security:'Безопасность',
  shadowing:'Слежка', sleightofhand:'Ловкость рук', survival:'Выживание', techuse:'Технологии', tracking:'Выслеживание',
  wrangling:'Уход за животными', navigation:'Навигация', pilot:'Пилотирование', drive:'Вождение', performer:'Выступление',
  trade:'Ремесло', forbiddenlore:'Запретные знания', commonlore:'Обычные знания', scholasticlore:'Учёные знания',
  speaklanguage:'Языки', secrettongue:'Тайный язык', ciphers:'Шифры'
};
export const DEFAULT_SKILLS = [
  'Awareness','Barter','Carouse','Charm','Climb','Command','Concealment','Deceive','Dodge','Evaluate',
  'Inquiry','Intimidate','Logic','Scrutiny','Search','Silent Move','Acrobatics','Commerce','Demolition',
  'Medicae','Navigation','Pilot','Psyniscience','Security','Survival','Tech-Use','Forbidden Lore','Common Lore'
];
const normalize = s => String(s??'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
const first = (...v) => v.find(x=>x!==undefined&&x!==null&&x!=='');
const finite = v => typeof v==='number' && Number.isFinite(v) ? v : (typeof v==='string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
export const prettyName = name => skillLabel[normalize(name)] || String(name).replace(/([a-z])([A-Z])/g,'$1 $2');

export function readNumber(value) {
  const direct=finite(value);
  if(direct!==null)return direct;
  if(value&&typeof value==='object') {
    for(const k of ['total','value','current','modified','final','score','base']) {
      const num=finite(value[k]); if(num!==null)return num;
    }
    if(finite(value.base)!==null) return finite(value.base)+(finite(value.advances)||0)+(finite(value.mod)||0);
  }
  return null;
}
export function getPath(root,path) {
  return String(path).split('.').reduce((node,key)=>node&&typeof node==='object'?node[key]:undefined,root);
}
function lookupKey(root,key) {
  if(!root || typeof root!=='object')return undefined;
  const target=normalize(key);
  for(const [k,v] of Object.entries(root))if(normalize(k)===target)return v;
  return undefined;
}
export function findNamed(system,containers,aliases) {
  for(const container of containers) {
    const node=container?getPath(system,container):system;
    for(const alias of aliases) {
      const value=lookupKey(node,alias);
      if(value!==undefined)return value;
    }
  }
  return undefined;
}
const statPathKeys={ws:'weaponSkill',bs:'ballisticSkill',s:'strength',t:'toughness',ag:'agility',int:'intelligence',per:'perception',wp:'willpower',fel:'fellowship'};
export function getCharacteristics(system={}) {
  return CHARACTERISTICS.map(([id,name,short,aliases])=>{
    const raw=findNamed(system,['characteristics','stats','attributes','characteristic',''],aliases);
    const key=statPathKeys[id];
    const real=system.characteristics?.[key];
    // Values from Rogue Trader's prepared model have priority over any guessed totals.
    let total=readNumber(raw);
    if(raw && typeof raw==='object' && raw.total===undefined && raw.value===undefined &&
       Number.isFinite(Number(raw.base)) && Number.isFinite(Number(raw.advance)) && Number.isFinite(Number(raw.modifier))) {
      total=Number(raw.base)+Number(raw.advance)+Number(raw.modifier);
    }
    return {id,name,short,value:total,available:total!==null,
      base:real?.base ?? null, modifier:real?.modifier ?? null,
      editPath:real && Object.hasOwn(real,'base')?`system.characteristics.${key}.base`:null};
  });
}
export function readResource(system,paths) {
  for(const path of paths) {
    const v=getPath(system,path);
    const number=readNumber(v);
    if(number!==null)return number;
  }
  return null;
}
export function getResources(system={}) {
  return {
    wounds:readResource(system,['wounds.value','wounds.current','wounds','secondaryAttributes.wounds.value','secChar.wounds.value','resources.wounds.value','health.value']),
    woundsMax:readResource(system,['wounds.max','wounds.maximum','secondaryAttributes.wounds.max','secChar.wounds.max','resources.wounds.max','health.max']),
    fatigue:readResource(system,['fatigue.value','fatigue','secondaryAttributes.fatigue.value','resources.fatigue.value']),
    fate:readResource(system,['fate.value','fate.current','fate','fatePoints.value','fatePoints']),
    corruption:readResource(system,['corruption.value','corruption','corruptionPoints.value','corruptionPoints']),
    insanity:readResource(system,['insanity.value','insanity','insanityPoints.value','insanityPoints']),
    xp:readResource(system,['xp.value','xp.available','experience.available','experience.value','xp']),
    xpTotal:readResource(system,['xp.total','experience.total','xp.earned']),
    psy:readResource(system,['psy.rating','psyRating','psy.rating.value','psyRating.value','psychic.psyRating']),
    profit:readResource(system,['profitFactor.value','profitFactor','profit.factor','resources.profitFactor.value'])
  };
}
export function getSkills(system={},items=[]) {
  const all=new Map();
  const add=(name,value,origin)=>{
    const key=normalize(name);if(!key)return;
    const prev=all.get(key);
    const num=readNumber(value);
    if(prev && prev.value!==null && num===null)return;
    all.set(key,{id:key,name:prettyName(name),original:String(name),value:num,available:num!==null,origin});
  };
  const fromSystem=findNamed(system,[''],['skills']);
  if(Array.isArray(fromSystem))for(const s of fromSystem)add(s.name||s.label||s.id||'Навык',s,'system');
  else if(fromSystem && typeof fromSystem==='object')for(const [key,value] of Object.entries(fromSystem))add(value?.label||value?.name||key,value,'system');
  for(const item of items) if(['skill','specialisation','specialization'].includes(String(item.type).toLowerCase()))add(item.name,item.system,'item');
  if(!all.size)for(const key of DEFAULT_SKILLS)add(key,null,'placeholder');
  for(const [key,value] of Object.entries(system.skills||{})) {
    const entry=all.get(normalize(value?.label||value?.name||key));
    if(!entry || !value || typeof value!=='object')continue;
    entry.training=Number.isFinite(Number(value.advance))?Number(value.advance):null;
    entry.modifier=Number.isFinite(Number(value.modifier))?Number(value.modifier):null;
    entry.modifierPath=Object.hasOwn(value,'modifier')?`system.skills.${key}.modifier`:null;
    entry.hasSpecialities=Boolean(value.isSpecialist);
  }
  return [...all.values()].sort((a,b)=>a.name.localeCompare(b.name,'ru'));
}
export function itemCategory(item) {
  const type=String(item.type??'').toLowerCase();
  if(['talent','trait','cybernetic','implant'].includes(type))return 'talents';
  if(['psychicpower','psychic_power','psychic-power','power','navigatorpower'].includes(type))return 'psychic';
  if(['weapon','meleeweapon','rangedweapon','ammunition','armor','armour','forcefield','gear','equipment','tool','consumable'].includes(type))return 'combat';
  return 'other';
}
export function itemView(item) {
  const raw=item?.system||{};
  const desc=first(raw.description?.value,raw.description,raw.notes,raw.benefit,raw.effect,'');
  const typeLabels={talent:'Талант',trait:'Черта',cybernetic:'Кибернетика',implant:'Имплант',
    weapon:'Оружие',meleeweapon:'Оружие ближнего боя',rangedweapon:'Огнестрельное оружие',
    armor:'Броня',armour:'Броня',gear:'Снаряжение',equipment:'Снаряжение',tool:'Инструмент',
    psychicpower:'Психическая сила',navigatorpower:'Сила навигатора'};
  return {id:item.id,name:item.name,img:item.img,type:typeLabels[String(item.type).toLowerCase()]||'Предмет',
    description:String(desc??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,500)};
}
export {test as simpleRoll} from '../../core/rules.mjs';
