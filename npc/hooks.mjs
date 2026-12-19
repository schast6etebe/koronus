// НПС: каждый токен — отдельная копия (свои раны, патроны, состояние); разброс у копий; регенерация;
// кнопка «Шаблоны НПС» в панели персонажей (создать НПС сразу из книги).
import { varianceFor, readNpc } from './apply.mjs';
import { npcRegeneration } from './traits.mjs';

const isActiveGM = () => game.users?.activeGM?.id === game.user?.id;

export function registerNpcHooks() {
  Hooks.on('preCreateActor', (actor) => {
    if (actor.type !== 'npc') return;
    actor.updateSource({
      'prototypeToken.actorLink': false,
      'prototypeToken.bar1.attribute': 'wounds',
      'prototypeToken.displayBars': CONST.TOKEN_DISPLAY_MODES.OWNER_HOVER
    });
  });

  Hooks.on('createToken', async (token) => {
    try {
      if (!isActiveGM() || token.actorLink || token.actor?.type !== 'npc') return;
      if (!readNpc(token.actor.getFlag('koronus', 'npc')).variance) return;
      const update = varianceFor({ characteristics: token.actor.system?.characteristics, wounds: token.actor.system?.wounds });
      if (Object.keys(update).length) await token.actor.update(update);
    } catch (e) { console.warn('koronus | npc variance', e); }
  });

  // «Регенерация (N)»: в начале своего хода — тест Выносливости, при успехе снимает N ран (раны не выше максимума).
  Hooks.on('updateCombat', async (combat, changes) => {
    try {
      if (!isActiveGM() || !('turn' in changes || 'round' in changes) || !combat.started) return;
      const actor = combat.combatant?.actor;
      const n = npcRegeneration(actor);
      if (!n) return;
      const w = actor.system?.wounds || {}, value = Number(w.value) || 0, max = Number(w.max) || 0;
      if (value >= max) return;
      const { effectiveStat } = await import('../features/model.mjs');
      const target = effectiveStat(actor, 't').value;
      const roll = await new Roll('1d100').evaluate();
      const ok = roll.total <= 5 || (roll.total < 96 && roll.total <= target);
      const healed = ok ? Math.min(max, value + n) - value : 0;
      if (healed) await actor.update({ 'system.wounds.value': value + healed });
      await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `<b>Регенерация (${n})</b>: Выносливость ${target} — ${ok ? `успех, снято ${healed} ран` : 'провал'}.` });
    } catch (e) { console.warn('koronus | npc regeneration', e); }
  });

  // Кнопка в панели персонажей: создать НПС по шаблону из книги одним окном.
  Hooks.on('renderActorDirectory', (app, html) => {
    try {
      if (!game.user.isGM) return;
      const root = html instanceof HTMLElement ? html : html?.[0];
      const host = root?.querySelector('.header-actions') || root?.querySelector('.directory-header');
      if (!host || host.querySelector('.kor-npc-dir')) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'kor-npc-dir'; b.innerHTML = '<i class="fa-solid fa-skull"></i> Шаблоны НПС';
      b.addEventListener('click', async () => { const { openTemplatePicker } = await import('./ui.mjs'); openTemplatePicker(null); });
      host.append(b);
    } catch (e) { console.warn('koronus | npc directory button', e); }
  });
}
