import { categoryFor } from "../equipment/catalog.mjs";
import { cleanEquipment } from "./model.mjs";
import { cleanImplant } from "../cyber/model.mjs";
import { cleanField } from "../defenses/fields.mjs";
/** Lossless, versioned normalization; it never assumes an old implant was installed. */
export async function migrateInventory(actor) {
  if (actor.getFlag?.("koronus", "inventorySchema") >= 2) return false;
  const raw = actor.getFlag?.("koronus", "combatData");
  if (!raw || typeof raw !== "object") return false;
  const data = structuredClone(raw);
  data.gear = (data.gear || []).map((old) => {
    const i = cleanEquipment(old);
    i.category = categoryFor(i);
    i.featureSchema = 2;
    return i;
  });
  data.cyber = (data.cyber || []).map((old) => ({
    ...cleanImplant(old),
    legacyTraits: old.legacyTraits || old.traits || [],
    legacyPending: !old.profileId,
  }));
  data.field = cleanField(data.field);
  await actor.update({
    "flags.koronus.combatData": data,
    "flags.koronus.inventorySchema": 2,
  });
  for (const item of actor.items || [])
    if (item.type === "gear" && item.getFlag("koronus", "equipment")) {
      const i = cleanEquipment(item.getFlag("koronus", "equipment"));
      i.category = categoryFor(i);
      i.featureSchema = 2;
      await item.setFlag("koronus", "equipment", i);
    }
  return true;
}
