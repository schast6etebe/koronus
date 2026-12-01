import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  a,
  b,
  ta,
  tb,
  gm,
  player,
  queue,
  docs,
  makeActor,
  patch,
  W,
  callbacks,
  cards,
} from "./helpers/equipment-world.mjs";
import { POWER_BY_ID as P, POWERS } from "../psychic/catalog.mjs";
import {STORM_POWERS} from '../psychic/storm-powers.mjs';
import {
  powerLevel,
  shouldPhenomena,
  learningErrors,
  activeCasts,
  mastery,
} from "../psychic/model.mjs";
import {
  psychicAction,
  preflightPsychic,
  reconcilePsychic,
  endCast,
  addPsychicSession,
} from "../psychic/runtime.mjs";
import { withActionContext } from "../play/scope.mjs";
import { actionScopeFor } from "../play/preflight.mjs";
import {
  featureEffects,
  effectiveArmor,
  modifiersFor,
} from "../features/model.mjs";
import { PHENOMENA, PERILS, tableResult } from "../psychic/tables.mjs";
import { gmMode, gmManual } from "../gm/permissions.mjs";
import { gmAction, inversePatch, conflictFree } from "../gm/runtime.mjs";
import { blockMovement } from "../weapons/states.mjs";
let settings;
beforeEach(() => {
  settings = new Map([
    ["gameplayMode", "narrative"],
    ["actionLedger", {}],
    ["actionApprovals", {}],
  ]);
  game.settings = {
    get: (_n, k) => settings.get(k),
    set: async (_n, k, v) => settings.set(k, structuredClone(v)),
    register() {},
  };
  game.scenes=[];
  a.system.psy.rating = 4;
  a.system.wounds = { value: 100, max: 100 };
  b.system.wounds = { value: 100, max: 100 };
  for (const x of [a, b]) {
    x.items.get = function (id) {
      return this.find((i) => i.id === id);
    };
    for (const s of Object.values(x.system.characteristics)) s.base = 40;
  }
  gm.getFlag = () => true;
  player.getFlag = () => true;
});
function learn(p, actor = a) {
  actor.items.push({
    id: p.id,
    type: "psychicpower",
    name: p.name,
    getFlag: () => ({ powerId: p.id }),
  });
}
async function run(id, c = {}, dice = []) {
  const p = P[id];
  if (!a.items.get(id)) learn(p);
  queue.push(...dice);
  const input = {
    itemId: id,
    mode: "fettered",
    distance: 1,
    lineOfSight: true,
    ...c,
  };
  return withActionContext(await actionScopeFor(a, input, gm), async () => {
    await preflightPsychic(a, input, gm);
    return psychicAction(a, input, "event" + Math.random(), gm);
  });
}
test("catalogue covers 129 abilities, including the four schools, Into the Storm, the ork Waaagh! discipline and the Navis Primer", () => {
  assert.equal(POWERS.length, 129);
  assert.equal(new Set(POWERS.map((p) => p.id)).size, 129);
  assert.ok(POWERS.every(p=>p.prerequisites.every(id=>P[id])),'все требования ссылаются на существующие приёмы');
  assert.equal(POWERS.filter(p=>p.discipline==='waaagh').length,13);
  assert.equal(STORM_POWERS.length,18);
  assert.equal(STORM_POWERS.filter(p=>p.discipline==='theosophy').length,7);
  assert.ok(STORM_POWERS.every(p=>p.prerequisites.every(id=>P[id])));
  assert.equal(P.thoughtSending.test, "none");
  assert.equal(P.crush.test, "opposed:t");
  assert.equal(P.auraReading.test, "psyniscience");
});
test('Theosophy mastery is a GM choice after all seven powers; its restricted bonus applies once',()=>{
  a.flags.koronus.psychicProfile={disciplines:['theosophy'],theosophyMastery:true};
  learn(P.detectWarpBreach);
  assert.equal(mastery(a,'theosophy'),false);
  for(const p of STORM_POWERS.filter(p=>p.discipline==='theosophy'&&p.id!=='detectWarpBreach'))learn(p);
  assert.equal(mastery(a,'theosophy'),true);
  assert.equal(powerLevel(a,P.sanctuary,'fettered').rating,3);
  a.flags.koronus.psychicProfile.theosophyMastery=false;
  assert.equal(mastery(a,'theosophy'),false);
  assert.equal(powerLevel(a,P.sanctuary,'fettered').rating,2);
});
test("bound/unbound risk and immutable rating", () => {
  assert.equal(powerLevel(a, P.forceBolt, "fettered").rating, 2);
  assert.equal(powerLevel(a, P.forceBolt, "push", 3).rating, 7);
  assert.equal(powerLevel(a, P.forceBolt, "push", 3).risk, 15);
  a.flags.koronus.psychicProfile = { nature: "unbound" };
  assert.equal(powerLevel(a, P.forceBolt, "push", 4).risk, 40);
  assert.equal(powerLevel(a, P.forceBolt, "unfettered").risk, 20);
  assert.equal(a.system.psy.rating, 4);
});
test("phenomena on failed doubles and push, none on fettered or Short Telepathy", () => {
  assert.equal(shouldPhenomena(P.forceBolt, { mode: "unfettered" }, 99), true);
  assert.equal(shouldPhenomena(P.forceBolt, { mode: "fettered" }, 99), false);
  assert.equal(shouldPhenomena(P.shortTelepathy, { mode: "push" }, 11), false);
  assert.equal(shouldPhenomena(P.thoughtSending, { mode: "push" }, null), true);
});
test("all percentile outcomes select a table row", () => {
  for (let i = 1; i <= 160; i++) {
    assert.ok(tableResult(PHENOMENA, i));
    assert.ok(tableResult(PERILS, i));
  }
});
test("Force Bolt uses common armor/TB damage without tokens", async () => {
  delete globalThis.canvas;
  const out = await run("forceBolt", { target: b.uuid }, [20, 12, 3]);
  assert.equal(b.system.wounds.value, 92);
  assert.ok(out.lines.some((x) => x.includes("Отбросить")));
  assert.equal(queue.length, 0);
});
test("Shield adds rating to existing armor, ends cleanly, never duplicates", async () => {
  await run("shield", {}, [20]);
  assert.equal(effectiveArmor(a, "body", 4), 6);
  await reconcilePsychic(a);
  await reconcilePsychic(a);
  assert.equal(effectiveArmor(a, "body", 4), 6);
  await endCast(a, activeCasts(a)[0].id);
  assert.equal(effectiveArmor(a, "body", 4), 4);
});
test("Thought Sending uses no invented focus roll", async () => {
  await run("thoughtSending", { target: b.uuid, willing: true }, []);
  assert.equal(queue.length, 0);
  assert.equal(activeCasts(a).length, 1);
});
test("failed psychic roll still produces phenomenon and insanity", async () => {
  await run("forceBolt", { target: b.uuid, mode: "unfettered" }, [99, 10]);
  assert.equal(a.system.insanity, 1);
  assert.equal(b.system.wounds.value, 100);
});
test("Crush must win opposition, armor and wounds unchanged on resisted power", async () => {
  await run("crush", { target: b.uuid }, [45, 10]);
  assert.equal(b.system.wounds.value, 100);
});
test("Inspire removes pinned and uses conditional fear bonus", async () => {
  await run("inspire", { target: b.uuid }, [20]);
  assert.equal(modifiersFor(b, { stat: "wp", purpose: "fear" }).value, 10);
  assert.equal(modifiersFor(b, { stat: "wp", purpose: "psychic" }).value, 0);
});
test("Mind Probe hands information to GM, no invented thoughts", async () => {
  const out = await run("mindProbe", { target: b.uuid }, [10, 70]);
  assert.ok(out.lines.some((x) => x.includes("Сведения")));
  assert.equal(activeCasts(a)[0].powerId, "mindProbe");
});
test("Telekinesis object does not require an Actor or token", async () => {
  const out = await run(
    "mindMatter",
    { mass: 10, objectDistance: 2, objectVisible: true, variant: "lift" },
    [20],
  );
  assert.ok(out.lines.some((x) => x.includes("масса 20 кг")));
});
test("Learning prerequisites remain advisory for old and new powers", () => {
  a.flags.koronus.psychicProfile = { disciplines: ["telekinesis"] };
  assert.equal(learningErrors(a, P.forceBolt).length, 0);
  assert.ok(
    learningErrors(a, P.telekineticWeapon).some((x) => x.includes("Стрела")),
  );
});
test("power prerequisites and experience are advisory when a player learns a power", async () => {
  a.system.psy.rating = 0;
  a.system.experience.total = a.system.experience.used;
  a.flags.koronus.psychicProfile = { disciplines: [], soulBound: false };
  const p = P.telekineticWeapon;
  assert.ok(learningErrors(a, p).length > 0);
  const used = a.system.experience.used;
  const out = await psychicAction(a, { operation: "learn", powerId: p.id }, "learn-anyway", player);
  assert.ok(a.items.some((i) => i.getFlag("koronus", "psychic")?.powerId === p.id));
  assert.equal(a.system.experience.used, used);
  assert.match(out.lines.join(" "), /справки/);
  await assert.rejects(() => psychicAction(a, { operation: "learn", powerId: p.id }, "learn-twice", player), /уже изучен/);
});
test("free learning does not bypass minimum PR or a power's own soul-binding rule", async () => {
  a.system.psy.rating = 0;
  a.flags.koronus.psychicProfile = { disciplines: [], soulBound: false };
  assert.equal(powerLevel(a, P.forceBolt, "fettered").rating, 0);
  await assert.rejects(() => run("forceBolt", { target: b.uuid }), /исходный пси-рейтинг не ниже 1/);
  a.system.psy.rating = 1;
  const out = await run("forceBolt", { target: b.uuid }, [20, 10]);
  assert.ok(out.lines.length > 0);
  assert.equal(a.system.psy.rating, 1);
  learn(P.astralTelepathy);
  await assert.rejects(() => run("astralTelepathy", { target: undefined }), /Связывания душ/);
  a.flags.koronus.psychicProfile.soulBound = true;
  const ritual = await run("astralTelepathy", { target: undefined }, [2]);
  assert.ok(ritual.lines.some((x) => x.includes("сосредоточение")));
  const pending = a.getFlag("koronus", "psychicState").rituals[0];
  game.time.worldTime = pending.readyAt;
  const context = { operation: "finishRitual", ritualId: pending.id, itemId: "astralTelepathy" };
  queue.push(...Array(40).fill(20));
  const finished = await withActionContext(await actionScopeFor(a, context, gm), async () => {
    await preflightPsychic(a, context, gm);
    return psychicAction(a, context, "finish-no-bond", gm);
  });
  assert.ok(finished.lines.length > 0);
});
test("Psyniscience is needed only when the chosen power uses that advanced skill", async () => {
  a.system.psy.rating = 1;
  a.system.skills.psyniscience.advance = 0;
  await run("forceBolt", { target: b.uuid }, [20, 10]);
  await assert.rejects(() => run("auraReading", { target: b.uuid }, [20]), /изученное умение «Психическое чутьё»/);
  assert.equal(queue.length, 1);
  queue.length = 0;
  a.system.skills.psyniscience.advance = 1;
  const result = await run("auraReading", { target: b.uuid }, [20]);
  assert.ok(result.lines.length > 0);
});
test("two sustained powers apply rating penalty but one is free", async () => {
  await run("shield", { mode: "unfettered" }, [20]);
  assert.equal(powerLevel(a, P.forceBolt).rating, 4);
  await run("mindsEye", { mode: "unfettered" }, [20]);
  assert.equal(powerLevel(a, P.forceBolt).rating, 2);
});
test("GM mode requires true GM, forged flag cannot bypass movement", () => {
  assert.equal(gmMode(player), false);
  assert.equal(
    gmManual({ koronusGM: { issuer: player.id } }, player.id),
    false,
  );
  assert.equal(gmManual({}, gm.id), true);
  b.effects.push({ statuses: new Set(["stunned"]), getFlag() {} });
  assert.equal(blockMovement(tb, { x: 999 }, {}, gm.id), undefined);
  assert.equal(blockMovement(tb, { x: 999 }, {}, player.id), false);
});
test("undo checks only the fields being reverted", () => {
  const old = { system: { wounds: { value: 8 }, corruption: 1 } };
  const inverse = inversePatch(old, { "system.wounds.value": 5 });
  assert.deepEqual(inverse, { "system.wounds.value": 8 });
  assert.equal(
    conflictFree(
      { system: { wounds: { value: 5 }, corruption: 7 } },
      { "system.wounds.value": 5 },
    ),
    true,
  );
  assert.equal(
    conflictFree(
      { system: { wounds: { value: 4 } } },
      { "system.wounds.value": 5 },
    ),
    false,
  );
});
test("GM command rejects a player even with fabricated mode flag", async () => {
  await assert.rejects(
    () =>
      withActionContext({ author: player }, () =>
        gmAction(
          a,
          {
            operation: "update",
            uuid: a.uuid,
            patch: { "system.wounds.value": 0 },
          },
          "forge",
          player,
        ),
      ),
    /ведущ/,
  );
  assert.equal(a.system.wounds.value, 100);
});
for (const p of POWERS)
  test("working execution path: " + p.name, async () => {
    a.flags.koronus.psychicProfile = {
      disciplines: ["telepathy", "divination", "telekinesis", "theosophy"],
      soulBound: p.soulBound === true,
    };
    a.system.skills.psyniscience.advance = 1;
    learn(p);
    const context = {
      itemId: p.id,
      mode: p.noFettered ? "unfettered" : "fettered",
      sustain: true,
      target: b.uuid,
      targets: [b.uuid],
      distance: 1,
      lineOfSight: true,
      willing: true,
      beast: true,
      objectVisible: true,
      objectDistance: 1,
      mass: 1,
      variant: p.id === "mindMatter" ? "throw" : "",
      astralBand: 0,
      actionUnits:p.id==='sanctuary'?2:undefined,
    };
    if(p.self&&!p.allowAlly){delete context.target;context.targets=[];}
    queue.push(...Array(40).fill(20));
    let out = await withActionContext(
      await actionScopeFor(a, context, gm),
      async () => {
        await preflightPsychic(a, context, gm);
        return psychicAction(a, context, "ability-" + p.id, gm);
      },
    );
    if (p.action === "ritual") {
      const ritual = a.flags.koronus.psychicState.rituals[0];
      game.time.worldTime = ritual.readyAt;
      const c = {
        operation: "finishRitual",
        ritualId: ritual.id,
        itemId: p.id,
      };
      out = await withActionContext(
        await actionScopeFor(a, c, gm),
        async () => {
          await preflightPsychic(a, c, gm);
          return psychicAction(a, c, "finish-" + p.id, gm);
        },
      );
    }
    assert.ok(out.lines.length > 0);
    assert.ok(!out.lines.some((x) => x.includes("undefined")));
    assert.equal(a.system.psy.rating, 4);
  });
