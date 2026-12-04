// Лаборатория наземного боя: настоящий боевой движок koronus (battle/scripts/main.mjs) в имитации Foundry.
// Две стороны на равный бюджет, простой ИИ: стрелять по ближайшему в досягаемости, иначе сближаться.
// node tools/battle-lab.mjs [боёв на пару] [бюджет] > out.json
import { makeEnv, startBattle } from '../battle/tests/sim-env.mjs';
import { makeUnit } from '../battle/scripts/rules.mjs';

const PER_PAIR = Number(process.argv[2]) || 6, BUDGET = Number(process.argv[3]) || 150, MAX_ROUNDS = 16;
// Анимации и задержки движка не нужны: таймеры срабатывают сразу.
globalThis.setTimeout = (f, ms, ...a) => { setImmediate(f, ...a); return 0; };
const env = makeEnv({ seed: Number(process.env.SEED) || 1 });
console.warn = () => {}; console.error = process.env.DEBUG ? (...a) => process.stderr.write('ERR ' + a.map(String).join(' ').slice(0, 300) + '\n') : () => {}; console.log_ = console.log; console.info = () => {};
await import('../battle/scripts/main.mjs');
const G = await import('../factions/scripts/ground.mjs');

// ---------- проекты ----------
const BATTLE_FACTION = { 'rogue-trader': 'rt1', orks: 'orks', chaos: 'chaos' };
export const DESIGNS = [
  // Вольные торговцы
  { id: 'guard', ft: 'rogue-trader', tpl: 'rt-guard', gear: [], name: 'Гвардия без брони' },
  { id: 'guard-flak', ft: 'rogue-trader', tpl: 'rt-guard', gear: ['Флак-броня'], name: 'Гвардия, флак' },
  { id: 'guard-carapace', ft: 'rogue-trader', tpl: 'rt-guard', gear: ['Панцирная броня'], name: 'Гвардия, панцирь' },
  { id: 'guard-flak-good', ft: 'rogue-trader', tpl: 'rt-guard', gear: ['Флак-броня', 'Хорошее качество оружия'], name: 'Гвардия, флак + хор. оружие' },
  { id: 'guard-grenades', ft: 'rogue-trader', tpl: 'rt-guard', gear: ['Флак-броня', 'Осколочная граната', 'Медицинская сумка'], name: 'Гвардия, флак + гранаты + медик' },
  { id: 'heavy', ft: 'rogue-trader', tpl: 'rt-heavy', gear: ['Флак-броня'], name: 'Тяжёлое оружие, флак' },
  { id: 'rocket', ft: 'rogue-trader', tpl: 'rt-rocket', gear: ['Флак-броня'], name: 'Ракетчики, флак' },
  { id: 'melta', ft: 'rogue-trader', tpl: 'rt-melta', gear: ['Панцирная броня'], name: 'Мельта, панцирь' },
  { id: 'ogryn', ft: 'rogue-trader', tpl: 'rt-ogryn', gear: ['Флак-броня'], name: 'Огрины, флак' },
  { id: 'sentinel', ft: 'rogue-trader', tpl: 'rt-sentinel', gear: [], name: 'Часовой' },
  { id: 'chimera', ft: 'rogue-trader', tpl: 'rt-chimera', gear: [], name: 'Химера' },
  { id: 'russ', ft: 'rogue-trader', tpl: 'rt-russ', gear: [], name: 'Леман Русс' },
  // Именные отряды династий (уникальные особенности 0.112)
  { id: 'bastion', ft: 'rogue-trader', tpl: 'rogal-steel-bastion', gear: ['Флак-броня'], name: 'Стальной Бастион (Рогал)' },
  { id: 'lions', ft: 'rogue-trader', tpl: 'manibeg-golden-lions', gear: [], name: 'Золотые Львы (Манибег)' },
  { id: 'blade', ft: 'rogue-trader', tpl: 'carreon-hematite-blade', gear: ['Прыжковый ранец'], name: 'Гематитовый клинок (Карреон)' },
  // Орки
  { id: 'boyz', ft: 'orks', tpl: 'ork-boyz', gear: [], name: 'Бойз' },
  { id: 'gretchin', ft: 'orks', tpl: 'ork-gretchin', gear: [], name: 'Гретчины' },
  { id: 'nobz', ft: 'orks', tpl: 'ork-nobz', gear: [], name: 'Нобы' },
  { id: 'meganobz', ft: 'orks', tpl: 'ork-meganobz', gear: [], name: 'Меганобы' },
  { id: 'tankbustas', ft: 'orks', tpl: 'ork-tankbustas', gear: [], name: 'Танкбастас' },
  { id: 'buggy', ft: 'orks', tpl: 'ork-buggy', gear: [], name: 'Багги' },
  { id: 'battlewagon', ft: 'orks', tpl: 'ork-battlewagon', gear: [], name: 'Орковоз' },
  { id: 'deffdread', ft: 'orks', tpl: 'ork-deff-dread', gear: [], name: 'Смертодред' },
  // Хаос
  { id: 'cultist', ft: 'chaos', tpl: 'chaos-cultist', gear: [], name: 'Культисты' },
  { id: 'traitor', ft: 'chaos', tpl: 'chaos-traitor-guard', gear: [], name: 'Гвардия-предатели' },
  { id: 'bloodletter', ft: 'chaos', tpl: 'chaos-bloodletter', gear: [], name: 'Кровопускатели' },
  { id: 'csm', ft: 'chaos', tpl: 'chaos-space-marine', gear: [], name: 'Космодесант Хаоса' },
  { id: 'helbrute', ft: 'chaos', tpl: 'chaos-helbrute', gear: [], name: 'Хеллбрут' },
  { id: 'defiler', ft: 'chaos', tpl: 'chaos-defiler', gear: [], name: 'Осквернитель' },
];
const dataFor = ft => ({ name: ft, factionType: ft, barracks: {}, resources: {}, chaosMechanics: { taintLevel: Number(process.env.TAINT || 5500) }, orkMechanics: { waaaghLevel: 1 } });
export function priceOf(d) { const data = dataFor(d.ft); return G.designPriceOf(data, { templateId: d.tpl, gear: d.gear }, []); }
function makeSquad(d) {
  const data = dataFor(d.ft), design = { id: 'x', name: d.name, templateId: d.tpl, gear: [...d.gear], improvements: [], features: [] };
  const u = G.unitFromDesign(data, design);
  return makeUnit({ ...u, faction: BATTLE_FACTION[d.ft], status: 'active' });
}

