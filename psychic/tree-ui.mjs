// Окно изучения психосил: плитки дисциплин → дерево приёмов → описание справа; поиск; мигание недостающего требования.
import {layoutTree, searchPowers, unmetPrereqs, powerIcon, disciplineIcon} from './tree-model.mjs';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const tile = (p, known, extra = '') => `<button type="button" class="kor-pt-node${known.has(p.id) ? ' known' : ''}${extra}" data-pt-power="${esc(p.id)}" title="${esc(p.name)}"><span class="kor-pt-ico"><i class="fa-solid ${powerIcon(p)}"></i>${known.has(p.id) ? '<i class="fa-solid fa-circle-check kor-pt-ok"></i>' : ''}</span><b>${esc(p.name)}</b></button>`;
/**
 * state: {open, selected, query} — хранится снаружи, чтобы переживать перерисовку после «Изучить».
 * o: {powers, disciplines:{id:name}, known:Set, sourceText(id), infoHtml(p), notes(p):string[], onLearn(p)}
 */
export function mountPsychicTree(root, o, state) {
  const {powers, disciplines, known} = o, byId = Object.fromEntries(powers.map(p => [p.id, p]));
  root.innerHTML = `${o.intro || ''}<div class="kor-pt"><div class="kor-pt-main"><label class="kor-pt-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-pt-search placeholder="Поиск по названию и описанию приёма" value="${esc(state.query || '')}"></label><div class="kor-pt-body" data-pt-body></div></div><aside class="kor-pt-info" data-pt-info></aside></div>`;
  const body = root.querySelector('[data-pt-body]'), info = root.querySelector('[data-pt-info]'), search = root.querySelector('[data-pt-search]');
  const select = id => { state.selected = id; renderBody(); renderInfo(); };
  function drawEdges(wrap, edges) {
    const svg = wrap.querySelector('svg.kor-pt-edges'); if (!svg) return;
    const box = wrap.getBoundingClientRect(); svg.setAttribute('width', wrap.scrollWidth); svg.setAttribute('height', wrap.scrollHeight);
    const sel = state.selected, selUnmet = new Set(sel && byId[sel] ? unmetPrereqs(byId[sel], known) : []);
    svg.innerHTML = edges.map(([a, b]) => {
      const A = wrap.querySelector(`[data-pt-power="${CSS.escape(a)}"] .kor-pt-ico`), B = wrap.querySelector(`[data-pt-power="${CSS.escape(b)}"] .kor-pt-ico`); if (!A || !B) return '';
      const ra = A.getBoundingClientRect(), rb = B.getBoundingClientRect(), x1 = ra.right - box.left + wrap.scrollLeft, y1 = ra.top + ra.height / 2 - box.top + wrap.scrollTop, x2 = rb.left - box.left + wrap.scrollLeft, y2 = rb.top + rb.height / 2 - box.top + wrap.scrollTop, mx = (x1 + x2) / 2;
      const hot = b === sel && selUnmet.has(a), got = known.has(a);
      return `<path d="M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}" class="${hot ? 'hot' : got ? 'got' : ''}"/>`;
    }).join('');
  }
  function renderBody() {
    if (state.query) {
      const found = searchPowers(powers, state.query);
      body.innerHTML = `<p class="kor-pt-hint">Найдено: ${found.length}. <button type="button" class="kor-pt-link" data-pt-clear>Сбросить поиск</button></p><div class="kor-pt-results">${found.map(p => `<div class="kor-pt-res">${tile(p, known, p.id === state.selected ? ' sel' : '')}<small>${esc(disciplines[p.discipline] || '')}</small></div>`).join('') || '<p class="kor-pt-hint">Ничего не найдено.</p>'}</div>`;
    } else if (!state.open) {
      body.innerHTML = `<p class="kor-pt-hint">Выберите дисциплину.</p><div class="kor-pt-discs">${Object.entries(disciplines).map(([id, name]) => {
        const all = powers.filter(p => p.discipline === id), got = all.filter(p => known.has(p.id)).length;
        return `<button type="button" class="kor-pt-disc" data-pt-disc="${id}" title="${esc(o.sourceText(id))}"><span class="kor-pt-ico big"><i class="fa-solid ${disciplineIcon(id)}"></i></span><b>${esc(name)}</b><small>${got} / ${all.length}</small></button>`;
      }).join('')}</div>`;
    } else {
      const {columns, edges} = layoutTree(powers, state.open);
      body.innerHTML = `<div class="kor-pt-head"><button type="button" class="kor-pt-link" data-pt-back><i class="fa-solid fa-arrow-left"></i> Все дисциплины</button><b><i class="fa-solid ${disciplineIcon(state.open)}"></i> ${esc(disciplines[state.open])}</b><small>${esc(o.sourceText(state.open))}</small></div>
        <div class="kor-pt-tree" data-pt-tree><svg class="kor-pt-edges"></svg>${columns.map(col => `<div class="kor-pt-col">${col.map(p => tile(p, known, `${p.id === state.selected ? ' sel' : ''}${state.selected && unmetPrereqs(byId[state.selected], known).includes(p.id) ? ' blink' : ''}`)).join('')}</div>`).join('')}</div>`;
      const wrap = body.querySelector('[data-pt-tree]'); requestAnimationFrame(() => drawEdges(wrap, edges)); wrap.addEventListener('scroll', () => drawEdges(wrap, edges));
    }
    for (const b of body.querySelectorAll('[data-pt-power]')) b.addEventListener('click', () => select(b.dataset.ptPower));
    for (const b of body.querySelectorAll('[data-pt-disc]')) b.addEventListener('click', () => { state.open = b.dataset.ptDisc; state.selected = null; renderBody(); renderInfo(); });
    body.querySelector('[data-pt-back]')?.addEventListener('click', () => { state.open = null; state.selected = null; renderBody(); renderInfo(); });
    body.querySelector('[data-pt-clear]')?.addEventListener('click', () => { state.query = ''; search.value = ''; renderBody(); });
  }
  function renderInfo() {
    const p = byId[state.selected];
    if (!p) { info.innerHTML = '<p class="kor-pt-hint">Нажмите на приём, чтобы увидеть описание.</p>'; return; }
    const missing = unmetPrereqs(p, known).map(id => byId[id]?.name || id), notes = o.notes(p);
    info.innerHTML = `<h4><span class="kor-pt-ico"><i class="fa-solid ${powerIcon(p)}"></i></span> ${esc(p.name)}</h4>${o.infoHtml(p)}
      ${missing.length ? `<p class="kor-pt-need"><i class="fa-solid fa-triangle-exclamation"></i> Сначала нужен приём: ${esc(missing.join(', '))} (мигает на дереве).</p>` : ''}
      ${notes.length ? `<p class="kor-pt-notes">Сейчас не выполнено: ${esc(notes.join(' '))} Это не блокирует выбор, но может ограничить применение.</p>` : ''}
      <button type="button" class="kor-pt-learn" data-pt-learn ${known.has(p.id) ? 'disabled' : ''}>${known.has(p.id) ? 'Уже изучен' : 'Изучить'}</button>`;
    info.querySelector('[data-pt-learn]')?.addEventListener('click', async e => { e.currentTarget.disabled = true; try { await o.onLearn(p); } catch (err) { e.currentTarget.disabled = false; throw err; } });
    if (state.open && missing.length && !state.query) { const w = body.querySelector('[data-pt-tree]'); if (w) { for (const n of w.querySelectorAll('.kor-pt-node')) n.classList.toggle('blink', unmetPrereqs(p, known).includes(n.dataset.ptPower)); } }
  }
  search.addEventListener('input', () => { state.query = search.value.trim(); renderBody(); });
  renderBody(); renderInfo();
}
