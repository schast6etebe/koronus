// Трофеи боя (своё правило 0.100.0): орки получают зубы, Хаос — жертвы, оба — металл за уничтоженную технику.
// Считаются только уничтоженные вражеские отряды; победа и ничья — полностью, поражение — половина. Чистые функции.
import { spoilsOf } from '../battle/scripts/unit-value.mjs';

const alive = u => u && u.status !== 'destroyed' && (Number(u.hp) || 0) > 0;
/** Кто из отрядов стоял в бою до записи итога: Map unitId → {jid, templateId}. */
export function battleSnapshot(map, battle, forces) {
  const out = new Map();
  for (const s of battle.sides) {
    const f = forces.find(x => x.jid === s.jid);
    for (const a of f?.armies || []) if (s.armies.includes(a.id)) for (const u of a.units || []) if (alive(u)) out.set(u.id, { jid: s.jid, templateId: u.templateId, gear: u.gear || [], improvements: u.improvements || [] });
  }
  if (battle.garrison) {
    const r = map.regions.find(x => x.id === battle.garrison);
    for (const u of r?.garrison?.units || []) if (alive(u)) out.set(u.id, { jid: r.owner, templateId: u.templateId });
  }
  return out;
}
/** Уничтоженные в бою отряды по фракциям: {jid: [снимок отряда]}. */
export function lostUnits(map, battle, forces, before) {
  const now = battleSnapshot(map, battle, forces), lost = {};
  for (const [id, x] of before) if (!now.has(id)) (lost[x.jid] ??= []).push({ id, ...x });
  return lost;
}
/**
 * Хаос (своё правило 0.105.0): трофеи жертвами и металлом ×1,5 (Хаосу труднее восполнять потери);
 * при победе возвращает 40% стоимости своих погибших. Числа в одном месте — для подстройки.
 */
export const CHAOS_TUNE = { spoils: 1.5, refund: 0.4 };
export const CHAOS_REFUND = 0.4; // устаревшее имя; используйте CHAOS_TUNE.refund
/**
 * Трофеи по фракциям: {jid: {blood, metal, count}} — только для получающих (who(jid) === true).
 * before — снимок до боя, после — живые отряды в forces и гарнизоне. tpl(id) — шаблон по id.
 */
export function battleSpoils(map, battle, forces, before, { winner = '', who = () => true, tpl, mult = () => 1 } = {}) {
  const lost = Object.fromEntries(Object.entries(lostUnits(map, battle, forces, before)).map(([j, l]) => [j, l.map(x => tpl(x.templateId))]));
  const out = {};
  for (const jid of new Set(battle.sides.map(s => s.jid))) {
    if (!who(jid)) continue;
    const killed = Object.entries(lost).filter(([j]) => j !== jid).flatMap(([, list]) => list).filter(Boolean);
    if (!killed.length) continue;
    out[jid] = spoilsOf(killed, (!winner || winner === jid ? 1 : 0.5) * mult(jid));
  }
  return out;
}

/**
 * Металлолом штурмбоев (своё правило): живые отряды линии штурмбоев в армиях победителя-орков
 * приносят металл за победу: штурмбои +5, тровещики +10, меки +15; не больше +40 за бой.
 */
export const ORK_SCRAP = Object.freeze({ 'ork-stormboyz': 5, 'ork-troveschik': 10, 'ork-mek': 15 });
export const ORK_SCRAP_CAP = 40;
export function orkScrap(units) {
  const sum = (units || []).filter(u => (Number(u?.hp) || 0) > 0).reduce((s, u) => s + (ORK_SCRAP[u.templateId] || 0), 0);
  return Math.min(ORK_SCRAP_CAP, sum);
}