test("tactical range rejects a distant target before rolling", async () => {
  game.scenes=[ta.parent];
  tb.x = 4000;
  learn(P.forceBolt);
  const c = {
    itemId: "forceBolt",
    mode: "fettered",
    source: ta.uuid,
    target: tb.uuid,
  };
  await assert.rejects(
    () =>
      withActionContext({ author: gm, mode: "tactical" }, () =>
        preflightPsychic(a, c, gm),
      ),
    /дальше/,
  );
  assert.equal(queue.length, 0);
});
test("tactical and narrative Force Bolt produce identical HP", async () => {
  await run("forceBolt", { target: b.uuid }, [40, 10]);
  const narrative = b.system.wounds.value;
  b.system.wounds.value = 100;
  game.scenes=[ta.parent];
  await run("forceBolt", { source: ta.uuid, target: tb.uuid }, [40, 10]);
  assert.equal(b.system.wounds.value, narrative);
});
test("a psychic shield ends on loss of consciousness", async () => {
  await run("shield", {}, [20]);
  a.effects.push({ statuses: new Set(["unconscious"]), getFlag() {} });
  await reconcilePsychic(a);
  assert.equal(activeCasts(a).length, 0);
  assert.equal(effectiveArmor(a, "body", 0), 0);
});
test("GM changed duration remains authoritative after repeated reconciliation", async () => {
  await run("shield", {}, [20]);
  const cast = a.flags.koronus.psychicState.casts[0];
  cast.end = 18;
  await reconcilePsychic(a);
  assert.equal(a.flags.koronus.featureState.sessions[0].end, 18);
  game.time.worldTime = 12;
  await reconcilePsychic(a);
  assert.equal(effectiveArmor(a, "body", 0), 2);
  game.time.worldTime = 18;
  await reconcilePsychic(a);
  assert.equal(effectiveArmor(a, "body", 0), 0);
});
test("GM may disable and restore a psychic effect without duplication", async () => {
  await run("shield", {}, [20]);
  a.flags.koronus.psychicState.casts[0].disabled = true;
  await reconcilePsychic(a);
  assert.equal(effectiveArmor(a, "body", 0), 0);
  a.flags.koronus.psychicState.casts[0].disabled = false;
  await reconcilePsychic(a);
  assert.equal(effectiveArmor(a, "body", 0), 2);
  assert.equal(a.flags.koronus.featureState.sessions.length, 1);
});
test("unsupported extra PR bonuses do not stack", () => {
  a.flags.koronus.psychicProfile = { ratingBonus: 2 };
  assert.equal(powerLevel(a, P.shield, "push", 3).rating, 7);
});
test("discipline mastery only benefits fettered power", () => {
  for (const p of POWERS.filter((p) => p.discipline === "telepathy").slice(
    0,
    8,
  ))
    learn(p);
  assert.equal(powerLevel(a, P.delude, "fettered").rating, 3);
  assert.equal(powerLevel(a, P.delude, "unfettered").rating, 4);
});
test("Power created weapon is melee and disappears when ended", async () => {
  await run("telekineticWeapon", {}, [20]);
  const w = W.record(a).weapons.at(-1);
  assert.equal(w.kind, "melee");
  assert.equal(w.penetration, 2);
  assert.equal(w.damage, "1d10+6");
  await endCast(a, activeCasts(a)[0].id);
  assert.ok(!W.record(a).weapons.some((x) => x.id === w.id));
});
test("Foreshadow grants and consumes exactly one selected skill test", async () => {
  a.system.skills.awareness.advance = 1;
  await run("foreshadow", {}, [20]);
  const { featureCheck } = await import("../features/runtime.mjs");
  let log = W.createEventLog();
  queue.push(40);
  const result = await featureCheck(
    a,
    { skill: "awareness", stat: "per", usePsychicBonus: true },
    log,
  );
  assert.equal(result.target, 50);
  assert.equal(activeCasts(a).length, 0);
  queue.push(40);
  const next = await featureCheck(a, { skill: "awareness", stat: "per" }, log);
  assert.equal(next.target, 40);
});
test("Force shards summon without target then fire next turn once", async () => {
  await run("forceShards", {}, [20]);
  const cast = activeCasts(a)[0];
  assert.equal(cast.shards, 2);
  game.time.worldTime = 6;
  queue.push(40, 10);
  const c = {
    operation: "followup",
    castId: cast.id,
    target: b.uuid,
    distance: 1,
    lineOfSight: true,
  };
  await withActionContext(await actionScopeFor(a, c, gm), async () => {
    await preflightPsychic(a, c, gm);
    await psychicAction(a, c, "shards-fire", gm);
  });
  assert.equal(b.system.wounds.value, 94);
  assert.equal(a.flags.koronus.psychicState.casts[0].shards, 1);
});
test("Soul-bound perils stores a real choice and resumes no second focus test", async () => {
  a.flags.koronus.psychicProfile = { soulBound: true };
  await run("forceBolt", { mode: "push", target: b.uuid }, [40, 70, 1, 2, 3]);
  const pending = a.flags.koronus.psychicState.pending[0];
  assert.equal(b.system.wounds.value, 100);
  assert.ok(pending.candidates.includes(21));
  queue.push(10, 3);
  const c = {
    operation: "resolvePhenomenon",
    pendingId: pending.id,
    value: 21,
  };
  await withActionContext(await actionScopeFor(a, c, gm), () =>
    psychicAction(a, c, "perils-choice", gm),
  );
  assert.equal(a.system.corruption, 5);
  assert.equal(b.system.wounds.value, 94);
  assert.equal(a.flags.koronus.psychicState.pending.length, 0);
  assert.equal(queue.length, 0);
});
test("GM manual resource edit persists with a private audit message", async () => {
  a.toObject = () => structuredClone({ system: a.system, flags: a.flags });
  const old = a.system.wounds.value;
  const c = {
    operation: "update",
    uuid: a.uuid,
    patch: { "system.wounds.value": old - 4 },
  };
  const out = await withActionContext({ author: gm }, () =>
    gmAction(null, c, "manual", gm),
  );
  assert.equal(a.system.wounds.value, old - 4);
  assert.ok(out.lines.length);
});
let messageSeq = 0;
function requestMessage(c, author = gm, action = "feature:psychic") {
  return {
    id: "psy-message-" + ++messageSeq,
    author,
    flags: {
      koronus: { weaponRequest: { actor: a.uuid, action, context: c } },
    },
    getFlag(ns, k) {
      return this.flags[ns]?.[k];
    },
    async setFlag(ns, k, v) {
      this.flags[ns] ??= {};
      this.flags[ns][k] = structuredClone(v);
    },
    async update(p) {
      patch(this, p);
    },
  };
}
test("duplicate network delivery applies psychic damage only once even after clearing chat flag", async () => {
  learn(P.forceBolt);
  const m = requestMessage({
    itemId: "forceBolt",
    mode: "fettered",
    target: b.uuid,
    distance: 1,
    lineOfSight: true,
  });
  queue.push(40, 10);
  await Promise.all([W.processRequest(m), W.processRequest(m)]);
  assert.equal(b.system.wounds.value, 94);
  delete m.flags.koronus.weaponRequestState;
  await W.processRequest(m);
  assert.equal(b.system.wounds.value, 94);
  assert.equal(queue.length, 0);
});
test("player proposed range waits for GM without dice or AP expenditure", async () => {
  learn(P.forceBolt);
  const m = requestMessage(
    {
      itemId: "forceBolt",
      mode: "fettered",
      target: b.uuid,
      distance: 1,
      lineOfSight: true,
    },
    player,
  );
  await W.processRequest(m);
  assert.equal(m.getFlag("koronus", "weaponRequestState"), "awaitingContext");
  assert.equal(queue.length, 0);
  assert.equal(b.system.wounds.value, 100);
});
test("Narrative pending phenomenon area resolves once without rerolling its table", async () => {
  await run("forceBolt", { mode: "unfettered", target: b.uuid }, [99, 67, 4]);
  const pending = a.flags.koronus.psychicState.pending[0];
  assert.equal(pending.row.rolledRadius, 4);
  queue.push(70, 3);
  const c = {
    operation: "resolvePhenomenon",
    pendingId: pending.id,
    targets: [b.uuid],
  };
  await withActionContext(await actionScopeFor(a, c, gm), () =>
    psychicAction(a, c, "area", gm),
  );
  assert.equal(b.system.corruption, 3);
  await assert.rejects(
    async () =>
      withActionContext(await actionScopeFor(a, c, gm), () =>
        psychicAction(a, c, "area-repeat", gm),
      ),
    /разрешено/,
  );
});
test("Psychic Scream ignores ordinary armor and applies failed resistance stun", async () => {
  b.flags.koronus.combatData.armor.body.rating = 50;
  await run("psychicScream", { target: b.uuid }, [40, 10, 80]);
  assert.equal(b.system.wounds.value, 94);
  assert.ok(b.statuses.has("stunned"));
});
test("full concealment alternative affects only selected targets", async () => {
  await run("sensoryDeprivation", { target: b.uuid, variant: "all" }, [10, 80]);
  assert.ok(b.statuses.has("blind"));
  assert.ok(b.statuses.has("deaf"));
  queue.push(3);
  await endCast(a, activeCasts(a)[0].id);
  assert.equal(b.flags.koronus.featureState.sessions[0].end, 18);
  game.time.worldTime = 18;
  assert.equal(
    featureEffects(b).effects.some((e) => e.status === "blind"),
    false,
  );
});
test("Unfettered Storm of Force attacks each selected target on activation", async () => {
  await run("stormForce", { mode: "unfettered", target: b.uuid }, [20, 30, 18]);
  assert.equal(b.system.wounds.value, 86);
  assert.equal(activeCasts(a)[0].hitRounds[b.uuid], "time:0");
});

