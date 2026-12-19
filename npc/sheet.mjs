// Простой лист НПС: токен, раны, одна таблица «характеристики и умения», оружие с атакой по клику,
// таланты/особенности списком. Без вкладок, без критических ранений. Полный лист открывается кнопкой.
import { effectiveStat } from '../features/model.mjs';
import { readCombat } from '../character/scripts/combat.mjs';
import { readNpc, STATS, STAT_NAMES, STAT_FULL, ZONES } from './apply.mjs';

const ZONE_SHORT = { head: 'Гол', body: 'Тел', leftArm: 'ЛР', rightArm: 'ПР', leftLeg: 'ЛН', rightLeg: 'ПН' };
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));

export const SKILL_STATS = Object.freeze({ ws: 'ББ', bs: 'ДБ', s: 'Сил', t: 'Вын', ag: 'Лов', int: 'Инт', per: 'Вос', wp: 'СВ', fel: 'Тов' });

/** Результат проверки к100: ≤5 всегда успех, ≥96 всегда провал; степени по десяткам. */
export function checkResult(roll, target) {
  const t = Math.max(0, Math.trunc(target) || 0);
  const success = roll <= 5 ? true : roll >= 96 ? false : roll <= t;
  const degrees = 1 + Math.abs(Math.floor(t / 10) - Math.floor(roll / 10));
  return { success, degrees: Math.max(1, degrees) };
}

/** Действия большого листа, которые нужны и простому (бросок характеристики, оружие, библиотека токенов). */
export const SHARED_ACTIONS = Object.freeze(['gwRoll', 'gwWeaponRoll', 'gwWeaponCatalog', 'gwWeaponEdit', 'gwWeaponDelete', 'gwWeaponClearJam', 'gwWeaponAmmo', 'gwWeaponTraits', 'gwWeaponReload', 'gwTokenLib']);

