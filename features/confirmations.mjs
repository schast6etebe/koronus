/** Scoped, auditable GM confirmations. A check declaration is carried only by its request. */
export function confirmedEnvironment(actor, token, now) {
  const out = {};
  for (const c of Array.isArray(
    actor.getFlag?.("koronus", "conditionConfirmations"),
  )
    ? actor.getFlag("koronus", "conditionConfirmations")
    : []) {
    if (c.expiresAt !== null && c.expiresAt !== undefined && c.expiresAt <= now)
      continue;
    if (c.scope === "token" && c.tokenUuid !== token?.uuid) continue;
    if (c.scope === "region") {
      const r = token?.parent?.regions?.get?.(c.regionId);
      if (!r || !c.appliesTo?.includes(token?.id)) continue;
    }
    Object.assign(out, c.values);
  }
  return out;
}
