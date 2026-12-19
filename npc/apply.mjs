// Шаблоны НПС: чистая логика (без Foundry) — что выбрать и что записать в лист.
// Шаблон = строка из книги (профиль) или «надстройка» (вариант Колониста). Можно накладывать несколько.
export const STATS = Object.freeze(['ws', 'bs', 's', 't', 'ag', 'int', 'per', 'wp', 'fel']);
export const STAT_NAMES = Object.freeze({ ws: 'ББ', bs: 'ДБ', s: 'Сил', t: 'Вын', ag: 'Лов', int: 'Инт', per: 'Вос', wp: 'СВ', fel: 'Тов' });
export const STAT_FULL = Object.freeze({ ws: 'Ближний бой', bs: 'Дальний бой', s: 'Сила', t: 'Выносливость', ag: 'Ловкость', int: 'Интеллект', per: 'Восприятие', wp: 'Сила воли', fel: 'Товарищество' });
export const ZONES = Object.freeze(['head', 'body', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg']);
export const BOOKS = Object.freeze({ base: 'Базовая книга', bes: 'Бестиарий Коронуса', bm: 'Чёрные рынки', ow: 'Only War: Враги Империума' });

export const emptyNpc = () => ({ templates: [], skills: [], talents: [], traits: [], speed: '', tb: '', gear: '', armorText: '', notes: [], variance: false });

/** Нормализация старых/пустых данных флага. */
export function readNpc(raw) {
  const base = emptyNpc();
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    ...base, ...src,
    templates: Array.isArray(src.templates) ? src.templates : [],
    skills: Array.isArray(src.skills) ? src.skills : [],
    talents: Array.isArray(src.talents) ? src.talents : [],
    traits: Array.isArray(src.traits) ? src.traits : [],
    notes: Array.isArray(src.notes) ? src.notes : [],
    variance: Boolean(src.variance)
  };
}

const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const skillKey = (s) => `${norm(s.name)}|${norm(s.spec)}`;

/** Обязательные выборы: «Выберите одно» в умении и «либо/или» в оружии. */
export function listChoices(template) {
  const out = [];
  (template.skills || []).forEach((s, i) => {
    if (/выберите/i.test(s.spec || '')) out.push({ id: `skill:${i}`, kind: 'skillSpec', label: `${s.name}: специализация`, text: true });
  });
  (template.weapons || []).forEach((g, i) => {
    if ((g.alts || []).length > 1) out.push({ id: `weapon:${i}`, kind: 'weapon', label: 'Оружие на выбор', options: g.alts.map((a, k) => ({ value: String(k), label: a.name })) });
  });
  return out;
}

/** Случайные ответы для «Случайно» (rnd — функция 0..1). */
export function randomPicks(template, rnd = Math.random) {
  const picks = {};
  for (const c of listChoices(template)) if (c.kind === 'weapon') picks[c.id] = String(Math.floor(rnd() * c.options.length));
  return picks;
}

const cleanSpec = (spec, pick) => (/выберите/i.test(spec || '') ? String(pick || '').trim() || '(укажите)' : spec || '');

function weaponRows(template, picks, newId) {
  const rows = [];
  (template.weapons || []).forEach((g, i) => {
    const alts = g.alts || [];
    if (!alts.length) return;
    const a = alts.length > 1 ? alts[Math.max(0, Math.min(alts.length - 1, Number(picks?.[`weapon:${i}`]) || 0))] : alts[0];
    const ranged = a.kind === 'ranged';
    const natural = !ranged && (template.traits || []).some((t) => /Природное оружие/i.test(t));
    rows.push({
      id: newId(), name: a.name.charAt(0).toUpperCase() + a.name.slice(1), kind: ranged ? 'ranged' : 'melee', blade: false, carried: true, equipped: true,
      weaponClass: a.weaponClass === 'Лёгкое' ? 'Основное' : a.weaponClass || (ranged ? 'Основное' : 'Холодное'), damage: a.damage, damageType: a.damageType, penetration: a.penetration || 0,
      range: ranged ? a.range : 1, rate: a.rate,
      modes: { single: true, semi: Number((a.rate || '').split('/')[1]) > 0, auto: Number((a.rate || '').split('/')[2]) > 0 },
      shots: { single: 1, semi: Math.max(1, Number((a.rate || '').split('/')[1]) || 3), auto: Math.max(1, Number((a.rate || '').split('/')[2]) || 10) },
      mode: 'single', ammo: a.ammoMax || 0, ammoMax: a.ammoMax || 0, reload: a.reload || 0,
      traits: [...(a.traits || [])], natural: natural || (!ranged && /кулак|когт|зуб|клык|щупальц|хвост|укус|клюв|шип/i.test(a.name)), trained: true,
      notes: [a.notes, `Из шаблона «${template.name}» (${BOOKS[template.bookKey] || template.book})`].filter(Boolean).join('. ')
    });
  });
  return rows;
}

function armorFrom(zones) {
  return Object.fromEntries(ZONES.map((z) => [z, { name: '', rating: Number(zones?.[z]) || 0, primitive: false, warded: false }]));
}

/** Множитель сверххарактеристики → прибавка в флаге unnaturalExtra (бонус = Сил/10 × (1+extra)). */
export function unnaturalExtra(value, bonus) {
  const tens = Math.floor((Number(value) || 0) / 10);
  if (!tens || !bonus || bonus <= tens) return 0;
  return Math.round(((bonus + 0.001) / tens - 1) * 1000) / 1000;
}

function mergeSkills(list, add) {
  const map = new Map(list.map((s) => [skillKey(s), s]));
  for (const s of add) {
    const k = skillKey(s), prev = map.get(k);
    if (!prev || (s.bonus || 0) >= (prev.bonus || 0)) map.set(k, s);
  }
  return [...map.values()];
}
const mergeNames = (list, add) => {
  const seen = new Set(list.map(norm));
  return [...list, ...add.filter((n) => !seen.has(norm(n)) && seen.add(norm(n)))];
};

/**
 * current = { characteristics:{key:{base,...}}, wounds:{value,max}, npc, combat:{weapons,armor...}, unnaturalExtra }
 * Возвращает { update, npc, summary } — update готов для actor.update().
 */
export function applyTemplate(current, template, picks = {}, { newId = () => Math.random().toString(36).slice(2, 12) } = {}) {
  const full = template.kind !== 'overlay';
  const npc = full ? emptyNpc() : readNpc(current.npc);
  if (full) npc.variance = readNpc(current.npc).variance;
  const update = {};
  const summary = [];
  const skills = (template.skills || []).map((s, i) => ({ name: s.name, spec: cleanSpec(s.spec, picks[`skill:${i}`]), char: s.char || null, bonus: s.bonus || 0 }));

  // Характеристики
  const stats = full ? template.stats : template.setStats;
  const unnatural = {};
  for (const k of STATS) {
    const v = stats?.[k];
    if (full) {
      update[`system.characteristics.${k}.base`] = v == null ? 0 : v;
      update[`system.characteristics.${k}.advance`] = 0;
      update[`system.characteristics.${k}.modifier`] = 0;
      unnatural[k] = unnaturalExtra(v, template.unnatural?.[k]);
    } else if (v != null) {
      update[`system.characteristics.${k}.base`] = v;
      const prevAdv = Number(current.characteristics?.[k]?.advance) || 0, prevMod = Number(current.characteristics?.[k]?.modifier) || 0;
      if (prevAdv) update[`system.characteristics.${k}.advance`] = 0;
      if (prevMod) update[`system.characteristics.${k}.modifier`] = 0;
    }
  }
  if (full) update['flags.koronus.unnaturalExtra'] = unnatural;
  if (full) {
    const absent = STATS.filter((k) => stats?.[k] == null).map((k) => STAT_FULL[k]);
    if (absent.length) npc.notes.push(`Нет характеристик: ${absent.join(', ')} (в книге «–»).`);
  }

  // Раны и скорость
  const wounds = template.wounds;
  if (wounds) { update['system.wounds.max'] = wounds; update['system.wounds.value'] = wounds; }
  if (full) { npc.speed = template.speed || ''; npc.tb = template.tb || ''; }

  // Умения, таланты, особенности
  npc.skills = full ? mergeSkills([], skills) : mergeSkills(npc.skills, skills);
  npc.talents = full ? mergeNames([], template.talents || []) : mergeNames(npc.talents, template.talents || []);
  npc.traits = full ? mergeNames([], template.traits || []) : mergeNames(npc.traits, template.traits || []);
  if (template.gear) npc.gear = full || !npc.gear ? template.gear : `${npc.gear}; ${template.gear}`;
  for (const n of template.notes || []) npc.notes.push(n);
  if (template.armorText && !Object.keys(template.armor || {}).length && !/^нет/i.test(template.armorText)) npc.notes.push(`Броня по книге: ${template.armorText} — не автоматизировано.`);
  if (template.powers) npc.notes.push(`Психические приёмы: ${template.powers} — не автоматизировано.`);
  if (template.psy) npc.notes.push(`Пси-рейтинг: ${template.psy}.`);
  const extraWeapons = (template.weaponsRaw || '') && !(template.weapons || []).length ? template.weaponsRaw : '';
  if (extraWeapons) npc.notes.push(`Оружие по книге: ${extraWeapons} — не автоматизировано.`);
  if ((template.traits || []).length || (template.talents || []).length) npc.notes.push('Таланты и особенности записаны списком; их эффекты, кроме сверххарактеристик, не автоматизированы — смотрите правила в книге.');
  npc.notes = [...new Set(npc.notes)];
  npc.templates = full ? [{ id: template.id, name: template.name, book: BOOKS[template.bookKey] || template.book, page: template.page || null }]
    : [...npc.templates, { id: template.id, name: template.name, book: BOOKS[template.bookKey] || template.book, page: template.page || null, overlay: true }];

  // Оружие и броня
  const combat = current.combat || {};
  const newWeapons = weaponRows(template, picks, newId);
  const weapons = full ? newWeapons : [...(combat.weapons || []), ...newWeapons];
  const zones = full ? template.armor : { ...(Object.fromEntries(ZONES.map((z) => [z, combat.armor?.[z]?.rating || 0]))), ...(template.armor || {}) };
  update['flags.koronus.combatData'] = { ...combat, weapons, armor: armorFrom(zones) };
  update['flags.koronus.npc'] = npc;
  if (template.armorText) npc.armorText = full ? template.armorText : `${npc.armorText || ''}${npc.armorText ? '; ' : ''}${template.armorText}`;
  summary.push(`${template.name}: ${full ? 'профиль заменён' : 'добавлено поверх'}`);
  return { update, npc, summary };
}

/** Небольшой разброс для токенов-копий: ±5 к ББ/ДБ и ±10% ран. */
export function varianceFor(actorData, rnd = Math.random) {
  const out = {};
  for (const k of ['ws', 'bs']) {
    const base = Number(actorData.characteristics?.[k]?.base) || 0;
    if (base > 0) out[`system.characteristics.${k}.base`] = Math.max(1, base + (Math.floor(rnd() * 3) - 1) * 5);
  }
  const max = Number(actorData.wounds?.max) || 0;
  if (max >= 5) {
    const w = Math.max(1, Math.round(max * (0.9 + rnd() * 0.2)));
    out['system.wounds.max'] = w; out['system.wounds.value'] = w;
  }
  return out;
}

export function filterTemplates(list, { book = '', query = '' } = {}) {
  const words = norm(query).split(' ').filter(Boolean);
  return list.filter((t) => (!book || t.bookKey === book) && words.every((w) => norm(`${t.name} ${t.overlayOf || ''}`).includes(w)));
}
