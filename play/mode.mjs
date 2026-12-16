import { tacticalChecksOn } from "../gm/automation.mjs";
import { actionContext } from "./scope.mjs";
export function activeCombat() {
  return actionContext()?.combat ?? globalThis.game?.combat ?? null;
}
// Internal context selection; there are no selectable game modes.
export function gameplayMode() {
  if (!tacticalChecksOn()) return "narrative"; // 0.117.0: ведущий выключил тактические проверки
  return (
    actionContext()?.mode ||
    (globalThis.canvas?.ready ||
    Array.from(globalThis.game?.scenes || []).some(
      (s) => s.tokens?.size || s.tokens?.length,
    )
      ? "tactical"
      : "narrative")
  );
}
export function refreshPlaySheets() {
  for (const a of game.actors || [])
    if (a.sheet?.rendered) a.sheet.render({ force: true });
}
globalThis.Hooks?.once("init", () => {
  for (const key of ["actionLedger", "actionApprovals"])
    game.settings.register("koronus", key, {
      scope: "world",
      config: false,
      type: Object,
      default: {},
    });
});
globalThis.Hooks?.once("ready", async () => {
  if (game.users.activeGM?.id !== game.user.id) return;
  // Delete retired world settings, without changing actors or their equipment.
  for (const setting of game.settings.storage?.get("world")?.values?.() || [])
    if (["koronus.encounters", "koronus.gameplayMode"].includes(setting.key))
      await setting.delete();
  for(const combat of game.combats||[]){
    if(combat.getFlag?.('koronus','encounterId')!==undefined)await combat.unsetFlag('koronus','encounterId');
    if(combat.getFlag?.('koronus','gameplayMode')!==undefined)await combat.unsetFlag('koronus','gameplayMode');
    for(const member of combat.combatants||[]){
      const uuid=member.getFlag?.('koronus','actorUuid');
      if(uuid?.startsWith('Actor.'))await member.update({actorId:uuid.slice(6),'flags.koronus.-=actorUuid':null});
    }
  }
});
