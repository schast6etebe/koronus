export async function narrativeMove(actor, c, log) {
  await actor.setFlag("koronus", "weaponAim", null);
  log?.lines.push("Перемещение без карты: новое положение определяет ведущий.");
}