test("psychic defensive penalties use strongest source and reach ordinary weapon attacks", async () => {
  const { newWeapon } = await import("../character/scripts/combat.mjs");
  settings.set("encounters", {
    activeId: "test",
    entries: [
      {
        id: "test",
        mode: "narrative",
        allowFreeAttacks: true,
        participants: [
          { actorUuid: a.uuid, visible: true },
          { actorUuid: b.uuid, visible: true },
        ],
        environment: { darkness: false },
        relations: {},
      },
    ],
  });
  for (const [id, value] of [
    ["walkingPath", -20],
    ["forceShards", -10],
  ])
    await addPsychicSession(b, { id, powerId: id, source: b.uuid, name: id }, [
      {
        type: "opposedPenalty",
        value,
        conditions: { path: "query.stat", eq: "bs" },
      },
    ]);
  assert.equal(
    modifiersFor(a, { stat: "bs", purpose: "attack" }, { target: b }).value,
    -20,
  );
  const w = {
    ...newWeapon("gun", "ranged"),
    equipped: true,
    carried: true,
    trained: true,
    braced: true,
    ammo: 30,
    ammoMax: 30,
    range: 50,
    damage: "1d10+5",
  };
  a.flags.koronus.combatData.weapons.push(w);
  const c = {
    target: b.uuid,
    distance: 30,
    lineOfSight: true,
    visible: true,
    cover: 0,
  };
  queue.push(30);
  await withActionContext(await actionScopeFor(a, c, gm), () =>
    W.execute(a, W.record(a).weapons[0], "attack", c, "defensive-psy"),
  );
  assert.equal(b.system.wounds.value, 100);
  assert.equal(queue.length, 0);
  assert.equal(W.record(a).weapons[0].ammo, 29);
});
test("selective sensory concealment affects chosen observer and sense only", async () => {
  const { detectionAllowed } = await import("../features/model.mjs");
  const { featureCheck } = await import("../features/runtime.mjs");
  await run(
    "sensoryDeprivation",
    { target: b.uuid, variant: "conceal", sense: "sight" },
    [10, 80],
  );
  assert.equal(detectionAllowed(b, a, "visual"), false);
  assert.equal(detectionAllowed(b, a, "thermal"), false);
  assert.equal(detectionAllowed(b, a, "hearing"), true);
  assert.equal(detectionAllowed(a, b, "visual"), true);
  assert.equal(detectionAllowed(b, makeActor("other"), "visual"), true);
  const r = await featureCheck(
    b,
    { stat: "per", sense: "visual", targetUuid: a.uuid },
    W.createEventLog(),
  );
  assert.equal(r.success, false);
  assert.equal(queue.length, 0);
  await endCast(a, activeCasts(a)[0].id);
  assert.equal(detectionAllowed(b, a, "visual"), true);
});
test("one successful dodge can avoid multiple psychic shards from the same volley", async () => {
  await run("forceShards", {}, [20]);
  const cast = activeCasts(a)[0];
  game.time.worldTime = 6;
  b.system.skills.dodge.advance = 1;
  const c = {
    operation: "followup",
    castId: cast.id,
    target: b.uuid,
    distance: 1,
    lineOfSight: true,
    defense: "dodge",
  };
  queue.push(10, 10);
  await withActionContext(await actionScopeFor(a, c, gm), async () => {
    await preflightPsychic(a, c, gm);
    await psychicAction(a, c, "dodge-shards", gm);
  });
  assert.equal(b.system.wounds.value, 100);
  assert.equal(activeCasts(a).length, 0);
  assert.equal(queue.length, 0);
});
test("Blood Rain adds a peril to ordinary phenomena instead of replacing them", async () => {
  await run(
    "forceBolt",
    { target: b.uuid, mode: "unfettered", bloodRain: true },
    [99, 10, 21],
  );
  assert.equal(a.system.insanity, 1);
  assert.equal(a.system.corruption, 5);
  assert.equal(queue.length, 0);
});
test("Blood Rain does not invent ordinary phenomena for a fettered no-test power", async () => {
  const out = await run(
    "thoughtSending",
    { target: b.uuid, willing: true, bloodRain: true },
    [21],
  );
  assert.equal(a.system.corruption, 5);
  assert.equal(out.lines.filter((x) => x.startsWith("Феномены:")).length, 0);
  assert.equal(queue.length, 0);
});
test("Blood Rain and ordinary perils both resolve", async () => {
  await run(
    "forceBolt",
    { target: b.uuid, mode: "push", bloodRain: true },
    [70, 70, 21, 21, 10],
  );
  assert.equal(a.system.corruption, 10);
  assert.equal(b.system.wounds.value, 94);
  assert.equal(queue.length, 0);
});
test("two Soul-bound peril choices resume the saved power only after both decisions", async () => {
  a.flags.koronus.psychicProfile = { soulBound: true };
  await run(
    "forceBolt",
    { target: b.uuid, mode: "push", bloodRain: true },
    [70, 70, 1, 2, 3],
  );
  let pending = a.flags.koronus.psychicState.pending.find(
    (x) => x.kind === "perils",
  );
  assert.equal(pending.remainingPerils, 1);
  queue.push(1, 2, 3);
  let c = { operation: "resolvePhenomenon", pendingId: pending.id, value: 21 };
  await withActionContext(await actionScopeFor(a, c, gm), () =>
    psychicAction(a, c, "first-peril", gm),
  );
  assert.equal(b.system.wounds.value, 100);
  pending = a.flags.koronus.psychicState.pending.find(
    (x) => x.kind === "perils",
  );
  assert.equal(pending.remainingPerils, 0);
  queue.push(10);
  c = { operation: "resolvePhenomenon", pendingId: pending.id, value: 21 };
  await withActionContext(await actionScopeFor(a, c, gm), () =>
    psychicAction(a, c, "second-peril", gm),
  );
  assert.equal(a.system.corruption, 10);
  assert.equal(b.system.wounds.value, 94);
  assert.equal(a.flags.koronus.psychicState.pending.length, 0);
  assert.equal(queue.length, 0);
});

