// Умения из книг (RT, Бестиарий, Чёрные рынки, Only War) → ключи умений системы и их специализаций.
// Если подходящего умения нет — проверка по характеристике с бонусом (см. npc/apply.mjs).
const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[«».]/g, '').replace(/\s+/g, ' ').trim();

const SKILLS = {
  'бдительность': 'awareness', 'бартер': 'barter', 'кутеж': 'carouse', 'обаяние': 'charm', 'лазанье': 'climb', 'лазание': 'climb',
  'командование': 'command', 'скрытность': 'concealment', 'скрытость': 'concealment', 'гибкость': 'contortionist', 'гибкость тела': 'contortionist', 'побег': 'contortionist',
  'обман': 'deceive', 'маскировка': 'disguise', 'уклонение': 'dodge', 'уклоннее': 'dodge', 'оценка': 'evaluate', 'азартные игры': 'gamble',
  'сбор информации': 'inquiry', 'расследование': 'inquiry', 'запугивание': 'intimidate', 'логика': 'logic', 'проницательность': 'scrutiny', 'поиск': 'search',
  'бесшумный шаг': 'silentMove', 'бесшумность': 'silentMove', 'плаванье': 'swim', 'плавание': 'swim',
  'акробатика': 'acrobatics', 'треп': 'blather', 'химика': 'chemUse', 'химия': 'chemUse', 'торговля': 'commerce', 'подрывное дело': 'demolitions',
  'допрос': 'interrogation', 'воззвание': 'invocation', 'грамотность': 'literacy', 'медика': 'medicae', 'медицина': 'medicae',
  'психическое чутье': 'psyniscience', 'пси-чутье': 'psyniscience', 'безопасность': 'security', 'слежка': 'shadowing', 'ловкость рук': 'sleightOfHand',
  'выживание': 'survival', 'пользование техники': 'techUse', 'пользование техникой': 'techUse', 'выслеживание': 'tracking', 'звероводство': 'wrangling',
  'языкознание': 'speakLanguage', 'язык': 'speakLanguage', 'вождение': 'drive', 'пилотирование': 'pilot', 'навигация': 'navigation', 'исполнитель': 'performer',
  'тайный язык': 'secretTongue', 'шифры': 'ciphers', 'ремесло': 'trade', 'обыденное знание': 'commonLore', 'ученое знание': 'scholasticLore', 'запретное знание': 'forbiddenLore'
};

// Only War: «Атлетика» = Лазанье + Плаванье, «Управление» = Вождение/Пилотирование.
const SPLIT = { 'атлетика': ['climb', 'swim'] };

const SPECS = {
  speakLanguage: { 'низкий готический': 'lowGothic', 'низкий готик': 'lowGothic', 'высокий готический': 'highGothic', 'высокий готик': 'highGothic', 'эльдарский': 'eldar', 'орочий': 'ork', 'круутский': 'kroot', 'язык тау': 'tau', 'тау': 'tau', 'технолингва': 'technalingua', 'эксплораторский двоичный': 'exploratorBinary', 'жаргон пустотников': 'shipDialect', 'пустотный жаргон': 'shipDialect', 'жаргон вольных торговцев': 'tradersCant', 'ульевое наречие': 'hiveDialect' },
  drive: { 'наземная техника': 'groundVehicle', 'наземный транспорт': 'groundVehicle', 'глиссеры': 'skimmerHover', 'шагоходы': 'walker' },
  pilot: { 'космические суда': 'spacecraft', 'прыжковый ранец': 'personal', 'реактивный ранец призраков': 'personal', 'крылья пикирующих ястребов': 'personal', 'крылья ястребов': 'personal', 'воздушная техника': 'flyers', 'воздушный транспорт': 'flyers', 'возд техника': 'flyers', 'воздушна техника': 'flyers', 'интерфейсные суда': 'flyers' },
  navigation: { 'звездная': 'stellar', 'планетарная': 'surface', 'варп': 'warp' },
  secretTongue: { 'вольные торговцы': 'rogueTrader', 'военные': 'military', 'флот': 'navy', 'нижние палубы': 'underdeck' },
  ciphers: { 'вольные торговцы': 'rogueTrader', 'преступный мир': 'underworld' },
  trade: { 'оружейник': 'armourer', 'эксплоратор': 'explorator', 'корабел': 'shipwright', 'пустоход': 'voidfarer', 'купец': 'merchant', 'предсказатель': 'soothsayer', 'повар': 'cook', 'лингвист': 'linguist', 'археолог': 'archaeologist', 'химик': 'chymist', 'астрограф': 'astrographer', 'криптограф': 'cryptographer' },
  commonLore: { 'империум': 'imperium', 'имперский флот': 'imperialNavy', 'война': 'war', 'орки': 'orks', 'навис нобилите': 'navisNobilite', 'администратум': 'administratum', 'экклезиархия': 'ecclesiarchy', 'адептус арбитрес': 'adeptusArbites', 'адептус арбитес': 'adeptusArbites', 'имперская вера': 'imperialCreed', 'имперское кредо': 'imperialCreed', 'имперская гвардия': 'imperialGuard', 'техника': 'tech', 'культ машины': 'cultMechanicus', 'адептус механикус': 'cultMechanicus', 'пространство коронус': 'koronusExpanse', 'простор коронус': 'koronusExpanse', 'преступный мир': 'underworld', 'империя тау': 'tauEmpire', 'адептус астра телепатика': 'adeptusAstraTelepathica' },
  scholasticLore: { 'астромантия': 'astromancy', 'звери': 'beasts', 'философия': 'philosophy', 'архаика': 'archaic', 'бюрократия': 'bureaucracy', 'химия': 'chymistry', 'криптология': 'cryptology', 'геральдика': 'heraldry', 'имперская вера': 'imperialCreed', 'правосудие': 'judgement', 'легенды': 'legend', 'нумерология': 'numerology', 'оккультизм': 'occult', 'тактика империалис': 'tacticaImperialis', 'империя тау': 'tauEmpire' },
  forbiddenLore: { 'демонология': 'daemonology', 'демоны': 'daemonology', 'варп': 'warp', 'ксеносы': 'xenos', 'навигаторы': 'navigators', 'археотех': 'archeotech', 'адептус механикус': 'adeptusMechanicus', 'ересь': 'heresy', 'мутанты': 'mutants', 'пираты': 'pirates', 'псайкеры': 'psykers' }
};

function driveKey(spec) {
  const s = norm(spec);
  return /возд|лета|косм|ранец|крыл/.test(s) ? 'pilot' : 'drive';
}

/**
 * name — название умения из книги, spec — одна специализация (или '').
 * Возвращает [{key, sub}] (sub — ключ специализации или null) либо [] если умения в системе нет.
 * Нераспознанная специализация группового умения: {key, sub:null, unknownSpec:true}.
 */
export function mapSkill(name, spec = '') {
  const n = norm(name);
  if (SPLIT[n]) return SPLIT[n].map((key) => ({ key, sub: null }));
  let key = SKILLS[n];
  if (n === 'управление') key = driveKey(spec);
  if (!key) return [];
  const table = SPECS[key];
  if (!table) return [{ key, sub: null }];
  if (!spec) return [{ key, sub: null, unknownSpec: true }];
  const sub = table[norm(spec)];
  return [{ key, sub: sub || null, unknownSpec: !sub }];
}

export const SKILL_KEYS = Object.freeze([...new Set(Object.values(SKILLS))]);
