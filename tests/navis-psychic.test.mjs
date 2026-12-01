import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { a, b, gm, queue, makeActor, makeToken, scene as scene0 } from "./helpers/equipment-world.mjs";
import * as WORLD from "./helpers/equipment-world.mjs";
import { POWER_BY_ID as P, DISCIPLINES } from "../psychic/catalog.mjs";
import { NAVIS_POWERS } from "../psychic/navis-powers.mjs";
import { amount } from "../psychic/navis-runtime.mjs";
import { psychicAction, preflightPsychic } from "../psychic/runtime.mjs";
import { activeCasts } from "../psychic/model.mjs";
import { withActionContext } from "../play/scope.mjs";
import { actionScopeFor } from "../play/preflight.mjs";
import { modifiersFor } from "../features/model.mjs";
let settings;
beforeEach(() => {
  settings = new Map([["gameplayMode", "narrative"], ["actionLedger", {}], ["actionApprovals", {}]]);
  game.settings = { get: (_n, k) => settings.get(k), set: async (_n, k, v) => settings.set(k, structuredClone(v)), register() {} };
  a.system.psy.rating = 4;
  a.system.wounds = { value: 100, max: 100 };
  b.system.wounds = { value: 100, max: 100 };
  b.system.fatigue = { value: 0, max: 10 };
  for (const x of [a, b]) {
    x.items.get = function (id) { return this.find((i) => i.id === id); };
    for (const s of Object.values(x.system.characteristics)) s.base = 40;
  }
  a.flags.koronus.psychicProfile = { disciplines: Object.keys(DISCIPLINES) };
  a.system.skills.psyniscience.advance = 1;
  gm.getFlag = () => true;
});
async function run(id, c = {}, dice = []) {
  const p = P[id];
  if (!a.items.get(id)) a.items.push({ id, type: "psychicpower", name: p.name, getFlag: () => ({ powerId: id }) });
  queue.push(...dice);
  const input = { itemId: id, mode: "fettered", distance: 1, lineOfSight: true, target: b.uuid, targets: [b.uuid], ...c };
  return withActionContext(await actionScopeFor(a, input, gm), async () => {
    await preflightPsychic(a, input, gm);
    return psychicAction(a, input, "event" + Math.random(), gm);
  });
}
test("Navis Primer: 63 приёма в 8 новых дисциплинах, у всех есть автоматика", () => {
  assert.equal(NAVIS_POWERS.length, 63);
  for (const id of ["voidChill", "guardianship", "renegade", "eldarWarlock", "eldarFarseer", "eldarVoidseer", "rakgol", "daemonic"]) assert.ok(DISCIPLINES[id], id);
  assert.ok(NAVIS_POWERS.every((p) => p.auto), "каждый приём автоматизирован");
});
test("формулы: переменные, кости по ступеням, функции", async () => {
  assert.equal(await amount("min(30,5+5*DOS)", { DOS: 9 }), 30);
  assert.equal(await amount("1+floor(DOS/2)", { DOS: 5 }), 3);
  assert.equal(await amount("-min(30,3*PR)", { PR: 4 }), -12);
  assert.equal(await amount("DOSd10", { DOS: 2 }), 10);
});
test("Прикосновение пустоты наносит урон и усталость цели", async () => {
  const out = await run("voidTouch", {}, [10, 95, 5, 5, 5, 5, 5, 5]);
  assert.ok(b.system.wounds.value < 100, "урон прошёл");
  assert.ok(b.system.fatigue.value >= 1, "усталость");
});
test("Наставление Императора даёт союзнику +10 к СВ", async () => {
  WORLD.tb.disposition = 1; WORLD.tb.x = 100;
  const out = await run("emperorsGuidance", { target: b.uuid, targets: [b.uuid] }, Array(30).fill(10));
  const m = modifiersFor(b, { stat: "wp" });
  assert.ok(JSON.stringify(m).includes('10'), "бонус к Силе воли записан");
  assert.ok(activeCasts(a).length, "приём поддерживается");
});
import { astropathShipAction } from "../psychic/astropath-space.mjs";
function shipActor(name, side, x, extra = {}) {
  const flags = { spaceShip: { name, side, morale: 50, crew: 100, effects: {}, components: [{ id: "bridge", uid: "b1", name: "Мостик", state: "ok" }, { id: "drive", uid: "d1", name: "Двигатель", state: "fire" }], ...extra } };
  return { id: name, name, getFlag: (_m, k) => flags[k], setFlag: async (_m, k, v) => { flags[k] = v; }, testUserPermission: () => true, flags };
}
test("астропат на борту: «Да стихнет пламя!» тушит пожар, «Психический щит» даёт щиты", async () => {
  const mine = shipActor("Верный", "a", 0), foe = shipActor("Пират", "b", 100);
  const tokens = new Map([["t1", { id: "t1", x: 0, y: 0, actor: mine }], ["t2", { id: "t2", x: 100, y: 0, actor: foe }]]);
  const scene = { id: "s1", grid: { size: 100 }, tokens, getFlag: () => null };
  game.scenes = Object.assign([scene], { get: (id) => (id === "s1" ? scene : null) });
  a.flags.koronus.psychicProfile = { disciplines: ["telekinesis"] };
  a.system.fatigue = { value: 0, max: 10 };
  a.system.characteristics.willpower.base = 60;
  queue.length = 0; queue.push(5, 1);
  const log = await astropathShipAction(a, { id: "quellFlames", mode: "unfettered", sceneId: "s1", shipTokenId: "t1" }, "e1", gm);
  assert.equal(mine.flags.spaceShip.components[1].state, "ok", log.lines.join(" | "));
  a.system.fatigue.value = 0;
  queue.length = 0; queue.push(5, 1);
  const l2 = await astropathShipAction(a, { id: "psychicDeflection", mode: "unfettered", sceneId: "s1", shipTokenId: "t1" }, "e2", gm);
  assert.ok(mine.flags.spaceShip.effects.psyShield?.count >= 1, l2.lines.join(" | "));
  await assert.rejects(astropathShipAction(a, { id: "darkLabyrinth", mode: "unfettered", sceneId: "s1", shipTokenId: "t1" }, "e3", gm), /Уловка/);
  await assert.rejects(astropathShipAction(a, { id: "quellFlames", mode: "fettered", sceneId: "s1", shipTokenId: "t1" }, "e4", gm), /неограниченный/);
});
import { familiarFocusBonus, familiarRatingBonus } from "../psychic/familiar.mjs";
import { companionAllowance } from "../character/companions.mjs";
test("психический фамильяр: усилитель и тонкая настройка работают рядом с хозяином", () => {
  const fam = { id: "fam1", name: "Ястреб", system: {}, items: [], getFlag: (_m, k) => (k === "companion" ? { key: "famGlassHawk", ownerId: a.id, group: "familiar", familiarTraits: ["amplifier", "tuned"], tunedDiscipline: "telepathy" } : null) };
  const saved = game.actors;
  game.actors = [fam];
  makeToken(fam, "fam", 100);
  try {
    assert.equal(familiarFocusBonus(a, { discipline: "telepathy" }).value, 10);
    assert.equal(familiarFocusBonus(a, { discipline: "divination" }).value, 0);
    assert.equal(familiarRatingBonus(a, { discipline: "telepathy" }), 1);
    assert.match(companionAllowance(a, "famFlyer").reason, /только один/);
    fam.token.x = 5000;
    assert.equal(familiarFocusBonus(a, { discipline: "telepathy" }).value, 0, "далеко от хозяина — бонуса нет");
  } finally { game.actors = saved; }
});
import { modifiersFor as mf2 } from "../features/model.mjs";
test("Сопротивляемость (Психические приёмы) даёт +10 к сопротивлению психосилам", () => {
  const saved = b.flags.koronus.talents;
  b.flags.koronus.talents = { r1: { name: "Сопротивляемость (Психические приёмы)" } };
  try {
    const m = mf2(b, { stat: "wp", purpose: "psychicOpposed" });
    assert.equal(m.value, 10);
  } finally { b.flags.koronus.talents = saved; }
});