test("native edits by a second GM retain separate private undo records", async () => {
  const leader = game.users.activeGM;
  game.users.activeGM = { id: "another-gm", isGM: true };
  a.toObject = () => structuredClone({ system: a.system, flags: a.flags });
  try {
    const changes = [{ "system.wounds.value": 88 }, { "system.corruption": 4 }],
      options = [{}, {}];
    for (let i = 0; i < 2; i++)
      for (const fn of callbacks.get("preUpdateActor") || [])
        await fn(a, changes[i], options[i], gm.id);
    for (let i = 0; i < 2; i++) {
      patch(a, changes[i]);
      for (const fn of callbacks.get("updateActor") || [])
        await fn(a, changes[i], options[i], gm.id);
    }
    await W.serial(async () => {});
    const audits = cards.filter((m) => m.flags?.koronus?.gmAudit);
    assert.equal(audits.length, 2);
    assert.ok(
      audits.every(
        (m) => m.whisper.includes(gm.id) && !m.whisper.includes(player.id),
      ),
    );
    assert.equal(
      audits[0].flags.koronus.gmAudit.before["system.wounds.value"],
      100,
    );
    assert.equal(
      audits[1].flags.koronus.gmAudit.before["system.corruption"],
      0,
    );
  } finally {
    game.users.activeGM = leader;
  }
});
test("GM annotation undo preserves earlier corrections", async () => {
  const m = makeActor("message");
  m.documentName = "ChatMessage";
  m.toObject = () => structuredClone({ flags: m.flags });
  m.flags.koronus.gmCorrections = [{ text: "earlier ruling", kind: "state" }];
  const c = {
    operation: "annotation",
    messageUuid: m.uuid,
    text: "new ruling",
    kind: "roll",
  };
  await withActionContext({ author: gm }, () =>
    gmAction(null, c, "annotation", gm),
  );
  const entry = cards.find((x) => x.flags?.koronus?.gmAudit).flags.koronus
    .gmAudit;
  assert.deepEqual(entry.before["flags.koronus.gmCorrections"], [
    { text: "earlier ruling", kind: "state" },
  ]);
  assert.equal(entry.after["flags.koronus.gmCorrections"].length, 2);
});
test("turning GM mode off restores movement restrictions and automated updates stay ordinary", () => {
  a.effects.push({ statuses: new Set(["stunned"]), getFlag() {} });
  assert.equal(gmManual({ koronusAutomatic: true }, gm.id), false);
  gm.getFlag = () => false;
  assert.equal(gmManual({}, gm.id), false);
  assert.equal(blockMovement(ta, { x: 100 }, {}, gm.id), false);
});