export function defineNpcSheet({ HandlebarsApplicationMixin, ActorSheetV2, Full }) {
  const shared = Object.fromEntries(SHARED_ACTIONS.filter((k) => Full?.DEFAULT_OPTIONS?.actions?.[k]).map((k) => [k, Full.DEFAULT_OPTIONS.actions[k]]));
  return class KoronusNpcSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
    static FULL_SHEET = Full;
    static DEFAULT_OPTIONS = {
      classes: ['gwcs', 'kor-npc-sheet'],
      position: { width: 640, height: 780 },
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
      const skills = npc.skills.map((s, index) => {
        const target = s.char ? stat(s.char).value + (Number(s.bonus) || 0) : null;
        return { index, label: `${s.name}${s.spec ? ` (${s.spec})` : ''}`, short: s.char ? SKILL_STATS[s.char] : '—', bonus: s.bonus ? `+${s.bonus}` : '', target, rollable: target != null };
      });
      const weapons = combat.weapons.map((w) => ({
        id: w.id, name: w.name, ranged: w.kind === 'ranged', damage: String(w.damage).replace('d', 'к'), damageType: w.damageType, pen: w.penetration,
        range: w.kind === 'ranged' ? `${w.range} м` : 'ближний', ammo: w.kind === 'ranged' ? `${w.ammo}/${w.ammoMax}` : '', jammed: w.jammed, rate: w.rate, natural: w.natural, notes: w.notes
      }));
      const armor = ZONES.map((z) => ({ id: z, short: ZONE_SHORT[z], rating: Number(combat.armor?.[z]?.rating) || 0 }));
      const wounds = actor.system?.wounds || {};
      const tokenImg = actor.isToken ? actor.token?.texture?.src : actor.prototypeToken?.texture?.src;
      return {
        ...(await super._prepareContext(options)),
        actor, actorName: actor.name, img: actor.img, tokenImg: tokenImg || actor.img, editable: this.isEditable, isGM: game.user.isGM,
        stats, skills, weapons, armor, anyArmor: armor.some((a) => a.rating), npc,
        wounds: { value: Number(wounds.value) || 0, max: Number(wounds.max) || 0 }, speed: npc.speed, tb: npc.tb || String(stat('t').bonus),
        hasTemplate: npc.templates.length > 0, isToken: actor.isToken
      };
    }

    static async pickTemplate() {
      if (!this.isEditable) return ui.notifications.warn('Нет прав на редактирование.');
      const { openTemplatePicker } = await import('./ui.mjs');
      await openTemplatePicker(this.actor);
      this.render();
    }
    static async changeNpcImage() {
      if (!this.isEditable) return ui.notifications.warn('Нет прав на изменение портрета.');
      const Picker = foundry.applications.apps?.FilePicker || globalThis.FilePicker;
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
      const npc = readNpc(this.actor.getFlag('koronus', 'npc'));
      const s = npc.skills[Number(button.dataset.index)];
      if (!s?.char) return;
      let bonus = 0;
      if (event.shiftKey || event.ctrlKey) {
        const res = await foundry.applications.api.DialogV2.input({ window: { title: `Модификатор: ${s.name}` }, content: '<label>Модификатор к проверке<input type="number" name="mod" value="0" step="5"></label>', ok: { label: 'Бросить' } });
        if (!res) return;
        bonus = Number(res.mod) || 0;
      }
      const target = effectiveStat(this.actor, s.char).value + (Number(s.bonus) || 0) + bonus;
      const roll = await new Roll('1d100').evaluate();
      const r = checkResult(roll.total, target);
      const label = `${s.name}${s.spec ? ` (${s.spec})` : ''}`;
      await roll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        flavor: `<b>${esc(label)}</b> — цель ${target}${bonus ? ` (мод. ${bonus > 0 ? '+' : ''}${bonus})` : ''}: <b>${r.success ? 'успех' : 'провал'}</b>, ${r.degrees} ст.`
      });
    }
    static async addEntry(event, button) {
      if (!this.isEditable) return;
      const kind = button.dataset.kind;
      const npc = readNpc(this.actor.getFlag('koronus', 'npc'));
      if (kind === 'skill') {
        const opts = STATS.map((k) => `<option value="${k}">${STAT_FULL[k]}</option>`).join('');
        const res = await foundry.applications.api.DialogV2.input({
          window: { title: 'Новое умение' }, ok: { label: 'Добавить' },
          content: `<label>Название<input name="name" required maxlength="80"></label><label>Специализация<input name="spec" maxlength="80"></label><label>Характеристика<select name="char">${opts}</select></label><label>Бонус<select name="bonus"><option value="0">нет</option><option value="10">+10</option><option value="20">+20</option></select></label>`
        });
        if (!res?.name?.trim()) return;
        npc.skills = [...npc.skills, { name: res.name.trim(), spec: (res.spec || '').trim(), char: res.char, bonus: Number(res.bonus) || 0 }];
      } else {
        const res = await foundry.applications.api.DialogV2.input({
          window: { title: kind === 'talent' ? 'Новый талант' : 'Новая особенность' }, ok: { label: 'Добавить' },
          content: '<label>Название<input name="name" required maxlength="120"></label>'
        });
        if (!res?.name?.trim()) return;
        const key = kind === 'talent' ? 'talents' : 'traits';
        npc[key] = [...npc[key], res.name.trim()];
      }
      await this.actor.update({ 'flags.koronus.npc': npc });
    }
    static async removeEntry(event, button) {
      if (!this.isEditable) return;
      const key = { skill: 'skills', talent: 'talents', trait: 'traits' }[button.dataset.kind];
      if (!key) return;
      const npc = readNpc(this.actor.getFlag('koronus', 'npc'));
      npc[key] = npc[key].filter((_, i) => i !== Number(button.dataset.index));
      await this.actor.update({ 'flags.koronus.npc': npc });
    }
    static async openFull() {
      const Full = this.constructor.FULL_SHEET;
      if (!Full) return;
      new Full({ document: this.actor }).render({ force: true });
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
      await super._onRender?.(context, options);
      const input = this.element.querySelector('[data-npc-wounds]');
      input?.addEventListener('change', async () => {
        if (!this.isEditable) return;
        const w = this.actor.system?.wounds || {};
        const v = Math.max(0, Math.min(Number(w.max) || 9999, Math.trunc(Number(input.value)) || 0));
        await this.actor.update({ 'system.wounds.value': v });
      });
      const max = this.element.querySelector('[data-npc-wounds-max]');
      max?.addEventListener('change', async () => {
        if (!this.isEditable) return;
        const m = Math.max(0, Math.trunc(Number(max.value)) || 0);
        await this.actor.update({ 'system.wounds.max': m, 'system.wounds.value': Math.min(m, Number(this.actor.system?.wounds?.value) || 0) });
      });
    }
  };
}