test("зона на сцене: «Чуждая буря» бьёт всех в радиусе от отмеченной цели, шаблон рисуется", async () => {
  const c2 = makeActor("c2"); c2.system.wounds = { value: 100, max: 100 };
  for (const s of Object.values(c2.system.characteristics)) s.base = 40;
  const far = makeActor("far"); far.system.wounds = { value: 100, max: 100 };
  const t2 = makeToken(c2, "c2", 600), t3 = makeToken(far, "far", 2000);
  t2.disposition = -1; t3.disposition = -1;
  await run("eldarStorm", { target: WORLD.tb.uuid, targets: [] }, [5, ...Array(40).fill(95)]);
  assert.ok(b.system.wounds.value < 100, "центр поражён");
  assert.ok(c2.system.wounds.value < 100, "сосед в радиусе поражён");
  assert.equal(far.system.wounds.value, 100, "дальний не задет");
  assert.ok(WORLD.scene.templates.some((t) => t.flags?.koronus?.psychicArea), "круг на сцене");
});
test("зона вокруг псайкера: «Наставление Императора» находит союзника сам, не трогая врага", async () => {
  const ally = makeActor("ally"); const tok = makeToken(ally, "ally", 100); tok.disposition = 1;
  await run("emperorsGuidance", { target: null, targets: [] }, Array(30).fill(10));
  assert.ok(JSON.stringify(ally.flags.koronus.featureState || {}).includes('"stat":"wp"'), "союзник получил +10 СВ");
  assert.ok(!JSON.stringify(b.flags.koronus.featureState || {}).includes("emperorsGuidance"), "враг не получил");
});
for (const p of NAVIS_POWERS)
  test("на сцене без ошибок: " + p.name, async () => {
    WORLD.tb.x = 200;
    const c = { mode: p.noFettered ? "unfettered" : "fettered", sustain: true, willing: true, zonePoint: { x: 200, y: 0 }, defense: "none" };
    if (p.self && !p.allowAlly) { c.target = null; c.targets = []; }
    queue.length = 0;
    const out = await run(p.id, c, [5, ...Array(80).fill(50)]);
    assert.ok(out?.lines?.length, "есть журнал");
    assert.ok(!out.lines.some((l) => /undefined|NaN/.test(l)), out.lines.find((l) => /undefined|NaN/.test(l)));
  });
test("неприкасаемая цель не получает урона от психосилы", async () => {
  b.flags.koronus.talents = { u: { name: "Неприкасаемый", specialization: "1" } };
  WORLD.tb.x = 600;
  try {
    const out = await run("voidTouch", {}, [5, ...Array(30).fill(5)]);
    assert.equal(b.system.wounds.value, 100, out.lines.join(" | "));
    assert.ok(out.lines.some((l) => /неприкасаемый/.test(l)));
  } finally { b.flags.koronus.talents = {}; }
});