test('duplicate GM network request updates a document and writes audit only once',async()=>{
 a.toObject=()=>structuredClone({system:a.system,flags:a.flags});
 const m=requestMessage({operation:'update',uuid:a.uuid,patch:{'system.wounds.value':77}},gm,'feature:gm');
 await Promise.all([W.processRequest(m),W.processRequest(m)]);
 assert.equal(a.system.wounds.value,77);assert.equal(cards.filter(x=>x.flags?.koronus?.gmAudit).length,1);
 delete m.flags.koronus.weaponRequestState;await W.processRequest(m);
 assert.equal(cards.filter(x=>x.flags?.koronus?.gmAudit).length,1);
});
test('GM commands set native condition duration and change initiative outside a turn',async()=>{
 let c={operation:'condition',uuid:a.uuid,status:'blind',name:'Слепота',rounds:3};
 await withActionContext({author:gm},()=>gmAction(null,c,'condition',gm));
 assert.ok(a.statuses.has('blind'));assert.equal(a.effects[0].duration.rounds,3);
 const combatant={uuid:'Combat.enc.Combatant.first',documentName:'Combatant',initiative:5,
 toObject(){return {initiative:this.initiative}},async update(p){patch(this,p)}};
 docs.set(combatant.uuid,combatant);c={operation:'update',uuid:combatant.uuid,patch:{initiative:22}};
 await withActionContext({author:gm},()=>gmAction(null,c,'initiative',gm));
 assert.equal(combatant.initiative,22);assert.equal(game.combat,null);
});

