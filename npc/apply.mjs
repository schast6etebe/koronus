// Шаблоны НПС: чистая логика (без Foundry) — что выбрать и что записать в лист.
// Шаблон = профиль из книги (заменяет всё) или «надстройка» (вариант Колониста, накладывается поверх).
// Умения пишутся в system.skills (общий движок проверок), таланты — во flags.koronus.talents
// (их механика уже подключена в talents/model.mjs), особенности — во flags.koronus.npc.traits (npc/traits.mjs).
import { explorer } from '../core/catalog.mjs';
import { mapSkill } from './skill-map.mjs';

export const STATS = Object.freeze(['ws', 'bs', 's', 't', 'ag', 'int', 'per', 'wp', 'fel']);
export const STAT_NAMES = Object.freeze({ ws: 'ББ', bs: 'ДБ', s: 'Сил', t: 'Вын', ag: 'Лов', int: 'Инт', per: 'Вос', wp: 'СВ', fel: 'Тов' });
export const STAT_FULL = Object.freeze({ ws: 'Ближний бой', bs: 'Дальний бой', s: 'Сила', t: 'Выносливость', ag: 'Ловкость', int: 'Интеллект', per: 'Восприятие', wp: 'Сила воли', fel: 'Товарищество' });
export const ZONES = Object.freeze(['head', 'body', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg']);
export const BOOKS = Object.freeze({ base: 'Базовая книга', bes: 'Бестиарий Коронуса', bm: 'Чёрные рынки', ow: 'Only War: Враги Империума' });
const ANY = /выбер|любо|любы|любой/i;

export const emptyNpc = () => ({ templates: [], skills: [], talents: [], traits: [], speed: '', tb: '', gear: '', armorText: '', notes: [], variance: false });

export function readNpc(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const arr = (v) => (Array.isArray(v) ? v : []);
  return { ...emptyNpc(), ...src, templates: arr(src.templates), skills: arr(src.skills), talents: arr(src.talents), traits: arr(src.traits), notes: arr(src.notes), variance: Boolean(src.variance) };
}

const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
const slug = (s) => norm(s).replace(/[^a-zа-я0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const specParts = (spec) => String(spec || '').split(/,\s*/).map((p) => p.trim()).filter(Boolean);

/** Обязательные выборы шаблона: специализации «Выберите одно» / «А или Б», умения «либо…либо», оружие «или». */
export function listChoices(template) {
  const out = [], alts = new Map();
  (template.skills || []).forEach((s, i) => {
    if (s.alt) { if (!alts.has(s.alt)) alts.set(s.alt, []); alts.get(s.alt).push({ s, i }); }
    specParts(s.spec).forEach((p, k) => {
      if (ANY.test(p)) out.push({ id: `spec:${i}:${k}`, kind: 'skillSpec', label: `${s.name}: специализация (${p})`, text: true });
      else if (/\sили\s/.test(p)) out.push({ id: `spec:${i}:${k}`, kind: 'skillSpecPick', label: `${s.name}: специализация`, options: p.split(/\s+или\s+/).map((o) => ({ value: o, label: o })) });
    });
  });
  for (const [alt, rows] of alts) out.push({ id: `alt:${alt}`, kind: 'skillAlt', label: 'Умение на выбор', options: rows.map(({ s, i }) => ({ value: String(i), label: `${s.name}${s.spec ? ` (${s.spec})` : ''}` })) });
  (template.weapons || []).forEach((g, i) => {
    if ((g.alts || []).length > 1) out.push({ id: `weapon:${i}`, kind: 'weapon', label: 'Оружие на выбор', options: g.alts.map((a, k) => ({ value: String(k), label: a.name })) });
  });
  return out;
}

/** Ответы для «Случайно» (rnd — 0..1). Поля ввода специализации остаются пустыми. */
export function randomPicks(template, rnd = Math.random) {
  const picks = {};
  for (const c of listChoices(template)) if (c.options) picks[c.id] = c.options[Math.floor(rnd() * c.options.length)].value;
  return picks;
}

/** Умения шаблона с учётом выборов → [{name,spec,char,bonus}], по одной специализации на строку. */
export function resolveSkills(template, picks = {}) {
  const out = [], chosenAlt = new Map();
  for (const c of listChoices(template)) if (c.kind === 'skillAlt') chosenAlt.set(c.id, String(picks[c.id] ?? c.options[0].value));
  (template.skills || []).forEach((s, i) => {
    if (s.alt && chosenAlt.get(`alt:${s.alt}`) !== String(i)) return;
    const parts = specParts(s.spec);
    if (!parts.length) { out.push({ name: s.name, spec: '', char: s.char || null, bonus: s.bonus || 0 }); return; }
    parts.forEach((p, k) => {
      const pick = String(picks[`spec:${i}:${k}`] || '').trim();
      const spec = ANY.test(p) ? pick || '(укажите)' : /\sили\s/.test(p) ? pick || p.split(/\s+или\s+/)[0] : p;
      out.push({ name: s.name, spec, char: s.char || null, bonus: s.bonus || 0 });
    });
  });
  return out;
}

/** Ступень обучения системы: 1 — обучено, 2 — +10, 3 — +20. */
export const tierOf = (bonus) => Math.max(1, Math.min(3, 1 + Math.floor((Number(bonus) || 0) / 10)));

/** Привязка к умениям системы: строки для листа + обновления system.skills. Нет пары — проверка по характеристике. */
export function skillUpdates(skills, schemaSkills, currentSkills = {}) {
  const update = {}, rows = [];
  const raise = (path, tier, now) => { const v = Math.max(tier, Number(now) || 0, Number(update[path]) || 0); update[path] = Math.min(3, v); };
  for (const s of skills) {
    const placeholder = s.spec === '(укажите)';
    const maps = mapSkill(s.name, placeholder ? '' : s.spec).filter((m) => schemaSkills?.[m.key]);
    const usable = maps.filter((m) => !m.unknownSpec && (!m.sub || schemaSkills[m.key]?.specialities?.[m.sub]));
    if (!usable.length) {
      const group = maps[0]?.key || null;
      rows.push({ ...s, char: s.char || (group ? schemaSkills[group]?.characteristic : null) || 'int', key: null, sub: null });
      continue;
    }
    const tier = tierOf(s.bonus);
    for (const m of usable) {
      const sk = schemaSkills[m.key];
      if (m.sub) {
        raise(`system.skills.${m.key}.specialities.${m.sub}.advance`, tier, currentSkills?.[m.key]?.specialities?.[m.sub]?.advance);
        update[`system.skills.${m.key}.specialities.${m.sub}.taken`] = true;
      } else {
        raise(`system.skills.${m.key}.advance`, tier, currentSkills?.[m.key]?.advance);
        if (s.char && s.char !== sk.characteristic) update[`system.skills.${m.key}.characteristic`] = s.char;
      }
      rows.push({ ...s, char: (!m.sub && s.char) || sk.characteristic, key: m.key, sub: m.sub || null });
    }
  }
  return { update, rows };
}

/** Сброс всех умений к необученным (для полного шаблона). */
export function skillReset(schemaSkills, defaults = explorer().skills) {
  const update = {};
  for (const [key, sk] of Object.entries(schemaSkills || {})) {
    if (Number(sk?.advance)) update[`system.skills.${key}.advance`] = 0;
    const def = defaults[key]?.characteristic;
    if (def && sk?.characteristic && sk.characteristic !== def) update[`system.skills.${key}.characteristic`] = def;
    for (const [sub, sp] of Object.entries(sk?.specialities || {})) {
      if (Number(sp?.advance)) update[`system.skills.${key}.specialities.${sub}.advance`] = 0;
      if (sp?.taken) update[`system.skills.${key}.specialities.${sub}.taken`] = false;
    }
  }
  return update;
}

function weaponRows(template, picks, newId) {
  const rows = [];
  (template.weapons || []).forEach((g, i) => {
    const alts = g.alts || [];
    if (!alts.length) return;
    const a = alts.length > 1 ? alts[Math.max(0, Math.min(alts.length - 1, Number(picks?.[`weapon:${i}`]) || 0))] : alts[0];
    const ranged = a.kind === 'ranged';
    const naturalTrait = (template.traits || []).some((t) => /природное оружие/i.test(t));
    const rate = String(a.rate || '1/-/-').split('/');
    rows.push({
      id: newId(), name: a.name.charAt(0).toUpperCase() + a.name.slice(1), kind: ranged ? 'ranged' : 'melee', blade: false, carried: true, equipped: true,
      weaponClass: a.weaponClass === 'Лёгкое' ? 'Основное' : a.weaponClass || (ranged ? 'Основное' : 'Холодное'), damage: a.damage, damageType: a.damageType, penetration: a.penetration || 0,
      range: ranged ? a.range : 1, rate: a.rate,
      modes: { single: true, semi: Number(rate[1]) > 0, auto: Number(rate[2]) > 0 },
      shots: { single: 1, semi: Math.max(1, Number(rate[1]) || 3), auto: Math.max(1, Number(rate[2]) || 10) },
      mode: 'single', ammo: a.ammoMax || 0, ammoMax: a.ammoMax || 0, reload: a.reload || 0,
      traits: [...(a.traits || [])], trained: true,
      natural: !ranged && (naturalTrait || /кулак|когт|зуб|клык|щупальц|хвост|укус|клюв|шип|жвал|рог|копыт/i.test(a.name)),
      notes: [a.notes, `Из шаблона «${template.name}» (${BOOKS[template.bookKey] || template.book})`].filter(Boolean).join('. ')
    });
  });
  return rows;
}

const armorFrom = (zones) => Object.fromEntries(ZONES.map((z) => [z, { name: '', rating: Number(zones?.[z]) || 0, primitive: false, warded: false }]));

/** Сверххарактеристика: бонус = (Хар/10) × (1 + extra). */
export function unnaturalExtra(value, bonus) {
  const tens = Math.floor((Number(value) || 0) / 10);
  if (!tens || !bonus || bonus <= tens) return 0;
  return Math.round(((bonus + 0.001) / tens - 1) * 1000) / 1000;
}

const mergeNames = (list, add) => {
  const seen = new Set(list.map(norm));
  return [...list, ...add.filter((n) => !seen.has(norm(n)) && seen.add(norm(n)))];
};
export const talentEntry = (name) => ({ id: 'npc-' + slug(name), name, effect: 'none', value: 0, rank: 1, notes: 'Из шаблона НПС' });

/**
 * current = { characteristics, skills (system.skills), talents (flags.koronus.talents), npc, combat }
 * Возвращает { update, npc, summary } для actor.update().
 */
export function applyTemplate(current, template, picks = {}, { newId = () => Math.random().toString(36).slice(2, 12) } = {}) {
  const full = template.kind !== 'overlay';
  const prev = readNpc(current.npc);
  const npc = full ? { ...emptyNpc(), variance: prev.variance } : prev;
  const schemaSkills = current.skills && Object.keys(current.skills).length ? current.skills : explorer().skills;
  const update = {};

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
      if (Number(current.characteristics?.[k]?.advance)) update[`system.characteristics.${k}.advance`] = 0;
      if (Number(current.characteristics?.[k]?.modifier)) update[`system.characteristics.${k}.modifier`] = 0;
    }
  }
  if (full) {
    update['flags.koronus.unnaturalExtra'] = unnatural;
    const absent = STATS.filter((k) => stats?.[k] == null).map((k) => STAT_FULL[k]);
    if (absent.length) npc.notes.push(`Нет характеристик: ${absent.join(', ')} (в книге «–»).`);
  }

  // Раны, скорость, пси-рейтинг
  if (template.wounds) { update['system.wounds.max'] = template.wounds; update['system.wounds.value'] = template.wounds; }
  if (full) { npc.speed = template.speed || ''; npc.tb = template.tb || ''; }
  const psy = Number(String(template.psy || '').match(/\d+/)?.[0]);
  if (psy) update['system.psy.rating'] = psy;
  else if (full) update['system.psy.rating'] = 0;

  // Умения → system.skills
  if (full) Object.assign(update, skillReset(current.skills || {}));
  const { update: su, rows } = skillUpdates(resolveSkills(template, picks), schemaSkills, full ? {} : current.skills);
  Object.assign(update, su);
  const rowKey = (r) => `${norm(r.name)}|${norm(r.spec)}|${r.key || ''}`;
  const merged = new Map((full ? [] : npc.skills).map((r) => [rowKey(r), r]));
  for (const r of rows) { const old = merged.get(rowKey(r)); if (!old || (r.bonus || 0) >= (old.bonus || 0)) merged.set(rowKey(r), r); }
  npc.skills = [...merged.values()];

  // Таланты → flags.koronus.talents
  const oldTalents = current.talents && typeof current.talents === 'object' ? current.talents : {};
  const newTalents = Object.fromEntries((template.talents || []).map((n) => { const t = talentEntry(n); return [t.id, t]; }));
  if (full) for (const id of Object.keys(oldTalents)) if (!newTalents[id]) update[`flags.koronus.talents.-=${id}`] = null;
  for (const [id, t] of Object.entries(newTalents)) update[`flags.koronus.talents.${id}`] = t;
  npc.talents = full ? mergeNames([], template.talents || []) : mergeNames(npc.talents, template.talents || []);

  // Особенности → npc.traits
  npc.traits = full ? mergeNames([], template.traits || []) : mergeNames(npc.traits, template.traits || []);

  // Снаряжение и заметки
  if (template.gear) npc.gear = full || !npc.gear ? template.gear : `${npc.gear}; ${template.gear}`;
  if (template.armorText) npc.armorText = full || !npc.armorText ? template.armorText : `${npc.armorText}; ${template.armorText}`;
  for (const n of template.notes || []) npc.notes.push(n);
  if (template.armorText && !Object.keys(template.armor || {}).length && !/^нет/i.test(template.armorText)) npc.notes.push(`Броня по книге: ${template.armorText} — не автоматизировано.`);
  if (template.powers) npc.notes.push(`Психические приёмы: ${template.powers} — не автоматизировано.`);
  if (template.weaponsRaw && !(template.weapons || []).length && !(template.notes || []).length) npc.notes.push(`Оружие по книге: ${template.weaponsRaw} — не автоматизировано.`);
  npc.notes = [...new Set(npc.notes)];
  const ref = { id: template.id, name: template.name, book: BOOKS[template.bookKey] || template.book, page: template.page || null };
  npc.templates = full ? [ref] : [...npc.templates, { ...ref, overlay: true }];

  // Оружие и броня
  const combat = current.combat || {};
  const newWeapons = weaponRows(template, picks, newId);
  const weapons = full ? newWeapons : [...(combat.weapons || []), ...newWeapons];
  const zones = full ? template.armor : { ...Object.fromEntries(ZONES.map((z) => [z, combat.armor?.[z]?.rating || 0])), ...(template.armor || {}) };
  update['flags.koronus.combatData'] = { ...combat, weapons, armor: armorFrom(zones) };
  update['flags.koronus.npc'] = npc;
  return { update, npc, summary: [`${template.name}: ${full ? 'профиль из книги применён' : 'добавлено поверх'}`] };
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
