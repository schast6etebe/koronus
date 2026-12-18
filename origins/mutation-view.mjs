// Мутации на листе: значки, подписи источника и состояние автоматизации. Чистые функции.
export const MUTATION_ICONS = Object.freeze({
  'Гротеск': 'fa-face-grimace', 'Прочная шкура': 'fa-shield', 'Калека': 'fa-crutch', 'Не зная боли': 'fa-heart-pulse', 'Громила': 'fa-dumbbell',
  'Ночник': 'fa-moon', 'Отупление': 'fa-brain', 'Изуродованные руки': 'fa-hand', 'Ядовитая кровь': 'fa-droplet', 'Здоровяк': 'fa-weight-hanging',
  'Чудной': 'fa-circle-question', 'Жуткое уродство': 'fa-skull', 'Звероподобие': 'fa-paw', 'Умственная деградация': 'fa-brain', 'Истерзанное тело': 'fa-bone',
  'Когти и клыки': 'fa-tooth', 'Трупоед': 'fa-skull-crossbones', 'Богохульная плоть': 'fa-eye', 'Яд': 'fa-flask', 'Нечеловеческая мощь': 'fa-hand-fist',
  'Лишние руки': 'fa-hands', 'Червь': 'fa-worm', 'Гость из кошмара': 'fa-ghost', 'Податливость': 'fa-wand-sparkles', 'Крылья': 'fa-dove',
  'Раздутое тело': 'fa-circle', 'Порождение тьмы': 'fa-hat-wizard', 'Едкая желчь': 'fa-vial', 'Отродье Ада': 'fa-fire',
});
const BY_WORD = [[/глаз|зрени/i, 'fa-eye'], [/палец|пальц|когт|клык|зуб/i, 'fa-tooth'], [/кож|шкур/i, 'fa-shield'], [/рук|конечност/i, 'fa-hand'], [/кров|яд/i, 'fa-droplet']];
export function mutationIcon(name) {
  const n = String(name || '').replace(/^Мутация навигатора: /, '');
  return MUTATION_ICONS[n] || BY_WORD.find(([re]) => re.test(n))?.[1] || 'fa-dna';
}
const STATUS_TONE = { 'Автоматический эффект': 'ok', 'Частичный эффект': 'warn' };
const TS = { ok: 'auto', warn: 'partial', dim: 'pending' };
/** Дополняет запись мутации данными для карточки. */
export function decorateMutation(m) {
  const source = m.navigator ? 'Навигатор' : m.origin ? 'Происхождение' : m.manual ? 'Вручную' : '';
  return { ...m, icon: mutationIcon(m.name), source, tone: STATUS_TONE[m.status] || 'dim', ts: TS[STATUS_TONE[m.status] || 'dim'], short: String(m.detail || '').length > 150 ? String(m.detail).slice(0, 147).trimEnd() + '…' : String(m.detail || '') };
}
