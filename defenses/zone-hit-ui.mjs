// Окно «Попадание по зоне»: клик по части фигурки → ввести урон, бронебойность и тип; система считает броню и раны.
import {DAMAGE_TYPES, HIT_PROPS, hitLine} from '../combat/zone-hit.mjs';
import {ZONE_LABELS} from './figure-shapes.mjs';
const esc = s => foundry.utils.escapeHTML(String(s ?? ''));
function readInput(el) {
  const f = el.querySelector('form') || el, g = n => f.querySelector(`[name="${n}"]`);
  const flags = {};
  for (const p of HIT_PROPS) flags[p.id] = !!g('p_' + p.id)?.checked;
  return { damage: Number(g('damage')?.value) || 0, penetration: Number(g('penetration')?.value) || 0, type: g('type')?.value || 'Ударный', felling: Number(g('felling')?.value) || 1, flags };
}
export async function openZoneHit(actor, zone) {
  if (!actor || !ZONE_LABELS[zone]) return;
  if (!(game.user.isGM || actor.testUserPermission(game.user, 'OWNER'))) return ui.notifications.warn('Нужны права владельца персонажа.');
  const {previewZoneHit, applyZoneHit} = await import('../weapons/runtime.mjs');
  const props = HIT_PROPS.map(p => `<label class="kor-zh-prop" title="${esc(p.hint)}"><input type="checkbox" name="p_${p.id}"> ${esc(p.name)}${p.number ? ' <input type="number" name="felling" value="1" min="1" max="4" style="width:3em">' : ''}${p.calc ? '' : ' <em>напоминание</em>'}</label>`).join('');
  const content = `<form class="kor-zh"><p class="kor-zh-wounds"></p>
    <div class="kor-zh-row"><label>Урон<input type="number" name="damage" value="" min="0" step="1" autofocus></label><label>Бронебойность<input type="number" name="penetration" value="0" min="0" step="1"></label>
    <label>Тип урона<select name="type">${DAMAGE_TYPES.map(t => `<option>${t}</option>`).join('')}</select></label></div>
    <details class="kor-zh-more"><summary>Особенности оружия</summary><div class="kor-zh-props">${props}</div></details>
    <p class="kor-zh-calc" data-calc></p><p class="kor-zh-note">Укажите урон уже после силового поля. Состояния из особенностей (оглушение, горение и т. п.) не автоматизированы — в чате будет напоминание.</p></form>`;
  const calc = el => {
    const out = el.querySelector('[data-calc]'), head = el.querySelector('.kor-zh-wounds'), w = Number(actor.system.wounds?.value) || 0;
    head.textContent = `Раны сейчас: ${w}${w < 0 ? ' (критический урон)' : ''}${actor.system.wounds?.max ? ` / ${actor.system.wounds.max}` : ''}`;
    const i = readInput(el);
    if (!i.damage) { out.textContent = 'Введите урон.'; out.className = 'kor-zh-calc'; return; }
    try {
      const r = previewZoneHit(actor, zone, i);
      out.className = 'kor-zh-calc' + (r.dead ? ' dead' : r.critical ? ' crit' : '');
      out.textContent = `${hitLine(r)}. ${r.dead ? 'Цель погибает.' : r.critical ? `Раны ${r.remaining}: критический урон ${r.severity}.` : `Остаток ран: ${r.remaining}.`}`;
    } catch (e) { out.textContent = e.message; }
  };
  await foundry.applications.api.DialogV2.wait({
    window: { title: `Попадание: ${ZONE_LABELS[zone]} · ${actor.name}`, resizable: true }, position: { width: 500 }, classes: ['kor-zone-hit-dialog'],
    content, rejectClose: false,
    render: (event, dialog) => { const el = dialog.element; calc(el); el.addEventListener('input', () => calc(el)); el.addEventListener('change', () => calc(el)); el.querySelector('[name=damage]')?.focus(); },
    buttons: [
      { action: 'apply', label: 'Нанести урон', default: true, icon: 'fa-solid fa-burst', callback: async (event, button, dialog) => {
        const i = readInput(dialog.element);
        if (!i.damage) { ui.notifications.warn('Введите урон.'); return; }
        try { await applyZoneHit(actor, zone, i); } catch (e) { ui.notifications.error(e.message || String(e)); }
      } },
      { action: 'cancel', label: 'Отмена' },
    ],
  });
}