// ---------- геометрия ----------
const off = t => env.grid.getOffset(t.center);
const cube = o => ({ q: o.j, r: o.i, s: -o.j - o.i });
const dist = (a, b) => { const x = cube(a), y = cube(b); return Math.max(Math.abs(x.q - y.q), Math.abs(x.r - y.r), Math.abs(x.s - y.s)); };
const tokens = () => canvas.tokens.placeables;
const alive = t => { const u = env.unit(t); return u && u.hp > 0 && u.status === 'active'; };
const sideOf = t => (env.scene.getFlag('koronus', 'battleRoster') || { a: [] }).a.includes(t.actor.id) ? 'a' : 'b';
const apOf = t => { const s = env.turn(t), round = env.scene.getFlag('koronus', 'round'); return s?.round === round ? Number(s.ap) : 2; };
const valueOf = (t, price) => { const u = env.unit(t); return alive(t) ? price * Math.max(0, u.hp) / Math.max(1, u.maxHp) : 0; };

const occupied = () => new Set(tokens().filter(x => alive(x)).map(x => { const o = off(x); return `${o.i},${o.j}`; }));
function hexesAround(o, R) { const out = []; for (let dq = -R; dq <= R; dq++) for (let dr = Math.max(-R, -dq - R); dr <= Math.min(R, -dq + R); dr++) out.push({ i: o.i + dr, j: o.j + dq }); return out; }
const isMelee = t => (Number(env.unit(t)?.weapon?.range) || 1) <= 1;
async function moveTo(t, goals) { const before = JSON.stringify(env.turn(t));
  for (const c of goals.slice(0, 4)) { const p = env.grid.getTopLeftPoint(c); env.notes.length = 0; await t.document.update({ x: p.x, y: p.y }); await env.settle(); if (JSON.stringify(env.turn(t)) !== before) return true; }
  return false; }
