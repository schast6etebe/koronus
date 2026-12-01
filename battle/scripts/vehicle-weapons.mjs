// Второстепенное оружие техники (своё правило по «Только война»): 1–2 слота (корпус, спонсоны),
// в каждом — выбор из вариантов по лору; два слота не могут быть одинаковыми.
// Основное оружие стоит 2 ОД, второстепенное — 1 ОД; каждое стреляет раз за ход.
// Урон второстепенного: d10 + треть мощи машины + бонус оружия по таблице; сила — в особенностях оружия.
import { findWeapon } from './army-weapons.mjs';

const HB = 'Тяжёлый болтер', HF = 'Тяжёлый огнемёт', LC = 'Лаз-пушка', HS = 'Тяжёлый стаббер';
const RUSS = [[HB, LC, HF], [HB, 'Плазменная пушка', 'Мульти-мельта']];
export const VEHICLE_SECONDARY = Object.freeze({
  // Империум и династии
  'rt-chimera': [[HB, HF]], 'rt-russ': RUSS, 'rt-vanquisher': RUSS, 'rt-demolisher': RUSS,
  'rt-baneblade': [['Спаренный тяжёлый болтер'], [LC, HB]], 'rogal-wrath-ram': [['Спаренный тяжёлый болтер'], [LC, HB]],
  'manibeg-howling-wolves': RUSS,
  // «Стальной Бастион» (Расчёт и Баллистика): второе оружие пехоты — выбор в проекте.
  'rogal-steel-bastion': [[HB, 'Штурм-болтер', LC, 'Мульти-мельта']], 'carreon-roaming-jackals': [[HS, 'Огнемёт']],
  'rt-basilisk': [[HB, HF]], 'rt-hydra': [[HB]], 'rt-cerberus': [[HB]], 'rt-sentinel': [['Охотник-убийца']],
  'rt-fighter': [['Ракетница (крак)']], 'rt-bomber': [[HS, HB]], 'rt-lander': [[HB]],
  'rel-astartes-dread': [[HF, 'Штурм-болтер']], 'astartes-dread': [[HF, 'Штурм-болтер']],
  // Механикус
  'mech-onager': [[HS, 'Огнемёт']], 'mech-kastelan': [[HF]],
  // Хаос
  'chaos-cargo8': [[HS, 'Огнемёт']], 'chaos-sentry': [[HS, 'Огнемёт']], 'chaos-helbrute': [['Силовой кулак', HF]],
  'chaos-eater-dropship': [[HB]], 'chaos-defiler': [[HB, HF], ['Силовая клешня']], 'chaos-hellblade': [[HB]],
  'chaos-helltalon': [['Ракетница (крак)']], 'chaos-steel-devil': [[HB, HF]], 'chaos-soulgrinder': [[HB, HF], ['Силовая клешня']],
  'chaos-tormentor-devil': [[HB, HF], ['Мульти-мельта', LC]], 'chaos-dragon': [[HF, HB]],
  // Орки
  'ork-trukk': [['Большая шута', 'Рокит-ланча']], 'ork-buggy': [['Большая шута', 'Рокит-ланча']], 'ork-wartruck': [['Большая шута', 'Рокит-ланча']],
  'ork-battlewagon': [['Большая шута', 'Рокит-ланча'], ['Бёрна', 'Кустом мега-бласта']], 'ork-grot-tanks': [['Большая шута', 'Рокит-ланча']],
  'ork-boebanka': [['Большая шута', 'Рокит-ланча']], 'ork-deff-dread': [['Бёрна', 'Рокит-ланча']], 'ork-squiggoth': [['Большая шута']],
  'ork-gorkanaft': [['Большая шута', 'Рокит-ланча'], ['Бёрна', 'Силовая клешня']], 'ork-stompa': [['Большая шута', 'Рокит-ланча'], ['Бёрна', 'Кустом мега-бласта']],
  'ork-gargant': [['Большая шута', 'Рокит-ланча'], ['Бёрна', 'Кустом мега-бласта']], 'ork-dakkajet': [['Рокит-ланча']],
  'ork-burna-bommer': [['Большая шута']], 'ork-blitza-bommer': [['Большая шута']],
});
/** Слоты и варианты для шаблона: [[имена]]. */
export const secondarySlots = templateId => VEHICLE_SECONDARY[templateId] || [];
/** Набор по умолчанию: первый вариант каждого слота, без повторов. */
export function defaultSecondary(templateId) {
  const out = [];
  for (const opts of secondarySlots(templateId)) { const n = opts.find(x => !out.includes(x)); if (n) out.push(n); }
  return out;
}
/** Проверка выбора; ошибки — текстом, иначе исправленный список. */
export function validateSecondary(templateId, chosen) {
  const slots = secondarySlots(templateId), list = (chosen || []).map(String).slice(0, slots.length);
  if (!slots.length) return { list: [], error: null };
  const out = [];
  for (let i = 0; i < slots.length; i++) {
    const n = list[i] && slots[i].includes(list[i]) ? list[i] : slots[i].find(x => !out.includes(x));
    if (out.includes(n)) return { list: defaultSecondary(templateId), error: 'Два слота второстепенного оружия не могут быть одинаковыми.' };
    out.push(n);
  }
  return { list: out, error: list.some((n, i) => n && !slots[i].includes(n)) ? 'Такого варианта нет для этой машины.' : null };
}
/** Случайный выбор (рулетка Хаоса). */
export function randomSecondary(templateId, rand = Math.random) {
  const out = [];
  for (const opts of secondarySlots(templateId)) { const free = opts.filter(x => !out.includes(x)); if (free.length) out.push(free[Math.floor(rand() * free.length) % free.length]); }
  return out;
}
/** Оружие второстепенного слота для боя: числа из таблицы оружия. */
export function secondaryWeapon(name) {
  const w = findWeapon(name);
  return w ? { name: w.name, range: w.range, penetration: w.pen, bonus: w.bonus, secondary: true, ...(w.name === 'Охотник-убийца' ? { once: true } : {}) } : null;
}
/** Отряд, стреляющий из второстепенного слота i: оружие слота и треть мощи. list — слоты с учётом турелей и ракет. */
export function secondaryUnit(u, i, list = u?.secondary) {
  const w = secondaryWeapon(list?.[i]);
  return w ? { ...u, weapon: w, power: Math.floor((Number(u.power) || 0) / 3), secondaryIndex: i } : null;
}

