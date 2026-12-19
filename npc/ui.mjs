// Окно «Шаблон» для листа НПС: выбор профиля из книг, выбор «либо/или», «Случайно», применение.
import { featureDialog } from '../features/dialog.mjs';
import { readCombat } from '../character/scripts/combat.mjs';
import { applyTemplate, listChoices, randomPicks, filterTemplates, readNpc, BOOKS, STATS, STAT_NAMES } from './apply.mjs';

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
let dataCache = null;
export async function loadTemplates() {
  if (!dataCache) dataCache = (await import('./templates-data.mjs')).NPC_TEMPLATES;
  return dataCache;
}

/** Текущее состояние актёра в виде, нужном applyTemplate. */
export function currentOf(actor) {
  return {
    characteristics: actor.system?.characteristics || {}, wounds: actor.system?.wounds || {}, skills: actor.system?.skills || {},
    talents: actor.getFlag('koronus', 'talents') || {}, npc: actor.getFlag('koronus', 'npc'), combat: readCombat(actor.getFlag('koronus', 'combatData'))
  };
}

export async function applyToActor(actor, template, picks) {
  const { update, summary } = applyTemplate(currentOf(actor), template, picks, { newId: () => foundry.utils.randomID() });
  await actor.update(update);
  return summary;
}

const skillLabel = (s) => `${s.name}${s.spec ? ` (${s.spec})` : ''}${s.bonus ? ` +${s.bonus}` : ''}`;
const weaponLabel = (a) => `${a.name} — ${a.damage.replace('d', 'к')} ${a.damageType.slice(0, 1)}${a.kind === 'ranged' ? `, ${a.range} м` : ''}${a.penetration ? `, ББ ${a.penetration}` : ''}`;

