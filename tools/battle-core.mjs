// Ядро наземного боя для симуляций: настоящий движок koronus в имитации Foundry + простой ИИ отрядов.
// Используется лабораторией боя и кампанией (через battle-worker.mjs, в отдельном потоке: у движка свои глобальные объекты).
import { makeEnv, startBattle } from '../battle/tests/sim-env.mjs';
import { makeUnit } from '../battle/scripts/rules.mjs';
import { gearProfile, isInfantryKind } from '../battle/scripts/army-gear.mjs';

globalThis.setTimeout = (f, ms, ...a) => { setImmediate(f, ...a); return 0; };
export const env = makeEnv({ seed: Number(process.env.SEED) || 1 });
console.warn = () => {}; console.error = () => {}; console.info = () => {};
await import('../battle/scripts/main.mjs');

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
// ---------- умный ИИ (SMART, по умолчанию включён) ----------
// Пробует действие и смотрит, изменилось ли состояние хода (движок молча отказывает, если нельзя).
async function tryOrder(t, kind, payload) { const before = JSON.stringify(env.turn(t)) + JSON.stringify(env.unit(t)?.used || {}); env.notes.length = 0;
  await env.order('gearAction', { kind, tokenId: t.id, ...payload }, sideOf(t)); return JSON.stringify(env.turn(t)) + JSON.stringify(env.unit(t)?.used || {}) !== before; }
const isVeh = x => !isInfantryKind(env.unit(x)?.kind);
const hpFrac = x => { const u = env.unit(x); return (Number(u?.hp) || 0) / Math.max(1, Number(u?.maxHp) || 1); };
/** Порядок целей: добить подранка в досягаемости, технику — только если оружие её берёт, иначе ближайший. */
function targetOrder(t, foes) { const me = off(t), u = env.unit(t), range = Math.max(1, Number(u.weapon?.range) || 1), anti = Boolean(u.weapon?.antiVehicle || u.weapon?.features?.antiVehicle || !isInfantryKind(u.kind));
  return [...foes].sort((a, b) => { const sa = (dist(me, off(a)) <= range ? 0 : 10) + (isVeh(a) && !anti ? 5 : 0) + hpFrac(a) * 2 + dist(me, off(a)) * 0.05,
    sb = (dist(me, off(b)) <= range ? 0 : 10) + (isVeh(b) && !anti ? 5 : 0) + hpFrac(b) * 2 + dist(me, off(b)) * 0.05; return sa - sb; }); }
