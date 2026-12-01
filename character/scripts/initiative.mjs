import {requestTalentChoice} from '../../combat/talent-choice.mjs';
import { personalInitiative, formationInitiative } from "../../talents/initiative.mjs";
import { hasTalent } from "../../talents/model.mjs";
import { serial } from "../../weapons/runtime.mjs";
import { effectiveStat } from "../../features/model.mjs";
import { linkedActors } from "../../factions/scripts/model.mjs";
import { assigned } from "../../core/talents.mjs";

const MOD = "koronus";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const norm = (s) =>
  String(s ?? "")
    .trim()
    .toLocaleLowerCase("ru")
    .replace(/[ё]/g, "е");
const formationNames = new Set(["боевое построение", "combat formation"]);
const primaryGM = () =>
  game.users?.activeGM ||
  Array.from(game.users || []).find((u) => u.isGM && u.active);
export const hasCombatFormation = (actor) => {
  if (!actor) return false;
  const values = [
    ...Object.values(assigned(actor) || {}),
    ...Array.from(actor.items || []),
  ];
  return values.some((t) =>
    formationNames.has(norm(t?.name || t?.system?.name)),
  );
};
const agilityBonus = personalInitiative;
const intelligenceBonus = (actor) =>
  Math.max(0, Math.round(effectiveStat(actor, "int").bonus));
const activeCombat = () => game.combat || null;
const findCombatant = (combat, actorUuid) =>
  combat?.combatants?.find((c) => c.actor?.uuid === actorUuid);
const factionKeys = (actor) => {
  const keys = new Set();
  if (!actor) return keys;
  const id = actor.token?.actorId ?? actor.baseActor?.id ?? actor.id;
  for (const j of game.journal || []) {
    const d = j.getFlag?.(MOD, "data");
    if (d && linkedActors(d).includes(id)) keys.add(`journal:${j.id}`);
  }
  const f = actor?.getFlag?.(MOD, "faction") ?? actor?.system?.bio?.faction;
  if (f != null && f !== "") keys.add(`value:${String(f)}`);
  return keys;
};
const sharesFaction = (a, b) => {
  const keys = factionKeys(a);
  return [...factionKeys(b)].some((k) => keys.has(k));
};
const canControl = (actor, user) =>
  Boolean(user?.isGM || actor?.testUserPermission?.(user, "OWNER"));
const decisionUsers = (actor) =>
  actor?.type === "npc"
    ? []
    : Array.from(game.users || []).filter(
        (u) => u.active && !u.isGM && actor?.testUserPermission?.(u, "OWNER"),
      );
