// Библиотека токенов для ведущего: фракции → плитки с картинками → присвоить выбранному токену/листу или создать нового актёра.
import { featureDialog } from '../features/dialog.mjs';
import { expandCatalog, factionsOf, filterEntries, defaultActorType, actorTypesFor, ACTOR_LABELS } from './model.mjs';
const ROOT = 'systems/koronus/';
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
const url = (file) => encodeURI(ROOT + file);
let cache = null;
async function loadCatalog() {
  if (!cache) {
    const res = await fetch(url('tokens/catalog.json'));
    if (!res.ok) throw Error('Каталог токенов не найден (tokens/catalog.json).');
    cache = expandCatalog(await res.json());
  }
  return cache;
}
const imagesPresent = async (entry) => { try { return (await fetch(url(entry.file), { method: 'HEAD' })).ok; } catch { return false; } };
/** Назначает картинку: лист (портрет и прототип токена), его токены на сцене и выбранные токены. */
export async function assignImage(entry, { actor = null } = {}) {
  const src = ROOT + entry.file, targets = new Set();
  if (actor) targets.add(actor);
  const tokens = canvas?.tokens?.controlled || [];
  for (const t of tokens) { if (t.actor) targets.add(t.actor); }
  if (!targets.size && !tokens.length) throw Error('Выберите токен на сцене или откройте библиотеку с листа.');
  for (const a of targets) {
    await a.update({ img: src, 'prototypeToken.texture.src': src });
    for (const t of a.getActiveTokens?.() || []) if (actor || tokens.includes(t)) await t.document.update({ 'texture.src': src });
  }
  for (const t of tokens) if (!t.actor) await t.document.update({ 'texture.src': src });
  return targets.size || tokens.length;
}
export async function createFromEntry(entry, type) {
  const src = ROOT + entry.file, name = entry.name || entry.label;
  const a = await Actor.create({ name, type, img: src, prototypeToken: { name, texture: { src }, actorLink: type === 'acolyte' || type === 'voidship' } });
  a?.sheet?.render({ force: true });
  return a;
}
export async function openTokenLibrary({ actor = null, group = null } = {}) {
  if (!game.user.isGM && !actor) throw Error('Библиотеку токенов открывает ведущий.');
  const entries = await loadCatalog(), state = { group: group || (actor?.type === 'voidship' ? 'ship' : 'unit'), fac: '', query: '', sel: null };
  const ready = await imagesPresent(entries[0]);
  return foundry.applications.api.DialogV2.wait({
    ...featureDialog(actor ? `Библиотека токенов · ${actor.name}` : 'Библиотека токенов'),
    content: `<div class="kor-tl"><div class="kor-tl-top"><div class="kor-tl-tabs"><button type="button" data-g="unit"><i class="fa-solid fa-user-shield"></i> Бойцы, отряды, техника</button><button type="button" data-g="ship"><i class="fa-solid fa-rocket"></i> Корабли и станции</button></div><label class="kor-pt-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-tl-search placeholder="Название, фракция, тип"></label></div>${ready ? '' : '<p class="kor-px-chip"><i class="fa-solid fa-triangle-exclamation"></i> Картинок не найдено в <code>systems/koronus/tokens</code>. Запустите «Скопировать токены.bat» и обновите окно (F5).</p>'}<div class="kor-tl-body"><nav data-tl-facs class="kor-tl-facs"></nav><div class="kor-tl-grid" data-tl-grid></div><aside class="kor-pt-info" data-tl-info></aside></div></div>`,
    buttons: [{ action: 'close', label: 'Закрыть', default: true }],
    render: (_ev, dialog) => {
      const root = dialog.element, grid = root.querySelector('[data-tl-grid]'), facs = root.querySelector('[data-tl-facs]'), info = root.querySelector('[data-tl-info]'), input = root.querySelector('[data-tl-search]');
      const byId = new Map(entries.map((e) => [e.id, e]));
      const drawTabs = () => root.querySelectorAll('[data-g]').forEach((b) => b.classList.toggle('on', b.dataset.g === state.group));
      const drawFacs = () => { const all = factionsOf(entries, state.group), total = all.reduce((n, f) => n + f.count, 0); facs.innerHTML = `<button type="button" data-fac="" class="${state.fac ? '' : 'on'}">Все <small>${total}</small></button>` + all.map((f) => `<button type="button" data-fac="${esc(f.name)}" class="${state.fac === f.name ? 'on' : ''}">${esc(f.name)} <small>${f.count}</small></button>`).join(''); };
      const drawGrid = () => { const list = filterEntries(entries, state); grid.innerHTML = list.map((e) => `<button type="button" class="kor-tl-card${e.id === state.sel ? ' sel' : ''}" data-id="${e.id}" title="${esc(e.label)}"><img loading="lazy" decoding="async" src="${url(e.file)}" alt=""><b>${esc(e.label)}</b></button>`).join('') || '<p class="kor-pt-hint">Ничего не найдено.</p>'; };
      const drawInfo = () => {
        const e = byId.get(state.sel);
        if (!e) { info.innerHTML = '<p class="kor-pt-hint">Выберите картинку.</p>'; return; }
        const types = actorTypesFor(e), def = defaultActorType(e), sc = canvas?.tokens?.controlled?.length || 0;
        const assignLabel = actor ? `Назначить листу «${esc(actor.name)}»` : sc ? `Назначить выбранным (${sc})` : 'Назначить выбранному токену';
        info.innerHTML = `<img class="kor-tl-big" src="${url(e.file)}" alt=""><h4>${esc(e.label)}</h4><p class="kor-pt-meta">${esc(e.fac)}${e.sub ? ' · ' + esc(e.sub) : ''}${e.type ? ' · ' + esc(e.type) : ''}</p>
          <button type="button" class="kor-pt-learn" data-tl-assign ${actor || sc ? '' : 'title="Выберите токен на сцене"'}><i class="fa-solid fa-user-check"></i> ${assignLabel}</button>
          ${e.type === 'значок' ? '' : `<div class="kor-tl-create"><select data-tl-type>${types.map((t) => `<option value="${t}" ${t === def ? 'selected' : ''}>${ACTOR_LABELS[t]}</option>`).join('')}</select><button type="button" data-tl-create><i class="fa-solid fa-plus"></i> Создать</button></div>`}`;
      };
      const redraw = () => { drawTabs(); drawFacs(); drawGrid(); drawInfo(); };
      root.addEventListener('click', async (ev) => {
        const g = ev.target.closest('[data-g]'); if (g) { state.group = g.dataset.g; state.fac = ''; state.sel = null; return redraw(); }
        const f = ev.target.closest('[data-fac]'); if (f) { state.fac = f.dataset.fac; return redraw(); }
        const c = ev.target.closest('.kor-tl-card'); if (c) { state.sel = c.dataset.id; drawGrid(); return drawInfo(); }
        const e = byId.get(state.sel); if (!e) return;
        try {
          if (ev.target.closest('[data-tl-assign]')) { const n = await assignImage(e, { actor }); ui.notifications.info(`Картинка назначена: ${n}.`); if (actor) dialog.close(); }
          else if (ev.target.closest('[data-tl-create]')) { const a = await createFromEntry(e, root.querySelector('[data-tl-type]').value); ui.notifications.info(`Создан: ${a?.name}.`); }
        } catch (err) { ui.notifications.warn(err.message || String(err)); }
      });
      input.addEventListener('input', () => { state.query = input.value.trim(); drawGrid(); });
      redraw();
    },
  });
}
