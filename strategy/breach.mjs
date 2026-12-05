// Финал кампании: взлом склепа (правило пользователя и ГМ, 0.113.0). Заменяет раскопки.
// 1) Фракция с пройденным 3-м этапом пеленга знает гекс склепа. Её армия, оставшись одна в гексе, начинает скрытый взлом.
// 2) Взлом BREACH_TURNS ходов. Каждый ход, когда точку держит одна фракция (армия или гарнизон склепа), — +1. Спорно/пусто — пауза.
//    Раз в 3 хода всем: «в регионе N что-то происходит». Пока идёт взлом — бесплатный гарнизон у склепа (1 ур., 2 ур. если регион свой).
// 3) Взлом удался → герои в склепе, склеп виден всем. Держатель точки 2 хода (счётчик не сбрасывается) → герои выходят с артефактом.
//    Точку отбили → герои заперты; свои вернули точку → выходят сразу. Враг, убивший героев в склепе (решает ведущий), выходит сам по тем же правилам.
import {garrisonAlive,addToGarrison,healGarrison,FORT_SLOTS,slotFits} from './garrison.mjs';
import {regionOfHex} from './map.mjs';
import {secretOf} from './signal.mjs';
import {finaleOf} from './orbit.mjs';

export const BREACH_TURNS = 8, BREACH_HINT_EVERY = 3, INSIDE_TURNS = 2;
const alive = u => u && u.status !== 'destroyed' && (Number(u.hp) || 0) > 0;
const size = a => (a?.units || []).filter(alive).length;

/** Ходов взлома (ведущий может поменять: map.breachTurns). */
export const breachTurns = map => Math.max(1, Math.trunc(Number(map?.breachTurns) || BREACH_TURNS));
/** Гарнизон у склепа как «регион» для боёв гарнизона: {id:'crypt', capital, owner, fortLevel, garrison}. */
export const cryptPost = map => {const p = map?.finale?.breach?.post; return p && p.owner ? p : null;};
/** Все места с гарнизоном (регионы + пост у склепа). */
export const garrisonSites = map => [...(map?.regions || []), ...(cryptPost(map) ? [cryptPost(map)] : [])];
export const siteById = (map, id) => garrisonSites(map).find(r => r.id === id) || null;

/** Кто удерживает гекс склепа: единственная фракция с армией (или живым гарнизоном поста) там. null — пусто или спорно. */
export function holderOf(map, forces) {
  const hex = secretOf(map).tomb; if (hex < 0) return null;
  const jids = new Set(forces.filter(f => (f.armies || []).some(a => a.hex === hex && size(a))).map(f => f.jid));
  const post = cryptPost(map); if (post && garrisonAlive(post).length) jids.add(post.owner);
  return jids.size === 1 ? [...jids][0] : null;
}

/** Новый пост у склепа для держателя: уровень 1, или 2, если регион склепа его. makeKit(jid) → {templates, priceOf, makeUnit, prefer, pct}. */
export function makePost(map, jid, makeKit) {
  const hex = secretOf(map).tomb, region = regionOfHex(map, hex);
  const level = region?.owner === jid ? 2 : 1, post = {id: 'crypt', name: 'Склеп', capital: hex, owner: jid, fortLevel: level, garrison: {jid, units: []}};
  const kit = makeKit?.(jid);
  if (kit?.makeUnit) for (const slot of Object.keys(FORT_SLOTS[level] || {})) {
    const fit = (kit.templates || []).filter(t => !t.air).sort((a, b) => kit.priceOf(a) - kit.priceOf(b));
    const pick = fit.find(t => t.id === kit.prefer?.[slot] && slotFits(slot, t.kind)) || fit.find(t => slotFits(slot, t.kind));
    if (!pick) continue;
    for (;;) {try {addToGarrison(post, slot, {...kit.makeUnit(pick), id: `crypt-${slot}-${post.garrison.units.length}`}, kit.pct || 0);} catch {break;}}
  }
  return post;
}

/**
 * Шаг финала в конце хода. forces: [{jid, armies, ops}]; located(jid) — знает ли фракция гекс; regionName — имя региона склепа.
 * say(jid, text), sayAll(text), gm(text). Возвращает true, если карта менялась.
 */
