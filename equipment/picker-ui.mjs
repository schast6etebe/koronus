// Окно выбора предмета из каталога (броня, снаряжение, инструменты, препараты, одежда): поиск, фильтры, предпросмотр, «есть ×N».
import { featureDialog } from "../features/dialog.mjs";
import { prepare, filterPicker, facetCounts } from "./picker-model.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
/**
 * options: {title, entries:[{id,name,icon,iconLabel,facets,rows:[[k,v]],description,notes,source,tags:[]}], facetKeys:[], owned:{id:n},
 *           addLabel, onAdd(entry):Promise, closeOnAdd}
 */
export async function openPicker(options) {
  const rows = prepare(options.entries), keys = options.facetKeys || [];
  const state = { query: "", facets: {}, missing: false, owned: { ...(options.owned || {}) } };
  let selected = null;
  const base = featureDialog(options.title);
  const content = `<div class="kor-wcat"><div class="kor-wcat-left">
    <input type="search" data-pk-search placeholder="Название, вид или описание">
    <div class="kor-wcat-filters">${keys.map((k) => `<select data-pk-facet="${esc(k)}" aria-label="${esc(k)}" title="${esc(k)}"></select>`).join("")}
      <label class="checkbox"><input type="checkbox" data-pk-missing> только то, чего нет</label><button type="button" data-pk-reset>Сбросить</button></div>
    <p class="kor-wcat-count" data-pk-count></p><div class="kor-wcat-list" role="listbox"></div></div>
    <aside class="kor-wcat-preview" data-pk-preview></aside></div>`;
  return foundry.applications.api.DialogV2.wait({
    ...base, classes: [...(base.classes || []), "kor-wcat-dialog"], content,
    buttons: [{ action: "close", label: "Закрыть", default: true }],
    render: (_e, dialog) => {
      const root = dialog.element, list = root.querySelector(".kor-wcat-list"), preview = root.querySelector("[data-pk-preview]");
      const search = root.querySelector("[data-pk-search]"), count = root.querySelector("[data-pk-count]"), missing = root.querySelector("[data-pk-missing]");
      const renderFacets = () => {
        const counts = facetCounts(rows, keys, state);
        for (const k of keys) {
          const sel = root.querySelector(`[data-pk-facet="${k}"]`), total = counts[k].reduce((n, f) => n + f.n, 0);
          sel.innerHTML = `<option value="">${esc(k)}: все (${total})</option>` + counts[k].map((f) => `<option value="${esc(f.value)}">${esc(f.value)} (${f.n})</option>`).join("");
          sel.value = counts[k].some((f) => f.value === state.facets[k]) ? state.facets[k] : "";
          state.facets[k] = sel.value;
        }
      };
      const renderList = () => {
        const top = list.scrollTop, found = filterPicker(rows, state);
        count.textContent = found.length === rows.length ? `Всего ${found.length}` : `Найдено ${found.length} из ${rows.length}`;
        list.innerHTML = found.length ? found.map(({ index, entry }) => `<button type="button" role="option" data-pk-index="${index}" class="kor-wcat-row${index === selected ? " selected" : ""}"><b>${entry.icon ? `<i class="fa-solid ${esc(entry.icon)} kor-kind" title="${esc(entry.iconLabel || "")}"></i> ` : ""}${esc(entry.name)}</b>${state.owned[entry.id] ? `<em>есть ×${state.owned[entry.id]}</em>` : ""}<small>${esc(entry.line || "")}</small></button>`).join("") : '<p class="kor-wcat-empty">Ничего не найдено. Ослабьте фильтры или нажмите «Сбросить».</p>';
        list.scrollTop = top;
      };
      const renderPreview = () => {
        if (selected === null) { preview.innerHTML = '<p class="kor-wcat-hint">Выберите предмет: здесь появятся характеристики и описание. Двойной щелчок добавляет сразу.</p>'; return; }
        const e = options.entries[selected], have = state.owned[e.id] || 0;
        preview.innerHTML = `<h4>${e.icon ? `<i class="fa-solid ${esc(e.icon)} kor-kind"></i> ` : ""}${esc(e.name)}</h4><p class="kor-wcat-meta">${esc(e.iconLabel || "")}</p><p class="kor-wcat-source">${esc(e.source || "")}</p>
          ${(e.rows || []).length ? `<dl class="kor-wcat-stats">${e.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}
          ${(e.tags || []).length ? `<div class="kor-wcat-traits">${e.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
          ${e.description ? `<p class="kor-wcat-notes">${esc(e.description)}</p>` : ""}${e.notes ? `<p class="kor-wcat-notes">${esc(e.notes)}</p>` : ""}
          <div class="kor-wcat-add"><button type="button" data-pk-add><i class="fa-solid fa-plus"></i> ${esc(options.addLabel || "Добавить")}</button>${have ? `<span>Уже есть: ×${have}</span>` : ""}</div>`;
      };
      const add = async () => {
        const entry = options.entries[selected]; if (!entry) return;
        const button = preview.querySelector("[data-pk-add]"); if (button) button.disabled = true;
        try {
          await options.onAdd(entry);
          state.owned[entry.id] = (state.owned[entry.id] || 0) + 1;
          ui.notifications.info(`${entry.name}: добавлено.`);
          if (options.closeOnAdd) { await dialog.close(); return; }
        } catch (error) { ui.notifications.error(error.message || String(error)); }
        renderList(); renderPreview();
      };
      const refresh = () => { renderFacets(); renderList(); };
      search.addEventListener("input", () => { state.query = search.value; refresh(); });
      for (const sel of root.querySelectorAll("[data-pk-facet]")) sel.addEventListener("change", () => { state.facets[sel.dataset.pkFacet] = sel.value; refresh(); });
      missing.addEventListener("change", () => { state.missing = missing.checked; refresh(); });
      root.querySelector("[data-pk-reset]").addEventListener("click", () => { state.query = ""; state.facets = {}; state.missing = false; search.value = ""; missing.checked = false; refresh(); });
      list.addEventListener("click", (ev) => { const r = ev.target.closest("[data-pk-index]"); if (!r) return; selected = Number(r.dataset.pkIndex); renderList(); renderPreview(); });
      list.addEventListener("dblclick", (ev) => { const r = ev.target.closest("[data-pk-index]"); if (!r) return; selected = Number(r.dataset.pkIndex); add(); });
      preview.addEventListener("click", (ev) => { if (ev.target.closest("[data-pk-add]")) add(); });
      const fit = () => { const rb = root.getBoundingClientRect().bottom; list.style.maxHeight = `${Math.max(160, Math.floor(rb - list.getBoundingClientRect().top - 70))}px`; preview.style.maxHeight = `${Math.max(200, Math.floor(rb - preview.getBoundingClientRect().top - 70))}px`; };
      try { new ResizeObserver(fit).observe(root); } catch {}
      refresh(); renderPreview(); fit(); search.focus();
    },
  });
}
