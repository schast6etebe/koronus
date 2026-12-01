// Поле местного боя: высоты клеток, зоны местности и погода. Чистые функции без Foundry.
// Клетки хранятся во флаге сцены `field`: {cells:{"q,r":{h,z}}, weather, source}.

export const HEIGHT_MIN = -4, HEIGHT_MAX = 4;
/** Высоты: 0 — равнина, +1…+3 — холмы и скалы, +4 — горы, −1…−3 — низины и овраги, −4 — каньон. */
export const HEIGHT_LABELS = Object.freeze({
  '-4': 'Каньон', '-3': 'Глубокий овраг', '-2': 'Овраг', '-1': 'Низина', '0': 'Равнина',
  '1': 'Возвышенность', '2': 'Холм', '3': 'Скалы', '4': 'Горы',
});

/**
 * Зоны поля. Эффекты слабые и только на существующих механиках боя:
 * coverBonus — укрытие, movePenalty — лишние клетки движения, blocksSight — перекрывает обзор,
 * enterDamage — урон отряду, который закончил перемещение в зоне.
 */
export const FIELD_ZONES = Object.freeze({
  forest:    { label: 'Лес', color: '#3f6b2f', coverBonus: 1, movePenalty: 1, note: 'укрытие +1, движение −1' },
  thicket:   { label: 'Заросли', color: '#6b8f3a', coverBonus: 1, note: 'укрытие +1' },
  swamp:     { label: 'Болото', color: '#5a6b3c', movePenalty: 2, note: 'движение −2' },
  quicksand: { label: 'Зыбучие пески', color: '#c9a65a', movePenalty: 3, note: 'движение −3' },
  water:     { label: 'Вода', color: '#3a6a9a', movePenalty: 2, note: 'движение −2' },
  ruins:     { label: 'Руины', color: '#857a6f', coverBonus: 2, movePenalty: 1, note: 'укрытие +2, движение −1' },
  craters:   { label: 'Воронки', color: '#6e6152', coverBonus: 1, note: 'укрытие +1' },
  rocks:     { label: 'Валуны', color: '#7d6b5a', coverBonus: 1, movePenalty: 1, note: 'укрытие +1, движение −1' },
  acid:      { label: 'Кислотная лужа', color: '#c8c23a', movePenalty: 1, enterDamage: 3, note: '−3 HP, если закончить движение в зоне' },
  lava:      { label: 'Лава', color: '#e0541c', movePenalty: 1, enterDamage: 6, note: '−6 HP, если закончить движение в зоне' },
  minefield: { label: 'Минное поле', color: '#7a4a3a', enterDamage: 8, note: '−8 HP, если закончить движение в зоне' },
});
export const DAMAGE_ZONES = Object.freeze(Object.keys(FIELD_ZONES).filter(k => FIELD_ZONES[k].enterDamage));

/** Погода — глобальный эффект на всё поле (без дня и ночи). */
export const WEATHER = Object.freeze({
  clear:     { label: 'Ясно', note: 'без эффектов' },
  dust:      { label: 'Пыльная буря', rangePenalty: 2, detectPenalty: 1, note: 'дальность стрельбы −2 (не ниже 1), радиус обнаружения невидимок −1' },
  rain:      { label: 'Ливень', vehicleMove: -1, note: 'движение техники −1' },
  wind:      { label: 'Сильный ветер', longRangePenalty: 1, noFly: true, note: 'дальность 6+ уменьшается на 1; прыжковые ранцы, сервочерепа и ястребы не летают' },
  radiation: { label: 'Радиация', roundDamage: 2, note: 'в начале раунда пехота без защиты от газа теряет 2 HP' },
  warp:      { label: 'Варп-шторм', roundMorale: 2, note: 'в начале раунда все, кроме Хаоса, получают +2 к потере морали' },
  heat:      { label: 'Зной', roundDamage: 1, climate: true, note: 'в начале раунда пехота без костюма для выживания или пустотного костюма теряет 1 HP' },
  frost:     { label: 'Мороз', roundDamage: 1, climate: true, vehicleMove: -1, note: 'в начале раунда пехота без костюма для выживания или пустотного костюма теряет 1 HP; движение техники −1' },
});
/**
 * Временные зоны боя (гранаты, снаряды, мины). Хранятся во флаге сцены `tempZones`:
 * [{id, type, cells:["q,r"], until (последний раунд), side (кто поставил), hidden}].
 */
