// Дерево психосил: раскладка по глубине зависимостей, значки, поиск. Чистые функции без Foundry.
export const DISCIPLINE_ICONS = Object.freeze({
  telepathy: 'fa-brain', divination: 'fa-eye', telekinesis: 'fa-hand-sparkles', theosophy: 'fa-cross', waaagh: 'fa-bolt',
  voidChill: 'fa-snowflake', guardianship: 'fa-shield-halved', renegade: 'fa-skull', eldarWarlock: 'fa-wand-sparkles',
  eldarFarseer: 'fa-binoculars', eldarVoidseer: 'fa-circle-nodes', rakgol: 'fa-gears', daemonic: 'fa-fire',
});
const POWER_RULES = [
  [/ужас|вопль|страх|кошмар/i, 'fa-ghost'], [/связь|посыл|сообщен|мысленн.*речь|общен/i, 'fa-comments'],
  [/господ|кукловод|подчин|приказ|принужд|власт/i, 'fa-link'], [/чтен|разум|мысл|зонд|иллюз|обман|внуш/i, 'fa-brain'],
  [/щит|барьер|защит|страж|оплот|покров|опека|ограда/i, 'fa-shield-halved'], [/огонь|огнен|пламя|жар|горен|поджог/i, 'fa-fire'],
  [/холод|мороз|лёд|лед|хлад|стужа|криo|заморож/i, 'fa-snowflake'], [/молни|гроз|шторм|разряд|электр|буря/i, 'fa-bolt'],
  [/левит|полёт|полет|крыл|парен/i, 'fa-feather'], [/сокруш|удар|кулак|давлен|хват|раздав|тяжест|сила/i, 'fa-hand-fist'],
  [/слепот|слеп|омертвл|лишен.*чувств/i, 'fa-eye-slash'], [/видени|прорица|предсказ|предчувств|авгур|таро|будущ|провид/i, 'fa-eye'],
  [/исцел|лечен|благослов|восстанов|спасен/i, 'fa-heart-pulse'], [/демон|тьма|тён|тен|чёрн|черн|проклят|погибел|скверн/i, 'fa-skull'],
  [/изгн|святост|освящ|очищ|молитв|катехизис/i, 'fa-cross'], [/оруж|клинок|меч|копь/i, 'fa-khanda'],
  [/телек|перенос|рывок|толчок/i, 'fa-hand-sparkles'], [/звер|зверь|стая|природ/i, 'fa-paw'], [/дым|туман|мгла|завес/i, 'fa-smog'],
];
export function powerIcon(p) {
  const n = String(p?.name || '');
  return POWER_RULES.find(([re]) => re.test(n))?.[1] || 'fa-wand-magic-sparkles';
}
export const disciplineIcon = id => DISCIPLINE_ICONS[id] || 'fa-wand-magic-sparkles';
/** Глубина приёма: базовый (без требований) — 0, иначе 1 + максимум глубин требований из той же дисциплины. */
export function depthOf(p, byId, memo = {}, stack = new Set()) {
  if (memo[p.id] != null) return memo[p.id];
  if (stack.has(p.id)) return 0;
  stack.add(p.id);
  const parents = (p.prerequisites || []).map(id => byId[id]).filter(x => x && x.discipline === p.discipline);
  const d = parents.length ? 1 + Math.max(...parents.map(x => depthOf(x, byId, memo, stack))) : 0;
  stack.delete(p.id);
  return (memo[p.id] = d);
}
/** Раскладка дерева одной дисциплины: колонки по глубине и связи «требование → приём». */
export function layoutTree(powers, discipline) {
  const list = powers.filter(p => p.discipline === discipline), byId = Object.fromEntries(powers.map(p => [p.id, p])), memo = {};
  const columns = [];
  for (const p of list) { const d = depthOf(p, byId, memo); (columns[d] ??= []).push(p); }
  for (let i = 0; i < columns.length; i++) columns[i] ??= [];
  const edges = [];
  for (const p of list) for (const id of p.prerequisites || []) if (byId[id]?.discipline === discipline) edges.push([id, p.id]);
  return { columns, edges, depth: Math.max(0, columns.length - 1) };
}
/** Поиск по названию и описанию: все слова запроса должны встретиться. */
export function searchPowers(powers, query) {
  const words = String(query || '').toLocaleLowerCase('ru').split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return powers.filter(p => { const t = `${p.name} ${p.description || ''}`.toLocaleLowerCase('ru'); return words.every(w => t.includes(w)); });
}
/** Требования, которых у персонажа нет (id приёмов). */
export const unmetPrereqs = (p, known) => (p?.prerequisites || []).filter(id => !known.has(id));
