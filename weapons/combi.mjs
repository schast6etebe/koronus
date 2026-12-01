// Комбиоружие («Сквозь шторм», 1.03, раздел «Комбиоружие»): разновидность спаренного из двух РАЗНЫХ образцов.
// Объединяются два лёгких (основных) или два пистолета. Главное сохраняет свои характеристики; вторичное (подствольное)
// стреляет только 1/-/- и держит 1 выстрел. Вес = главное + ½ вторичного. Последнее слово — за ведущим.
// Из двух стволов сразу стрелять нельзя: на карточке переключается активный ствол.
// Устройство: запись оружия всегда описывает АКТИВНЫЙ ствол, второй лежит в combi.other — поэтому атака,
// урон, свойства и перезарядка работают как у обычного оружия. Чистые функции.

const BASIC = ['Основное', 'Лёгкое', 'Basic'], PISTOL = ['Пистолет', 'Pistol'];
const familyOf = w => (BASIC.includes(w?.weaponClass) ? 'basic' : PISTOL.includes(w?.weaponClass) ? 'pistol' : null);
// Поля, которые остаются за «корпусом» при смене ствола.
const BODY = ['id', 'carried', 'equipped', 'heldHand', 'combi', 'weight'];
const strip = w => Object.fromEntries(Object.entries(w).filter(([k]) => !BODY.includes(k)));
const num = v => (v == null || v === '' ? null : Number(v) || 0);

export const isCombi = w => Boolean(w?.combi?.other);
export const combiRole = w => (isCombi(w) ? w.combi.role : null);

/** Почему два оружия нельзя объединить (null — можно). */
export function combineError(main, under) {
  if (!main || !under) return 'Выберите два оружия.';
  if (main.id === under.id) return 'Нужно два разных оружия.';
  if (main.kind !== 'ranged' || under.kind !== 'ranged') return 'Комбиоружие — только из стрелкового оружия.';
  if (isCombi(main) || isCombi(under)) return 'Одно из них уже комбиоружие.';
  if (main.natural || under.natural || main.originRow || under.originRow) return 'Встроенное оружие и награды происхождения не объединяются.';
  const a = familyOf(main), b = familyOf(under);
  if (!a || a !== b) return 'По книге объединяются только два лёгких (основных) или два пистолета.';
  return null;
}

/** Объединить: under уходит под ствол main. Возвращает новый список оружия. */
export function combineWeapons(weapons, mainId, underId) {
  const main = weapons.find(w => w.id === mainId), under = weapons.find(w => w.id === underId);
  const err = combineError(main, under); if (err) throw new Error(err);
  const mw = num(main.weight), uw = num(under.weight);
  const weight = mw == null && uw == null ? null : Math.round(((mw || 0) + (uw || 0) / 2) * 100) / 100;
  const other = {
    ...strip(under), mode: 'single', modes: { single: true, semi: false, auto: false },
    ammoMax: 1, ammo: Math.min(1, Number(under.ammo) || 0), reloadRemaining: 0, jammed: false,
  };
  const combi = {
    role: 'main', other, weight,
    restore: { mainWeight: mw, under: { id: under.id, weight: uw, mode: under.mode, modes: under.modes, shots: under.shots, ammoMax: under.ammoMax } },
  };
  const merged = { ...main, weight, combi };
  return weapons.filter(w => w.id !== underId).map(w => (w.id === mainId ? merged : w));
}

/** Переключить активный ствол (главный ↔ подствольный). */
export function swapBarrel(w) {
  if (!isCombi(w)) throw new Error('Это не комбиоружие.');
  const body = Object.fromEntries(BODY.filter(k => k !== 'combi').map(k => [k, w[k]]));
  const other = w.combi.other;
  return { ...other, ...body, weight: w.combi.weight, combi: { ...w.combi, role: w.combi.role === 'main' ? 'under' : 'main', other: strip(w) } };
}

/** Разобрать обратно на два оружия. Возвращает новый список. */
export function splitWeapons(weapons, id) {
  let w = weapons.find(x => x.id === id);
  if (!isCombi(w)) throw new Error('Это не комбиоружие.');
  if (w.combi.role === 'under') w = swapBarrel(w);
  const r = w.combi.restore || {}, ru = r.under || {};
  const main = { ...w, weight: r.mainWeight ?? null };
  delete main.combi;
  const usedIds = new Set(weapons.map(x => x.id));
  const underId = ru.id && !usedIds.has(ru.id) ? ru.id : `${id}-under-${Date.now().toString(36)}`;
  const under = {
    ...w.combi.other, id: underId, carried: true, equipped: false, heldHand: 'rightArm', weight: ru.weight ?? null,
    ...(ru.mode ? { mode: ru.mode } : {}), ...(ru.modes ? { modes: ru.modes } : {}), ...(ru.shots ? { shots: ru.shots } : {}),
    ...(ru.ammoMax != null ? { ammoMax: ru.ammoMax } : {}),
  };
  return weapons.flatMap(x => (x.id === id ? [main, under] : [x]));
}

/** Подпись для карточки. */
export function combiLabel(w) {
  if (!isCombi(w)) return '';
  return w.combi.role === 'main' ? `Комбиоружие · активен главный ствол · подствольный: ${w.combi.other.name}`
    : `Комбиоружие · активен подствольный ствол (1/-/-, 1 выстрел) · главный: ${w.combi.other.name}`;
}
