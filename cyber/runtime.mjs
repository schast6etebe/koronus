import {gmManual} from '../gm/permissions.mjs';
import { mechImplantRules } from "../factions/scripts/relations.mjs";
import {
  nearTarget,
  resolvePair,
  areaParticipants,
  requireSpatial,
} from "../play/context.mjs";
import "../play/scope.mjs";
import {activeCombat, gameplayMode} from "../play/mode.mjs";
import { IMPLANT_BY_ID, implantDefinition } from "./catalog.mjs";
import {
  cleanImplant,
  implants,
  installationIssues,
  useIssues,
} from "./model.mjs";
import {
  registerFeatureAction,
  record,
  saveWeapon,
  spendAction,
  execute as weaponExecute,
  createEventLog,
  serial,
} from "../weapons/runtime.mjs";
import {
  equipmentAction,
  featureCheck,
  reconcile,
  scanBlocked,
  lineBlocked,
  saveEquipment,
  applyOilEffect,
  communicate,
} from "../features/runtime.mjs";
import {
  effectiveStat,
  tokenDocument,
  tokenCenter,
  worldTime,
  characterActors,
  featureEffects,
  equipment,
  inRegion,
  environment,
} from "../features/model.mjs";
import { newWeapon, cleanWeapon } from "../character/scripts/combat.mjs";
import { condition, canAct } from "../weapons/states.mjs";
import { animate } from "../weapons/effects.mjs";
const esc = (s) => foundry.utils.escapeHTML(String(s));
/** Династия персонажа (лидер или экипаж) и правила имплантов по отношениям с Механикусом. */
export function implantRules(actor) {
  const j = (globalThis.game?.journal?.contents || []).find((j) => {
    if (j.getFlag?.("koronus", "kind") !== "dynasty") return false;
    const d = j.getFlag("koronus", "data") || {};
    return d.leaderActorId === actor?.id || (d.crewActorIds || []).includes(actor?.id);
  });
  return mechImplantRules(j?.getFlag("koronus", "data") || {});
}
const QUALITY_RU = { poor: "низкое", common: "среднее", good: "хорошее", best: "высшее" };
export async function saveImplant(actor, item) {
  const data = record(actor),
    next = cleanImplant(item);
  const prev = data.cyber.find((i) => i.id === next.id), rules = implantRules(actor);
  // Механикус −2: новые импланты и смена качества — только низкое и среднее.
  if ((!prev || prev.quality !== next.quality) && !rules.qualities.includes(next.quality))
    throw Error(`Механикус (${rules.level}): доступны импланты только качества ${rules.qualities.map((q) => QUALITY_RU[q]).join(", ")}.`);
  const definition = implantDefinition(next);
  if (definition)
    next.standardFeatures = {
      profileId: definition.id,
      source: definition.source,
      effects: definition.effects,
      schema: 1,
    };
  data.cyber = data.cyber.some((i) => i.id === next.id)
    ? data.cyber.map((i) => (i.id === next.id ? next : i))
    : [...data.cyber, next];
  await actor.update({ "flags.koronus.combatData": data });
}
export async function acquireImplant(actor, profileId, parameters = {}) {
  const d = IMPLANT_BY_ID[profileId];
  if (!d) throw Error("Неизвестная модель импланта.");
  const item = cleanImplant({
    id: foundry.utils.randomID(),
    profileId,
    name: d.name,
    quality: d.mech && implantRules(actor).qualities.includes("good") ? "good" : "common",
    status: "acquired",
    installed: false,
    active: !d.active,
    parameters: { ...parameters },
    resources: structuredClone(d.resources),
  });
  await saveImplant(actor, item);
  return item;
}
async function createIntegratedWeapon(actor, item) {
  const d = IMPLANT_BY_ID[item.profileId],
    profile =
      d.id === "hellEye"
        ? {
            kind: "ranged",
            damage: "1d10+4",
            damageType: "Энергетический",
            penetration: 7,
            range: 10,
            ammoMax: 40,
            reload: 4,
            traits: [],
          }
        : d.id==='stormBlade'&&d.weapon
          ? {...d.weapon,...(item.quality==='best'?{damage:'1d5+2',penetration:4,traits:['power']}:(item.quality==='good'?{traits:['toxic']}:{}))}
          : d.weapon;
  if (d.id === "weaponMiu") {
    const w = record(actor).weapons.find(
      (w) => w.id === item.parameters.weaponId,
    );
    if (!w || !w.carried)
      throw Error("Подключаемое оружие отсутствует у персонажа.");
    item.parameters.previousWeaponEquipped = w.equipped;
    w.mountedTo = item.id;
    w.equipped = true;
    await saveWeapon(actor, w);
    return;
  }
  if (!profile) return;
  const id = "cyber-" + item.id;
  if (record(actor).weapons.some((w) => w.id === id)) return;
  const w = cleanWeapon({
    ...newWeapon(id, profile.kind),
    ...profile,
    name: d.name + " · встроенное оружие",
    weaponClass: profile.kind === "ranged" ? "Пистолет" : "Холодное",
    equipped: true,
    carried: true,
    ammo: profile.ammoMax || 0,
    cyberSource: item.id,
  });
  await saveWeapon(actor, w);
  item.parameters.weaponId = id;
}
async function installationConsequences(actor, item, log) {
  if (item.parameters.installationConsequencesApplied) return;
  const d = IMPLANT_BY_ID[item.profileId];
  if (d.id === "cortex") {
    const good = ["good", "best"].includes(item.quality),
      effects = structuredClone(
        actor.getFlag("koronus", "cyberPermanentEffects") || [],
      );
    if (item.quality === "common")
      for (const stat of ["ws", "bs", "ag", "int", "fel"])
        effects.push({
          id: item.id + ":" + stat,
          type: "attribute",
          stat,
          value: -(await log.roll("1d10")).total,
          sourceName: "Кортикальная операция",
        });
    if (item.quality === "poor")
      effects.push({
        id: item.id + ":personality",
        type: "servitorMind",
        sourceName: "Разрушение личности кортикальным имплантатом",
      });
    else
      await actor.update({
        "system.insanity":
          (actor.system.insanity || 0) + (await log.roll("1d10")).total,
      });
    await actor.setFlag("koronus", "cyberPermanentEffects", effects);
    log.lines.push(
      good
        ? "Кортикальная операция: безумие начислено; Сверхъестественный Интеллект действует от установленного импланта."
        : "Последствия кортикальной операции сохранены необратимо.",
    );
  }
  item.parameters.installationConsequencesApplied = true;
}
async function completeInstallation(actor, item, log) {
  item.installed = true;
  item.status = "installed";
  item.parameters.installedAt = worldTime();
  await installationConsequences(actor, item, log);
  await createIntegratedWeapon(actor, item);
  await saveImplant(actor, item);
  await reconcile(actor);
  log.lines.push(`${item.name}: установлен.`);
  animate(
    "gear:cyber",
    tokenDocument(actor),
    tokenDocument(actor),
    "install:" + item.id,
  );
}
async function targetNear(actor, c, range) {
  const pair = await nearTarget(actor, c, range);
  return {
    ...pair.target,
    name: pair.target.actor.name,
    uuid: pair.target.token?.uuid || pair.target.actor.uuid,
    pair,
  };
}
export async function cyberAction(actor, c, event, author) {
  const log = createEventLog(),
    item = implants(actor).find((i) => i.id === c.implant);
  if (!item) throw Error("Имплант не найден.");
  const d = IMPLANT_BY_ID[item.profileId];
  if (!d) throw Error("Выберите модель для прежней записи.");
  if (c.operation === "requestInstall") {
    item.parameters.installationRequestedBy = author.id;
    await saveImplant(actor, item);
    log.lines.push(
      `${item.name}: владелец запросил установку. Ведущий подтверждает специалиста, условия и срок операции.`,
    );
    return log;
  }
  if (c.operation === "install") {
    if (item.installed || item.status === "installing")
      throw Error("Имплант уже установлен либо операция начата.");
    if (!c.specialist)
      throw Error("Подтвердите наличие специалиста и условий операции.");
    if (c.heretek) item.parameters.heretekInstallation = true;
    const issues = installationIssues(actor, item, { replace: !!c.replace });
    if (issues.length) throw Error(issues.join(" "));
    if (c.replace) {
      const data = record(actor);
      for (const old of data.cyber) {
        const od = IMPLANT_BY_ID[old.profileId];
        if (
          old.id !== item.id &&
          old.installed &&
          od?.slot === d.slot &&
          (!d.location || old.location === item.location)
        ) {
          old.installed = false;
          old.status = "acquired";
        }
      }
      await actor.update({ "flags.koronus.combatData": data });
    }
    if (c.immediate || implantRules(actor).instantInstall) {
      log.lines.push(c.immediate
        ? "Операция уже завершена ранее / установка при подготовке персонажа."
        : "Союз с кузней (Механикус +3): установка без ожидания операции.");
      await completeInstallation(actor, item, log);
    } else {
      const days = Math.max(
        1,
        (await log.roll("2d10")).total - effectiveStat(actor, "t").bonus,
      );
      item.status = "installing";
      item.parameters.surgeryEnd = worldTime() + days * 86400;
      item.parameters.surgeryApprovedBy = author.id;
      await saveImplant(actor, item);
      log.lines.push(
        `Операция и восстановление: ${days} дн. Установка завершится по игровому времени.`,
      );
    }
    return log;
  }
  if (c.operation === "complete") {
    if (item.status !== "installing") throw Error("Операция по этому импланту не идёт.");
    log.lines.push(`${item.name}: владелец отметил завершение операции и восстановления.`);
    await completeInstallation(actor, item, log);
    return log;
  }
  if (c.operation === "state") {
    if (!["installed", "damaged", "disabled", "acquired"].includes(c.state))
      throw Error("Неизвестное состояние.");
    if (c.state === "installed" && ["damaged", "disabled"].includes(item.status) && implantRules(actor).noRepair)
      throw Error("Анафема Механикус (−3): повреждённые импланты не ремонтируются.");
    item.status = c.state;
    item.installed = c.state !== "acquired";
    if (c.state === "acquired" && d.id === "weaponMiu") {
      const w = record(actor).weapons.find(
        (w) => w.id === item.parameters.weaponId,
      );
      if (w?.mountedTo === item.id) {
        delete w.mountedTo;
        w.equipped = !!item.parameters.previousWeaponEquipped;
        await saveWeapon(actor, w);
      }
    }
    await saveImplant(actor, item);
    await reconcile(actor);
    log.lines.push(
      `${item.name}: ${c.state === "installed" ? "исправен" : c.state === "damaged" ? "повреждён" : c.state === "disabled" ? "выведен из строя" : "снят"}.`,
    );
    return log;
  }
  if (c.operation === "critical") {
    if (!author.isGM)
      throw Error("Критический эффект подтверждает ведущий по таблице.");
    if (!item.installed) throw Error("Имплант не установлен.");
    if (c.lethal) {
      await actor.update({
        "system.wounds.value": Math.min(-1, actor.system.wounds.value),
      });
      await condition(actor, "dead");
      log.lines.push("Летальный критический эффект бионики: владелец погиб.");
    } else {
      item.status = "disabled";
      await saveImplant(actor, item);
      log.lines.push(
        "Кровопотеря или неподходящий для бионики критический эффект заменён отказом конечности.",
      );
    }
    await reconcile(actor);
    return log;
  }
  const issues = useIssues(actor, {
    ...item,
    active:
      c.operation === "activate" ||
      (c.operation === "scan" && d.id === "augurArray")
        ? true
        : item.active,
  });
  if (issues.length) throw Error(issues.join(" "));
  canAct(actor);
  if (c.operation === "activate") {
    if (d.id === "augurArray" && !item.active) await spendAction(actor, 1);
    item.active = !item.active;
    await saveImplant(actor, item);
    await reconcile(actor);
    log.lines.push(
      `${item.name}: ${item.active ? "активирован" : "выключен"}.`,
    );
    if (item.active)
      animate("gear:cyber", tokenDocument(actor), tokenDocument(actor), event);
    return log;
  }
  if (c.operation === "weapon") {
    const w = record(actor).weapons.find(
      (w) => w.id === item.parameters.weaponId,
    );
    if (!w || !w.carried)
      throw Error("Подключённое оружие отсутствует у персонажа.");
    if (w.kind !== "ranged" && d.id === "weaponMiu")
      throw Error("Оружейный БМУ требует стрелковое оружие.");
    const combat = activeCombat(),
      stamp = `${combat?.id || "free"}:${combat?.round || 0}`,
      special = ["weaponMiu", "ballistic"].includes(d.id);
    if (special && combat?.started && item.parameters.lastShot === stamp)
      throw Error("Выстрел этого раунда из импланта уже выполнен.");
    if (
      d.id === "weaponMiu" &&
      combat?.started &&
      combat.combatant?.actor?.uuid !== actor.uuid
    )
      throw Error("Оружейный БМУ стреляет только в свой ход.");
    const reaction =
      d.id === "ballistic" &&
      combat?.started &&
      combat.combatant?.actor?.uuid !== actor.uuid;
    const result = await weaponExecute(
      actor,
      { ...w, equipped: true, carried: true },
      "attack",
      { ...c, target: c.target, modifier: c.modifier || 0 },
      event,
      {
        cyberSource: item.id,
        actionUnits:
          d.id === "weaponMiu" ? 0 : d.id === "ballistic" ? 1 : undefined,
        reaction,
        extraAttack: special,
      },
    );
    if (special && combat?.started) {
      item.parameters.lastShot = stamp;
      await saveImplant(actor, item);
    }
    if (
      d.id === "hellEye" &&
      result.lines.some((l) => l.includes("Атака:") && l.includes("успех")) &&
      !result.lines.some((l) => l.includes("заблокировано"))
    )
      animate(
        "gear:hellEye",
        tokenDocument(actor),
        await fromUuid(c.target),
        event,
      );
    return result;
  }
  if (c.operation === "scan") {
    const target = await targetNear(
        actor,
        c,
        d.id === "augurArray" ? (item.quality === "poor" ? 20 : 50) : Infinity,
      ),
      source = tokenDocument(actor);
    if (d.id === "augurArray") {
      if (item.quality === "poor" && c.signal !== item.parameters.signal)
        throw Error(
          "Низкокачественный комплекс настроен на единственный выбранный сигнал.",
        );
      if (
        (requireSpatial(target.pair, ["scanBlocked"]),
        target.pair.spatial.scanBlocked)
      )
        throw Error(
          "Ауспик не проходит через эту преграду; проверьте материал и толщину стены.",
        );
      await spendAction(actor, 1);
      item.active = true;
      await saveImplant(actor, item);
    } else if (
      (requireSpatial(target.pair, ["lineOfSight"]),
      target.pair.spatial.lineOfSight === false)
    )
      throw Error("Линия зрения закрыта.");
    const r = await featureCheck(
      actor,
      {
        skill: c.unusual ? "techUse" : "awareness",
        stat: c.unusual ? "int" : "per",
        sense: d.id === "optical" ? "visual" : "scanner",
        purpose: "detection",
        usingImplants: [item.id],
        isBasic: !c.unusual,
      },
      log,
      { label: item.name },
    );
    if (r.success) {
      log.lines.push(`Обнаружено: ${target.name}.`);
      animate(
        d.id === "optical" ? "gear:visor" : "gear:scanner",
        source,
        target.token,
        event,
      );
    }
    return log;
  }
  if (c.operation === "stopBleeding") {
    const t = await targetNear(actor, c, 2);
    if (!["medical"].includes(d.id)) throw Error("Нет хирургических зажимов.");
    await spendAction(actor, 1);
    for (const e of t.actor.effects || [])
      if (e.statuses?.has("bleeding")) {
        const rest = [...e.statuses].filter((s) => s !== "bleeding");
        if (rest.length) await e.update({ statuses: rest });
        else await t.actor.deleteEmbeddedDocuments("ActiveEffect", [e.id]);
      }
    log.lines.push(`${t.name}: кровотечение остановлено зажимами.`);
    animate("gear:medical", tokenDocument(actor), t.token, event);
    return log;
  }
  if (c.operation === "inject") {
    if (d.id !== "medical") throw Error("Нет медицинских инъекторов.");
    const slot = Number(c.slot),
      ref = item.parameters.injectors?.[slot];
    if (!ref)
      throw Error("Этот инъектор пуст. Сначала загрузите имеющуюся дозу.");
    const result = await equipmentAction(
      actor,
      { ...c, operation: "use", item: ref, target: c.target },
      event,
      author,
    );
    item.parameters.injectors[slot] = null;
    item.resources.injectors = {
      max: 6,
      value: item.parameters.injectors.filter(Boolean).length,
      unit: "доз",
    };
    await saveImplant(actor, item);
    return result;
  }
  if (c.operation === "unload") {
    const slot = Number(c.slot);
    if (d.id !== "medical" || !Number.isInteger(slot) || slot < 0 || slot > 5)
      throw Error("Выберите один из шести инъекторов.");
    item.parameters.injectors ??= Array(6).fill(null);
    item.parameters.injectors[slot] = null;
    item.resources.injectors = {
      max: 6,
      value: item.parameters.injectors.filter(Boolean).length,
      unit: "доз",
    };
    await saveImplant(actor, item);
    log.lines.push("Инъектор освобождён; доза осталась в инвентаре.");
    return log;
  }
  if (c.operation === "load") {
    if (d.id !== "medical")
      throw Error("У этой модели нет медицинских инъекторов.");
    const slot = Number(c.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot > 5)
      throw Error("Доступно шесть инъекторов.");
    const source = equipment(actor).find((i) => i.ref === c.itemRef);
    if (!source || !(source.resources.doses?.value > 0))
      throw Error("У выбранного препарата нет доз.");
    item.parameters.injectors ??= Array(6).fill(null);
    if (item.parameters.injectors[slot]) throw Error("Инъектор уже занят.");
    const used = implants(actor)
      .flatMap((i) => i.parameters.injectors || [])
      .filter((r) => r === source.ref).length;
    if (used >= source.resources.doses.value)
      throw Error("Эти дозы уже зарезервированы в инъекторах.");
    item.parameters.injectors[slot] = source.ref;
    item.resources.injectors = {
      max: 6,
      value: item.parameters.injectors.filter(Boolean).length,
      unit: "доз",
    };
    await saveImplant(actor, item);
    log.lines.push(
      `Инъектор ${slot + 1}: ${source.name}. Доза списывается при введении.`,
    );
    return log;
  }
  if (c.operation === "loadOil") {
    if (d.id !== "utility") throw Error("Нет впрыскивателей масла.");
    if (activeCombat()?.started)
      throw Error(
        "Время заправки книгой не задано: заправьте вне боя или разрешите процедуру с ведущим.",
      );
    const source = equipment(actor).find((i) => i.ref === c.itemRef);
    if (
      !source?.features.some((f) => f.id === "sacredOil") ||
      !(source.resources.doses?.value > 0)
    )
      throw Error("Нужны имеющиеся дозы священного масла.");
    item.resources.oil ??= { value: 0, max: 6, unit: "доз" };
    const amount = Math.min(
      6 - item.resources.oil.value,
      source.resources.doses.value,
      Math.max(1, Math.trunc(Number(c.amount) || 1)),
    );
    if (amount <= 0) throw Error("Все шесть впрыскивателей заполнены.");
    source.resources.doses.value -= amount;
    item.resources.oil.value += amount;
    await saveEquipment(actor, source.ref, source);
    await saveImplant(actor, item);
    log.lines.push(
      `Заправлено ${amount} доз масла; во впрыскивателях ${item.resources.oil.value}/6.`,
    );
    return log;
  }
  if (c.operation === "oil") {
    if (d.id !== "utility") throw Error("Нет впрыскивателей масла.");
    if (!(item.resources.oil?.value > 0))
      throw Error("Во впрыскивателях нет масла. Заправьте имеющиеся дозы.");
    const w = record(actor).weapons.find((w) => w.id === c.weapon);
    if (!w) throw Error("Оружие не найдено.");
    await spendAction(actor, 2);
    item.resources.oil.value--;
    await saveImplant(actor, item);
    await applyOilEffect(actor, w, log);
    return log;
  }
  if (c.operation === "censer") {
    if (d.id !== "utility") throw Error("У импланта нет кадила.");
    if ((item.parameters.censerReady || 0) > worldTime())
      throw Error("Кадило восстанавливается 15 минут.");
    const pair = await resolvePair(actor, {
        ...c,
        target: c.target || actor.uuid,
      }),
      source = pair.source.token;
    const participants =
      pair.mode === "narrative"
        ? await areaParticipants(pair, c)
        : Array.from(source.parent.tokens || [])
            .filter(
              (t) =>
                t.actor?.system?.characteristics &&
                Math.hypot(
                  tokenCenter(source).x - tokenCenter(t).x,
                  tokenCenter(source).y - tokenCenter(t).y,
                ) /
                  pair.px <=
                  2,
            )
            .map((token) => ({ actor: token.actor, token }));
    await spendAction(actor, 1);
    item.parameters.censer = true;
    item.parameters.censerReady = worldTime() + 900;
    await saveImplant(actor, item);
    for (const t of participants) {
      if (t.actor.getFlag("koronus", "cyberContext")?.nonLiving) continue;
      const st = structuredClone(
        t.actor.getFlag("koronus", "featureState") || {
          sessions: [],
          history: {},
          blocked: {},
        },
      );
      st.sessions.push({
        id: event + ":" + t.actor.uuid,
        featureId: "censer",
        name: "Дым кадила",
        start: worldTime(),
        end: worldTime() + 6,
        effects: [{ type: "modifier", stat: "ws", value: -5 }],
        removableByDetox: false,
      });
      await t.actor.setFlag("koronus", "featureState", st);
    }
    animate("smoking", source, source, event);
    log.lines.push("Кадило: живые существа в 2 м получают −5 НББ на раунд.");
    return log;
  }
  if (c.operation === "grip") {
    if (d.id !== "manipulator") throw Error("Не установлен манипулятор.");
    if (!item.parameters.gripping) {
      const target = await targetNear(actor, c, 1.5);
      item.parameters.anchorTokenUuid = target.uuid;
    }
    item.parameters.gripping = !item.parameters.gripping;
    await saveImplant(actor, item);
    log.lines.push(
      item.parameters.gripping
        ? "Манипулятор закреплён на подтверждённой опоре."
        : "Манипулятор отпустил опору.",
    );
    return log;
  }
  if (c.operation === "record") {
    item.parameters.recording = !item.parameters.recording;
    item.parameters.recordedAt = worldTime();
    await saveImplant(actor, item);
    log.lines.push(
      `Запись ${item.parameters.recording ? "начата" : "остановлена"}, игровое время ${worldTime()}. Содержание записи ведётся в заметках импланта.`,
    );
    return log;
  }
  if (c.operation === "recall") {
    if (d.id !== "memorance") throw Error("Нет Мнемоника.");
    if (c.detail)
      return featureCheck(actor, { stat: "int" }, log, {
        label: "Мнемоник: сложная деталь",
      }).then(() => log);
    log.lines.push(
      "Мнемоник: обычные известные сведения вспоминаются автоматически.",
    );
    return log;
  }
  if (c.operation === "locate") {
    const t = tokenDocument(actor);
    log.lines.push(
      `Матрица: координаты ${t?.x ?? "неизвестно"}, ${t?.y ?? "неизвестно"}; высота ${t?.elevation ?? environment(actor).elevation ?? "неизвестна"}; игровое время ${worldTime()}. Для выбора маршрута нужна карта.`,
    );
    return log;
  }
  if (c.operation === "vox") {
    const t = await targetNear(actor, c, 1000);
    await communicate(actor, t, log, {
      range: 1000,
      label: "Вокс-имплантат",
      usingImplants: [item.id],
    });
    return log;
  }
  if (c.operation === "interlock") {
    if (!author.isGM)
      throw Error("Нарушение смыслового запрета подтверждает ведущий.");
    if (!item.parameters.restriction)
      throw Error("Не задан запрет предохранителя.");
    await condition(
      actor,
      item.parameters.punishment === "death" ? "dead" : "unconscious",
    );
    item.parameters.triggered = true;
    await saveImplant(actor, item);
    log.lines.push(
      `Предохранитель: нарушено «${item.parameters.restriction}», ${item.parameters.punishment === "death" ? "смерть" : "беспамятство"}.`,
    );
    return log;
  }
  if (c.operation === "check") {
    await featureCheck(
      actor,
      { ...c.query, implantId: item.id, usingImplants: [item.id] },
      log,
      { label: item.name },
    );
    return log;
  }
  throw Error("Действие не предусмотрено этой моделью.");
}
registerFeatureAction("feature:cyber", cyberAction);
export async function tickImplants(actor, log) {
  for (const item of implants(actor))
    if (
      item.status === "installing" &&
      item.parameters.surgeryEnd <= worldTime()
    )
      await completeInstallation(actor, item, log);
}
Hooks.once("ready", () => {
  if (game.users.activeGM?.id === game.user.id)
    serial(async () => {
      const log = createEventLog();
      for (const a of characterActors()) await tickImplants(a, log);
      if (log.lines.length)
        await ChatMessage.create({
          rolls: log.rolls,
          content: log.lines.map(esc).join("<br>"),
        });
    });
  Hooks.on("updateToken", (token, change, options,userId) => {
    if(gmManual(options,userId))return;
    if (gameplayMode() === "narrative") return;
    if (
      game.users.activeGM?.id !== game.user.id ||
      (change.x === undefined && change.y === undefined)
    )
      return;
    for (const i of implants(token.actor).filter(
      (i) =>
        i.profileId === "interlock" &&
        i.installed &&
        i.status === "installed" &&
        !i.parameters.triggered &&
        i.parameters.restrictionRegionId,
    )) {
      const region = token.parent.regions?.get(
        i.parameters.restrictionRegionId,
      );
      if (region && !inRegion(region, token))
        serial(async () => {
          const out = await cyberAction(
            token.actor,
            { implant: i.id, operation: "interlock" },
            "interlock:" + i.id,
            game.user,
          );
          await ChatMessage.create({
            rolls: out.rolls,
            content: out.lines.map(esc).join("<br>"),
          });
        });
    }
  });
  Hooks.on("updateWorldTime", () => {
    if (game.users.activeGM?.id !== game.user.id) return;
    serial(async () => {
      const log = createEventLog();
      for (const a of characterActors()) await tickImplants(a, log);
      if (log.lines.length)
        await ChatMessage.create({
          rolls: log.rolls,
          content: log.lines.map((l) => `<p>${esc(l)}</p>`).join(""),
        });
    });
  });
});