/** Активное снаряжение: невидимость, препараты, литании, гранаты, лечение/ремонт, знамя, метка. true — ход потрачен. */
async function smartGear(t, u, foes, near) {
  const p = gearProfile(u), used = u.used || {}, me = off(t), friends = tokens().filter(x => alive(x) && sideOf(x) === sideOf(t));
  const api = game.koronus?.battle?.api, R = api?.rules;
  // невидимость: пока враг далеко и есть 2 ОД (подкрасться)
  if (p.stealthLevel && api?.sim && !api.sim.isStealthed(t) && near >= 3 && apOf(t) >= 2) { const b = JSON.stringify(env.turn(t)); await api.sim.stealth(t); if (JSON.stringify(env.turn(t)) !== b) return true; }
  // препарат перед сближением
  const drug = (p.drugs || []).find(d => !used.drugs?.[d]); if (drug && near <= 4 && await tryOrder(t, 'drug', { item: drug })) return true;
  // литании: потеряно 15+ морали
  if (p.litany && !used.litany && R && R.maxMorale(u) - R.currentMorale(u) >= 15 && await tryOrder(t, 'litany', {})) return true;
  // граната: в кучу врагов в досягаемости
  const gr = (p.grenades || []).filter(g => !used.grenades?.[g.id]);
  if (gr.length) { const inR = foes.filter(f => { const d = dist(me, off(f)); return d >= 1 && d <= (p.grenadeRange || 3); });
    const best = inR.map(f => ({ f, n: foes.filter(x => dist(off(x), off(f)) <= 1).length })).sort((a, b) => b.n - a.n)[0];
    if (best) for (const g of gr) if (await tryOrder(t, 'grenade', { point: best.f.center, item: g.id })) return true; }
  // лечение/ремонт: себе или соседу при < 60%
  // 0.114.0: док лечит только пехоту, механик чинит только технику; к раненому подходит сам (до хода + 1 клетки)
  if ((p.heal || p.repair) && !used.medUsed && !u.medUsed) { const INF = new Set(['infantry', 'lightInfantry', 'heavyInfantry']);
    const fits = x => p.repair ? !INF.has(env.unit(x)?.kind) : INF.has(env.unit(x)?.kind);
    const reach = Math.max(1, Number(u.movement) || 3) + 1;
    const cand = [t, ...friends.filter(x => x !== t && dist(me, off(x)) <= reach)].filter(x => fits(x) && hpFrac(x) < 0.6 && (x !== t || !p.repair || (hpFrac(x) < 0.4 && apOf(t) >= 3)))
      .sort((a, b) => hpFrac(a) - hpFrac(b))[0];
    if (cand && (cand === t || dist(me, off(cand)) <= 1)) { if (await tryOrder(t, 'heal', { targetId: cand.id })) return true; }
    else if (cand && apOf(t) >= 2) { const c = off(cand), occ = occupied();
      const goals = hexesAround(c, 1).filter(h => !occ.has(`${h.i},${h.j}`) && dist(h, c) === 1).sort((a, b) => dist(me, a) - dist(me, b));
      if (await moveTo(t, goals) && dist(off(t), off(cand)) <= 1 && await tryOrder(t, 'heal', { targetId: cand.id })) return true; } }
  // знамя: союзник в 2 клетках с просевшей моралью
  if (p.banner && R) { const low = friends.filter(x => x !== t && dist(me, off(x)) <= 2).map(x => ({ x, m: R.currentMorale(env.unit(x)) / Math.max(1, R.maxMorale(env.unit(x))) })).filter(o => o.m < 0.7).sort((a, b) => a.m - b.m)[0];
    if (low && await tryOrder(t, 'banner', { targetId: low.x.id })) return true; }
  // метка: если хватает ОД ещё и на выстрел, а рядом есть свои дальнобойные
  if (p.mark && apOf(t) >= 2 && friends.some(x => (Number(env.unit(x)?.weapon?.range) || 1) >= 4)) { const tgt = foes.find(f => !env.unit(f)?.mark && dist(me, off(f)) <= 8);
    if (tgt && await tryOrder(t, 'mark', { targetId: tgt.id })) return true; }
  return false;
}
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
    if (process.env.SMART !== '0' && await smartGear(t, u, foes, near)) continue;
    else if (process.env.SMART === '0') {
    // снаряжение (старый ИИ): граната по ближайшему врагу в 3 гексах, аптечка себе при < 60% хитов
    if ((u.gear || []).includes('Осколочная граната') && !t.document.getFlag('koronus', 'usedGrenFrag') && near <= 3 && near >= 1) {
      const before = JSON.stringify(env.turn(t)); await env.order('gearAction', { kind: 'grenade', tokenId: t.id, point: foes[0].center, item: 'grenFrag' }, sideOf(t));
      if (JSON.stringify(env.turn(t)) !== before) { await t.document.setFlag('koronus', 'usedGrenFrag', true); continue; } await t.document.setFlag('koronus', 'usedGrenFrag', true); }
    if ((u.gear || []).includes('Медицинская сумка') && u.hp < u.maxHp * 0.6 && !t.document.getFlag('koronus', 'usedHeal')) {
      const before = JSON.stringify(env.turn(t)); await env.order('gearAction', { kind: 'heal', tokenId: t.id, targetId: t.id }, sideOf(t)); await t.document.setFlag('koronus', 'usedHeal', true);
      if (JSON.stringify(env.turn(t)) !== before) continue; } }
    if (await tryAttack(t, process.env.SMART === '0' ? foes : targetOrder(t, foes))) continue;
    // сближение до своей дистанции
    const want = isMelee(t) ? 1 : Math.max(2, range - 1), f = off(foes[0]);
    const goals = hexesAround(me, mv).filter(h => !occ.has(`${h.i},${h.j}`)).sort((a, b) => Math.abs(dist(a, f) - want) - Math.abs(dist(b, f) - want) || dist(me, a) - dist(me, b));
    if (!(await moveTo(t, goals))) return;
  }
}


