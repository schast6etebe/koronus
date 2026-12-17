import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as WORLD from "./helpers/equipment-world.mjs";
import { gm, queue, makeActor, makeToken } from "./helpers/equipment-world.mjs";
import { talents as LIBRARY } from "../core/talents.mjs";
import { ALT_RANK_TALENTS, mindtrapPunish, killersEye, takeAliveAdjust, runAltRankAction, untouchableLevel } from "../talents/alt-ranks.mjs";
import { modifiersFor, protectionFor, effectiveStat } from "../features/model.mjs";
import { featureCheck } from "../features/runtime.mjs";
import { psychicProfile, powerLevel } from "../psychic/model.mjs";
import { POWER_BY_ID as P } from "../psychic/catalog.mjs";
import { hasTalent } from "../talents/model.mjs";
import { createEventLog, spendAction } from "../weapons/runtime.mjs";
const give = (actor, ...names) => { actor.flags.koronus.talents = Object.fromEntries(names.map((n, i) => ["t" + i, { name: n }])); };
let a, b;
beforeEach(() => {
  a = WORLD.a; b = WORLD.b;
  for (const x of [a, b]) for (const s of Object.values(x.system.characteristics)) s.base = 40;
  a.system.wounds = { value: 20, max: 20 }; b.system.wounds = { value: 20, max: 20 };
  a.system.fatigue = { value: 0, max: 10 }; b.system.fatigue = { value: 0, max: 10 };
});
test("все таланты и особенности альтернативных рангов есть в справочнике", () => {
  const names = new Set(LIBRARY.map((t) => t.name));
  assert.equal(ALT_RANK_TALENTS.length, 29); // 0.130.0: +3 особенности элитных наборов
  for (const t of ALT_RANK_TALENTS) assert.ok(names.has(t.name), t.name);
  assert.ok(LIBRARY.find((t) => t.name === "Неприкасаемый").specialized);
});
test("Ловушка разума: +2×БИнт к сопротивлению психосиле, проигравший псайкер устаёт", async () => {
  give(b, "Ловушка разума");
  assert.equal(modifiersFor(b, { stat: "wp", purpose: "psychicOpposed" }).value, 8);
  const log = createEventLog();
  await mindtrapPunish(b, a, log);
  assert.equal(a.system.fatigue.value, 1);
});
test("Пробуждение псайкера: ПР +1 и правила отступников", () => {
  give(a, "Пробуждение псайкера");
  assert.equal(psychicProfile(a).nature, "unbound");
});
test("Проклятый: усиленный уровень даёт +1 ПР", () => {
  a.system.psy.rating = 3;
  const p = P.wardChill || Object.values(P)[0];
  const plain = powerLevel(a, p, "push", 1, {}).rating;
  give(a, "Проклятый");
  assert.equal(powerLevel(a, p, "push", 1, {}).rating, plain + 1);
});
test("Неприкасаемый (Х) рядом снижает ПР на Х, полный — гасит", () => {
  a.system.psy.rating = 4;
  const p = P.wardChill || Object.values(P)[0];
  const base = powerLevel(a, p, "fettered", 0, {}).rating;
  const u = makeActor("void"); for (const s of Object.values(u.system.characteristics)) s.base = 40;
  makeToken(u, "void", 100);
  u.flags.koronus.talents = { u: { name: "Неприкасаемый", specialization: "2" } };
  assert.equal(untouchableLevel(u), 2);
  assert.equal(powerLevel(a, p, "fettered", 0, {}).rating, base - 2);
  u.flags.koronus.talents = { u: { name: "Неприкасаемый (полный)" } };
  assert.equal(powerLevel(a, p, "fettered", 0, {}).nulled, Infinity);
});
test("Ледяная душа: −20 к своим тестам Товарищества", () => {
  give(a, "Ледяная душа");
  assert.equal(modifiersFor(a, { stat: "fel" }).value, -20);
});
test("Лостокская операция защищает от токсинов", () => {
  give(a, "Лостокская операция");
  assert.ok(protectionFor(a, "toxic"));
});
test("Подготовка агента даёт преимущества Химического оскопления и Ортопраксии", () => {
  give(a, "Подготовка агента");
  assert.ok(hasTalent(a, "Химическое оскопление") && hasTalent(a, "Ортопраксия"));
});
test("Решительное искупление: +5×БСВ (до +30) при перебросе судьбой против псайкера", () => {
  give(a, "Решительное искупление");
  assert.equal(modifiersFor(a, { stat: "bs", fateRerollVsPsyker: true }).value, 20);
  assert.equal(modifiersFor(a, { stat: "bs" }).value, 0);
});
test("Взгляд убийцы и Взять живым! работают только в точечной атаке", async () => {
  give(a, "Взгляд убийцы", "Взять живым!");
  const log = createEventLog();
  queue.push(4);
  await killersEye(a, b, { calledZone: "head", degrees: 4 }, log, 4);
  assert.equal(b.system.wounds.value, -4, log.lines.join(" | "));
  assert.equal(await takeAliveAdjust(a, b, { calledZone: "head" }, 6, log, 4), 6, "без включённого режима урон не снижается");
  await a.setFlag("koronus", "takeAlive", true);
  assert.equal(await takeAliveAdjust(a, b, { calledZone: "head" }, 6, log, 4), 2);
  assert.equal(b.system.fatigue.value, 4);
  assert.equal(await takeAliveAdjust(a, b, {}, 6, log, 4), 6, "не точечная атака");
});
test("кнопки: Кукловод считает пределы, Взять живым! переключается", async () => {
  give(a, "Кукловод", "Взять живым!");
  const helpers = { featureCheck, spendAction, effectiveStat };
  const l1 = await runAltRankAction(a, "mastermind", createEventLog(), {}, helpers);
  assert.match(l1.lines.join(" "), /до 1 сервитор/);
  await a.setFlag("koronus", "takeAlive", false);
  await runAltRankAction(a, "takeAliveToggle", createEventLog(), {}, helpers);
  assert.equal(a.getFlag("koronus", "takeAlive"), true);
});
