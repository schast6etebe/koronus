/** Pure turn ledger. A new global round must not give an actor a second turn early. */
export const memberFor = (combat, actor) => combat?.combatants?.find(c => c.actor?.uuid === actor?.uuid);
export const roundStamp = combat => `${combat?.id || 'free'}:${combat?.round || 0}`;
export function turnStamp(combat, actor) {
  const c = memberFor(combat, actor);
  const ownTurn = c && (combat?.combatant?.actor?.uuid === actor?.uuid || combat?.combatant === c || (c.id != null && combat?.combatant?.id === c.id));
  const remembered = c?.getFlag?.('koronus', 'actionTurnRound');
  const previous = actor?.getFlag?.('koronus', 'weaponActions');
  if (!ownTurn && remembered == null && previous?.schema === 3 && previous.turn?.startsWith(`${combat?.id}:`)) return previous.turn;
  const turns = Array.from(combat?.turns || combat?.combatants || []);
  const index = turns.findIndex(t => t === c || (c?.id != null && t.id === c.id));
  const round = ownTurn ? combat?.round || 0 : remembered ?? ((combat?.round || 0) - (index > (combat?.turn ?? -1) ? 1 : 0));
  return `${combat?.id || 'free'}:${round}:${c?.id || actor?.uuid}`;
}
export function turnState(actor, combat, legacyCost = n => n) {
  const old = actor?.getFlag?.('koronus', 'weaponActions') || {};
  const stamp = roundStamp(combat), turn = turnStamp(combat, actor);
  const sameTurn = old.schema === 3 ? old.turn === turn : old.stamp === stamp;
  const sameRound = old.stamp === stamp;
  return {
    schema: 3, stamp, turn,
    spent: Math.max(sameTurn ? (old.schema >= 2 ? Number(old.spent)||0 : legacyCost(Number(old.spent)||0)) : 0,
      actor?.getFlag?.('koronus','screechDebtTurn')===turn ? legacyCost(1) : 0,
      actor?.getFlag?.('koronus','guardianDebtTurn')===turn ? legacyCost(2) : 0,
      actor?.getFlag?.('koronus','vigilDebtTurn')===turn ? legacyCost(1) : 0),
    attacked: sameTurn && !!old.attacked,
    history: sameTurn ? [...(old.history || [])] : [],
    reaction: sameRound && !!old.reaction,
    extraParry: sameRound && !!old.extraParry,
    extraDodge: sameRound && !!old.extraDodge,
    extraNymune: sameRound && !!old.extraNymune,
    extraVigil: sameRound && !!old.extraVigil
  };
}
export function reactionSlot(state, kind, bonuses = {}) {
  if (!state.reaction) return 'reaction';
  if (kind === 'parry' && bonuses.parry && !state.extraParry) return 'extraParry';
  if (kind === 'dodge' && bonuses.dodge && !state.extraDodge) return 'extraDodge';
  if (bonuses.extra && !state.extraNymune) return 'extraNymune';
  if (kind === 'dodge' && bonuses.vigil && !state.extraVigil) return 'extraVigil';
  return null;
}
export function refundLast(state) {
  const last = state.history.pop();
  if (!last) throw Error('В этом ходу нет списания ЧД для отмены.');
  state.spent = Math.max(0, state.spent - last.cost);
  if (last.attack) state.attacked = last.attackedBefore;
  return last;
}
