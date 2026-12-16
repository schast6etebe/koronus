import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { explorer } from "../core/catalog.mjs";
import {carriedWeight} from '../equipment/weight.mjs';
import {
  cleanEquipment,
  toggleFeature,
  equipment,
  featureEffects,
  modifiersFor,
  requireResolved,
  effectiveStat,
  effectiveArmor,
  protectionFor,
  movement,
  detectionAllowed,
  environment,
} from "../features/model.mjs";
import { evaluateCondition, rollModifiers } from "../features/conditions.mjs";
import { FEATURES, FEATURE_BY_ID } from "../features/catalog.mjs";
import {
  newWeapon,
  emptyCombat,
  handsRequired,
  changeWeaponHands,
} from "../character/scripts/combat.mjs";
import {
  a,
  b,
  scene,
  ta,
  tb,
  gear,
  act,
  log,
  R,
  W,
  queue,
  cards,
  fx,
  gm,
  player,
  makeActor,
  makeToken,
  docs,
  patch,
} from "./helpers/equipment-world.mjs";
const { hasCondition, condition, canAct, blockMovement } = await import(
  "../weapons/states.mjs"
);
let seq = 10000;
const C = await import("../cyber/runtime.mjs"),
  CM = await import("../cyber/model.mjs"),
  CC = await import("../cyber/catalog.mjs");
const EC = await import("../equipment/catalog.mjs"),
  EP = await import("../equipment/panels.mjs");
function implant(actor, profileId, extra = {}) {
  const i = CM.cleanImplant({
    id: "c" + ++seq,
    profileId,
    installed: true,
    status: "installed",
    active: true,
    ...extra,
  });
  actor.flags.koronus.combatData.cyber.push(i);
  return i;
}
const cyberAct = (i, operation, extra = {}, author = gm) =>
  C.cyberAction(
    a,
    { implant: i.id, operation, ...extra },
    "cyber" + ++seq,
    author,
  );
for (const d of CC.IMPLANTS)
  test(`Augmetics ${d.id}: authoritative model, source and distinct serialized quality rules`, () => {
    const i = CM.cleanImplant({
        id: d.id,
        profileId: d.id,
        parameters: { sense: "visual" },
        quality: "common",
      }),
      definition = CC.implantDefinition(i);
    assert.ok(definition.descriptionRu.length > 30);
    assert.ok(definition.source.book && (definition.source.table || definition.source.page));
    assert.ok(Array.isArray(definition.effects));
    assert.deepEqual(JSON.parse(JSON.stringify(definition)), definition);
  });