async function submit(type, data = {}) {
  const gm = primaryGM();
  if (!gm) throw new Error("Для записи инициативы нужен активный ведущий.");
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker(),
    whisper: [...new Set([gm.id, game.user.id])],
    content: `<p>${esc({ join: "Вступление в бой без броска", propose: "Боевое построение", roll: "Бросок инициативы", choose: "Выбор бонуса и бросок" }[type] || "Инициатива")}: запрос ведущему.</p>`,
    flags: {
      [MOD]: {
        initiativeRequest: {
          type,
          ...data,
          userId: game.user.id,
          requestId: foundry.utils.randomID(),
        },
      },
    },
  });
}
async function closeInvitations(
  combatId,
  combatantId,
  reason = "Инициатива этого участника уже определена. Приглашение закрыто.",
) {
  if (primaryGM()?.id !== game.user.id) return;
  for (const m of game.messages || []) {
    const offer = m.getFlag?.(MOD, "initiativeOffer");
    if (
      !offer ||
      offer.combatId !== combatId ||
      offer.combatantId !== combatantId ||
      offer.closed
    )
      continue;
    await m.update({
      content: `<section class="kor-initiative-card"><p>${esc(reason)}</p></section>`,
      [`flags.${MOD}.initiativeOffer.closed`]: true,
    });
  }
}
export async function requestInitiative(actor) {
  if(hasTalent(actor,'Бортовой боец')){
    const answer=await foundry.applications.api.DialogV2.input({window:{title:'Бортовой боец · инициатива'},content:'<label><input type="checkbox" name="planet"> На открытой поверхности планеты (не в туннеле / помещении): −2 к инициативе</label>',ok:{label:'Продолжить'}});
    if(!answer)return;const value=answer.get?.('planet')??answer.object?.planet??answer.planet;await actor.setFlag('koronus','fleetPlanetOpen',[true,'on','true'].includes(value));
  }
  const combat = activeCombat(),
    c = findCombatant(combat, actor?.uuid);
  if (!combat)
    throw new Error(
      "Ведущий должен создать текущий бой в трекере Foundry. Токен не требуется.",
    );
  if (c?.initiative != null) throw new Error("Инициатива уже определена.");
  if (!canControl(actor, game.user)) throw new Error("Нет прав на этот лист.");
  const pending = c?.getFlag(MOD, "initiativePending");
  if (pending) {
    const form = await foundry.applications.api.DialogV2.input({
      window: { title: "Инициатива · Боевое построение" },
      content: `<label>Бонус до броска<select name="choice"><option value="agility">1к10 + ${agilityBonus(actor)} · мой личный бонус</option><option value="formation">1к10 + ${formationInitiative(actor,pending.formation)} · Интеллект ${esc(pending.sourceName || "командира")} + мои личные бонусы</option></select></label>`,
      ok: { label: "Выбрать и бросить" },
    });
    if (!form) return;
    const choice = form.choice ?? form.get?.("choice") ?? form.object?.choice;
    if (!["agility", "formation"].includes(choice))
      throw Error("Выберите бонус инициативы.");
    return submit("choose", {
      combatId: combat.id,
      combatantId: c.id,
      actorUuid: actor.uuid,
      choice,
      formationBonus: pending.formation,
      proposalId: pending.id,
      sourceActorUuid: pending.sourceActorUuid,
    });
  }
  if (hasTalent(actor, "Боевое чутьё")) {
    const f = await foundry.applications.api.DialogV2.input({
      window: { title: "Боевое чутьё · инициатива" },
      content: `<label>Личная инициатива<select name="stat"><option value="ag">Ловкость: +${personalInitiative(actor, "ag")}</option><option value="per">Восприятие: +${personalInitiative(actor, "per")}</option></select></label>`,
      ok: { label: "Бросить" },
    });
    if (!f) return;
    await actor.setFlag(
      MOD,
      "initiativeStat",
      (f.stat ?? f.get?.("stat") ?? f.object?.stat) === "per" ? "per" : "ag",
    );
  }
  await submit("roll", {
    combatId: combat.id,
    combatantId: c?.id,
    actorUuid: actor.uuid,
    choice: "agility",
  });
}
export async function requestJoinCombat(actor) {
  const combat = activeCombat();
  if (!combat)
    throw Error(
      "Ведущий должен создать текущий бой в трекере Foundry. Токен не требуется.",
    );
  if (!canControl(actor, game.user)) throw Error("Нет прав на этот лист.");
  return submit("join", { combatId: combat.id, actorUuid: actor.uuid });
}
export async function requestFormation(actor) {
  const combat = activeCombat();
  if (!combat)
    throw Error(
      "Создайте текущий бой в трекере. Начинать бой и бросать инициативу пока не нужно.",
    );
  if (!hasCombatFormation(actor))
    throw Error("На листе нет таланта «Боевое построение».");
  if (!canControl(actor, game.user)) throw Error("Нет прав на этот лист.");
  if (game.user.id !== primaryGM()?.id)
    return submit("propose", { combatId: combat.id, actorUuid: actor.uuid });
  return serial(() => requestFormationFromGM(actor, combat.id, game.user));
}
function currentCombat(id) {
  const combat = game.combats?.get(id);
  if (!combat || combat.id !== game.combat?.id)
    throw Error(
      "Этот бой больше не выбран ведущим. Повторите запрос в текущем бою.",
    );
  return combat;
}
async function ensureCombatant(combat, actor, user) {
  if (
    actor?.documentName !== "Actor" ||
    !["acolyte", "npc"].includes(actor.type) ||
    !canControl(actor, user)
  )
    throw Error("Нет прав на персонажа.");
  const existing = findCombatant(combat, actor.uuid);
  if (existing) return existing;
  const activeId = combat.started ? combat.combatant?.id : null,
    token = actor.token;
  const [created] = await combat.createEmbeddedDocuments("Combatant", [
    {
      actorId: actor.id,
      name: actor.name,
      img: actor.img,
      initiative: null,
      ...(token ? { tokenId: token.id, sceneId: token.parent.id } : {}),
    },
  ]);
  if (activeId) {
    combat.setupTurns?.();
    const index = Array.from(combat.turns || []).findIndex(
      (c) => c.id === activeId,
    );
    if (index >= 0 && index !== combat.turn)
      await combat.update({ turn: index });
  }
  return created;
}
function offerContent(actor, r) {
  return `<section class="kor-initiative-card"><h3>Боевое построение · ${esc(actor.name)}</h3><p>${esc(r.actorName)}, выбери бонус до броска:</p><button type="button" data-initiative-choice="agility" data-proposal="${esc(r.proposalId)}">1к10 + ${r.agility} · мой личный бонус</button> <button type="button" data-initiative-choice="formation" data-proposal="${esc(r.proposalId)}">1к10 + ${r.formationTotal} · Интеллект ${esc(actor.name)} + мои личные бонусы</button></section>`;
}
function installInitiativeOrder() {
  const CombatClass = CONFIG.Combat?.documentClass;
  const proto = CombatClass?.prototype;
  if (!proto) return;
  if (proto.rollInitiative && !proto.rollInitiative._koronus) {
    const original = proto.rollInitiative;
    const wrapped = async function (ids, ...args) {
      const requested =
        ids == null
          ? Array.from(this.combatants || [], (c) => c.id)
          : Array.isArray(ids)
            ? ids
            : [ids];
      const eligible = requested.filter((id) => {
        const c =
          this.combatants?.get?.(id) ||
          this.combatants?.find?.((x) => x.id === id);
        return (
          c && c.initiative == null && !c.getFlag(MOD, "initiativePending")
        );
      });
      if (!eligible.length) return this;
      const firstOptions =
        args[0] && typeof args[0] === "object" && !Array.isArray(args[0])
          ? args[0]
          : {};
      const result = await original.call(
        this,
        eligible,
        { ...firstOptions, koronusInitiativeOrder: true },
        ...args.slice(1),
      );
      const rolled = eligible
        .map(
          (id) =>
            this.combatants?.get?.(id) ||
            this.combatants?.find?.((x) => x.id === id),
        )
        .filter((c) => c && c.initiative != null);
      for (const c of rolled) await closeInvitations(this.id, c.id);
      const groups = new Map();
      for (const c of rolled) {
        const n = Math.round(Number(c.initiative));
        groups.set(n, [...(groups.get(n) || []), c]);
      }
      for (const [base, group] of groups)
        if (group.length > 1) await resolveTieGroup(this, base);
      return result;
    };
    wrapped._koronus = true;
    proto.rollInitiative = wrapped;
  }
  const setup = proto.setupTurns;
  if (typeof setup === "function" && !setup._koronus) {
    const ordered = function (...args) {
      const result = setup.apply(this, args),
        manual = this.getFlag?.(MOD, "initiativeOrder");
      if (!Array.isArray(manual) || !this._turns?.length) return result;
      const ranks = new Map(manual.map((id, i) => [id, i])),
        fallback = new Map(this._turns.map((c, i) => [c.id, i]));
      this._turns.sort(
        (a, b) =>
          (ranks.get(a.id) ?? 1e9) - (ranks.get(b.id) ?? 1e9) ||
          (fallback.get(a.id) || 0) - (fallback.get(b.id) || 0),
      );
      return this._turns;
    };
    ordered._koronus = true;
    proto.setupTurns = ordered;
  }
}
/** Равная инициатива: у персонажей сравнивается бонус Ловкости, у кораблей и прочих без характеристик — бонус обнаружения. */
const hasCharacteristics = (actor) => Boolean(actor?.system?.characteristics?.agility);
const tieValue = (actor) =>
  hasCharacteristics(actor)
    ? effectiveStat(actor, "ag").bonus
    : actor?.type === "voidship"
      ? Math.floor((Number(actor.system?.detection) || 0) / 10)
      : 0;