export function breachStep(map, forces, {located = () => false, makeKit, say = () => {}, sayAll = () => {}, gm = () => {}, regionName = 'регион склепа', names = {}} = {}) {
  const sec = secretOf(map), hex = sec.tomb, fin = finaleOf(map), turn = Number(map.turn) || 0;
  if (hex < 0 || fin.evacuated || fin.done) return false;
  const holder = holderOf(map, forces), name = j => names[j] || 'фракция';
  const post = cryptPost(map); if (post) healGarrison(post, 0.05);
  let B = fin.breach;
  if (!B) {
    if (!holder || !located(holder)) return false;
    B = fin.breach = {start: turn, progress: 0, holder, post: makePost(map, holder, makeKit)};
    say(holder, `Взлом склепа начат (гекс ${hex}): ${breachTurns(map)} ход(ов). Держите точку — у склепа ваш бесплатный гарнизон ${B.post.fortLevel} ур.`);
    gm(`${name(holder)} начали взлом склепа (гекс ${hex}).`);
    return true;
  }
  if (!fin.inside) {
    if (!holder) {if (forces.some(f => (f.armies || []).some(a => a.hex === hex && size(a)))) gm(`Склеп: бой за точку, взлом стоит (${B.progress}/${breachTurns(map)}).`); return false;}
    if (holder !== B.holder) {B.holder = holder; B.post = makePost(map, holder, makeKit); say(holder, `Вы перехватили взлом склепа (${B.progress}/${breachTurns(map)}). У склепа ваш гарнизон ${B.post.fortLevel} ур.`); gm(`${name(holder)} перехватили взлом склепа.`);}
    B.progress += 1;
    if (B.progress < breachTurns(map) && B.progress % BREACH_HINT_EVERY === 0) sayAll(`В регионе «${regionName}» что-то происходит…`);
    if (B.progress >= breachTurns(map)) {
      fin.inside = {jid: holder, since: turn, held: 0, trapped: false}; fin.opened = true;
      map.secret = {...sec, revealed: true};
      sayAll(`Склеп взломан! Гекс ${hex} («${regionName}»). Внутри — герои фракции «${name(holder)}».`);
      say(holder, `Герои в склепе. Держите точку ${INSIDE_TURNS} хода — и они выйдут с артефактом.`);
    } else say(holder, `Взлом склепа: ${B.progress}/${breachTurns(map)}.`);
    return true;
  }
  const I = fin.inside;
  if (holder && holder === I.jid) {
    I.held += 1;
    if (I.trapped || I.held >= INSIDE_TURNS) return exitWithArtifact(map, forces, I.jid, {say, sayAll, name, hex});
    say(I.jid, `Герои в склепе: ${I.held}/${INSIDE_TURNS}.`); return true;
  }
  if (holder && holder !== I.jid && !I.trapped) {I.trapped = true; say(I.jid, 'Точку у склепа отбили: ваши герои заперты внутри. Верните точку — они выйдут сразу.'); sayAll(`У склепа (гекс ${hex}) точку взяли «${name(holder)}».`); return true;}
  return false;
}
function exitWithArtifact(map, forces, jid, {say, sayAll, name, hex}) {
  const fin = finaleOf(map), army = forces.find(f => f.jid === jid)?.armies?.find(a => a.hex === hex && size(a));
  fin.artifact = army ? {hex, carrier: {jid, kind: 'army', id: army.id}} : {hex, carrier: null};
  fin.inside = null; fin.done = true; if (fin.breach) fin.breach.post = null;
  sayAll(`Герои «${name(jid)}» вышли из склепа с артефактом${army ? ` (армия «${army.name}»)` : ''}. Теперь — на орбиту!`);
  say(jid, 'Артефакт у вас. Везите его к главной базе или посадочной площадке и эвакуируйте.');
  return true;
}
/** Ведущий: героев в склепе убили — артефакт у победителя, выходит по тем же правилам. */
export function heroesKilled(map, byJid) {
  const fin = finaleOf(map); if (!fin.inside) throw new Error('Сейчас в склепе никого нет.');
  fin.inside = {jid: byJid, since: Number(map.turn) || 0, held: 0, trapped: false};
}
