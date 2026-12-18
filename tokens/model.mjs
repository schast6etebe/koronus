// Библиотека токенов: чистая модель каталога (без Foundry). Каталог — tokens/catalog.json, картинки — tokens/u/*, tokens/s/*.
export const SHIP_KIND_LABELS = Object.freeze({ ship: 'Корабль', station: 'Станция', object: 'Космический объект' });
export const UNIT_TYPE_ACTOR = Object.freeze({ 'отряд': 'unit', 'техника': 'vehicle' });
export const ACTOR_LABELS = Object.freeze({ npc: 'NPC', unit: 'Отряд', vehicle: 'Техника', acolyte: 'Персонаж игрока', voidship: 'Корабль' });
/** Разворачивает компактный каталог в список записей. */
export function expandCatalog(raw) {
  const units = (raw?.units || []).map(([id, fac, name, type, file]) => ({ id, group: 'unit', fac, sub: '', name, type: type || '', file, label: name, kind: '' }));
  const ships = (raw?.ships || []).map(([id, fac, sub, cls, name, kind, file]) => ({ id, group: 'ship', fac, sub, cls, name, type: SHIP_KIND_LABELS[kind] || '', file, label: cls ? `${cls} «${name}»` : name, kind }));
  return [...units, ...ships];
}
/** Фракции группы с числом записей, по алфавиту. */
export function factionsOf(entries, group) {
  const m = new Map();
  for (const e of entries) if (e.group === group) m.set(e.fac, (m.get(e.fac) || 0) + 1);
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ru')).map(([name, count]) => ({ name, count }));
}
/** Фильтр: группа, фракция (необязательно), все слова запроса в названии, фракции или подпапке. */
export function filterEntries(entries, { group, fac = '', query = '' } = {}) {
  const words = String(query).toLocaleLowerCase('ru').split(/\s+/).filter(Boolean);
  return entries.filter((e) => {
    if (e.group !== group || (fac && e.fac !== fac)) return false;
    const hay = `${e.label} ${e.fac} ${e.sub || ''} ${e.type || ''}`.toLocaleLowerCase('ru');
    return words.every((w) => hay.includes(w));
  });
}
/** Тип листа по умолчанию для создания. */
export function defaultActorType(e) {
  if (e.group === 'ship') return 'voidship';
  return UNIT_TYPE_ACTOR[e.type] || 'npc';
}
export const actorTypesFor = (e) => (e.group === 'ship' ? ['voidship'] : ['npc', 'unit', 'vehicle', 'acolyte']);
