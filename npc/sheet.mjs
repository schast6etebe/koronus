// Простой лист НПС: токен, раны, одна таблица «характеристики и умения», оружие с атакой по клику,
// таланты и особенности списком (с отметкой, что работает само). Без вкладок и без критических ран.
// Проверки идут через общий движок (feature:check), поэтому таланты, страх, раны, состояния учитываются.
import { effectiveStat, movement } from '../features/model.mjs';
import { readCombat } from '../character/scripts/combat.mjs';
import { CATALOG_BY_KEY, subName } from '../character/scripts/skills-catalog.mjs';
import { coverageFor } from '../talents/coverage.mjs';
import { readNpc, STATS, STAT_NAMES, STAT_FULL, ZONES, skillUpdates, talentEntry, tierOf } from './apply.mjs';
import { traitStatus } from './traits.mjs';

const ZONE_SHORT = { head: 'Гол', body: 'Тел', leftArm: 'ЛР', rightArm: 'ПР', leftLeg: 'ЛН', rightLeg: 'ПН' };

/** Действия большого листа, которые нужны и простому (характеристика, оружие, библиотека токенов). */
export const SHARED_ACTIONS = Object.freeze(['gwRoll', 'gwWeaponRoll', 'gwWeaponCatalog', 'gwWeaponEdit', 'gwWeaponDelete', 'gwWeaponClearJam', 'gwWeaponAmmo', 'gwWeaponTraits', 'gwWeaponReload', 'gwTokenLib']);

/** Результат к100 (для подсказок): ≤5 — успех, ≥96 — провал, степени по десяткам. */
export function checkResult(roll, target) {
  const t = Math.max(0, Math.trunc(target) || 0);
  const success = roll <= 5 ? true : roll >= 96 ? false : roll <= t;
  return { success, degrees: Math.max(1, 1 + Math.abs(Math.floor(t / 10) - Math.floor(roll / 10))) };
}

/** Строки умений: из шаблона + обученные в system.skills (в том числе добавленные в полном листе). */
export function skillRows(system, npc) {
  const rows = npc.skills.map((s, index) => ({ ...s, index }));
  const seen = new Set(rows.filter((r) => r.key).map((r) => `${r.key}|${r.sub || ''}`));
  for (const [key, sk] of Object.entries(system?.skills || {})) {
    const name = CATALOG_BY_KEY[key]?.name || sk.label || key;
    if (Number(sk.advance) > 0 && !seen.has(`${key}|`)) rows.push({ name, spec: '', char: sk.characteristic, bonus: (Math.min(3, Number(sk.advance)) - 1) * 10, key, sub: null, index: -1 });
    for (const [sub, sp] of Object.entries(sk.specialities || {}))
      if (sp?.taken && !seen.has(`${key}|${sub}`)) rows.push({ name, spec: subName(key, sub), char: sk.characteristic, bonus: (Math.max(1, Math.min(3, Number(sp.advance) || 1)) - 1) * 10, key, sub, index: -1 });
  }
  return rows;
}