/**
 * Бой двух сторон. sides: [{faction, units:[отряд стратегии]}, …] — ровно две.
 * Возвращает {winner:'a'|'b'|'', rounds, units:{a:[{id,hp,status}], b:[…]}, keep:{a,b}}.
 * На поле — до 27 отрядов стороны (3 колонны по 9); остальные в бою не участвуют и не страдают.
 */
export async function fight(sides, { maxRounds = 12, firstSide = 'a', value = u => Number(u.__v) || 1, ambusher = null } = {}) {
  env.scene.tokens.clear(); env.actors.clear(); env.notes.length = 0; env.queue.length = 0; env.scene.flags.koronus = {};
  await startBattle(env, { a: sides[0].faction, b: sides[1].faction });
  if (firstSide === 'b') { const s = env.scene.getFlag('koronus', 'battleSetup'); await env.scene.setFlag('koronus', 'battleSetup', { ...s, activeSide: 'b', initiative: { winner: 'b' }, sideActivations: { a: 0, b: 1 } }); }
  const map = {}, start = { a: 0, b: 0 };
  // Расстановка (0.108.0): в поле — 27 самых ценных; ближний бой — в первой колонне, дальше по дальности оружия (дальнобойные сзади).
  // Засада (как в игре): жертва — колонной (2 ряда) посередине; засада — вне колонны: стрелки на дистанции своего оружия, рукопашные вплотную, сверху и снизу поочерёдно.
  const rangeOf = u => Math.max(1, Number(u.weapon?.range) || 1), taken = new Set();
  const place = (side, k, u, j, r) => { while (taken.has(`${r},${j}`)) j += 1; taken.add(`${r},${j}`);
    const tu = makeUnit({ ...u, faction: sides[k].faction, status: 'active' }), t = env.addUnit(tu, { side, q: j - Math.round(r / 2), r, name: u.name || u.id });
    map[t.actor.id] = { side, id: u.id, max: tu.maxHp }; start[side] += value(u); };
  ['a', 'b'].forEach((side, k) => {
    const list = sides[k].units.filter(u => (Number(u.hp) || 0) > 0).sort((x, y) => value(y) - value(x)).slice(0, 27).sort((x, y) => rangeOf(x) - rangeOf(y) || value(y) - value(x));
    if (ambusher && ambusher !== side) { list.forEach((u, i) => place(side, k, u, i % 14, Math.floor(i / 14))); return; }
    if (ambusher === side) { list.forEach((u, i) => { const d = rangeOf(u) <= 1 ? 1 : Math.max(2, Math.min(rangeOf(u) - 1, 6)), top = i % 2 === 0;
      place(side, k, u, Math.floor(i / 2) * 2 % 14, top ? -d : 1 + d); }); return; }
    list.forEach((u, i) => { const r = (i % 9) - 4, col = Math.floor(i / 9); place(side, k, u, side === 'a' ? -col : 9 + col, r); });
  });
  for (let half = 0; half < maxRounds * 2; half++) {
    const side = env.scene.getFlag('koronus', 'battleSetup').activeSide;
    for (const t of tokens().filter(x => sideOf(x) === side && alive(x))) await act(t);
    const left = s => tokens().filter(x => sideOf(x) === s && alive(x)).length;
    if (!left('a') || !left('b')) break;
    await env.order('pass', {}, side);
  }
  const units = { a: [], b: [] }, keep = { a: 0, b: 0 };
  for (const t of tokens()) { const m = map[t.actor.id]; if (!m) continue; const u = env.unit(t), dead = !(u.hp > 0) || ['destroyed', 'dead'].includes(u.status);
    units[m.side].push({ id: m.id, hp: dead ? 0 : u.hp, status: dead ? 'destroyed' : 'active', routed: u.status === 'routed' });
    if (!dead) keep[m.side] += u.hp / Math.max(1, u.maxHp); }
  const fa = keep.a / Math.max(1, units.a.length), fb = keep.b / Math.max(1, units.b.length);
  const aliveA = units.a.some(x => x.status !== 'destroyed'), aliveB = units.b.some(x => x.status !== 'destroyed');
  const winner = !aliveB && aliveA ? 'a' : !aliveA && aliveB ? 'b' : fa > fb + 0.05 ? 'a' : fb > fa + 0.05 ? 'b' : '';
  return { winner, rounds: env.scene.getFlag('koronus', 'round'), units, keep: { a: fa, b: fb } };
}