// «Руководство по персонажам-оркам»: чудила и дисциплина «Война!».
import {SURGE, WEIRD, HEADBANG, waaaghTableResult} from '../psychic/waaagh-tables.mjs';
import {psychicProfile} from '../psychic/model.mjs';
import {weaponFromBook, BOOK_WEAPONS} from '../weapons/catalog.mjs';
const weirdboy = () => { a.flags.koronus.talents = { w: { name: 'Сила войны!' } }; };
test('Waaagh! tables cover every percentile and map the printed rows', () => {
  for (const table of [SURGE, WEIRD, HEADBANG])
    for (let v = 1; v <= 100; v++) assert.ok(waaaghTableResult(table, v), `${v}`);
  assert.equal(waaaghTableResult(SURGE, 5).fiasco, true);
  assert.equal(waaaghTableResult(SURGE, 6).power, 'waaaghZzap');
  assert.equal(waaaghTableResult(SURGE, 88).power, 'waaaghKrush');
  assert.equal(waaaghTableResult(SURGE, 100).breakthrough, true);
  assert.equal(waaaghTableResult(WEIRD, 76).perils, true);
  assert.equal(waaaghTableResult(HEADBANG, 99).name, 'Бабах!');
  assert.equal(waaaghTableResult(HEADBANG, 140).name, 'Крышеснос');
  assert.equal(HEADBANG.length, 19);
  for (const row of SURGE.filter((r) => r.power)) assert.equal(P[row.power].discipline, 'waaagh');
  for (const p of POWERS.filter((x) => x.discipline === 'waaagh')) assert.ok(p.prerequisites.every((id) => P[id]), p.id);
});
test('Power of the Waaagh!: no fettered or push, +1 PR per ork, capped at 10, silenced by Make It Stop', () => {
  weirdboy();
  assert.equal(psychicProfile(a).nature, 'waaagh');
  assert.ok(psychicProfile(a).disciplines.includes('waaagh'));
  assert.throws(() => powerLevel(a, P.waaaghZzap, 'fettered'), /скованном/);
  assert.throws(() => powerLevel(a, P.waaaghZzap, 'push', 2), /нажимом/);
  assert.equal(powerLevel(a, P.waaaghZzap, 'unfettered', 0, { waaaghOrks: 3 }).rating, 7);
  assert.equal(powerLevel(a, P.waaaghZzap, 'unfettered', 0, { waaaghOrks: 3, waaaghOthers: 3 }).rating, 8);
  assert.equal(powerLevel(a, P.waaaghZzap, 'unfettered', 0, { waaaghOrks: 20 }).rating, 10);
  assert.equal(powerLevel(a, P.waaaghZzap, 'unfettered', 0, { waaaghOrks: 3, makeItStop: true }).rating, 4);
  a.flags.koronus.talents = {};
  assert.equal(psychicProfile(a).nature, 'bound', 'обычный псайкер не затронут');
  assert.equal(powerLevel(a, P.forceBolt, 'fettered').rating, 2);
});
test('Zzap deals 1d10+PR Shocking energy damage to the chosen target (the 99 is the target’s failed Toughness test)', async () => {
  weirdboy();
  await run('waaaghZzap', { mode: 'unfettered', target: b.uuid, waaaghOrks: 2 }, [20, 15, 99]);
  assert.equal(b.system.wounds.value, 89);
  assert.equal(queue.length, 0);
});
test('a weirdboy double rolls Weirdness instead of Psychic Phenomena', async () => {
  weirdboy();
  await run('waaaghZzap', { mode: 'unfettered', target: b.uuid }, [22, 25, 3, 12, 99]);
  assert.equal(a.system.insanity, 3);
  assert.equal(a.system.corruption || 0, 0);
  assert.equal(b.system.wounds.value, 92);
});
test('Weirdness 76+ becomes Headbangers; Boom! kills the weirdboy', async () => {
  weirdboy();
  await run('waaaghZzap', { mode: 'unfettered', target: b.uuid }, [11, 80, 94, 12, 99]);
  assert.ok(hasDead(a));
  assert.ok(!hasDead(b));
  assert.equal(queue.length, 0);
});
test('Power surge rolls table 1-8 and casts the resulting technique with its own focus test', async () => {
  weirdboy();
  learn(P.waaaghSurge);
  const out = await run('waaaghSurge', { mode: 'unfettered', target: b.uuid }, [10, 20, 12, 99]);
  assert.ok(out.lines.some((x) => x.includes('В клочья!')));
  assert.equal(b.system.wounds.value, 92);
});
test('at PR 3+ a surge result shifts by up to the Willpower bonus toward the wished row', async () => {
  weirdboy();
  learn(P.waaaghSurge);
  const out = await run('waaaghSurge', { mode: 'unfettered', target: b.uuid, surgeWish: 'waaaghZzap' }, [22, 20, 12, 99]);
  assert.ok(out.lines.some((x) => x.includes('сдвинут на -2')));
  assert.equal(b.system.wounds.value, 92);
});
test('brass lightning rod lets the weirdboy pick a Headbanger once per scene, then the power resumes', async () => {
  weirdboy();
  a.flags.koronus.combatData ??= {};
  a.flags.koronus.combatData.weapons = [{ ...weaponFromBook(BOOK_WEAPONS.find((w) => w.name === 'Медный громоотвод'), 'rod'), carried: true }];
  await run('waaaghZzap', { mode: 'unfettered', target: b.uuid, lightningRod: true }, [11, 80, 5]);
  const pending = a.flags.koronus.psychicState.pending[0];
  assert.equal(pending.table, 'headbang');
  assert.equal(pending.candidates.length, 19);
  assert.equal(b.system.wounds.value, 100);
  queue.push(2, 12, 99);
  const c = { operation: 'resolvePhenomenon', pendingId: pending.id, value: 1 };
  await withActionContext(await actionScopeFor(a, c, gm), () => psychicAction(a, c, 'rod-choice', gm));
  assert.equal(b.system.wounds.value, 92);
  assert.equal(a.flags.koronus.psychicState.pending.length, 0);
  assert.equal(queue.length, 0);
});
import { hasCondition as hasState } from '../weapons/states.mjs';
const hasDead = (actor) => hasState(actor, 'dead');
test('the weirdboy cast dialog offers only unrestricted power, Waaagh! fields and surge choices', async () => {
  weirdboy();
  learn(P.waaaghSurge);
  a.flags.koronus.talents.more = { name: 'Больше силы!' };
  a.flags.koronus.combatData ??= {};
  a.flags.koronus.combatData.weapons = [{ name: 'Медный громоотвод', carried: true }];
  let html = '';
  foundry.applications ??= {};
  const before = foundry.applications.api;
  foundry.applications.api = { DialogV2: { input: async (o) => { html = o.content; return null; } } };
  game.user.targets = new Set();
  try {
    const { castDialog } = await import('../psychic/ui.mjs');
    await castDialog(a, 'waaaghSurge');
  } finally { foundry.applications.api = before; }
  assert.ok(html.includes('name="waaaghOrks"'));
  assert.ok(html.includes('name="waaaghOthers"'));
  assert.ok(html.includes('name="lightningRod"'));
  assert.ok(html.includes('name="surgeWish"') && html.includes('name="surgeBreakthrough"'));
  assert.ok(!html.includes('value="fettered"') && !html.includes('value="push"'));
  assert.ok(!html.includes('name="push"'));
});
test('0.39: Warp Conduit adds +1 PR and −10 phenomena only when pushing',()=>{
  a.flags.koronus.talents={c:{name:'Канал Варпа'}};
  const push=powerLevel(a,P.forceBolt,'push',3);
  assert.equal(push.rating,8);assert.equal(push.risk,5);assert.ok(push.conduit);
  assert.equal(powerLevel(a,P.forceBolt,'fettered').rating,2);
  a.flags.koronus.talents={};
});
test('0.39: Favoured by the Warp rolls phenomena twice and stores a choice',async()=>{
  a.flags.koronus.talents={f:{name:'Благосклонность Варпа'}};
  delete a.flags.koronus.psychicState;
  const out=await run('forceBolt',{mode:'push',target:b.uuid},[40,10,30]);
  const pending=a.flags.koronus.psychicState.pending.find(p=>p.kind==='phenomenon');
  assert.deepEqual(pending.candidates,[25,45]);
  assert.ok(pending.labels[25].includes(tableResult(PHENOMENA,25).name));
  assert.ok(out.lines.some(l=>l.includes('Благосклонность Варпа')));
  assert.equal(b.system.wounds.value,100,'приём ждёт выбора');
  a.flags.koronus.talents={};delete a.flags.koronus.psychicState;
});
test('0.39: Warp Affinity offers an unmodified reroll for 1d5 corruption',async()=>{
  a.flags.koronus.talents={f:{name:'Родство с Варпом'}};
  delete a.flags.koronus.psychicState;a.system.corruption=0;
  await run('forceBolt',{mode:'push',target:b.uuid},[40,10]);
  const pending=a.flags.koronus.psychicState.pending.find(p=>p.kind==='phenomenon');
  assert.deepEqual(pending.candidates,[25,0]);
  queue.push(4,3,5,5,5,5,5,5);
  const c={operation:'resolvePhenomenon',pendingId:pending.id,value:0};
  const out=await withActionContext(await actionScopeFor(a,c,gm),()=>psychicAction(a,c,'affinity',gm));
  assert.equal(a.system.corruption,3);
  assert.ok(out.lines.some(l=>l.includes('Родство с Варпом: результат отброшен')));
  queue.length=0;a.flags.koronus.talents={};delete a.flags.koronus.psychicState;
});
test('0.39: Rite of Sanctioning offers its chosen phenomenon instead of the roll',async()=>{
  const row=tableResult(PHENOMENA,4);
  a.flags.koronus.talents={s:{name:`Ритуал санкционирования (${row.name})`}};
  delete a.flags.koronus.psychicState;
  await run('forceBolt',{mode:'push',target:b.uuid},[40,10]);
  const pending=a.flags.koronus.psychicState.pending.find(p=>p.kind==='phenomenon');
  assert.deepEqual(pending.candidates,[25,row.min]);
  assert.ok(pending.labels[row.min].startsWith('Ритуал санкционирования'));
  a.flags.koronus.talents={};delete a.flags.koronus.psychicState;
});
