// Конвой жертв Хаоса (своё правило 0.102.0).
// После победы Хаоса пленные из уничтоженной вражеской пехоты сами идут колонной (без армии) к ближайшей базе или храму Хаоса,
// по 3 гекса за ход. В ход поставки (кратный циклу) все дошедшие колонны приносятся в жертву одним ритуалом.
// Колонну освобождает любая армия не-Хаоса, вставшая в её гекс (если там нет армии Хаоса), или герой «Освободить пленных».
// Если у Хаоса не осталось базы и храмов — пленные сразу становятся жертвой. Чистые функции.
import { distance } from './hexgrid.mjs';
import { planRoute } from './map.mjs';

export const CONVOY_SPEED = 3, CAPTIVE_SHARE = 0.2;
const WALKER = { units: [{ kind: 'infantry', hp: 1, maxHp: 1, status: 'active' }] };
const newId = () => 'cv' + Math.random().toString(36).slice(2, 10);
export const convoysOf = map => (map.convoys ||= []);
const isShrine = (r, jid) => r?.owner === jid && r.capital >= 0 && ['base', 'temple'].includes(r.building);
/** Ближайшая база или храм Хаоса (регион) от гекса, или null. */
export function convoyTarget(map, jid, hex) {
  return map.regions.filter(r => isShrine(r, jid)).sort((a, b) => distance(map.grid, hex, a.capital) - distance(map.grid, hex, b.capital))[0] || null;
}
/** Стоимость колонны: 20% цены уничтоженной вражеской пехоты. prices — цены этих отрядов у их владельцев. */
export const captiveValue = prices => Math.floor(prices.reduce((s, p) => s + (Number(p) || 0), 0) * CAPTIVE_SHARE);
/**
 * Новая колонна. Возвращает {convoy} — идёт к храму, {instant: value} — храмов нет, жертва сразу, или {} — нечего вести.
 */
export function startConvoy(map, { jid, hex, value, from = '' }) {
  if (!(value > 0)) return {};
  const t = convoyTarget(map, jid, hex); if (!t) return { instant: value };
  const path = hex === t.capital ? [] : (planRoute(map, WALKER, hex, t.capital) || []).map(s => s.hex);
  const convoy = { id: newId(), jid, hex, value, regionId: t.id, path, from, arrived: !path.length };
  convoysOf(map).push(convoy); return { convoy };
}
/**
 * Ход колонн: движение, освобождение армиями, прибытие. forces — [{jid, armies}].
 * Возвращает {freed:[{convoy, by}], arrived:[convoy], instant:[convoy]} — instant: храмов не осталось, жертва сразу.
 */
export function moveConvoys(map, forces) {
  const out = { freed: [], arrived: [], instant: [] };
  const armyAt = (hex, pred) => forces.find(f => pred(f.jid) && f.armies.some(a => a.hex === hex && (a.units || []).some(u => u.status !== 'destroyed' && u.hp > 0)));
  for (const c of [...convoysOf(map)]) {
    let t = map.regions.find(r => r.id === c.regionId);
    if (!isShrine(t, c.jid)) { t = convoyTarget(map, c.jid, c.hex);
      if (!t) { out.instant.push(c); map.convoys = convoysOf(map).filter(x => x !== c); continue; }
      c.regionId = t.id; c.path = (planRoute(map, WALKER, c.hex, t.capital) || []).map(s => s.hex); c.arrived = !c.path.length; }
    if (!c.arrived) { const step = c.path.splice(0, CONVOY_SPEED); if (step.length) c.hex = step.at(-1); if (!c.path.length) { c.arrived = true; out.arrived.push(c); } }
    const rescuer = !armyAt(c.hex, j => j === c.jid) && armyAt(c.hex, j => j !== c.jid);
    if (rescuer) { out.freed.push({ convoy: c, by: rescuer.jid }); map.convoys = convoysOf(map).filter(x => x !== c); }
  }
  return out;
}
/** Ритуал: все дошедшие колонны фракции — в жертву. Возвращает сумму и убирает их с карты. */
export function ritual(map, jid) {
  const done = convoysOf(map).filter(c => c.jid === jid && c.arrived);
  map.convoys = convoysOf(map).filter(c => !done.includes(c));
  return { value: done.reduce((s, c) => s + c.value, 0), count: done.length };
}
/** Освобождение героем: колонна в гексе героя или соседнем, чужая. */
export const convoyNear = (map, jid, hex) => convoysOf(map).find(c => c.jid !== jid && distance(map.grid, c.hex, hex) <= 1) || null;
export function freeConvoy(map, id) { const c = convoysOf(map).find(x => x.id === id); map.convoys = convoysOf(map).filter(x => x.id !== id); return c || null; }
