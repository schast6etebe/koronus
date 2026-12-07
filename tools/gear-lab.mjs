// Лаборатория снаряжения: ищет самые сильные сборки отрядов (шаблон + броня + снаряжение) на настоящем движке боя
// с умным ИИ (tools/battle-core.mjs: гранаты, лечение, знамя, метка, невидимость, выбор целей).
// Сила сборки = средний результат против эталонного набора противников на равный бюджет (цена сборки уже учтена).
// node tools/gear-lab.mjs <templateId,...|all-rt|all> [боёв на противника] [бюджет] > out.json
// Поиск: 1) лучшая броня (для пехоты); 2) жадно добавляем по одному предмету, пока сила растёт (до MAX_ADD).
// Быстрый отсев: каждый кандидат — против 3 противников по 1 бою; лучшие 4 — полная проверка.
import { env, fight } from './battle-core.mjs';
const G = await import('../factions/scripts/ground.mjs');
const AG = await import('../battle/scripts/army-gear.mjs');
const UV = await import('../battle/scripts/unit-value.mjs');
const RS = await import('../battle/scripts/roster.mjs');
const VW = await import('../battle/scripts/vehicle-weapons.mjs');
const OA = await import('../factions/scripts/ork-army.mjs');
// Орки: родное снаряжение ступени эволюции (мешок дока, ключ-на-всё, глядун…) входит в отряд бесплатно.
const kit = d => d.ft === 'orks' ? [...new Set([...(OA.ORK_BASE_GEAR[d.tpl] || []), ...d.gear])] : d.gear;

const ARG = process.argv[2] || 'all-rt', N = Number(process.argv[3]) || 2, BUDGET = Number(process.argv[4]) || 240, MAX_ADD = Number(process.env.MAX_ADD || 4);
const BF = { 'rogue-trader': 'rt1', orks: 'orks', chaos: 'chaos' };
const dataFor = ft => ({ name: ft, factionType: ft, barracks: {}, resources: {}, chaosMechanics: { taintLevel: Number(process.env.TAINT || 5500) }, orkMechanics: { waaaghLevel: 1 } });
// Эталонные противники (как в лаборатории боя): пехота, элита, техника каждой фракции.
const REF = [
  ['rogue-trader', 'rt-guard', ['Флак-броня']], ['rogue-trader', 'rt-heavy', ['Флак-броня']], ['rogue-trader', 'rt-chimera', []], ['rogue-trader', 'rt-russ', []],
  ['orks', 'ork-boyz', []], ['orks', 'ork-nobz', []], ['orks', 'ork-battlewagon', []],
  ['chaos', 'chaos-cultist', []], ['chaos', 'chaos-space-marine', []], ['chaos', 'chaos-helbrute', []],
].map(([ft, tpl, gear]) => ({ ft, tpl, gear }));
const QUICK = process.env.QUICK1 ? [REF[5]] : [REF[0], REF[5], REF[3]];

const des = d => ({ templateId: d.tpl, gear: kit(d), ...(d.secondary ? { secondary: d.secondary } : {}), ...(d.model ? { model: d.model } : {}) });
const priceOf = d => G.designPriceOf(dataFor(d.ft), des(d), []);
function squad(d) { const data = dataFor(d.ft), p = priceOf(d), n = Math.max(1, Math.floor(BUDGET / Math.max(1, p)));
  return Array.from({ length: Math.min(27, n) }, (_, i) => ({ ...G.unitFromDesign(data, des(d), { rand: () => 0.5 }), id: `${d.tpl}-${i}`, __v: p })); }
/** Счёт сборки против противника: доля сохранённой стоимости (своя − чужая), от −1 до 1; обе стороны ходят первыми поровну. */
async function duel(d, o, n) { let s = 0;
  for (let k = 0; k < n; k++) { const first = k % 2 ? 'b' : 'a';
    const r = await fight([{ faction: BF[d.ft], units: squad(d) }, { faction: BF[o.ft], units: squad(o) }], { maxRounds: 12, firstSide: first, value: u => u.__v });
    const keep = side => r.units[side].reduce((t, x) => t + (x.status === 'destroyed' ? 0 : 1) * (x.hp > 0 ? 1 : 0), 0) / Math.max(1, r.units[side].length);
    s += (r.winner === 'a' ? 0.5 : r.winner === 'b' ? -0.5 : 0) + (r.keep.a - r.keep.b) / 2 + 0 * keep('a'); }
  return s / n; }
