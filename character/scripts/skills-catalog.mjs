import {STORM_SPECIALITIES} from '../../origins/storm-catalog.mjs';
import {TAU_SPECIALITIES} from '../../origins/tau-specialities.mjs';
/** Russian presentation of the two core skill columns supplied by the GM.
 * Never rename or remove original Rogue Trader system.skills entries.
 */
export const BASE_SKILLS=Object.freeze([
  ['awareness','Бдительность'],['barter','Бартер'],['carouse','Кутёж'],
  ['charm','Обаяние'],['climb','Лазание'],['command','Командование'],
  ['concealment','Скрытность'],['contortionist','Гибкость тела'],
  ['deceive','Обман'],['disguise','Маскировка'],['dodge','Уклонение'],
  ['evaluate','Оценка'],['gamble','Азартные игры'],['inquiry','Расследование'],
  ['intimidate','Запугивание'],['logic','Логика'],['scrutiny','Проницательность'],
  ['search','Поиск'],['silentMove','Бесшумность'],['swim','Плавание']
]);
export const ADVANCED_SKILLS=Object.freeze([
  ['acrobatics','Акробатика'],['blather','Трёп'],['chemUse','Химия'],
  ['commerce','Торговля'],['demolitions','Подрывное дело'],['interrogation','Допрос'],
  ['invocation','Ритуалы / Воззвание'],['literacy','Грамотность'],
  ['medicae','Медицина'],['psyniscience','Пси-чутьё'],['security','Безопасность'],
  ['shadowing','Слежка'],['sleightOfHand','Ловкость рук'],['survival','Выживание'],
  ['techUse','Пользование техникой'],['tracking','Выслеживание'],['wrangling','Обращение с животными']
]);
export const GROUP_SKILLS=Object.freeze([
  ['speakLanguage','Языки'],['drive','Вождение'],['pilot','Пилотирование'],
  ['navigation','Навигация'],['performer','Выступление'],['secretTongue','Тайный язык'],
  ['ciphers','Шифры'],['trade','Ремесло'],['commonLore','Обычные знания'],
  ['scholasticLore','Учёные знания'],['forbiddenLore','Запретные знания']
]);
export const CATALOG=Object.freeze([...BASE_SKILLS.map(([key,name])=>({key,name,group:'basic'})),
  ...ADVANCED_SKILLS.map(([key,name])=>({key,name,group:'advanced'})),
  ...GROUP_SKILLS.map(([key,name])=>({key,name,group:'other'}))]);
export const CATALOG_BY_KEY=Object.freeze(Object.fromEntries(CATALOG.map(item=>[item.key,item])));
/** Names of all seven Speak Language specialties defined by Rogue Trader Core Rulebook. */
export const LANGUAGE_NAMES=Object.freeze({
  kroot:'Круутский',tau:'Язык тау',eldar:'Эльдарский',exploratorBinary:'Бинарный язык Эксплораторов',
  highGothic:'Высокий готик',lowGothic:'Низкий готик',ork:'Орочий',
  technalingua:'Технолингва',tradersCant:'Жаргон Вольных торговцев',
  hiveDialect:'Ульевое наречие',shipDialect:'Корабельное наречие'
});
export const DRIVE_NAMES=Object.freeze({
  groundVehicle:'Наземный транспорт',skimmerHover:'Скиммер / ховер',walker:'Шагоход'
});
export const OTHER_SPECIALITIES=Object.freeze({
  rogueTrader:'Вольные торговцы', mercenaryCant:'Наёмничий жаргон',
  nobiliteFamily:'Дома Навигаторов',astropathSign:'Знаки астропатов',
  underworld:'Подполье',adeptusArbites:'Адептус Арбитес',adeptusMechanicus:'Адептус Механикус',
  administratum:'Администратум',ecclesiarchy:'Экклезиархия',imperialCreed:'Имперское кредо',
  imperialGuard:'Имперская гвардия',imperialNavy:'Имперский флот',imperium:'Империум',
  koronusExpanse:'Простор Коронус',navisNobilite:'Навис Нобилите',navigators:'Навигаторы',rogueTraders:'Вольные торговцы',
  orks:'Орки',tech:'Технологии',war:'Война',warp:'Варп',surface:'Поверхность',stellar:'Звёздная навигация',
  military:'Военный',navigator:'Навигатор',underdeck:'Нижние палубы',archeotech:'Археотехника',
  cultMechanicus:'Культ Машины',technomat:'Техномат',
  daemonology:'Демонология',heresy:'Ересь',mutants:'Мутанты',xenos:'Ксеносы',
  theInquisition:'Инквизиция',astromancy:'Астромантия',beasts:'Звери',philosophy:'Философия'
});
export function subName(key,sub){
  if(STORM_SPECIALITIES[key]?.[sub])return STORM_SPECIALITIES[key][sub];
  if(TAU_SPECIALITIES[key]?.[sub])return TAU_SPECIALITIES[key][sub];
  return (key==='speakLanguage'?LANGUAGE_NAMES:key==='drive'?DRIVE_NAMES:OTHER_SPECIALITIES)[sub]||
    OTHER_SPECIALITIES[sub]||sub.replace(/([a-z])([A-Z])/g,'$1 $2');
}
export function catalogRows(rows,group){
  const byKey=new Map(rows.map(s=>[s.key,s]));
  return CATALOG.filter(c=>c.group===group).map(c=>byKey.get(c.key)).filter(Boolean);
}
