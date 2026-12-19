// НПС: каждый токен — отдельная копия (свои раны, патроны, состояние), полоса ран, разброс показателей у копий.
import { varianceFor, readNpc } from './apply.mjs';

export function registerNpcHooks() {
  // Новый НПС: токен не связан с листом, полоса — раны.
  Hooks.on('preCreateActor', (actor) => {
    if (actor.type !== 'npc') return;
    actor.updateSource({
      'prototypeToken.actorLink': false,
      'prototypeToken.bar1.attribute': 'wounds',
      'prototypeToken.displayBars': CONST.TOKEN_DISPLAY_MODES.OWNER_HOVER
    });
  });
  // Копии на карте: если включён «разброс» — у каждой копии свои ББ/ДБ и раны.
  Hooks.on('createToken', async (token) => {
    try {
      if (!game.user.isActiveGM || token.actorLink || token.actor?.type !== 'npc') return;
      if (!readNpc(token.actor.getFlag('koronus', 'npc')).variance) return;
      const update = varianceFor({ characteristics: token.actor.system?.characteristics, wounds: token.actor.system?.wounds });
      if (Object.keys(update).length) await token.actor.update(update);
    } catch (e) { console.warn('koronus | npc variance', e); }
  });
}