async function resolveTieGroup(combat, base) {
  const group = Array.from(combat.combatants || []).filter(
    (c) =>
      c.initiative != null &&
      Math.round(
        Number(c.getFlag(MOD, "initiativeSource")?.base ?? c.initiative),
      ) === base,
  );
  if (group.length < 2) return;
  const ranks = group.map((c) => ({
    c,
    ag: tieValue(c.actor),
    tiebreak: null,
  }));
  const byAg = new Map();
  for (const r of ranks) byAg.set(r.ag, [...(byAg.get(r.ag) || []), r]);
  for (const tied of byAg.values())
    if (tied.length > 1) {
      let unresolved = tied;
      for (let attempt = 0; unresolved.length > 1 && attempt < 20; attempt++) {
        for (const r of unresolved)
          r.tiebreak = (await new Roll("1d10").evaluate()).total;
        const equal = new Map();
        for (const r of unresolved)
          equal.set(r.tiebreak, [...(equal.get(r.tiebreak) || []), r]);
        unresolved = [...equal.values()]
          .filter((rows) => rows.length > 1)
          .flat();
      }
      if (unresolved.length > 1)
        unresolved.sort((a, b) => a.c.id.localeCompare(b.c.id));
    }
  ranks.sort((a, b) => b.ag - a.ag || (b.tiebreak ?? 0) - (a.tiebreak ?? 0));
  for (let i = 0; i < ranks.length; i++) {
    const x = ranks[i],
      src = x.c.getFlag(MOD, "initiativeSource") || {};
    await x.c.update(
      {
        initiative: base + (ranks.length - i) * 0.000001,
        [`flags.${MOD}.initiativeSource`]: {
          ...src,
          base,
          agility: x.ag,
          tiebreak: x.tiebreak,
          tieBreak: x.tiebreak != null,
        },
      },
      { koronusInitiativeOrder: true },
    );
  }
  await ChatMessage.create({
    content: `<p>Равенство инициативы ${base}: ${ranks.map((x) => `${esc(x.c.name)}: Ловк. ${x.ag}${x.tiebreak == null ? "" : `, доп. к10 ${x.tiebreak}`}`).join(" · ")}. Очерёдность разрешена.</p>`,
  });
}
async function moveCombatant(combat, id, direction) {
  if (!game.user.isGM || !combat) return;
  const rows = Array.from(combat.turns || []).filter(
    (c) => c.initiative != null,
  );
  let index = rows.findIndex((c) => c.id === id);
  if (index < 0) index = rows.findIndex((c) => c.combatant?.id === id);
  const other = index + direction;
  if (index < 0 || other < 0 || other >= rows.length) return;
  const activeId = combat.combatant?.id;
  [rows[index], rows[other]] = [rows[other], rows[index]];
  await combat.setFlag(
    MOD,
    "initiativeOrder",
    rows.map((c) => c.id),
  );
  combat.setupTurns?.();
  if (combat.started && activeId) {
    const next = Array.from(combat.turns || []).findIndex(
      (c) => c.id === activeId,
    );
    if (next >= 0) await combat.update({ turn: next });
  }
}
function addTrackerControls(app, html) {
  const root = html?.[0] || html;
  if (!game.user.isGM || !root?.querySelectorAll) return;
  const combat = app?.viewed || game.combat;
  if (!combat) return;
  for (const row of root.querySelectorAll(".combatant[data-combatant-id]")) {
    if (row.querySelector("[data-koronus-init-move]")) continue;
    const id = row.dataset.combatantId,
      c =
        combat.combatants?.get?.(id) ||
        combat.combatants?.find?.((x) => x.id === id);
    if (!c || c.initiative == null) continue;
    const controls = document.createElement("span");
    controls.className = "kor-initiative-order-controls";
    for (const [dir, label] of [
      [-1, "↑"],
      [1, "↓"],
    ]) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.koronusInitMove = String(dir);
      b.dataset.combatantId = id;
      b.title = dir < 0 ? "Переместить выше" : "Переместить ниже";
      b.textContent = label;
      b.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        void moveCombatant(combat, id, dir).catch((err) =>
          ui.notifications.warn(err.message),
        );
      });
      controls.append(b);
    }
    row.append(controls);
    const src = c.getFlag(MOD, "initiativeSource");
    if (src?.base != null) {
      const n = row.querySelector(".token-initiative, .initiative");
      if (n) n.textContent = String(src.base);
    }
  }
}
async function resolveRoll(req, userId) {
  const combat = currentCombat(req.combatId),
    user = game.users.get(userId);
  const activeId = combat.started ? combat.combatant?.id : null;
  let c =
    combat.combatants?.get?.(req.combatantId) ||
    findCombatant(combat, req.actorUuid);
  let actor = c?.actor;
  if (c && actor?.uuid !== req.actorUuid)
    throw Error("Участник боя не соответствует персонажу запроса.");
  if (!actor && req.type === "roll") {
    actor = await fromUuid(req.actorUuid);
    c = await ensureCombatant(combat, actor, user);
  }
  if (!c || !actor || !canControl(actor, user) || c.initiative != null) return;
  const pending = c.getFlag(MOD, "initiativePending"),
    pendingId = typeof pending === "string" ? pending : pending?.id;
  if (!["agility", "formation"].includes(req.choice)) return;
  if (pending && pendingId !== req.proposalId) return;
  if (
    req.choice === "formation" &&
    (!pending ||
      pendingId !== req.proposalId ||
      pending.combatId !== combat.id ||
      pending.sourceActorUuid !== req.sourceActorUuid ||
      Number(req.formationBonus) !== Number(pending.formation))
  )
    return;
  const bonus =
    req.choice === "formation"
      ? formationInitiative(actor, pending.formation)
      : agilityBonus(actor);
  if (!Number.isFinite(bonus)) return;
  let roll = await new Roll(
    `1d10 + ${Math.max(0, Math.floor(bonus))}`,
  ).evaluate();
  if(hasTalent(actor,'Упорный выживальщик')){
    const answer=await requestTalentChoice(actor,'Упорный выживальщик',`Инициатива ${roll.total}. Можно перебросить; второй результат окончательный.`,[{id:'keep',label:'Оставить '+roll.total},{id:'reroll',label:'Перебросить'}]);
    if(answer==='reroll'){await roll.toMessage({speaker:ChatMessage.getSpeaker({actor}),flavor:'Упорный выживальщик · первый результат, заменён перебросом'});roll=await new Roll(`1d10 + ${Math.max(0,Math.floor(bonus))}`).evaluate();}
  }
  const base = Math.floor(roll.total);
  await c.update(
    {
      initiative: base,
      [`flags.${MOD}.initiativeSource`]: {
        bonus,
        kind: req.choice === "formation" ? "combatFormation" : "agility",
        sourceActorUuid: req.sourceActorUuid || actor.uuid,
        formula: `1к10 + ${bonus}`,
        roll: roll.total,
      },
    },
    { koronusInitiativeOrder: true },
  );
  await c.unsetFlag(MOD, "initiativePending");
  await closeInvitations(combat.id, c.id);
  await resolveTieGroup(combat, base);
  if (activeId) {
    combat.setupTurns?.();
    const index = Array.from(combat.turns || []).findIndex(
      (x) => x.id === activeId,
    );
    if (index >= 0 && index !== combat.turn)
      await combat.update({ turn: index });
  }
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `Инициатива · ${req.choice === "formation" ? "Боевое построение" : "Личный бонус"} · ${actor.name}`,
  });
}
export async function handleInitiativeRequest(message) {
  if (!game.user.isGM || primaryGM()?.id !== game.user.id) return;
  const req = message.getFlag(MOD, "initiativeRequest");
  if (!req) return;
  if (message.getFlag(MOD, "initiativeRequestDone")) return;
  await message.setFlag(MOD, "initiativeRequestDone", true);
  const userId =
    message.author?.id ||
    message.user?.id ||
    (typeof message.user === "string" ? message.user : null);
  if (!userId) return;
  if (req.type === "join") {
    const combat = currentCombat(req.combatId),
      actor = await fromUuid(req.actorUuid);
    return ensureCombatant(combat, actor, game.users.get(userId));
  }
  if (req.type === "roll") return resolveRoll(req, userId);
  if (req.type === "choose") return resolveRoll(req, userId);
  if (req.type === "propose") {
    const actor = await fromUuid(req.actorUuid);
    if (!canControl(actor, game.users.get(userId))) return;
    return requestFormationFromGM(actor, req.combatId, game.users.get(userId));
  }
}
async function requestFormationFromGM(actor, combatId, user) {
  const combat = currentCombat(combatId);
  if (!canControl(actor, user)) throw Error("Нет прав на этот лист.");
  if (!hasCombatFormation(actor))
    throw Error("На листе нет таланта «Боевое построение».");
  if (!factionKeys(actor).size)
    throw Error(
      "Назначьте персонажа во фракции как капитана или участника свиты. Одного назначения аккаунта игрока недостаточно.",
    );
  await ensureCombatant(combat, actor, user);
  const allies = Array.from(combat.combatants || []).filter(
    (c) =>
      ["acolyte", "npc"].includes(c.actor?.type) &&
      sharesFaction(actor, c.actor),
  );
  const unrolled = allies.filter((c) => c.initiative == null && hasCharacteristics(c.actor)),
    eligible = unrolled.filter((c) => !c.getFlag(MOD, "initiativePending"));
  if (!eligible.length) {
    if (unrolled.length)
      throw Error(
        "Предложение уже ожидает выбора. Нажмите «Выбрать бонус и бросить» в боевом окне или воспользуйтесь карточкой в чате.",
      );
    throw Error(
      "У всех участников этой фракции инициатива уже брошена. Боевое построение выбирают до броска. Для нового расчёта ведущий должен сбросить инициативу в трекере или создать новый бой.",
    );
  }
  const bonus = intelligenceBonus(actor),
    proposalId = foundry.utils.randomID();
  for (const c of eligible) {
    const owners = decisionUsers(c.actor),
      users = owners.length ? owners : [primaryGM()].filter(Boolean);
    const pending = {
      id: proposalId,
      combatId: combat.id,
      formation: bonus,
      sourceActorUuid: actor.uuid,
      sourceName: actor.name,
    };
    await c.setFlag(MOD, "initiativePending", pending);
    for (const user of users) {
      const offer = {
        combatId: combat.id,
        combatantId: c.id,
        actorUuid: c.actor.uuid,
        userId: user.id,
        actorName: c.actor.name,
        agility: agilityBonus(c.actor),
        formation: bonus,
        formationTotal: formationInitiative(c.actor, bonus),
        proposalId,
        sourceActorUuid: actor.uuid,
      };
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        whisper: [user.id],
        content: offerContent(actor, offer),
        flags: { [MOD]: { initiativeOffer: offer } },
      });
    }
  }
  return eligible.length;
}
export function initializeInitiative() {
  installInitiativeOrder();
  const refresh = (combatant) => {
    const actors = combatant?.actor
      ? [combatant.actor, game.actors?.get?.(combatant.actorId)]
      : Array.from(game.actors || []);
    for (const actor of new Set(actors.filter(Boolean)))
      for (const app of Object.values(actor.apps || {}))
        if (app.rendered) app.render({ force: false });
  };
  for (const hook of ["createCombatant", "updateCombatant", "deleteCombatant"])
    Hooks.on(hook, refresh);
  for (const hook of ["createCombat", "updateCombat", "deleteCombat"])
    Hooks.on(hook, () => refresh());
  Hooks.on("renderCombatTracker", addTrackerControls);
  Hooks.on("preUpdateCombatant", (c, changes, options, userId) => {
    if (
      options?.koronusInitiativeOrder ||
      changes?.initiative === undefined ||
      !game.users?.get?.(userId)?.isGM ||
      !c.parent?.started
    )
      return;
    options.koronusInitiativeActiveId = c.parent.combatant?.id || null;
  });
  Hooks.on("updateCombatant", (c, changes, options) => {
    if (
      !game.user.isGM ||
      options?.koronusInitiativeOrder ||
      changes?.initiative === undefined
    )
      return;
    if (changes.initiative == null) {
      void (async () => {
        await c.unsetFlag(MOD, "initiativeSource");
        await c.unsetFlag(MOD, "initiativePending");
        await closeInvitations(
          c.parent?.id,
          c.id,
          "Инициатива сброшена. При необходимости предложите построение заново.",
        );
        await c.parent?.unsetFlag(MOD, "initiativeOrder");
      })().catch(console.error);
      return;
    }
    const n = Number(changes.initiative);
    if (Number.isFinite(n))
      void (async () => {
        const combat = c.parent,
          activeId = options?.koronusInitiativeActiveId;
        await c.setFlag(MOD, "initiativeSource", {
          kind: "manual",
          bonus: null,
          base: n,
          formula: "Вручную ведущим",
        });
        await c.unsetFlag(MOD, "initiativePending");
        await closeInvitations(combat?.id, c.id);
        await combat?.unsetFlag(MOD, "initiativeOrder");
        combat?.setupTurns?.();
        if (combat?.started && activeId) {
          const turn = Array.from(combat.turns || []).findIndex(
            (x) => x.id === activeId,
          );
          if (turn >= 0 && turn !== combat.turn) await combat.update({ turn });
        }
      })();
  });
  Hooks.on("createChatMessage", (m) => {
    if (
      game.user.isGM &&
      primaryGM()?.id === game.user.id &&
      m.getFlag(MOD, "initiativeRequest")
    )
      void serial(() => handleInitiativeRequest(m)).catch(async (e) => {
        console.error("Koronus initiative", e);
        await m.update({ content: `<p>Инициатива: ${esc(e.message)}</p>` });
      });
  });
  Hooks.on("renderChatMessageHTML", (m, html) => {
    const offer = m.getFlag(MOD, "initiativeOffer"),
      root = html?.[0] || html;
    if (
      !offer ||
      offer.closed ||
      !root?.querySelector ||
      root.querySelector("[data-initiative-live]")
    )
      return;
    const buttons = root.querySelectorAll("[data-initiative-choice]");
    if (!buttons.length) return;
    for (const b of buttons) {
      b.dataset.initiativeLive = "";
      b.addEventListener("click", async () => {
        if (game.user.id !== offer.userId && !game.user.isGM)
          return ui.notifications.warn(
            "Это приглашение адресовано другому участнику.",
          );
        b.disabled = true;
        try {
          await submit("choose", {
            combatId: offer.combatId,
            combatantId: offer.combatantId,
            actorUuid: offer.actorUuid,
            choice: b.dataset.initiativeChoice,
            formationBonus: offer.formation,
            proposalId: offer.proposalId,
            sourceActorUuid: offer.sourceActorUuid,
          });
          for (const x of buttons) x.disabled = true;
        } catch (e) {
          ui.notifications.warn(e.message);
          b.disabled = false;
        }
      });
    }
  });
}
Hooks.once("ready", initializeInitiative);
