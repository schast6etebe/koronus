// Подбор цены шаблона под его тир (battle/scripts/unit-tiers.mjs): ищем, сколько отрядов на бюджет нужно,
// чтобы сила лучшей сборки (tools/data/gear-lab.json) попала в цель тира; цена = бюджет / число отрядов − снаряжение.
// node tools/tier-tune.mjs <templateId,...> [боёв на противника] > out.json
import { fight } from './battle-core.mjs';
const G = await import('../factions/scripts/ground.mjs');
const UV = await import('../battle/scripts/unit-value.mjs');
const TI = await import('../battle/scripts/unit-tiers.mjs');
const OA = await import('../factions/scripts/ork-army.mjs');
const fs = await import('node:fs');
const LAB = Object.fromEntries((JSON.parse(fs.readFileSync(new URL('./data/gear-lab.json', import.meta.url), 'utf8')).results || []).map(r => [r.tpl, r]));
const IDS = (process.argv[2] || '').split(',').filter(Boolean), N = Number(process.argv[3]) || 2;
const BF = { 'rogue-trader': 'rt1', orks: 'orks', chaos: 'chaos' };
const dataFor = ft => ({ name: ft, factionType: ft, barracks: {}, resources: {}, chaosMechanics: { taintLevel: 5500 }, orkMechanics: { waaaghLevel: 1 } });
const REF = [['rogue-trader', 'rt-guard', ['Флак-броня']], ['rogue-trader', 'rt-heavy', ['Флак-броня']], ['rogue-trader', 'rt-chimera', []], ['rogue-trader', 'rt-russ', []],
  ['orks', 'ork-boyz', []], ['orks', 'ork-nobz', []], ['orks', 'ork-battlewagon', []], ['chaos', 'chaos-cultist', []], ['chaos', 'chaos-space-marine', []], ['chaos', 'chaos-helbrute', []]]
  .map(([ft, tpl, gear]) => ({ ft, tpl, gear }));
const kit = d => d.ft === 'orks' ? [...new Set([...(OA.ORK_BASE_GEAR[d.tpl] || []), ...d.gear])] : d.gear;
const des = d => ({ templateId: d.tpl, gear: kit(d), ...(d.secondary ? { secondary: d.secondary } : {}), ...(d.model ? { model: d.model } : {}) });
const priceOf = d => G.designPriceOf(dataFor(d.ft), des(d), []);
const make = (d, n) => Array.from({ length: Math.max(1, Math.min(27, n)) }, (_, i) => ({ ...G.unitFromDesign(dataFor(d.ft), des(d), { rand: () => 0.5 }), id: `${d.tpl}-${i}`, __v: 1 }));
async function scoreN(d, n, B) { let t = 0, k = 0;
  for (const o of REF) for (let r = 0; r < N; r++) { const no = Math.max(1, Math.floor(B / Math.max(1, priceOf(o))));
    const res = await fight([{ faction: BF[d.ft], units: make(d, n) }, { faction: BF[o.ft], units: make(o, no) }], { maxRounds: 12, firstSide: r % 2 ? 'b' : 'a' });
    t += (res.winner === 'a' ? 0.5 : res.winner === 'b' ? -0.5 : 0) + (res.keep.a - res.keep.b) / 2; k++; }
  return t / k; }
const FT = id => id.startsWith('ork-') ? 'orks' : id.startsWith('chaos-') ? 'chaos' : 'rogue-trader';
const out = [];
for (const id of IDS) {
  const L = LAB[id], d = { ft: FT(id), tpl: id, gear: L?.best?.gear || [], secondary: L?.best?.secondary, model: L?.best?.model };
  const tier = TI.tierOf(id), target = TI.TIER_TARGET[tier], price = priceOf(d), gearPrice = price - UV.templatePrice(G.templateById(id));
  const B = price > 120 ? 720 : 240, n0 = Math.max(1, Math.floor(B / price)), s0 = await scoreN(d, n0, B);
  // двоичный поиск числа отрядов: сила растёт с числом
  let lo = 1, hi = 27, best = { n: n0, s: s0 }; const seen = { [n0]: s0 };
  for (let it = 0; it < (process.env.NOW ? 0 : 5) && lo <= hi; it++) { const n = Math.round((lo + hi) / 2), s = seen[n] ?? (seen[n] = await scoreN(d, n, B));
    if (Math.abs(s - target) < Math.abs(best.s - target)) best = { n, s };
    if (s < target) lo = n + 1; else hi = n - 1; }
  const fair = Math.round(B / best.n - gearPrice);
  out.push({ id, name: G.templateById(id)?.name, tier, target, budget: B, price, gearPrice, templatePrice: UV.templatePrice(G.templateById(id)), now: { n: n0, score: +s0.toFixed(3) }, fit: { n: best.n, score: +best.s.toFixed(3) }, suggestedTemplatePrice: Math.max(1, fair), tried: seen });
  process.stderr.write(`${id} т${tier}: сейчас ${s0.toFixed(2)} при ${price}; цель ${target} → шаблон ${UV.templatePrice(G.templateById(id))} → ${fair}\n`);
}
console.log(JSON.stringify(out));
