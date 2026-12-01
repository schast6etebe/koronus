import { resolvePair, requireSpatial } from "../play/context.mjs";
import {activeCombat} from "../play/mode.mjs";
import { canAct } from "../weapons/states.mjs";
import {
  featureCheck,
  lineBlocked,
  communicate,
} from "../features/runtime.mjs";
import "../features/model.mjs";
import { ARMOR_BY_ID, armorItems } from "./armor-catalog.mjs";
import { registerFeatureAction, record } from "../weapons/runtime.mjs";
export async function armorAction(actor, c, event, author) {
  const data = record(actor),
    log = {
      lines: [],
      rolls: [],
      async roll(f) {
        const r = await new Roll(f).evaluate();
        this.rolls.push(r);
        return r;
      },
    };
  data.armorItems = armorItems(actor);
  if (c.operation === "add") {
    if (!ARMOR_BY_ID[c.profileId]) throw Error("Неизвестный доспех.");
    data.armorItems.push({
      id: foundry.utils.randomID(),
      profileId: c.profileId,
      equipped: false,
      carried:true,
      quality: "common",
      parameters: { powered: false, powerSource: "civilian" },
    });
    log.lines.push(ARMOR_BY_ID[c.profileId].name + ": добавлен в имущество. Для защиты нажмите «Надеть».");
  } else {
    const item = data.armorItems.find((i) => i.id === c.id);
    if (!item) throw Error("Доспех не найден.");
    if (c.operation === "helmetVox") {
      canAct(actor);
      if (
        !item.equipped ||
        item.parameters.helmetRemoved ||
        !item.parameters.vox
      )
        throw Error("Нет доступной встроенной связи.");
      await communicate(actor, await fromUuid(c.target), log, {
        range: item.parameters.vox === "bead" ? 1000 : undefined,
        bonus: item.parameters.vox === "caster" ? 10 : 0,
        label: "Связь шлема",
      });
      return log;
    }
    if (c.operation === "helmetScan") {
      canAct(actor);
      if (
        !item.equipped ||
        item.parameters.helmetRemoved ||
        !item.parameters.nightVision ||
        !item.parameters.bestSensors
      )
        throw Error(
          "Свободная Бдительность требует надетого шлема с системой зрения высшего качества.",
        );
      const pair = await resolvePair(actor, c);
      requireSpatial(pair, ["lineOfSight"]);
      if (!pair.spatial.lineOfSight) throw Error("Линия зрения перекрыта.");
      await featureCheck(
        actor,
        {
          skill: "awareness",
          stat: "per",
          sense: "visual",
          isBasic: true,
          purpose: "detection",
        },
        log,
        { label: "Шлем: Бдительность свободным действием" },
      );
      return log;
    }
    if (c.operation === "equip") {
      if(!item.carried)throw Error('Сначала отметьте доспех как «При себе».');
      item.equipped = !item.equipped;
    }
    else if (c.operation === "carry"){
      item.carried=!item.carried;if(!item.carried)item.equipped=false;
    }
    else if (c.operation === "remove"){
      if(item.originRow)throw Error('Награду происхождения убирают через смену происхождения.');
      data.armorItems = data.armorItems.filter((i) => i.id !== c.id);
    }
    else if (c.operation === "configure") {
      if (!["poor", "common", "good", "best"].includes(c.quality))
        throw Error("Неизвестное качество брони.");
      item.quality = c.quality;
      for (const key of [
        "autoSenses",
        "nightVision",
        "helmetRemoved",
        "bestSensors",
        "warded",
      ])
        item.parameters[key] = !!c[key];
      item.parameters.vox = ["bead", "caster"].includes(c.vox) ? c.vox : "";
      if (["civilian", "external"].includes(c.powerSource))
        item.parameters.powerSource = c.powerSource;
      if (c.sparePowerSources !== undefined)
        item.parameters.sparePowerSources = Math.max(
          0,
          Math.min(999, Math.trunc(Number(c.sparePowerSources) || 0)),
        );
    } else if (c.operation === "power") {
      if (ARMOR_BY_ID[item.profileId]?.type !== "power")
        throw Error("У этого доспеха нет сервоприводов.");
      if (c.externalConfirmed && !author.isGM)
        throw Error("Постоянный источник подтверждает ведущий.");
      const now = Number(game.time.worldTime) || 0,
        live =
          item.parameters.powered &&
          (item.parameters.powerSource === "external" ||
            item.parameters.powerEnd > now);
      if (live) {
        item.parameters.powerRemaining =
          item.parameters.powerSource === "external"
            ? null
            : Math.max(0, item.parameters.powerEnd - now);
        item.parameters.powered = false;
      } else {
        if (item.parameters.powerSource === "external") {
          if (!author.isGM || !c.externalConfirmed)
            throw Error(
              "Ведущий должен подтвердить постоянный источник питания.",
            );
          item.parameters.powerEnd = null;
        } else {
          let remaining = item.parameters.powerRemaining;
          if (item.parameters.powered && item.parameters.powerEnd <= now)
            remaining = 0;
          if (!(remaining > 0)) {
            if(item.profileId==='ironclad'){
              const exhaustedAt=Number(item.parameters.powerEnd)||0;
              if(item.parameters.powerEverUsed&&now<exhaustedAt+86400)throw Error('«Броненосец» должен заряжаться сутки после истощения батареи.');
              remaining=12*3600;
            }else{
            if (item.parameters.powerEverUsed) {
              if (!(item.parameters.sparePowerSources > 0))
                throw Error(
                  "Источник исчерпан. Укажите имеющийся запасной источник в параметрах брони.",
                );
              if (activeCombat()?.started && !author.isGM)
                throw Error(
                  "Замену источника в бою и необходимое время подтверждает ведущий.",
                );
              item.parameters.sparePowerSources--;
            }
            remaining = (await log.roll("1d5")).total * 3600;
            }
          }
          item.parameters.powerRemaining = remaining;
          item.parameters.powerEnd = now + remaining;
          item.parameters.powerEverUsed = true;
        }
        item.parameters.powered = true;
        log.lines.push("Сервоприводы включены; источник и срок сохранены.");
      }
    } else throw Error("Неизвестное действие брони.");
  }
  await actor.update({ "flags.koronus.combatData": data });
  return log;
}
registerFeatureAction("feature:armor", armorAction);
