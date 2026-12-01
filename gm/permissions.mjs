import { actionContext } from "../play/scope.mjs";
/** Privilege always comes from the authenticated Foundry user, never from request data. */
export function gmMode(user = globalThis.game?.user) {
  return !!(user?.isGM && user.getFlag?.("koronus", "gmMode") === true);
}
export function gmManual(options = {}, userId = globalThis.game?.user?.id) {
  const user =
    globalThis.game?.users?.get?.(userId) ||
    (globalThis.game?.user?.id === userId ? game.user : null);
  if (!user?.isGM) return false;
  if (gmCommand()) return true;
  if (options.koronusAutomatic || options.koronusEquipment) return false;
  return (
    gmMode(user) && (options.koronusGM?.issuer === user.id || !actionContext())
  );
}
export function gmCommand() {
  const ctx = actionContext();
  return !!(ctx?.gmCommand && ctx.author?.isGM && gmMode(ctx.author));
}
export function requireGM(user = game.user) {
  if (!user?.isGM) throw Error("Действие доступно только ведущему.");
}