test("All four equipment catalogues cover each official profile exactly once, with contextual parameters", () => {
  const ids = EC.EQUIPMENT_CATEGORIES.flatMap((c) =>
    EC.catalogFor(c.id).map((i) => i.id),
  );
  assert.equal(new Set(ids).size, ids.length);
  for (const d of FEATURES) assert.ok(ids.includes(d.id));
  assert.equal(EC.parametersFor(gear(a, "preysense")).kilograms, false);
  assert.equal(EC.parametersFor(gear(a, "demolition")).kilograms, true);
  assert.equal(EC.parametersFor(gear(a, "combiTool")).quality, false);
});
test("Drug panel contains only the effect, AP price and consumption control; depleted doses explain disabled use", () => {
  const d = gear(a, "stimm");
  let html = EP.renderDrug(d, a, true);
  assert.ok(html.includes("УПОТРЕБИТЬ"));
  for (const text of [
    "Изменить параметры",
    "Экипировать",
    "Передать",
    "Выключить",
    "Особенности и описания",
  ])
    assert.ok(!html.includes(text));
  d.resources.doses.value = 0;
  html = EP.renderDrug(d, a, true);
  assert.ok(html.includes("disabled"));
  assert.ok(html.includes("Нет доз"));
});
test("Standard item acquisition assigns its mechanics automatically without equipping it", async () => {
  const doc = await R.createEquipment(a, "preysense"),
    saved = doc.getFlag("koronus", "equipment");
  assert.equal(saved.profileId, "preysense");
  assert.equal(saved.category, "wearable");
  assert.equal(saved.features[0].id, "preysense");
  assert.equal(saved.equipped, false);
  assert.equal(featureEffects(a).effects.length, 0);
});
test("An acquired implant has no effects until the owner confirms a specialist installation (0.112.3: no GM needed)", async () => {
  const i = await C.acquireImplant(a, "subskin");
  assert.equal(effectiveArmor(a, "body", 0), 0);
  await assert.rejects(
    () => cyberAct(i, "install", { immediate: true }, player),
    /специалиста/,
  );
  await cyberAct(i, "install", { specialist: true, immediate: true }, player);
  assert.equal(effectiveArmor(a, "body", 0), 2);
});
test("Owner completes an ongoing operation himself", async () => {
  const i = await C.acquireImplant(a, "cranial");
  queue.push(10);
  await cyberAct(i, "install", { specialist: true }, player);
  assert.equal(CM.implants(a).find(x=>x.id===i.id).status, "installing");
  await cyberAct(i, "complete", {}, player);
  assert.equal(CM.implants(a).find(x=>x.id===i.id).installed, true);
});
test("Surgery uses 2d10 minus TB days, finishes once by world time and preserves installation source", async () => {
  const i = await C.acquireImplant(a, "cranial");
  queue.push(10);
  await cyberAct(i, "install", { specialist: true });
  assert.equal(CM.implants(a)[0].parameters.surgeryEnd, 6 * 86400);
  assert.equal(effectiveArmor(a, "head", 0), 0);
  game.time.worldTime = 6 * 86400;
  await C.tickImplants(a, log());
  assert.equal(effectiveArmor(a, "head", 0), 1);
  await C.tickImplants(a, log());
  assert.equal(effectiveArmor(a, "head", 0), 1);
});
test("Subskin, heart and cranial protection stack with normal armour; damaged source loses only its own addition", async () => {
  const skin = implant(a, "subskin");
  implant(a, "cranial");
  implant(a, "bionicHeart");
  assert.equal(effectiveArmor(a, "body", 5), 8);
  assert.equal(effectiveArmor(a, "head", 5), 6);
  assert.equal(effectiveArmor(a, "leftArm", 5), 7);
  await cyberAct(skin, "state", { state: "disabled" });
  assert.equal(effectiveArmor(a, "body", 5), 6);
  assert.equal(effectiveArmor(a, "head", 5), 6);
});
test("Bionic limb zone Toughness is not AP; good arm bonuses require the actual working arm", () => {
  implant(a, "bionicArm", { quality: "good", location: "leftArm" });
  assert.equal(CM.zoneToughnessBonus(a, "leftArm"), 2);
  assert.equal(CM.zoneToughnessBonus(a, "rightArm"), 0);
  assert.equal(effectiveArmor(a, "leftArm", 0), 0);
  assert.equal(modifiersFor(a, { stat: "s", limbs: ["leftArm"] }).value, 10);
  assert.equal(modifiersFor(a, { stat: "s", limbs: ["rightArm"] }).value, 0);
  assert.equal(
    modifiersFor(a, { stat: "ag", limbs: ["leftArm"], fineWork: true }).value,
    10,
  );
});
test("Poor arm halves Agility only for fine work, penalizes used combat and disables limb-dependent actions after a critical effect", async () => {
  const i = implant(a, "bionicArm", { quality: "poor", location: "rightArm" });
  assert.equal(
    effectiveStat(a, "ag", { limbs: ["rightArm"], fineWork: true }).value,
    20,
  );
  assert.equal(
    effectiveStat(a, "ag", { limbs: ["leftArm"], fineWork: true }).value,
    40,
  );
  assert.equal(modifiersFor(a, { stat: "bs", limbs: ["rightArm"] }).value, -10);
  await cyberAct(i, "critical");
  assert.throws(
    () => requireResolved(modifiersFor(a, { stat: "bs", limbs: ["rightArm"] })),
    /не функционирует/,
  );
});
test("Poor legs halve every movement speed rounding up; good legs grant Sprint without duplicating an existing implant talent", () => {
  a.system.characteristics.agility.base = 50;
  implant(a, "bionicLegs", { quality: "poor" });
  assert.deepEqual(
    [movement(a).half, movement(a).full, movement(a).run],
    [3, 5, 15],
  );
  a.flags.koronus.combatData.cyber = [];
  implant(a, "bionicLegs", { quality: "good" });
  implant(a, "bionicHeart");
  assert.equal(movement(a).full, 15);
  assert.equal(modifiersFor(a, { stat: "s", purpose: "jump" }).value, 20);
});
test("Bionic lungs, filters and sensory qualities have distinct effects rather than a universal quality modifier", () => {
  implant(a, "bionicRespiratory", { quality: "poor" });
  assert.equal(modifiersFor(a, { stat: "t", hazard: "gas" }).value, 20);
  assert.equal(modifiersFor(a, { skill: "silentMove", stat: "ag" }).value, -20);
  assert.equal(modifiersFor(a, { stat: "s", physicalEffort: true }).value, -10);
  implant(a, "lungFilter");
  assert.ok(protectionFor(a, "gas"));
});
test("Common senses add no free bonuses; poor senses penalize only the configured sense; good senses resist sensory attacks", () => {
  const i = implant(a, "cyberSenses", {
    parameters: { sense: "visual" },
    quality: "common",
  });
  assert.equal(modifiersFor(a, { stat: "per", sense: "visual" }).value, 0);
  i.quality = "poor";
  assert.equal(modifiersFor(a, { stat: "per", sense: "visual" }).value, -20);
  assert.equal(modifiersFor(a, { stat: "per", sense: "hearing" }).value, 0);
  i.quality = "good";
  assert.equal(
    modifiersFor(a, { stat: "t", sense: "visual", sensoryAttack: true }).value,
    20,
  );
});
test("Calculus gives exactly the three stated skill bonuses and never a general Intelligence increase", () => {
  implant(a, "calculus");
  for (const skill of ["literacy", "logic", "scholasticLore"])
    assert.equal(modifiersFor(a, { skill, stat: "int" }).value, 10);
  assert.equal(modifiersFor(a, { skill: "techUse", stat: "int" }).value, 0);
  assert.equal(effectiveStat(a, "int").value, 40);
});
test("Poor MIU requires a real Willpower test before use and failure stops before the main test", async () => {
  const i = implant(a, "miu", { quality: "poor" });
  a.system.skills.techUse.advance = 1;
  queue.push(80);
  const out = log(),
    r = await R.featureCheck(
      a,
      { skill: "techUse", stat: "int", usingImplants: [i.id] },
      out,
    );
  assert.equal(r.prerequisite, true);
  assert.equal(out.rolls.length, 1);
  queue.push(20, 30);
  const success = await R.featureCheck(
    a,
    { skill: "techUse", stat: "int", usingImplants: [i.id] },
    log(),
  );
  assert.ok(success.success);
  assert.equal(queue.length, 0);
});
test("Mechanodendrite installation restrictions differ from missing-use-talent restrictions", () => {
  const i = implant(a, "medical", {
    installed: false,
    status: "acquired",
    location: "chest",
  });
  assert.ok(CM.installationIssues(a, i).some((s) => s.includes("Механикус")));
  a.flags.koronus.cyberContext = { mechanicus: true };
  assert.deepEqual(CM.installationIssues(a, i), []);
  i.installed = true;
  i.status = "installed";
  assert.ok(CM.useIssues(a, i).some((s) => s.includes("таланта")));
  a.flags.koronus.talents = {
    mech: { name: "Механодендрит (Вспомогательный)" },
  };
  assert.deepEqual(CM.useIssues(a, i), []);
});
test("The TB installation limit and occupied arm slot are checked before surgery", () => {
  a.flags.koronus.cyberContext = { mechanicus: true };
  for (let n = 0; n < 4; n++) implant(a, "optical", { location: "chest" });
  const fifth = CM.cleanImplant({
    id: "fifth",
    profileId: "utility",
    location: "back",
  });
  assert.ok(
    CM.installationIssues(a, fifth).some((s) => s.includes("Выносливости")),
  );
  implant(a, "bionicArm", { location: "leftArm" });
  assert.ok(
    CM.installationIssues(
      a,
      CM.cleanImplant({ id: "new", profileId: "scribe", location: "leftArm" }),
    ).some((s) => s.includes("занято")),
  );
});
test("Manipulator strength applies on actual use and prohibits fine work rather than granting a bonus to it", () => {
  const i = implant(a, "manipulator", { location: "shoulder" });
  a.flags.koronus.talents = {
    mech: { name: "Механодендрит (Вспомогательный)" },
  };
  assert.equal(modifiersFor(a, { stat: "s", usingImplants: [i.id] }).value, 20);
  assert.throws(
    () =>
      requireResolved(
        modifiersFor(a, { stat: "ag", usingImplants: [i.id], fineWork: true }),
      ),
    /тонкие/,
  );
});
test("Optical mech gives +10 perception and its additional +20 visual darkness only while functional and trained", () => {
  implant(a, "optical");
  a.flags.koronus.talents = {
    mech: { name: "Механодендрит (Вспомогательный)" },
  };
  scene.flags.koronus.environment.darkness = true;
  assert.equal(modifiersFor(a, { stat: "per", sense: "visual" }).value, 30);
  assert.equal(modifiersFor(a, { stat: "per", sense: "hearing" }).value, 10);
  scene.flags.koronus.environment.darkness = false;
  assert.equal(modifiersFor(a, { stat: "per", sense: "visual" }).value, 10);
});
test("Cortical installation rolls permanent penalties and insanity once, surviving removal and reread", async () => {
  const i = await C.acquireImplant(a, "cortex");
  queue.push(1, 2, 3, 4, 5, 6);
  await cyberAct(i, "install", { specialist: true, immediate: true });
  assert.equal(a.system.insanity, 6);
  assert.equal(effectiveStat(a, "int").value, 36);
  await cyberAct(CM.implants(a)[0], "state", { state: "acquired" });
  assert.equal(effectiveStat(a, "int").value, 36);
  a.flags = JSON.parse(JSON.stringify(a.flags));
  assert.equal(a.flags.koronus.cyberPermanentEffects.length, 5);
});
test("Good cortex doubles Intelligence bonus only; best synthmuscles double Strength bonus and penalize Agility tests", () => {
  implant(a, "cortex", { quality: "good" });
  implant(a, "muscle", { quality: "best" });
  assert.equal(effectiveStat(a, "int").value, 40);
  assert.equal(effectiveStat(a, "int").bonus, 8);
  assert.equal(effectiveStat(a, "s").bonus, 8);
  assert.equal(modifiersFor(a, { stat: "ag" }).value, -10);
});
test("Good augur allows Perception rerolls only when actually engaged as the selected implant", () => {
  const i = implant(a, "augurArray", { quality: "good" });
  assert.equal(modifiersFor(a, { stat: "per" }).reroll, false);
  assert.equal(
    modifiersFor(a, { stat: "per", usingImplants: [i.id] }).reroll,
    true,
  );
  i.active = false;
  assert.equal(
    modifiersFor(a, { stat: "per", usingImplants: [i.id] }).reroll,
    false,
  );
});
test("Medical mech stops bleeding after a half action and cannot use an empty injector", async () => {
  const i = implant(a, "medical", { location: "chest" });
  a.flags.koronus.talents = {
    mech: { name: "Механодендрит (Вспомогательный)" },
  };
  tb.x = 100;
  await b.createEmbeddedDocuments("ActiveEffect", [
    { name: "Кровопотеря", statuses: ["bleeding"], flags: { koronus: {} } },
  ]);
  await cyberAct(i, "stopBleeding", { target: tb.uuid });
  assert.ok(!b.statuses.has("bleeding"));
  await assert.rejects(
    () => cyberAct(i, "inject", { target: tb.uuid, slot: 0 }),
    /пуст/,
  );
});
test("Medical injector reserves an existing dose and administers that same dose to the actual patient", async () => {
  const i = implant(a, "medical");
  a.flags.koronus.talents = {
    mech: { name: "Механодендрит (Вспомогательный)" },
  };
  const drug = gear(a, "stimm");
  tb.x = 100;
  await cyberAct(i, "load", { slot: 0, itemRef: drug.ref });
  await assert.rejects(
    () => cyberAct(CM.implants(a)[0], "load", { slot: 1, itemRef: drug.ref }),
    /зарезервированы/,
  );
  queue.push(10);
  await cyberAct(CM.implants(a)[0], "inject", { slot: 0, target: tb.uuid });
  assert.equal(equipment(a)[0].resources.doses.value, 0);
  assert.ok(
    featureEffects(b).effects.some((e) => e.type === "ignoreInjuryPenalties"),
  );
  assert.equal(CM.implants(a)[0].parameters.injectors[0], null);
});
test("Memorance and scribe require relevant investigation or recorded information; ordinary recall is automatic", async () => {
  const i = implant(a, "memorance");
  implant(a, "scribe", { location: "leftArm" });
  assert.equal(modifiersFor(a, { skill: "inquiry", stat: "fel" }).value, 0);
  assert.equal(
    modifiersFor(a, { skill: "inquiry", stat: "fel", investigation: true })
      .value,
    10,
  );
  assert.equal(
    modifiersFor(a, {
      skill: "trade",
      stat: "int",
      purpose: "copying",
      recordRelevant: true,
      usingImplants: [i.id],
    }).value,
    10,
  );
  const out = await cyberAct(i, "recall");
  assert.equal(out.rolls.length, 0);
  assert.ok(out.lines.some((l) => l.includes("автоматически")));
});
test("Enhanced senses explicitly stack their +10 with permitted other sensory bonuses", () => {
  implant(a, "heightened", { parameters: { sense: "visual" } });
  gear(a, "preysense");
  scene.flags.koronus.environment.darkness = true;
  assert.equal(
    requireResolved(modifiersFor(a, { stat: "per", sense: "visual" })).value,
    30,
  );
});
test("Scope confirmation is local, expires, records the GM and never edits the whole scene", async () => {
  gear(a, "preysense");
  await act(null, "confirmCondition", {
    scope: "token",
    values: { darkness: true },
    seconds: 60,
  });
  assert.equal(environment(a).darkness, true);
  assert.equal(environment(b).darkness, undefined);
  assert.equal(scene.flags.koronus.environment.darkness, undefined);
  assert.equal(a.flags.koronus.conditionConfirmations[0].confirmedBy, "gm");
  game.time.worldTime = 60;
  assert.equal(environment(a).darkness, undefined);
  assert.equal(
    modifiersFor(a, {
      stat: "per",
      sense: "visual",
      environmentOverrides: { darkness: true },
    }).value,
    20,
  );
  assert.equal(environment(a).darkness, undefined);
});
test("A player cannot persist a lasting GM condition confirmation", async () => {
  await assert.rejects(
    () =>
      R.equipmentAction(
        a,
        {
          operation: "confirmCondition",
          scope: "token",
          values: { darkness: true },
        },
        "forged",
        player,
      ),
    /ведущий/,
  );
});
test("Detailed conditions distinguish satisfied, failed and unknown inputs with a remedy", () => {
  gear(a, "preysense");
  const traces = featureEffects(a, { stat: "per", sense: "visual" }).trace;
  assert.ok(traces.some((t) => t.checks?.some((c) => c.state === "passed")));
  assert.ok(
    traces.some((t) =>
      t.checks?.some(
        (c) =>
          c.path === "environment.darkness" &&
          c.state === "unknown" &&
          c.remedy.includes("освещение"),
      ),
    ),
  );
});
test("Weapon MIU saves a mounted link, fires with no AP after another attack, and refuses a second shot or missing weapon", async () => {
  const w = {
    ...newWeapon("linked"),
    weaponClass: "Основное",
    range: 30,
    carried: true,
    equipped: false,
    damage: "1d10+10",
    ammo: 10,
    ammoMax: 10,
  };
  a.flags.koronus.combatData.weapons = [w];
  const i = await C.acquireImplant(a, "weaponMiu", { weaponId: w.id });
  await cyberAct(i, "install", { specialist: true, immediate: true });
  const mounted = CM.implants(a)[0];
  assert.equal(handsRequired(W.record(a).weapons[0]), 0);
  game.combat = {
    id: "fight",
    round: 1,
    started: true,
    combatant: { actor: a },
    combatants: [{ actor: a }],
  };
  a.flags.koronus.weaponActions = {
    stamp: "fight:1",
    spent: 2,
    attacked: true,
    schema: 2,
  };
  queue.push(30, 15);
  await cyberAct(mounted, "weapon", { target: tb.uuid });
  assert.equal(b.system.wounds.value, 89);
  assert.equal(a.flags.koronus.weaponActions.spent, 2);
  await assert.rejects(
    () => cyberAct(CM.implants(a)[0], "weapon", { target: tb.uuid }),
    /уже выполнен/,
  );
  await cyberAct(CM.implants(a)[0], "state", { state: "acquired" });
  assert.equal(handsRequired(W.record(a).weapons[0]), 2);
});
test("Ballistic mech creates the compact pistol and fires once as a reaction at full BS", async () => {
  a.flags.koronus.cyberContext = { mechanicus: true };
  a.flags.koronus.talents = { mech: { name: "Механодендрит (Оружейный)" } };
  const i = await C.acquireImplant(a, "ballistic");
  i.location = "shoulder";
  await C.saveImplant(a, i);
  await cyberAct(i, "install", { specialist: true, immediate: true });
  const installed = CM.implants(a)[0],
    w = W.record(a).weapons[0];
  assert.equal(w.range, 15);
  assert.equal(w.ammoMax, 15);
  assert.equal(w.damage, "1d10+1");
  game.combat = {
    id: "fight",
    round: 1,
    started: true,
    combatant: { actor: b },
    combatants: [{ actor: a }, { actor: b }],
  };
  queue.push(45, 10);
  const out = await cyberAct(installed, "weapon", { target: tb.uuid });
  assert.ok(out.lines.some((l) => l.includes("45/50")));
  assert.equal(a.flags.koronus.weaponActions.reaction, true);
  await assert.rejects(
    () => cyberAct(CM.implants(a)[0], "weapon", { target: tb.uuid }),
    /уже выполнен/,
  );
});
test("Hell eye creates a 10 m Hellpistol with correct penetration and reload, without granting free night vision", async () => {
  const i = await C.acquireImplant(a, "hellEye");
  i.location = "leftEye";
  await C.saveImplant(a, i);
  await cyberAct(i, "install", { specialist: true, immediate: true });
  const w = W.record(a).weapons[0];
  assert.deepEqual(
    [w.range, w.damage, w.penetration, w.reload],
    [10, "1d10+4", 7, 4],
  );
  assert.equal(
    featureEffects(a).effects.filter((e) => e.type === "vision").length,
    0,
  );
  assert.equal(handsRequired(w), 0);
});
test("Utility mech loads a finite six-dose oil reservoir from real inventory and uses the shared oil rules", async () => {
  const i = implant(a, "utility", {
    resources: { oil: { value: 0, max: 6, unit: "доз" } },
  });
  a.flags.koronus.talents = {
    mech: { name: "Механодендрит (Вспомогательный)" },
  };
  const oil = gear(a, "sacredOil");
  oil.resources.doses = { value: 8, max: 8, unit: "доз" };
  a.flags.koronus.combatData.weapons = [{ ...newWeapon("w"), jammed: true }];
  await cyberAct(i, "loadOil", { itemRef: oil.ref, amount: 6 });
  assert.equal(CM.implants(a)[0].resources.oil.value, 6);
  assert.equal(equipment(a)[0].resources.doses.value, 2);
  await assert.rejects(
    () =>
      cyberAct(CM.implants(a)[0], "loadOil", { itemRef: oil.ref, amount: 1 }),
    /заполнены/,
  );
  await cyberAct(CM.implants(a)[0], "oil", { weapon: "w" });
  assert.equal(W.record(a).weapons[0].jammed, false);
  assert.equal(CM.implants(a)[0].resources.oil.value, 5);
});
test("Utility censer has a 15 minute cooldown and a finite one-round melee penalty on living targets only", async () => {
  const i = implant(a, "utility");
  a.flags.koronus.talents = {
    mech: { name: "Механодендрит (Вспомогательный)" },
  };
  tb.x = 100;
  await cyberAct(i, "censer");
  assert.equal(modifiersFor(b, { stat: "ws" }).value, -5);
  await assert.rejects(() => cyberAct(CM.implants(a)[0], "censer"), /15 минут/);
  game.time.worldTime = 6;
  assert.equal(modifiersFor(b, { stat: "ws" }).value, 0);
});
test("Void skin rolls one additional vacuum grace and does not silently grant permanent immunity", async () => {
  implant(a, "voidSkin");
  scene.flags.koronus.environment = {
    vacuum: true,
    hazards: { vacuum: { interval: 6, modifier: 0, damage: "1d10" } },
  };
  queue.push(5);
  await R.tickEquipment(a, log(), "vacuum-enter");
  assert.equal(a.flags.koronus.featureState.vacuumGrace.end, 30);
  assert.equal(a.system.wounds.value, 100);
  game.time.worldTime = 30;
  queue.push(80, 10);
  await R.tickEquipment(a, log(), "vacuum-after");
  assert.equal(a.system.wounds.value, 94);
  assert.equal(queue.length, 0);
});
test("AP mapping is configurable while old round spending migrates once and failed use never consumes a dose", async () => {
  const previous = game.settings.get;
  game.settings.get = (_ns, k) =>
    ({ halfActionAP: 2, fullActionAP: 4, turnActionAP: 4 })[k] ?? false;
  try {
    game.combat = {
      id: "fight",
      round: 1,
      started: true,
      combatant: { actor: a },
      combatants: [{ actor: a }],
    };
    a.flags.koronus.weaponActions = { stamp: "fight:1", spent: 1 };
    const d = gear(a, "stimm");
    await assert.rejects(() => act(d, "use"), /действия/);
    assert.equal(equipment(a)[0].resources.doses.value, 1);
    a.flags.koronus.weaponActions = { stamp: "fight:1", spent: 0 };
    queue.push(10);
    await act(d, "use");
    assert.equal(a.flags.koronus.weaponActions.spent, 4);
    assert.equal(equipment(a)[0].resources.doses.value, 0);
  } finally {
    game.settings.get = previous;
  }
});
test("Inventory migration preserves unknown fields, old quality, notes and traits; it does not guess installed cybernetics", async () => {
  const { migrateInventory } = await import("../features/migrations.mjs");
  a.flags.koronus.combatData.customSection = { text: "сохранить" };
  a.flags.koronus.combatData.cyber = [
    {
      id: "old",
      name: "Рука",
      traits: ["arm"],
      notes: "Запись игрока",
      custom: 12,
    },
  ];
  a.flags.koronus.combatData.gear = [
    {
      id: "g",
      name: "Старый инструмент",
      traits: ["auspex"],
      quality: "best",
      custom: 7,
    },
  ];
  await migrateInventory(a);
  assert.equal(a.flags.koronus.inventorySchema, 2);
  assert.equal(a.flags.koronus.combatData.cyber[0].installed, false);
  assert.equal(a.flags.koronus.combatData.cyber[0].notes, "Запись игрока");
  assert.equal(a.flags.koronus.combatData.cyber[0].custom, 12);
  assert.equal(a.flags.koronus.combatData.gear[0].quality, "best");
  assert.equal(a.flags.koronus.combatData.gear[0].custom, 7);
  assert.equal(a.flags.koronus.combatData.customSection.text, "сохранить");
  assert.equal(await migrateInventory(a), false);
});
const AR = await import("../defenses/armor-runtime.mjs"),
  AC = await import("../defenses/armor-catalog.mjs");
