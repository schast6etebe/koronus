// World settings are GM-owned; request authors cannot clear this independent receipt.
export function ledgerEntry(id) {
  try {
    const data = game.settings.get("koronus", "actionLedger");
    return data && typeof data === "object" ? data[id] : undefined;
  } catch {
    return undefined;
  }
}
export async function markAction(id, state, details = {}) {
  if (!game.settings.set) return;
  let raw;
  try {
    raw = game.settings.get("koronus", "actionLedger");
  } catch {}
  const data = raw && typeof raw === "object" ? structuredClone(raw) : {};
  data[id] = { state, at: game.time?.worldTime || 0, ...details };
  await game.settings.set("koronus", "actionLedger", data);
}
export const requestSignature = (message) =>
  JSON.stringify(message.getFlag("koronus", "weaponRequest"));