export const TEMP_ZONES = Object.freeze({
  smoke:    { label: 'Дым', color: '#9aa0a6', coverBonus: 1, blocksSight: true, note: 'перекрывает обзор, укрытие +1' },
  gas:      { label: 'Газ', color: '#8fbf4a', turnDamage: 3, turnMorale: 2, gas: true, note: 'в начале хода или при входе: −3 HP и +2 к потере морали (защита от газа спасает)' },
  fire:     { label: 'Огонь', color: '#e2662a', enterDamage: 3, enterMorale: 3, note: '−3 HP и +3 к потере морали, если закончить движение' },
  mineAP:   { label: 'Мины', color: '#7a4a3a', hidden: true, enterDamage: 8, once: true, note: '−8 HP вошедшему врагу' },
  mineAT:   { label: 'Противотанковая мина', color: '#5a3a2a', hidden: true, enterDamage: 15, vehiclesOnly: true, once: true, note: '−15 HP вошедшей вражеской технике' },
  screamer: { label: 'Крикун', color: '#c9b458', hidden: true, reveal: true, note: 'раскрывает вошедшего невидимку' },
});

export const cellKey = c => `${c.q},${c.r}`;
export const clampHeight = h => Math.max(HEIGHT_MIN, Math.min(HEIGHT_MAX, Math.round(Number(h) || 0)));

/** Шаг между соседними клетками: 'ok', 'climb' (только с кошкой — всё движение) или 'blocked'. */
export function stepAllowed(hFrom, hTo, gear = {}) {
  const diff = (Number(hTo) || 0) - (Number(hFrom) || 0);
  if (Math.abs(diff) <= 1) return 'ok';
  if (diff < 0 && gear.gravChute) return 'ok';
  if (gear.climb) return 'climb';
  return 'blocked';
}
/** Подъём на горы (+4) без страховки: 50% сорваться (−20 HP, остаться ниже). */
export const FALL_CHANCE = 0.5, FALL_DAMAGE = 20;
export const needsBelay = (hFrom, hTo) => (Number(hTo) || 0) >= 4 && (Number(hFrom) || 0) < 4;
/** Стрельба сверху: +1 к дальности и урону; снизу вверх на 2+ уровня: −1 к урону. */
export const heightRangeBonus = (hA, hB) => (Number(hA) || 0) > (Number(hB) || 0) ? 1 : 0;
export function heightDamage(hA, hB) {
  const d = (Number(hA) || 0) - (Number(hB) || 0);
  return d >= 1 ? 1 : d <= -2 ? -1 : 0;
}
/** Клетка между стрелком и целью закрывает обзор, если она выше их обоих. */
export const heightBlocksSight = (hCell, hA, hB) => (Number(hCell) || 0) > Math.max(Number(hA) || 0, Number(hB) || 0);

/** Дальность с погодой (для стрелкового оружия, ближний бой не меняется). */
export function weatherRange(range, weather, melee = false) {
  const w = WEATHER[weather] || WEATHER.clear, r = Math.max(0, Number(range) || 0);
  if (melee || r <= 1) return r;
  let out = r - (w.rangePenalty || 0) - (r >= 6 ? (w.longRangePenalty || 0) : 0);
  return Math.max(1, out);
}

