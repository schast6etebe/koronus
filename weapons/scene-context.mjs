/** Use the scene rules only for a selected target and this actor's token on the same scene. */
/** Парная атака: одна или две отмеченные цели (вторая — для второго оружия). */
export function selectedDualTokens(actor, targets = globalThis.game?.user?.targets) {
  const list = Array.from(targets || []);
  if (list.length !== 2) return selectedAttackTokens(actor, targets);
  const first = selectedAttackTokens(actor, [list[0]]), second = selectedAttackTokens(actor, [list[1]]);
  return first && second ? { ...first, offhandTarget: second.target } : null;
}
export function selectedAttackTokens(actor, targets = globalThis.game?.user?.targets) {
  const selected = Array.from(targets || []);
  if (selected.length !== 1) return null;
  const target = selected[0]?.document || selected[0];
  const scene = target?.parent;
  if (!target?.actor || !scene?.tokens) return null;
  const source = attackerToken(actor, scene, target);
  if (!source?.uuid || !target.uuid || source.uuid === target.uuid) return null;
  return {source: source.uuid, target: target.uuid};
}
/** Токен стрелка на сцене цели. Лист может быть открыт из списка актёров (базовый актёр),
 * а токен — несвязанный (своя копия актёра): тогда сравниваем по исходному актёру.
 * Если таких токенов несколько, берётся выделенный (controlled). */
export function attackerToken(actor, scene, target = null) {
  if (!actor || !scene?.tokens) return null;
  if (actor.token?.parent?.id === scene.id) return actor.token;
  const all = Array.from(scene.tokens).filter(t => t !== target && t.uuid !== target?.uuid);
  const baseId = actor.isToken ? (actor.token?.actorId || actor.id) : actor.id;
  const same = all.filter(t => (actor.uuid && t.actor?.uuid === actor.uuid) || (baseId && (t.actorId === baseId || t.actor?.id === baseId)));
  if (same.length === 1) return same[0];
  const controlled = Array.from(globalThis.canvas?.tokens?.controlled || []).map(t => t.document || t);
  const pick = same.find(t => controlled.some(c => c.uuid === t.uuid));
  if (pick) return pick;
  // В бою — токен того, чей сейчас ход.
  const current = globalThis.game?.combat?.combatant;
  return same.find(t => t.id === current?.tokenId) || same[0] || null;
}