async function tryAttack(t, foes) { for (const f of foes.slice(0, 4)) { const before = JSON.stringify(env.turn(t)); env.notes.length = 0;
    await env.order('attack', { tokenIds: [t.id], targetId: f.id }, sideOf(t)); if (JSON.stringify(env.turn(t)) !== before) return true; } return false; }
// ИИ отряда: ближний бой — сблизиться и бить; стрелок — держать дистанцию оружия, из ближнего боя отходить.
async function act(t) {
  for (let step = 0; step < 4 && alive(t) && apOf(t) >= 1; step++) {
    const me = off(t), u = env.unit(t), foes = tokens().filter(x => alive(x) && sideOf(x) !== sideOf(t)).sort((x, y) => dist(me, off(x)) - dist(me, off(y)));
    if (!foes.length) return;
    const near = dist(me, off(foes[0])), range = Math.max(1, Number(u.weapon?.range) || 1), mv = Math.max(1, Number(u.movement) || 3), occ = occupied();
    const engaged = near <= 1;
    const foeMv = Math.max(...foes.filter(f => dist(me, off(f)) <= 1).map(f => Number(env.unit(f)?.movement) || 3), 0);
    if (!isMelee(t) && engaged && mv > foeMv) { // отойти от ближнего боя, только если враг медленнее
      const goals = hexesAround(me, mv).filter(h => !occ.has(`${h.i},${h.j}`)).map(h => ({ h, d: Math.min(...foes.map(f => dist(h, off(f)))) })).filter(x => x.d >= 2)
        .sort((a, b) => Math.abs(Math.min(range, 4) - a.d) - Math.abs(Math.min(range, 4) - b.d) || dist(me, a.h) - dist(me, b.h)).map(x => x.h);
      if (await moveTo(t, goals)) continue;
    }
    // снаряжение: граната по ближайшему врагу в 3 гексах, аптечка себе при < 60% хитов
    if ((u.gear || []).includes('Осколочная граната') && !t.document.getFlag('koronus', 'usedGrenFrag') && near <= 3 && near >= 1) {
      if (process.env.DEBUG) process.stderr.write('gren try ' + JSON.stringify(u.gear) + '\n');
      const before = JSON.stringify(env.turn(t)); await env.order('gearAction', { kind: 'grenade', tokenId: t.id, point: foes[0].center, item: 'grenFrag' }, sideOf(t));
      if (process.env.DEBUG) process.stderr.write('notes ' + JSON.stringify(env.notes.slice(-3)) + ' near=' + near + ' side=' + sideOf(t) + ' active=' + env.scene.getFlag('koronus','battleSetup').activeSide + ' ' + env.log().slice(-1) + '\n');
      if (JSON.stringify(env.turn(t)) !== before) { await t.document.setFlag('koronus', 'usedGrenFrag', true); continue; } await t.document.setFlag('koronus', 'usedGrenFrag', true); }
    if ((u.gear || []).includes('Медицинская сумка') && u.hp < u.maxHp * 0.6 && !t.document.getFlag('koronus', 'usedHeal')) {
      const before = JSON.stringify(env.turn(t)); await env.order('gearAction', { kind: 'heal', tokenId: t.id, targetId: t.id }, sideOf(t)); await t.document.setFlag('koronus', 'usedHeal', true);
      if (JSON.stringify(env.turn(t)) !== before) continue; }
    if (await tryAttack(t, foes)) continue;
    // сближение до своей дистанции
    const want = isMelee(t) ? 1 : Math.max(2, range - 1), f = off(foes[0]);
    const goals = hexesAround(me, mv).filter(h => !occ.has(`${h.i},${h.j}`)).sort((a, b) => Math.abs(dist(a, f) - want) - Math.abs(dist(b, f) - want) || dist(me, a) - dist(me, b));
    if (!(await moveTo(t, goals))) return;
  }
}