async function score(d, pool = REF, n = N) { let t = 0; for (const o of pool) t += await duel(d, o, n); return t / pool.length; }

function candidates(d) { const t = G.templateById(d.tpl), kind = t?.kind || 'infantry', faction = d.ft;
  return AG.ARMY_GEAR.filter(g => !d.gear.includes(g.name) && g.group !== 'shell' && !AG.gearErrors([...d.gear, g.name], { kind, faction, templateId: d.tpl }).length).map(g => g.name); }
const armorOptions = d => candidates(d).filter(n => AG.findGear(n)?.group === 'armor');

async function explore(ft, tpl) {
  const t = G.templateById(tpl); if (!t) return null; const log = [];
  let best = { ft, tpl, gear: [] };
  if (AG.isInfantryKind(t.kind)) { // броня обязательна по правилам — берём лучшую
    const arm = armorOptions(best); let bs = -9;
    for (const a of arm) { const d = { ...best, gear: [a] }, s = await score(d, QUICK, 1); if (s > bs) { bs = s; best = d; } }
  }
  // Техника: адаптивное вооружение — модель (Леман Русс и др.) и второстепенные стволы по слотам.
  const models = VW.modelsOf(tpl), slots = VW.secondarySlots(tpl);
  if (models.length || slots.length) {
    let combos = [[]]; for (const opts of slots) combos = combos.flatMap(c => opts.map(o => [...c, o]));
    const variants = (models.length ? models.map(m => m.id ?? m) : [null]).flatMap(m => combos.map(c => ({ ...best, ...(m ? { model: m } : {}), ...(c.length ? { secondary: c } : {}) })));
    let bs = -9; const tried = [];
    for (const v of variants.slice(0, 24)) { const sc = await score(v, QUICK, 1); tried.push({ model: v.model, secondary: v.secondary, price: priceOf(v), quick: +sc.toFixed(3) }); if (sc > bs) { bs = sc; best = v; } }
    log.push({ step: 'вооружение', variants: tried });
  }
  best.score = await score(best); log.push({ step: 'база', gear: best.gear, model: best.model, secondary: best.secondary, price: priceOf(best), score: +best.score.toFixed(3) });
  for (let step = 0; step < MAX_ADD; step++) {
    const quick = [];
    for (const g of candidates(best).filter(n => AG.findGear(n)?.group !== 'armor')) { const d = { ...best, gear: [...best.gear, g] }; quick.push({ d, s: await score(d, QUICK, 1) }); }
    quick.sort((a, b) => b.s - a.s); let top = null;
    for (const q of quick.slice(0, 4)) { const s = await score(q.d); if (!top || s > top.s) top = { d: q.d, s }; }
    if (!top || top.s <= best.score + 0.02) break;
    best = { ...top.d, score: top.s }; log.push({ step: `+${best.gear.at(-1)}`, gear: best.gear, price: priceOf(best), score: +top.s.toFixed(3) });
  }
  return { ft, tpl, name: t.name, kind: t.kind, best: { gear: best.gear, model: best.model, secondary: best.secondary, price: priceOf(best), score: +best.score.toFixed(3) }, log };
}

const FT = new Map([...RS.RT_ROSTER.map(t => [t.id, 'rogue-trader']), ...RS.DYNASTY_ROSTER.map(t => [t.id, 'rogue-trader']), ...RS.ORK_ROSTER.map(t => [t.id, 'orks']), ...RS.CHAOS_ROSTER.map(t => [t.id, 'chaos'])]);
const ftOf = t => FT.get(t.id) || 'rogue-trader';
const all = [...FT.keys()].map(id => G.templateById(id)).filter(t => t && !t.air && t.kind !== 'titan' && t.kind !== 'superHeavy');
const list = ARG === 'all' ? all : ARG === 'all-rt' ? all.filter(t => ftOf(t) === 'rogue-trader') : ARG.split(',').map(id => G.templateById(id)).filter(Boolean);
const out = [];
for (const t of list) { const r = await explore(ftOf(t), t.id); if (r) { out.push(r); process.stderr.write(`${t.id}: ${r.best.gear.join(', ') || '—'} | ${r.best.price} | ${r.best.score}\n`); } }
console.log(JSON.stringify({ budget: BUDGET, n: N, ref: REF.map(r => r.tpl), results: out }));
void env; void UV;
