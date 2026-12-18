// Откуда каждая дисциплина: книга и страницы (номера печатных страниц русских изданий; сверено по оглавлениям PDF).
export const BOOKS = Object.freeze({
  base: 'Базовая книга правил RU 1.03.01',
  storm: 'Сквозь шторм RU 1.03',
  warp: 'Руководство по силам Варпа RU 1.03',
  orks: 'Руководство по персонажам-оркам',
});
/** Страницы: у «Руководства по персонажам-оркам» номера взяты по порядку страниц файла (печатных номеров в файле нет). */
export const DISCIPLINE_SOURCES = Object.freeze({
  telepathy: [['base', 'стр. 160–165 (табл. 6-4…6-8)'], ['storm', 'стр. 178']],
  divination: [['base', 'стр. 166–168 (табл. 6-9…6-14)'], ['storm', 'стр. 179']],
  telekinesis: [['base', 'стр. 169–170 (табл. 6-15)'], ['storm', 'стр. 180']],
  theosophy: [['storm', 'стр. 181–183']],
  waaagh: [['orks', 'стр. 39–41 (табл. 1-11), правила выплеска силы — стр. 36–38']],
  voidChill: [['warp', 'стр. 81–83']],
  guardianship: [['warp', 'стр. 84–87']],
  renegade: [['warp', 'стр. 88–100']],
  eldarWarlock: [['warp', 'стр. 108–109 (табл. 5-2)']],
  eldarFarseer: [['warp', 'стр. 110–111 (табл. 5-6)']],
  eldarVoidseer: [['warp', 'стр. 112–114 (табл. 5-7)']],
  rakgol: [['warp', 'стр. 120']],
  daemonic: [['warp', 'стр. 126–127 (табл. 5-10)']],
});
const BOOK_BY_POWER_SOURCE = [[/шторм/i, 'storm'], [/Варпа/i, 'warp'], [/орк/i, 'orks']];
export const bookKeyOf = source => BOOK_BY_POWER_SOURCE.find(([re]) => re.test(String(source || '')))?.[1] || 'base';
/** «Книга, стр. …; Книга, стр. …» для списка и подсказок. */
export const disciplineSourceText = id => (DISCIPLINE_SOURCES[id] || []).map(([b, p]) => `${BOOKS[b]}, ${p}`).join('; ');
/** Источник для карточки конкретного приёма: книга приёма и страницы его дисциплины в этой книге. */
export function powerSourceText(power) {
  const key = bookKeyOf(power?.source), list = DISCIPLINE_SOURCES[power?.discipline] || [];
  const hit = list.find(([b]) => b === key) || list[0];
  return hit ? `${BOOKS[hit[0]]}, ${hit[1]}` : String(power?.source || BOOKS.base);
}
