// Общий выбор предмета из каталога: поиск, фильтры со счётчиками, «только то, чего нет». Чистые функции.
const lower = (s) => String(s ?? "").toLocaleLowerCase("ru");
/** entries: [{id,name,facets:{ключ:значение},searchText?}] */
export function prepare(entries) {
  return entries.map((entry, index) => ({
    index, entry,
    searchText: lower(`${entry.name} ${Object.values(entry.facets || {}).join(" ")} ${entry.description || ""}`),
  }));
}
export function filterPicker(rows, { query = "", facets = {}, missing = false, owned = {} } = {}) {
  const words = lower(query).split(/\s+/).filter(Boolean);
  return rows
    .filter(({ entry, searchText }) => {
      for (const [key, value] of Object.entries(facets)) if (value && entry.facets?.[key] !== value) return false;
      if (missing && owned[entry.id]) return false;
      return words.every((w) => searchText.includes(w));
    })
    .sort((a, b) => a.entry.name.localeCompare(b.entry.name, "ru"));
}
/** Для каждого фильтра: значения и число подходящих позиций с учётом остальных фильтров. */
export function facetCounts(rows, keys, state = {}) {
  const result = {};
  for (const key of keys) {
    const map = new Map();
    for (const { entry } of filterPicker(rows, { ...state, facets: { ...state.facets, [key]: "" } })) {
      const v = entry.facets?.[key];
      if (v) map.set(v, (map.get(v) || 0) + 1);
    }
    result[key] = [...map.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]), "ru")).map(([value, n]) => ({ value, n }));
  }
  return result;
}
/** Только для проверки видимости карточек имущества по строке поиска. */
export const matchesText = (text, query) => {
  const words = lower(query).split(/\s+/).filter(Boolean), t = lower(text);
  return words.every((w) => t.includes(w));
};