// ---------- генератор ----------
/** Профили местности стратегической карты (ключи strategy/terrain.mjs). */
export const BIOMES = Object.freeze({
  p: { base: 0, hills: 1, maxH: 1, canyon: 0.05, density: 0.10, zones: { thicket: 2, craters: 1, rocks: 1, minefield: 0.3 } },
  d: { base: 0, hills: 0.5, maxH: 1, canyon: 0, density: 0.05, zones: { craters: 2, rocks: 1, minefield: 0.3 } },
  h: { base: 0, hills: 2.5, maxH: 3, canyon: 0.25, density: 0.12, zones: { rocks: 3, craters: 1, thicket: 1 } },
  m: { base: 1, hills: 3.5, maxH: 4, canyon: 0.45, density: 0.10, zones: { rocks: 4, craters: 1 } },
  k: { base: 0, hills: 2, maxH: 3, canyon: 0.9, density: 0.10, zones: { rocks: 3, craters: 1 } },
  f: { base: 0, hills: 0.7, maxH: 1, canyon: 0.05, density: 0.32, zones: { forest: 5, thicket: 3, swamp: 1 } },
  s: { base: -1, hills: 0.3, maxH: 1, canyon: 0, density: 0.32, zones: { swamp: 5, water: 2, quicksand: 1.5, thicket: 1 } },
  g: { base: 0, hills: 0.8, maxH: 1, canyon: 0.1, density: 0.22, zones: { acid: 3, craters: 2, rocks: 1 } },
  u: { base: 0, hills: 0.6, maxH: 2, canyon: 0.05, density: 0.28, zones: { ruins: 5, craters: 2, rocks: 1, minefield: 0.6 } },
  r: { base: 0, hills: 1.2, maxH: 2, canyon: 0.2, density: 0.20, zones: { craters: 2, acid: 1, lava: 1, quicksand: 1 } },
  a: { base: -1, hills: 0.3, maxH: 1, canyon: 0, density: 0.32, zones: { acid: 5, rocks: 1 } },
  l: { base: 0, hills: 1.5, maxH: 2, canyon: 0.2, density: 0.25, zones: { lava: 4, rocks: 2, craters: 1 } },
  o: { base: -1, hills: 0.3, maxH: 1, canyon: 0, density: 0.38, zones: { water: 6, swamp: 1 } },
});
const WEATHER_BY_BIOME = Object.freeze({
  p: { clear: 5, dust: 2, rain: 2, wind: 1 }, d: { clear: 5, dust: 2, rain: 1, wind: 1, heat: 1 },
  h: { clear: 4, wind: 3, dust: 2, rain: 1 }, m: { clear: 3, wind: 4, dust: 1, rain: 1, frost: 2 }, k: { clear: 3, wind: 3, dust: 2 },
  f: { clear: 4, rain: 4, wind: 1 }, s: { clear: 3, rain: 5 }, g: { clear: 3, radiation: 3, dust: 2 },
  u: { clear: 4, dust: 3, radiation: 1 }, r: { clear: 2, warp: 4, radiation: 2 }, a: { clear: 3, radiation: 3 },
  l: { clear: 3, dust: 3, radiation: 1, heat: 3 }, o: { clear: 4, rain: 3, wind: 2 },
});

