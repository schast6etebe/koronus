// Особенности НПС из книг → эффекты общего движка (features/model.mjs → featureEffects).
// Только то, что логично применять автоматически; остальное показывается в листе как «не автоматизировано».
const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const base = (s) => norm(s).replace(/\s*\(.*$/, '');
const arg = (s) => (String(s).match(/\(([^()]*)\)/) || [])[1] || '';
const num = (s) => { const m = String(s).match(/\((\d+)\)/g); return m ? Number(m[m.length - 1].replace(/\D/g, '')) : null; };

// Базовая книга RT, табл. 9-9 и 14-2.
export const SIZE_BY_NAME = Object.freeze({ 'крошечный': 1, 'маленький': 2, 'небольшой': 3, 'средний': 4, 'крупный': 5, 'большой': 6, 'большое': 6, 'огромный': 7, 'огромное': 7, 'громадный': 8, 'колоссальный': 9, 'титанический': 10 });

export function sizeOf(traits) {
  const t = (traits || []).find((x) => base(x) === 'размер');
  if (!t) return null;
  const n = num(t);
  if (n && n >= 1 && n <= 10) return n;
  const word = norm(arg(t)).split(' ')[0];
  return SIZE_BY_NAME[word] ?? null;
}
export function fearOf(traits) {
  return Math.max(0, ...(traits || []).filter((x) => base(x) === 'страх').map((x) => Math.min(4, num(x) || 1)));
}
export function regenerationOf(traits) {
  const t = (traits || []).find((x) => base(x) === 'регенерация');
  return t ? Math.max(1, num(t) || 1) : 0;
}

const FROM_BEYOND = ['fear', 'pinning', 'pinned', 'insanity', 'mindControl'];
const DAEMON = ['toxic', 'poison', 'disease'];
const MACHINE = ['vacuum', 'gas', 'toxic', 'poison', 'disease', 'breathing'];

/** Автоматизация по базовому названию особенности: что делает в движке. */
export const TRAIT_AUTO = Object.freeze({
  'размер': 'модификатор попадания по существу и к «Скрытности» по табл. размеров',
  'страх': 'тест Страха у противников, которые видят существо (один раз за бой/сцену)',
  'потустороннее': 'иммунитет к Страху, подавлению, безумию и контролю разума',
  'потусторонний': 'иммунитет к Страху, подавлению, безумию и контролю разума',
  'демон': 'иммунитет к ядам, токсинам и болезням; БВ уже учтён в Выносливости',
  'машина': 'иммунитет к вакууму, газам, ядам и болезням; броня уже в зонах',
  'порождение кошмаров': 'иммунитет к Страху, подавлению и безумию',
  'создание варпа': 'иммунитет к Страху, подавлению и безумию',
  'ночное зрение': 'темнота не мешает (как прибор ночного видения)',
  'тёмное зрение': 'темнота не мешает',
  'темное зрение': 'темнота не мешает',
  'регенерация': 'в начале своего хода в бою — тест Выносливости, при успехе снимает раны',
  'сверхъестественная сила': 'бонус Силы по книге', 'сверхъестественная выносливость': 'бонус Выносливости по книге',
  'сверхъестественная ловкость': 'бонус Ловкости по книге', 'сверхъестественное восприятие': 'бонус Восприятия по книге',
  'сверхъестественный интеллект': 'бонус Интеллекта по книге', 'сверхъестественная сила воли': 'бонус Силы воли по книге',
  'сверхъявственная сила': 'бонус Силы по книге',
  'природное оружие': 'оружие записано как природное (нельзя выбить)',
  'улучшенное природное оружие': 'профиль оружия взят из книги',
  'смертоносное природное оружие': 'профиль оружия взят из книги',
  'природная броня': 'броня записана в зоны тела',
  'четвероногое': 'скорость взята из книги', 'летун': 'скорость взята из книги', 'парящее': 'скорость взята из книги',
  'сверхъестественная скорость': 'скорость взята из книги', 'ползучее': 'скорость взята из книги', 'копатель': 'скорость взята из книги'
});
export const traitStatus = (name) => TRAIT_AUTO[base(name)] || null;

/** Эффекты для featureEffects. q — контекст проверки. */
export function npcTraitEffects(actor, q = {}) {
  if (actor?.type !== 'npc') return [];
  const npc = actor.getFlag?.('koronus', 'npc');
  if (!npc || typeof npc !== 'object') return [];
  const traits = Array.isArray(npc.traits) ? npc.traits : [];
  const out = [];
  const add = (name, e) => out.push({ ...e, source: 'npc:' + name, sourceName: name, definitionId: 'npc:' + name + ':' + (e.type) + (e.stat || e.skill || '') });
  const size = sizeOf(traits);
  if (size && size !== 4) {
    add('Размер', { type: 'sizeAdd', value: size - 4 });
    if (q.skill === 'concealment' || q.skill === 'silentMove') add('Размер', { type: 'modifier', skill: q.skill, value: (4 - size) * 10 });
  }
  const names = new Set(traits.map(base));
  const protect = (label, hazards) => add(label, { type: 'protection', hazards });
  if (names.has('потустороннее') || names.has('потусторонний')) protect('Потустороннее', FROM_BEYOND);
  if (names.has('порождение кошмаров') || names.has('создание варпа')) protect('Порождение кошмаров', FROM_BEYOND);
  if (names.has('демон')) protect('Демон', DAEMON);
  if (names.has('машина')) protect('Машина', MACHINE);
  if (names.has('ночное зрение') || names.has('тёмное зрение') || names.has('темное зрение')) add('Ночное зрение', { type: 'vision', mode: 'night', ignoreDarkness: true });
  // Скорость из книги: половинное движение. Полное, натиск и бег движок считает ×2/×3/×6.
  const half = Number(String(npc.speed || '').split('/')[0]);
  if (half > 0) add('Скорость по книге', { type: 'movement', value: half });
  return out;
}

export function npcFearLevel(actor) {
  if (actor?.type !== 'npc') return 0;
  const npc = actor.getFlag?.('koronus', 'npc');
  return fearOf(Array.isArray(npc?.traits) ? npc.traits : []);
}
export function npcRegeneration(actor) {
  if (actor?.type !== 'npc') return 0;
  const npc = actor.getFlag?.('koronus', 'npc');
  return regenerationOf(Array.isArray(npc?.traits) ? npc.traits : []);
}
