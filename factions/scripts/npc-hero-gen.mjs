// Случайный лист НПС-героя отношений: характеристики по роли, раны и судьба, навыки роли, имя и портрет из набора.
// Чистые функции; rand() → [0,1) подставляется в тестах.
import {ROLES,ACTIONS} from '../../strategy/heroes.mjs';
import {STAT_KEYS} from '../../character/scripts/progression.mjs';

// Какая характеристика ведёт навык (как в каталоге навыков системы).
const GOVERNING={
  per:'awareness scrutiny search psyniscience tracking',
  fel:'barter charm command deceive disguise inquiry blather commerce performer',
  t:'carouse',s:'climb intimidate swim',wp:'interrogation invocation',
  ag:'concealment contortionist dodge silentMove acrobatics shadowing sleightOfHand drive pilot',
  int:'evaluate gamble logic chemUse demolitions literacy medicae security survival techUse wrangling speakLanguage navigation secretTongue ciphers trade commonLore scholasticLore forbiddenLore'
};
export const skillStat=key=>Object.keys(GOVERNING).find(s=>GOVERNING[s].split(' ').includes(key))||null;
const d=(n,rand)=>1+Math.floor(rand()*n);
const pick=(arr,rand)=>arr[Math.floor(rand()*arr.length)];

/** Телосложение по типу героя: база, бонусы к характеристикам (короткие ключи), добавка ран. */
const BUILD={
  default:{base:25,bonus:{},wounds:0},
  astartesHero:{base:30,bonus:{ws:10,bs:10,s:10,t:10},wounds:8,skill:2},
  traitorElite:{base:30,bonus:{ws:10,bs:10,s:10,t:10},wounds:8,skill:2},
  sslythGuard:{base:25,bonus:{s:10,t:5},wounds:4},sslythChampion:{base:28,bonus:{ws:10,s:10,t:10},wounds:6,skill:2},
  eldarRetinue:{base:25,bonus:{ag:10,per:5},wounds:0},krootScout:{base:25,bonus:{ag:5,per:10},wounds:2},
  sadist:{base:25,bonus:{ag:10,ws:5},wounds:0},jokaeroTech:{base:22,bonus:{int:15},wounds:0},
  tribalChief:{base:25,bonus:{s:5,t:5},wounds:2},prophet:{base:25,bonus:{wp:10},wounds:0},
};
/** Наборы портретов (пути от корня системы). */
const P='systems/koronus/',AT=P+'art/tokens/',CP=P+'character/assets/career-portraits/',TK=P+'battle/assets/tokens/',RL=P+'battle/assets/relations/',TR=P+'battle/assets/traders/';
// Портреты героев-НПС: единый стиль (art/tokens).
export const PORTRAITS={
  missionary:[AT+'hero-missionary.webp'],mechPriest:[AT+'hero-mech-priest.webp'],adeptAdmin:[AT+'hero-adept-admin.webp'],arbitrator:[AT+'hero-arbitrator.webp'],astartesHero:[AT+'hero-astartes.webp'],prophet:[AT+'hero-prophet.webp'],tribalChief:[AT+'hero-tribal-chief.webp'],eldarRetinue:[AT+'hero-eldar-retinue.webp'],krootScout:[AT+'hero-kroot-scout.webp'],sadist:[AT+'hero-sadist.webp'],chaosCultist:[AT+'hero-chaos-cultist.webp'],traitorElite:[AT+'hero-traitor-astartes.webp'],heretek:[AT+'hero-heretek.webp'],sslythGuard:[AT+'hero-sslyth-guard.webp'],sslythChampion:[AT+'hero-sslyth-champion.webp'],jokaeroTech:[AT+'hero-jokaero.webp'],
  commander:[AT+'role-commander.webp'],
  diplomat:[AT+'role-diplomat.webp'],
  merchant:[AT+'role-merchant.webp'],
  duelist:[AT+'role-duelist.webp'],
  marksman:[AT+'role-marksman.webp'],
  scout:[AT+'role-scout.webp'],
  psyker:[AT+'role-psyker.webp'],
  tech:[AT+'role-tech.webp'],
  navigator:[AT+'role-navigator.webp'],
  zealot:[AT+'role-zealot.webp'],
  scholar:[AT+'role-scholar.webp'],
  schemer:[AT+'role-schemer.webp'],
  explorer:[AT+'role-explorer.webp'],
  pilot:[AT+'role-pilot.webp'],
  brute:[AT+'role-brute.webp'],
  healer:[AT+'role-healer.webp'],
};
/** Имена по типу героя. */
const IMPERIAL_FIRST=['Аврелий','Кассиан','Луций','Октавия','Северин','Иеремия','Мартина','Тиберий','Валерия','Гай','Юстин','Ливия','Корвин','Агата','Фабиан','Серафина','Маркус','Ирина','Деметрий','Клавдия'];
const IMPERIAL_LAST=['Вейл','Морн','Харкен','Ордо','Кастор','Ракс','Север','Тальон','Брандт','Квиллон','Мерцер','Аск','Дорн','Велстрем','Орлок','Каин'];
const CLERGY=['Брат','Сестра','Отец','Проповедник','Исповедник','Диакон'];
export const NAMES={
  missionary:r=>`${pick(CLERGY,r)} ${pick(IMPERIAL_FIRST,r)}`,
  mechPriest:r=>`${pick(['Магос','Техножрец','Энгинсир'],r)} ${pick(['Ксантор','Векс-9','Омникс','Тал-Ремус','Коррен Ф-12','Ферро-Лаз'],r)}`,
  adeptAdmin:r=>`Адепт ${pick(IMPERIAL_FIRST,r)} ${pick(IMPERIAL_LAST,r)}`,
  arbitrator:r=>`Арбитр ${pick(IMPERIAL_LAST,r)}`,
  astartesHero:r=>`Брат ${pick(['Гаэрон','Талос','Варрик','Кассий','Аттикус','Сципион','Тирон','Лисандр'],r)}`,
  prophet:r=>`${pick(['Слепой','Шепчущий','Бледный','Видящий'],r)} ${pick(IMPERIAL_FIRST,r)}`,
  tribalChief:r=>`${pick(['Гронд','Ульха','Тарк','Мааргот','Кеш','Врал'],r)} ${pick(['Костяной','Ржавый','Кровавый','Громовой'],r)}`,
  eldarRetinue:r=>pick(['Иллиант','Аэтериан','Каэлис','Мираэль','Таэлон','Эльрит','Ситрениэль'],r),
  krootScout:r=>pick(['Крах\'ак','Гор\'кий','Тик\'рах','Ш\'кар','Вро\'нак'],r),
  sadist:r=>pick(['Азракс Ветрен','Кхелиса Шип','Морвен Сскалл','Ваэл Терновый'],r),
  jokaeroTech:r=>pick(['Оранжевый','Тихий Мастер','Шерстистый','Гаечник'],r),
  sslythGuard:r=>pick(['Сс\'карах','Шиссаар','Ххасс\'ит','Сслорр'],r),sslythChampion:r=>pick(['Сс\'карах Великий','Шиссаар Древний','Ххасс-Убийца'],r),
  chaosCultist:r=>`${pick(['Магистр','Глашатай','Отречённый'],r)} ${pick(IMPERIAL_FIRST,r)}`,
  traitorElite:r=>pick(['Кхарн-Отступник','Валакс Чёрный','Тиран Скорбь','Иксион Сломленный'],r),
  heretek:r=>`${pick(['Магос','Еретех'],r)} ${pick(['Вирулис','Скрапмор','Нокс-Ферр','Хаэлек-7'],r)}`,
};