async function battle(A, B, nA, nB, seedShift) {
  env.scene.tokens.clear(); env.actors.clear(); env.notes.length = 0; env.queue.length = 0; env.scene.flags.koronus = {};
  const sfA = BATTLE_FACTION[A.ft], sfB0 = BATTLE_FACTION[B.ft], sfB = sfB0 === sfA && sfA === 'rt1' ? 'rt2' : sfB0; B.__f = sfB; A.__f = sfA;
  await startBattle(env, { a: sfA, b: sfB });
  const place = (d, n, side) => { for (let i = 0; i < n; i++) { const sq = makeSquad(d); sq.faction = d.__f; const r = i - Math.floor(n / 2), q = side === 'a' ? 0 - Math.floor(i / 9) : 9 + Math.floor(i / 9); env.addUnit(sq, { side, q: q - Math.round(r / 2), r: (r % 9), name: `${d.name} ${i + 1}` }); } };
  place(A, nA, 'a'); place(B, nB, 'b');
  // инициатива — по очереди: чётные бои ходит первой сторона a
  if (seedShift % 2) { const s = env.scene.getFlag('koronus', 'battleSetup'); await env.scene.setFlag('koronus', 'battleSetup', { ...s, activeSide: 'b', initiative: { winner: 'b' }, sideActivations: { a: 0, b: 1 } }); }
  const pA = priceOf(A), pB = priceOf(B), start = { a: pA * nA, b: pB * nB };
  for (let half = 0; half < MAX_ROUNDS * 2; half++) {
    const side = env.scene.getFlag('koronus', 'battleSetup').activeSide;
    for (const t of tokens().filter(x => sideOf(x) === side && alive(x))) await act(t);
    const left = s => tokens().filter(x => sideOf(x) === s && alive(x)).length;
    if (!left('a') || !left('b')) break;
    await env.order('pass', {}, side);
  }
  const val = s => tokens().filter(x => sideOf(x) === s).reduce((v, t) => v + valueOf(t, sideOf(t) === 'a' ? pA : pB), 0);
  const va = val('a'), vb = val('b'), fa = va / start.a, fb = vb / start.b;
  if (Number(process.env.DEBUG) > 1) process.stderr.write(env.log().join('\n') + '\n' + [...new Set(env.notes.map(n => n[1]))].slice(0, 10).join('\n') + '\n');
  return { win: fa > fb + 0.05 ? 'a' : fb > fa + 0.05 ? 'b' : 'draw', fa, fb, rounds: env.scene.getFlag('koronus', 'round') };
}

// ---------- турнир ----------
// Число отрядов: бюджеты сторон как можно ближе (не меньше MIN_BUDGET), до 16 отрядов на сторону.
function counts(pA, pB) { let best = null;
  for (let a = 1; a <= 16; a++) for (let b = 1; b <= 16; b++) { const A = a * pA, B = b * pB; if (Math.max(A, B) < BUDGET) continue;
    const gap = Math.abs(A - B) / Math.max(A, B) + (a + b) * 0.002; if (!best || gap < best.gap) best = { a, b, gap }; }
  return best; }
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const list = DESIGNS.filter(d => !only || only.includes(d.id));
const [shard, shards] = (process.env.SHARD || '0/1').split('/').map(Number);
const results = [];
const t0 = Date.now();
let pairNo = 0;
for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
  if ((pairNo++) % shards !== shard) continue;
  const A = list[i], B = list[j], pA = priceOf(A), pB = priceOf(B), c = process.env.FIXED ? (([a, b]) => ({ a, b }))(process.env.FIXED.split(',').map(Number)) : counts(pA, pB);
  if (!c) continue;
  for (let k = 0; k < PER_PAIR; k++) {
    const r = await battle(A, B, c.a, c.b, k);
    results.push({ a: A.id, b: B.id, nA: c.a, nB: c.b, pA, pB, ...r });
  }
  process.stderr.write(`${A.id} vs ${B.id}: ${c.a}×${pA} / ${c.b}×${pB} — ${results.slice(-PER_PAIR).map(r => r.win).join('')}\n`);
}
console.log_(JSON.stringify({ budget: BUDGET, perPair: PER_PAIR, ms: Date.now() - t0, designs: list.map(d => ({ id: d.id, name: d.name, ft: d.ft, price: priceOf(d) })), results }));
process.exit(0);