/** Простой детерминированный генератор случайных чисел (одинаковое поле при одинаковом seed). */
export function rng(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const pick = (rand, weights) => {
  const list = Object.entries(weights || {}).filter(([, w]) => w > 0), total = list.reduce((s, [, w]) => s + w, 0);
  if (!total) return null;
  let x = rand() * total;
  for (const [k, w] of list) { x -= w; if (x <= 0) return k; }
  return list.at(-1)[0];
};

/**
 * Сгенерировать поле.
 * cells — [{key, x, y}] центры клеток в пикселях; size — расстояние между центрами соседних клеток.
 * center — местность гекса битвы, neighbors — местность шести соседних гексов (по кругу); соседи
 * частично заходят на края поля. Края слева и справа (полосы расстановки) остаются ровными и безопасными.
 */
export function generateField(cells, { size = 100, center = 'p', neighbors = [], seed = Date.now(), weather = null } = {}) {
  const rand = rng(seed), out = {};
  if (!cells?.length) return { cells: out, weather: weather || 'clear', seed };
  const xs = cells.map(c => c.x), ys = cells.map(c => c.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, hw = Math.max(1, (maxX - minX) / 2), hh = Math.max(1, (maxY - minY) / 2);
  const biomeKey = k => (BIOMES[k] ? k : 'p');
  const info = cells.map(c => {
    const nx = (c.x - cx) / hw, ny = (c.y - cy) / hh, d = Math.hypot(nx, ny);
    let b = biomeKey(center);
    if (d > 0.45 && neighbors.length) {
      const sector = ((Math.round(Math.atan2(ny, nx) / (Math.PI / 3)) % 6) + 6) % 6;
      const nb = neighbors[sector];
      if (nb && BIOMES[nb] && rand() < Math.min(1, (d - 0.45) / 0.6)) b = nb;
    }
    return { ...c, nx, ny, biome: b, h: BIOMES[b].base, z: null, edge: Math.abs(nx) > 0.78 };
  });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / size;
  // Высоты: холмы-конусы и каньоны-полосы.
  const features = Math.max(3, Math.round(info.length * 0.045));
  for (let n = 0; n < features; n++) {
    const at = info[Math.floor(rand() * info.length)], p = BIOMES[at.biome];
    if (rand() < p.canyon) {
      const ang = rand() * Math.PI, len = 3 + Math.floor(rand() * 6);
      const ex = at.x + Math.cos(ang) * len * size, ey = at.y + Math.sin(ang) * len * size;
      for (const c of info) {
        const t = Math.max(0, Math.min(1, ((c.x - at.x) * (ex - at.x) + (c.y - at.y) * (ey - at.y)) / (((ex - at.x) ** 2 + (ey - at.y) ** 2) || 1)));
        const px = at.x + (ex - at.x) * t, py = at.y + (ey - at.y) * t;
        const d = Math.hypot(c.x - px, c.y - py) / size;
        if (d <= 0.55) c.h = -4; else if (d <= 1.3 && c.h > -2) c.h = Math.min(c.h, -2);
      }
    } else if (rand() < Math.min(1, p.hills / 2)) {
      const peak = 1 + Math.floor(rand() * p.maxH), r = 1.2 + rand() * 2.8;
      for (const c of info) { const d = dist(c, at); if (d <= r) c.h = Math.max(c.h, Math.round(peak * (1 - d / (r + 0.5)) + 0.4)); }
    }
  }
  // Зоны: пятна радиусом до полутора клеток.
  for (const c of info) {
    const p = BIOMES[c.biome];
    if (c.z || rand() >= p.density / 2.2) continue;
    const kind = pick(rand, p.zones);
    if (!kind) continue;
    const r = rand() * 1.6;
    for (const o of info) if (!o.z && dist(o, c) <= r + 0.05) o.z = kind;
  }
  // Полосы расстановки по краям: ровные и безопасные.
  for (const c of info) {
    c.h = clampHeight(c.h);
    if (c.edge) { c.h = Math.max(-1, Math.min(1, c.h)); if (DAMAGE_ZONES.includes(c.z)) c.z = null; }
    if (c.h === -4 && c.z && !['water', 'lava', 'acid'].includes(c.z)) c.z = null;
    if (c.h || c.z) out[c.key] = { h: c.h, ...(c.z ? { z: c.z } : {}) };
  }
  return { cells: out, weather: weather || pick(rand, WEATHER_BY_BIOME[biomeKey(center)] || WEATHER_BY_BIOME.p) || 'clear', seed };
}

/** Цвет клетки для картинки поля: зона или земля, светлее на высоте, темнее в низинах. */
export function cellColor(cell, ground = '#b9ab8a') {
  const base = FIELD_ZONES[cell?.z]?.color || ground;
  const n = parseInt(base.slice(1), 16), h = Number(cell?.h) || 0;
  const k = h >= 0 ? 1 + h * 0.09 : 1 + h * 0.13;
  const ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * k)));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