/** Навыки роли героя карты: все навыки её действий. */
export function roleSkills(role){const r=ROLES[role];if(!r)return [];return [...new Set((r.actions||[]).flatMap(a=>ACTIONS[a]?.skills||[]))];}

/**
 * Сгенерировать лист. type — ключ RELATION_HEROES (он же роль). Возвращает
 * {name, img, characteristics:{weaponSkill:{base,…},…}, wounds, fate, skills:{key:advance}, keyStats:[…]}.
 */
export function rollNpcHero(type,{rand=Math.random,role=type,actions=null}={}){
  const b=BUILD[type]||BUILD.default,skills=actions?[...new Set(actions.flatMap(a=>ACTIONS[a]?.skills||[]))]:roleSkills(role);
  // Ключевые характеристики роли: до трёх, что ведут больше всего её навыков.
  const cnt={};for(const k of skills){const s=skillStat(k);if(s)cnt[s]=(cnt[s]||0)+1;}
  const keyStats=Object.entries(cnt).sort((x,y)=>y[1]-x[1]).slice(0,3).map(([s])=>s);
  const characteristics={};
  for(const [short,long] of Object.entries(STAT_KEYS)){
    const v=b.base+d(10,rand)+d(10,rand)+(keyStats.includes(short)?10:0)+(b.bonus[short]||0);
    characteristics[long]={base:Math.min(80,v),advance:0,modifier:0};}
  const tb=Math.floor(characteristics.toughness.base/10),wounds=2*tb+d(5,rand)+b.wounds;
  const fr=d(10,rand),fate=fr>=9?3:fr>=5?2:1;
  const skillAdv=Object.fromEntries(skills.map(k=>[k,Math.min(3,(b.skill||1)+(rand()<0.35?1:0))]));
  const name=(NAMES[type]||(r=>`${pick(IMPERIAL_FIRST,r)} ${pick(IMPERIAL_LAST,r)}`))(rand);
  const img=pick(PORTRAITS[type]||[CP+'rogue-trader.webp'],rand);
  return {name,img,characteristics,wounds,fate,skills:skillAdv,keyStats};
}
/** Патч навыков для system.skills: обычный навык — advance; групповой — первая специализация «взята». */
export function skillPatch(skills,schemaSkills={}){
  const out={};
  for(const [k,adv] of Object.entries(skills)){const s=schemaSkills[k];
    if(s?.specialities&&Object.keys(s.specialities).length){const sp=Object.keys(s.specialities)[0];out[k]={specialities:{[sp]:{advance:adv,taken:true}}};}
    else out[k]={advance:adv};}
  return out;
}