const armorAct = async (operation, extra = {}) => {
  const result=await AR.armorAction(a, { operation, ...extra }, "armor" + ++seq, gm);
  if(operation==='add'){
    const id=AC.armorItems(a).at(-1).id;
    await AR.armorAction(a,{operation:'equip',id},"armor" + ++seq,gm);
  }
  return result;
};
test('New armour remains carried and offers no protection until worn',async()=>{
  await AR.armorAction(a,{operation:'add',profileId:'guardFlak'},'armor'+ ++seq,gm);
  const item=AC.armorItems(a)[0];
  assert.equal(item.carried,true);
  assert.equal(item.equipped,false);
  assert.equal(effectiveArmor(a,'head',0),0);
  await AR.armorAction(a,{operation:'equip',id:item.id},'armor'+ ++seq,gm);
  assert.equal(effectiveArmor(a,'head',0),4);
});
test('Origin armour can be left behind without deleting its provenance',async()=>{
  a.flags.koronus.combatData.armorItems=[{id:'relic',originRow:'motivation',profileId:'stormtrooper',quality:'best',carried:true,equipped:true,parameters:{}}];
  const before=carriedWeight(a).current;
  await armorAct('carry',{id:'relic'});
  const item=AC.armorItems(a)[0];
  assert.equal(item.carried,false);
  assert.equal(item.equipped,false);
  assert.equal(carriedWeight(a).current,before-7.5);
  assert.equal(effectiveArmor(a,'head',0),0);
});
test('Relic social bonuses need the matching audience and an equipped relic',()=>{
  const gear=a.flags.koronus.combatData.gear;
  const query={stat:'fel',skill:'charm',social:true,relicAudience:'imperial'};
  const baseline=modifiersFor(a,query).value;
  const seal={id:'origin-seal',name:'Родовая печать',originRelic:'seal',category:'general',carried:true,equipped:false};
  gear.push(seal);
  try{
    assert.equal(modifiersFor(a,query).value,baseline);
    seal.equipped=true;
    assert.equal(modifiersFor(a,query).value,baseline+10);
    assert.equal(modifiersFor(a,{...query,relicAudience:''}).value,baseline);
  }finally{gear.splice(gear.indexOf(seal),1);}
});
test('Confirmed body mutations restrict running and adjust size only while selected',()=>{
  a.system.bio.originPath.lureOfTheVoid.value='Скверна';
  a.flags.koronus.originSelections={lureOfTheVoid:{path:'mutant'}};
  a.flags.koronus.originConfirmed={lureOfTheVoid:'Скверна'};
  a.flags.koronus.originMutation={name:'Раздутое тело',method:'roll',roll:97};
  assert.equal(movement(a).run,0);
  assert.equal(movement(a).sprintAvailable,false);
  a.flags.koronus.originMutation={name:'Здоровяк',method:'roll',roll:47};
  assert.ok(featureEffects(a).effects.some(e=>e.type==='sizeAdd'&&e.value===1));
  a.flags.koronus.originConfirmed.lureOfTheVoid='';
  assert.ok(!featureEffects(a).effects.some(e=>e.type==='sizeAdd'));
});
test('Blessed Scars grant their book Charm bonus only while the origin is confirmed',()=>{
  a.system.bio.originPath.lureOfTheVoid.value='Фанатизм';
  a.flags.koronus.originSelections={lureOfTheVoid:{path:'scars'}};
  a.flags.koronus.originConfirmed={lureOfTheVoid:'Фанатизм'};
  assert.equal(modifiersFor(a,{skill:'charm',stat:'fel'}).value,10);
  a.flags.koronus.originConfirmed.lureOfTheVoid='';
  assert.equal(modifiersFor(a,{skill:'charm',stat:'fel'}).value,0);
});
test("Book armour profiles cover six real zones; overlapping ordinary armour selects the maximum and keeps implant additions", async () => {
  assert.ok(AC.ARMORS.length >= 28);
  await armorAct("add", { profileId: "guardFlak" });
  await armorAct("add", { profileId: "carapaceChest" });
  implant(a, "subskin");
  assert.equal(effectiveArmor(a, "body", 0), 8);
  assert.equal(effectiveArmor(a, "head", 0), 4);
  assert.equal(effectiveArmor(a, "leftArm", 0), 6);
});
test("Armour quality is item-specific: poor penalizes Ag tests, best adds AP, and good only adds AP against the first attack", async () => {
  await armorAct("add", { profileId: "guardFlak" });
  const i = AC.armorItems(a)[0];
  await armorAct("configure", { id: i.id, quality: "poor" });
  assert.equal(modifiersFor(a, { stat: "ag" }).value, -10);
  await armorAct("configure", { id: i.id, quality: "best" });
  assert.equal(effectiveArmor(a, "head", 0), 5);
  await armorAct("configure", { id: i.id, quality: "good" });
  assert.equal(effectiveArmor(a, "head", 0), 4);
  assert.equal(effectiveArmor(a, "head", 0, { firstAttack: true }), 5);
});
test("Flak gets its blast bonus only outside the centre, before implants and penetration", async () => {
  await armorAct("add", { profileId: "guardFlak" });
  assert.equal(
    effectiveArmor(a, "body", 0, { blast: true, blastCenter: false }),
    5,
  );
  assert.equal(
    effectiveArmor(a, "body", 0, { blast: true, blastCenter: true }),
    4,
  );
  implant(a, "subskin");
  assert.equal(
    effectiveArmor(a, "body", 0, { blast: true, blastCenter: false }),
    7,
  );
});
test("Power armour has timed civilian power, exact Strength and size changes, and heavy-armour stealth penalties", async () => {
  await armorAct("add", { profileId: "power" });
  const i = AC.armorItems(a)[0];
  assert.equal(effectiveStat(a, "s").value, 40);
  assert.equal(effectiveArmor(a, "body", 0), 8);
  assert.equal(
    modifiersFor(a, { skill: "concealment", stat: "ag" }).value,
    -30,
  );
  queue.push(2);
  await armorAct("power", { id: i.id });
  assert.equal(effectiveStat(a, "s").value, 60);
  assert.ok(featureEffects(a).effects.some((e) => e.type === "sizeAdd"));
  game.time.worldTime = 7200;
  assert.equal(effectiveStat(a, "s").value, 40);
  assert.equal(effectiveArmor(a, "body", 0), 8);
});
test('Ironclad armor grants its printed Strength while powered and needs a full day to recharge',async()=>{
  await armorAct('add',{profileId:'ironclad'});const i=AC.armorItems(a)[0];
  assert.equal(effectiveArmor(a,'body',0),9);
  assert.equal(modifiersFor(a,{stat:'ag'}).value,-20);
  await armorAct('power',{id:i.id});
  assert.equal(effectiveStat(a,'s').value,60);
  assert.equal(AC.armorItems(a)[0].parameters.powerEnd,43200);
  game.time.worldTime=43200;
  await assert.rejects(()=>armorAct('power',{id:i.id}),/сутки/);
  game.time.worldTime=129600;
  await armorAct('power',{id:i.id});
  assert.equal(AC.armorItems(a)[0].parameters.powerEnd,172800);
});
test("Helmet modifications work only on worn head protection and stop when the helmet is removed", async () => {
  await armorAct("add", { profileId: "carapaceHelmet" });
  const i = AC.armorItems(a)[0];
  await armorAct("configure", {
    id: i.id,
    quality: "common",
    nightVision: true,
    autoSenses: true,
  });
  assert.equal(modifiersFor(a, { stat: "per", sense: "visual" }).value, 10);
  assert.ok(featureEffects(a).effects.some((e) => e.type === "vision"));
  await armorAct("configure", {
    id: i.id,
    quality: "common",
    nightVision: true,
    autoSenses: true,
    helmetRemoved: true,
  });
  assert.equal(effectiveArmor(a, "head", 0), 0);
  assert.equal(modifiersFor(a, { stat: "per", sense: "visual" }).value, 0);
});
test("Interlock applies its configured unconsciousness, and lethal bionic critical damage applies death and action restrictions", async () => {
  const i = implant(a, "interlock", {
    parameters: { restriction: "Не разглашать код", punishment: "unconscious" },
  });
  await cyberAct(i, "interlock");
  assert.ok(hasCondition(a, "unconscious"));
  assert.throws(() => canAct(a), /сознания/);
  a.effects = [];
  const arm = implant(a, "bionicArm", { location: "leftArm" });
  await cyberAct(arm, "critical", { lethal: true });
  assert.ok(hasCondition(a, "dead"));
  assert.throws(() => canAct(a), /сознания|беспомощен/);
});
test("Unpriced descriptive drugs require a GM action price, then consume a real dose without inventing a numeric effect", async () => {
  const doc = await R.createEquipment(a, "recaf");
  let i = equipment(a).find((i) => i.document === doc);
  await assert.rejects(() => act(i, "use"), /цену/);
  i.parameters.useActionUnits = 1;
  await R.saveEquipment(a, i.ref, i);
  const out = await act(
    equipment(a).find((current) => current.id === i.id),
    "use",
  );
  assert.ok(
    out.lines.some((l) => l.includes("Числовой эффект книгой не задан")),
  );
  assert.equal(equipment(a)[0].resources.doses.value, 0);
});
test("Native V14 local light and darkness APIs receive elevation and override global illumination at the actual token point", () => {
  const previous = globalThis.canvas;
  try {
    let point;
    globalThis.canvas = {
      scene,
      effects: {
        testInsideLight(p) {
          point = p;
          return true;
        },
        testInsideDarkness: () => false,
        getDarknessLevel: () => 1,
      },
    };
    scene.environment.darknessLevel = 1;
    ta.elevation = 17;
    assert.equal(environment(a).darkness, false);
    assert.equal(point.elevation, 17);
    canvas.effects.testInsideLight = () => false;
    canvas.effects.testInsideDarkness = () => true;
    scene.environment.darknessLevel = 0;
    assert.equal(environment(a).darkness, true);
  } finally {
    globalThis.canvas = previous;
  }
});
test("Native RegionDocument testPoint handles its own geometry, including elevation and exclusions", () => {
  scene.regions = [
    { testPoint: (p) => p.elevation === 5, getFlag: () => ({ gas: true }) },
  ];
  ta.elevation = 5;
  assert.equal(environment(a).gas, true);
  ta.elevation = 6;
  assert.equal(environment(a).gas, undefined);
});
test("Reconciliation of unchanged native vision never writes the same token again", async () => {
  gear(a, "preysense");
  let updates = 0;
  const previous = ta.update;
  ta.update = async function (p, o) {
    updates++;
    return previous.call(this, p, o);
  };
  await R.reconcile(a);
  const initial = updates;
  assert.ok(initial > 0);
  await R.reconcile(a);
  await R.reconcile(a);
  assert.equal(updates, initial);
});
test("Switching power armour off preserves remaining energy; reactivation does not reroll, and an expired source needs a real spare", async () => {
  await armorAct("add", { profileId: "lightPower" });
  const i = AC.armorItems(a)[0];
  queue.push(1);
  await armorAct("power", { id: i.id });
  game.time.worldTime = 600;
  await armorAct("power", { id: i.id });
  game.time.worldTime = 10000;
  await armorAct("power", { id: i.id });
  assert.equal(AC.armorItems(a)[0].parameters.powerEnd, 13000);
  game.time.worldTime = 13000;
  await assert.rejects(() => armorAct("power", { id: i.id }), /источник/);
  await armorAct("configure", {
    id: i.id,
    quality: "common",
    powerSource: "civilian",
    sparePowerSources: 1,
  });
  queue.push(2);
  await armorAct("power", { id: i.id });
  assert.equal(AC.armorItems(a)[0].parameters.sparePowerSources, 0);
  assert.equal(effectiveStat(a, "s").value, 50);
  assert.equal(queue.length, 0);
});
test("A repeated dose with no AP fails before its abuse roll and never changes history, blocks, aim or resources", async () => {
  const d = gear(a, "stimm");
  a.flags.koronus.featureState = {
    sessions: [],
    history: { stimm: [0] },
    blocked: {},
  };
  a.flags.koronus.weaponAim = { bonus: 20 };
  game.combat = {
    id: "fight",
    round: 1,
    started: true,
    combatant: { actor: a },
    combatants: [{ actor: a }],
  };
  a.flags.koronus.weaponActions = { stamp: "fight:1", spent: 2, schema: 2 };
  const out = log();
  await assert.rejects(
    () => R.equipmentAction(a, { item: d.ref, operation: "use" }, "no-ap", gm),
    /действия/,
  );
  assert.equal(queue.length, 0);
  assert.deepEqual(a.flags.koronus.featureState.history.stimm, [0]);
  assert.equal(a.flags.koronus.weaponAim.bonus, 20);
  assert.equal(equipment(a)[0].resources.doses.value, 1);
});
test("Optical mech has no invented 50 metre sensor limit; only augur arrays use that limit", async () => {
  const i = implant(a, "optical");
  a.flags.koronus.talents = {
    mech: { name: "Механодендрит (Вспомогательный)" },
  };
  tb.x = 10000;
  a.system.skills.awareness.advance = 1;
  queue.push(40);
  const out = await cyberAct(i, "scan", { target: tb.uuid });
  assert.ok(out.lines.some((l) => l.includes("Обнаружено")));
});
test("Best helmet sensors make an actual free Awareness check and shared helmet communication accounts for interference", async () => {
  await armorAct("add", { profileId: "carapaceHelmet" });
  const i = AC.armorItems(a)[0];
  await armorAct("configure", {
    id: i.id,
    quality: "common",
    nightVision: true,
    bestSensors: true,
    vox: "caster",
  });
  a.system.skills.awareness.advance = 1;
  a.system.skills.techUse.advance = 1;
  game.combat = {
    id: "fight",
    round: 1,
    started: true,
    combatant: { actor: a },
    combatants: [{ actor: a }],
  };
  a.flags.koronus.weaponActions = { stamp: "fight:1", spent: 2, schema: 2 };
  queue.push(30);
  await armorAct("helmetScan", { id: i.id, target: tb.uuid });
  assert.equal(a.flags.koronus.weaponActions.spent, 2);
  scene.flags.koronus.environment.radioClear = false;
  queue.push(45);
  const out = await armorAct("helmetVox", { id: i.id, target: tb.uuid });
  assert.ok(out.lines.some((l) => l.includes("45/50")));
  assert.ok(out.lines.some((l) => l.includes("канал")));
});
test("MIU quality uses the stated skill rules and never invents a universal Intelligence bonus", () => {
  const i = implant(a, "miu", { quality: "common" });
  assert.equal(
    modifiersFor(a, {
      skill: "techUse",
      stat: "int",
      purpose: "",
      usingImplants: [i.id],
    }).value,
    10,
  );
  assert.equal(
    modifiersFor(a, {
      skill: "techUse",
      stat: "int",
      purpose: "machineSpirit",
      usingImplants: [i.id],
    }).value,
    0,
  );
  i.quality = "good";
  assert.equal(
    modifiersFor(a, { skill: "inquiry", stat: "fel", usingImplants: [i.id] })
      .value,
    10,
  );
  i.quality = "poor";
  assert.equal(
    modifiersFor(a, { skill: "logic", stat: "int", usingImplants: [i.id] })
      .value,
    -10,
  );
  assert.equal(effectiveStat(a, "int").value, 40);
});
test("A hands-free Hell eye remains usable with a disabled bionic arm and never receives that arms combat penalty", async () => {
  implant(a, "bionicArm", {
    quality: "poor",
    location: "rightArm",
    status: "disabled",
  });
  const i = await C.acquireImplant(a, "hellEye");
  i.location = "leftEye";
  await C.saveImplant(a, i);
  await cyberAct(i, "install", { specialist: true, immediate: true });
  const eye = CM.implants(a).find((i) => i.profileId === "hellEye");
  tb.x=400;queue.push(45, 10);
  await cyberAct(eye, "weapon", { target: tb.uuid });
  assert.equal(b.system.wounds.value, 94);
  assert.equal(queue.length, 0);
});
test("0.117.2: подкожная броня видна в разборе зоны и без носимой брони, и с ней", async () => {
  const { armorBreakdown } = await import("../features/model.mjs");
  implant(a, "subskin");
  let b0 = armorBreakdown(a, "body", 0);
  assert.equal(b0.value, 2, "одна подкожная броня");
  assert.ok(b0.sources.some((s) => s.name === "Подкожная броня" && s.value === 2), JSON.stringify(b0.sources));
  a.flags.koronus.combatData.armor.body = { name: "Машина", rating: 2 };
  b0 = armorBreakdown(a, "body", 2);
  assert.equal(b0.value, 4, JSON.stringify(b0.sources));
});