export function defineNpcSheet({ HandlebarsApplicationMixin, ActorSheetV2, Full }) {
  const shared = Object.fromEntries(SHARED_ACTIONS.filter((k) => Full?.DEFAULT_OPTIONS?.actions?.[k]).map((k) => [k, Full.DEFAULT_OPTIONS.actions[k]]));
  return class KoronusNpcSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
    static FULL_SHEET = Full;
    static DEFAULT_OPTIONS = {
      classes: ['gwcs', 'kor-npc-sheet'],
      position: { width: 660, height: 800 },
      window: { resizable: true, icon: 'fa-solid fa-skull' },
      form: { submitOnChange: true, closeOnSubmit: false },
      actions: {
        ...shared,
        gwNpcTemplate: KoronusNpcSheet.pickTemplate,
        gwNpcAvatar: KoronusNpcSheet.changeNpcImage,
        gwNpcSkillRoll: KoronusNpcSheet.rollNpcSkill,
        gwNpcAdd: KoronusNpcSheet.addEntry,
        gwNpcRemove: KoronusNpcSheet.removeEntry,
        gwNpcFull: KoronusNpcSheet.openFull,
        gwNpcWound: KoronusNpcSheet.woundStep,
        gwNpcVariance: KoronusNpcSheet.toggleVariance
      }
    };
    static PARTS = { sheet: { template: 'systems/koronus/npc/templates/sheet.hbs', scrollable: ['.kor-npc-body'] } };
    get title() { return `${this.actor.name} · НПС`; }

    async _prepareContext(options) {
      const actor = this.actor;
      const npc = readNpc(actor.getFlag('koronus', 'npc'));
      const combat = readCombat(actor.getFlag('koronus', 'combatData'));
      const stat = (id) => { try { return effectiveStat(actor, id); } catch { return { value: 0, bonus: 0 }; } };
      const stats = STATS.map((id) => {
        const s = stat(id), base = Number(actor.system?.characteristics?.[id]?.base) || 0;
        return { id, short: STAT_NAMES[id], name: STAT_FULL[id], value: s.value, bonus: s.bonus, absent: base <= 0 && s.value <= 0 };
      });
      const skills = skillRows(actor.system, npc).map((s, i) => ({
        row: i, label: `${s.name}${s.spec ? ` (${s.spec})` : ''}`, short: STAT_NAMES[s.char] || '—', bonus: s.bonus ? `+${s.bonus}` : '',
        target: s.char ? stat(s.char).value + (Number(s.bonus) || 0) : null, own: !s.key, removable: s.index >= 0 || Boolean(s.key)
      }));
      const weapons = combat.weapons.map((w) => ({
        id: w.id, name: w.name, ranged: w.kind === 'ranged', damage: String(w.damage).replace(/d/g, 'к'), damageType: w.damageType, pen: w.penetration,
        range: w.kind === 'ranged' ? `${w.range} м` : 'ближний', ammo: w.kind === 'ranged' ? `${w.ammo}/${w.ammoMax}` : '', jammed: w.jammed, rate: w.rate || '', natural: w.natural
      }));
      const armor = ZONES.map((z) => ({ id: z, short: ZONE_SHORT[z], rating: Number(combat.armor?.[z]?.rating) || 0 }));
      const talents = Object.values(actor.getFlag('koronus', 'talents') || {}).filter((t) => t?.name).map((t) => {
        const c = coverageFor(t.name);
        return { id: t.id, name: t.name, auto: c.status === 'auto', partial: c.status === 'partial', hint: c.status === 'pending' ? 'Пока только описание — не автоматизировано' : c.detail };
      });
      const traits = npc.traits.map((name, index) => { const st = traitStatus(name); return { index, name, auto: Boolean(st), hint: st || 'Не автоматизировано — правило в книге' }; });
      let speed = npc.speed;
      try { const m = movement(actor); if (m.half != null) speed = `${m.half}/${m.full}/${m.charge}/${m.run}`; } catch {}
      const wounds = actor.system?.wounds || {};
      const tokenImg = actor.isToken ? actor.token?.texture?.src : actor.prototypeToken?.texture?.src;
      return {
        ...(await super._prepareContext(options)),
        actorName: actor.name, img: actor.img, tokenImg: tokenImg || actor.img, editable: this.isEditable, isGM: game.user.isGM,
        stats, skills, weapons, armor, anyArmor: armor.some((a) => a.rating), npc, talents, traits,
        wounds: { value: Number(wounds.value) || 0, max: Number(wounds.max) || 0 }, speed, tb: String(stat('t').bonus),
        hasTemplate: npc.templates.length > 0
      };
    }

    #rows() { return skillRows(this.actor.system, readNpc(this.actor.getFlag('koronus', 'npc'))); }

    static async pickTemplate() {
      if (!this.isEditable) return ui.notifications.warn('Нет прав на редактирование.');
      const { openTemplatePicker } = await import('./ui.mjs');
      await openTemplatePicker(this.actor);
    }
    static async changeNpcImage() {
      if (!this.isEditable) return ui.notifications.warn('Нет прав на изменение картинки.');
      const Picker = foundry.applications.apps?.FilePicker?.implementation || foundry.applications.apps?.FilePicker || globalThis.FilePicker;
      if (!Picker) return ui.notifications.error('Выбор файлов Foundry недоступен.');
      const actor = this.actor;
      await new Picker({
        type: 'image', current: actor.img || '', callback: async (path) => {
          if (!path) return;
          try {
            await actor.update({ img: path, ...(actor.isToken ? {} : { 'prototypeToken.texture.src': path }) });
            if (actor.isToken) await actor.token.update({ 'texture.src': path });
            else for (const t of actor.getActiveTokens?.() || []) await t.document.update({ 'texture.src': path });
          } catch (e) { ui.notifications.error(e.message || 'Не удалось сохранить картинку.'); }
        }
      }).browse();
    }
    static async rollNpcSkill(event, button) {
      const s = this.#rows()[Number(button.dataset.row)];
      if (!s?.char) return;
      const label = `${s.name}${s.spec ? ` (${s.spec})` : ''}`;
      try {
        const { request } = await import('../weapons/runtime.mjs');
        const { askSheetCheckContext } = await import('../features/ui.mjs');
        let modifier = 0;
        if (event?.shiftKey) {
          const res = await foundry.applications.api.DialogV2.input({ window: { title: `Модификатор: ${label}` }, content: '<label>Модификатор к проверке<input type="number" name="mod" value="0" step="5"></label>', ok: { label: 'Бросить' } });
          if (!res) return;
          modifier = Number(res.mod) || 0;
        }
        if (s.key) {
          const query = await askSheetCheckContext(this.actor, { skill: s.key, stat: s.char, speciality: s.sub || undefined });
          if (!query) return;
          return await request(this.actor, null, 'feature:check', { query: { ...query, modifier: (Number(query.modifier) || 0) + modifier, sheetContext: true }, label });
        }
        const query = await askSheetCheckContext(this.actor, { stat: s.char });
        if (!query) return;
        return await request(this.actor, null, 'feature:check', { query: { ...query, modifier: (Number(query.modifier) || 0) + modifier, sheetContext: true }, label, npcSkill: { name: label, bonus: s.bonus || 0 } });
      } catch (e) { console.error('koronus | npc skill', e); ui.notifications.warn(e.message || String(e)); }
    }
    static async addEntry(event, button) {
      if (!this.isEditable) return;
      const kind = button.dataset.kind, actor = this.actor;
      const npc = readNpc(actor.getFlag('koronus', 'npc'));
      if (kind === 'skill') {
        const opts = STATS.map((k) => `<option value="${k}">${STAT_FULL[k]}</option>`).join('');
        const res = await foundry.applications.api.DialogV2.input({
          window: { title: 'Новое умение' }, ok: { label: 'Добавить' },
          content: `<label>Название (как в книге)<input name="name" required maxlength="80" placeholder="Уклонение"></label><label>Специализация<input name="spec" maxlength="80"></label><label>Характеристика<select name="char">${opts}</select></label><label>Обучение<select name="bonus"><option value="0">обучено</option><option value="10">+10</option><option value="20">+20</option></select></label>`
        });
        if (!res?.name?.trim()) return;
        const { update, rows } = skillUpdates([{ name: res.name.trim(), spec: (res.spec || '').trim(), char: res.char, bonus: Number(res.bonus) || 0 }], actor.system.skills, actor.system.skills);
        npc.skills = [...npc.skills, ...rows];
        return actor.update({ ...update, 'flags.koronus.npc': npc });
      }
      const res = await foundry.applications.api.DialogV2.input({
        window: { title: kind === 'talent' ? 'Новый талант' : 'Новая особенность' }, ok: { label: 'Добавить' },
        content: '<label>Название (как в книге)<input name="name" required maxlength="120"></label>'
      });
      const name = res?.name?.trim();
      if (!name) return;
      if (kind === 'talent') { const t = talentEntry(name); return actor.update({ [`flags.koronus.talents.${t.id}`]: t }); }
      npc.traits = [...npc.traits, name];
      return actor.update({ 'flags.koronus.npc': npc });
    }
    static async removeEntry(event, button) {
      if (!this.isEditable) return;
      const actor = this.actor, kind = button.dataset.kind;
      const npc = readNpc(actor.getFlag('koronus', 'npc'));
      if (kind === 'talent') return actor.update({ [`flags.koronus.talents.-=${button.dataset.id}`]: null });
      if (kind === 'trait') { npc.traits = npc.traits.filter((_, i) => i !== Number(button.dataset.index)); return actor.update({ 'flags.koronus.npc': npc }); }
      const s = this.#rows()[Number(button.dataset.row)];
      if (!s) return;
      const update = {};
      if (s.key && s.sub) { update[`system.skills.${s.key}.specialities.${s.sub}.advance`] = 0; update[`system.skills.${s.key}.specialities.${s.sub}.taken`] = false; }
      else if (s.key) update[`system.skills.${s.key}.advance`] = 0;
      npc.skills = npc.skills.filter((r, i) => i !== s.index && !(s.key && r.key === s.key && (r.sub || null) === (s.sub || null)));
      return actor.update({ ...update, 'flags.koronus.npc': npc });
    }
    static async openFull() {
      const FullSheet = this.constructor.FULL_SHEET;
      if (FullSheet) new FullSheet({ document: this.actor }).render({ force: true });
    }
    static async woundStep(event, button) {
      if (!this.isEditable) return;
      const w = this.actor.system?.wounds || {};
      const next = Math.max(0, Math.min(Number(w.max) || 9999, (Number(w.value) || 0) + (Number(button.dataset.delta) || 0)));
      await this.actor.update({ 'system.wounds.value': next });
    }
    static async toggleVariance(event, button) {
      if (!this.isEditable) return;
      await this.actor.update({ 'flags.koronus.npc.variance': Boolean(button.checked) });
    }

    async _onRender(context, options) {
      await super._onRender(context, options);
      const bind = (sel, fn) => this.element.querySelector(sel)?.addEventListener('change', (ev) => { if (this.isEditable) fn(Math.max(0, Math.trunc(Number(ev.target.value)) || 0)); });
      bind('[data-npc-wounds]', (v) => this.actor.update({ 'system.wounds.value': Math.min(Number(this.actor.system?.wounds?.max) || 9999, v) }));
      bind('[data-npc-wounds-max]', (m) => this.actor.update({ 'system.wounds.max': m, 'system.wounds.value': Math.min(m, Number(this.actor.system?.wounds?.value) || 0) }));
    }
  };
}
export { tierOf };