function previewHtml(t, picks) {
  if (!t) return '<p class="kor-npc-hint">Выберите профиль слева.</p>';
  const overlay = t.kind === 'overlay';
  const stats = overlay ? t.setStats : t.stats;
  const statRow = STATS.map((k) => `<span><small>${STAT_NAMES[k]}</small><b>${stats?.[k] == null ? '–' : stats[k]}${t.unnatural?.[k] ? `<i title="Сверхъестественная характеристика: бонус ${t.unnatural[k]}">⁺${t.unnatural[k]}</i>` : ''}</b></span>`).join('');
  const choices = listChoices(t).map((c) => c.text
    ? `<label class="kor-npc-choice">${esc(c.label)}<input type="text" data-pick="${c.id}" value="${esc(picks[c.id] || '')}" placeholder="например, Наземная техника"></label>`
    : `<label class="kor-npc-choice">${esc(c.label)}<span><select data-pick="${c.id}">${c.options.map((o) => `<option value="${esc(o.value)}" ${String(picks[c.id] ?? c.options[0].value) === o.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></span></label>`).join('');
  const weapons = (t.weapons || []).map((g) => g.alts.length > 1 ? `<li>${g.alts.map((a) => esc(weaponLabel(a))).join(' <em>или</em> ')}</li>` : `<li>${esc(weaponLabel(g.alts[0]))}</li>`).join('');
  return `<h3>${esc(t.name)}</h3>
    <p class="kor-npc-meta">${esc(BOOKS[t.bookKey] || t.book)}${t.page ? ` · стр. PDF ${t.page}` : ''}${overlay ? ` · надстройка поверх «${esc(t.overlayOf)}»` : ''}</p>
    ${overlay ? '<p class="kor-npc-hint">Накладывается на текущий лист: меняет только то, что указано.</p>' : '<p class="kor-npc-hint">Заменит характеристики, раны, умения, таланты, оружие и броню на профиль из книги.</p>'}
    <div class="kor-npc-stats">${statRow}</div>
    <p><b>Раны:</b> ${t.wounds || '—'} · <b>Скорость:</b> ${esc(t.speed || '—')} ${t.tb ? `· <b>БВ:</b> ${esc(t.tb)}` : ''} ${t.armorText ? `· <b>Броня:</b> ${esc(t.armorText)}` : ''}</p>
    ${choices ? `<div class="kor-npc-choices"><h4>Выбор</h4>${choices}<button type="button" data-npc-random><i class="fa-solid fa-dice"></i> Случайно</button></div>` : ''}
    ${t.skills?.length ? `<p><b>Умения:</b> ${t.skills.map((s) => esc(skillLabel(s))).join(', ')}</p>` : ''}
    ${t.talents?.length ? `<p><b>Таланты:</b> ${t.talents.map(esc).join(', ')}</p>` : ''}
    ${t.traits?.length ? `<p><b>Особенности:</b> ${t.traits.map(esc).join(', ')}</p>` : ''}
    ${weapons ? `<p><b>Оружие:</b></p><ul>${weapons}</ul>` : t.weaponsRaw ? `<p><b>Оружие (в книге):</b> ${esc(t.weaponsRaw)} <em>— не автоматизировано</em></p>` : ''}
    ${t.gear ? `<p><b>Снаряжение:</b> ${esc(t.gear)}</p>` : ''}`;
}

export async function openTemplatePicker(actor = null) {
  const all = await loadTemplates();
  const state = { book: '', query: '', sel: null, picks: {} };
  return foundry.applications.api.DialogV2.wait({
    ...featureDialog(actor ? `Шаблон НПС · ${actor.name}` : 'Шаблоны НПС'),
    content: `<div class="kor-npc-pick"><div class="kor-npc-left"><input type="search" data-npc-search placeholder="Поиск: орк, колонист, кхимера…">
      <div class="kor-npc-books"><button type="button" data-book="" class="on">Все</button>${Object.entries(BOOKS).map(([k, n]) => `<button type="button" data-book="${k}">${esc(n)}</button>`).join('')}</div>
      <div class="kor-npc-list" data-npc-list></div></div><div class="kor-npc-right" data-npc-view></div></div>`,
    buttons: [...(actor ? [{ action: 'apply', label: 'Применить к этому листу', icon: 'fa-solid fa-user-gear', default: true, callback: () => ({ ...state, mode: 'apply' }) }] : []),
      ...(game.user.isGM ? [{ action: 'create', label: 'Создать нового НПС', icon: 'fa-solid fa-user-plus', default: !actor, callback: () => ({ ...state, mode: 'create' }) }] : []),
      { action: 'close', label: 'Закрыть' }],
    render: (_ev, dialog) => {
      const root = dialog.element, list = root.querySelector('[data-npc-list]'), view = root.querySelector('[data-npc-view]');
      const byId = new Map(all.map((t) => [t.id, t]));
      const drawList = () => {
        const rows = filterTemplates(all, state);
        list.innerHTML = rows.length ? rows.map((t) => `<button type="button" class="kor-npc-row${t.id === state.sel ? ' sel' : ''}" data-id="${t.id}"><b>${esc(t.name)}</b><small>${esc(BOOKS[t.bookKey])}${t.kind === 'overlay' ? ' · надстройка' : ''}</small></button>`).join('') : '<p class="kor-npc-hint">Ничего не найдено.</p>';
      };
      const drawView = () => { view.innerHTML = previewHtml(byId.get(state.sel), state.picks); };
      root.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-book]');
        if (b) { state.book = b.dataset.book; root.querySelectorAll('[data-book]').forEach((x) => x.classList.toggle('on', x === b)); return drawList(); }
        const r = ev.target.closest('.kor-npc-row');
        if (r) { state.sel = r.dataset.id; state.picks = {}; drawList(); return drawView(); }
        if (ev.target.closest('[data-npc-random]')) { state.picks = randomPicks(byId.get(state.sel)); return drawView(); }
      });
      root.addEventListener('input', (ev) => {
        const p = ev.target.closest('[data-pick]');
        if (p) state.picks[p.dataset.pick] = p.value;
        if (ev.target.matches('[data-npc-search]')) { state.query = ev.target.value; drawList(); }
      });
      drawList(); drawView();
    }
  }).then(async (res) => {
    if (!res?.mode) return null;
    const t = all.find((x) => x.id === res.sel);
    if (!t) { ui.notifications.warn('Шаблон не выбран.'); return null; }
    const picks = { ...randomPicks(t), ...res.picks };
    for (const c of listChoices(t)) if (c.options && res.picks[c.id] == null) picks[c.id] = c.options[0].value;
    let target = actor;
    if (res.mode === 'create' || !target) {
      target = await Actor.create({ name: t.kind === 'overlay' ? `Колонист — ${t.name}` : t.name, type: 'npc' });
      if (t.kind === 'overlay') { const base = all.find((x) => x.name === t.overlayOf && x.kind === 'full'); if (base) await applyToActor(target, base, randomPicks(base)); }
    }
    const summary = await applyToActor(target, t, picks);
    ui.notifications.info(summary.join('; '));
    if (target !== actor) target.sheet?.render({ force: true });
    return t;
  }).catch((e) => { console.error('koronus | npc template', e); ui.notifications.error(e.message || String(e)); return null; });
}

export { readNpc };