/** Модели Лемана Русса: меняют главное орудие (выбор в проекте — с разрешения ведущего). */
const RUSS_MODELS = Object.freeze([
  { id: 'annihilator', name: 'Аннигилятор', weapon: 'Спаренные лазпушки', note: 'противотанковый: Точное, Плавящее' },
  { id: 'exterminator', name: 'Экстерминатор', weapon: 'Автопушки «Экстерминатор»', note: 'Шквал' },
  { id: 'executioner', name: 'Палач', weapon: 'Плазменная пушка «Палач»', note: 'Площадь, Перегрев' },
  { id: 'punisher', name: 'Каратель', weapon: 'Картечница «Каратель»', note: 'против пехоты: Шквал, Разрывное' },
]);
export const VEHICLE_MODELS = Object.freeze({ 'rt-russ': RUSS_MODELS, 'manibeg-howling-wolves': RUSS_MODELS });
export const modelsOf = templateId => VEHICLE_MODELS[templateId] || [];
/** Главное орудие модели (числа из таблицы оружия) или null — стандартная модель. */
export function modelWeapon(templateId, modelId) {
  const m = modelsOf(templateId).find(x => x.id === modelId); if (!m) return null;
  const w = findWeapon(m.weapon);
  return w ? { name: w.name, range: w.range, penetration: w.pen, bonus: w.bonus } : null;
}
