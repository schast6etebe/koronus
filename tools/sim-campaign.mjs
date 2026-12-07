// Безголовый прогон кампании: 5 фракций, N ходов, на коде koronus из SRC. node sim-campaign.mjs [turns] [seed]
const SRC = process.env.SRC || new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const TURNS = Number(process.argv[2]) || 100; let seed = Number(process.argv[3]) || 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); Math.random = rnd;
// --- имитация Foundry ---
console.error = () => {};
globalThis.Hooks = { on() {}, once() {}, callAll() {} };
globalThis.foundry = { utils: { escapeHTML: s => s, deepClone: x => structuredClone(x), randomID: () => rnd().toString(36).slice(2, 12) } };
const chat = []; globalThis.ChatMessage = { create: async d => { chat.push(d); return d; } };
let lastErr = null; globalThis.ui = { notifications: { warn() {}, info() {}, error(m) { lastErr = m; } } };
const setFlag = async function (ns, k, v) { this.flags[ns] ??= {}; this.flags[ns][k] = structuredClone(v); return this; };
const getFlag = function (ns, k) { return this.flags?.[ns]?.[k]; };
const unsetFlag = async function (ns, k) { delete this.flags?.[ns]?.[k]; return this; };
const coll = arr => Object.assign(arr, { get: id => arr.find(x => x.id === id), contents: arr, getName: n => arr.find(x => x.name === n) });
const gm = { id: 'gm', isGM: true, active: true, name: 'ГМ' };
const users = [gm]; const journals = coll([]), scenes = coll([]);
const scene = { id: 'sc', name: 'Тест', width: 3600, height: 1800, flags: {}, getFlag, setFlag, unsetFlag, background: { src: '' } }; scenes.push(scene);
globalThis.canvas = { scene };
const AF = Array.prototype.filter;
globalThis.game = { user: gm, users: Object.assign(users, { activeGM: gm, get: i => users.find(u => u.id === i), filter: f => AF.call(users, f) }), journal: journals, scenes, socket: { on() {}, emit() {} }, system: { version: 'sim' } };
const F = [['d1', 'Манибег', 'rogue-trader'], ['d2', 'Рогал', 'rogue-trader'], ['d3', 'Карреон', 'rogue-trader'], ['ork', 'Орки', 'orks'], ['ch', 'Хаос', 'chaos']];
// Доктрины династий и характер ботов (тестовые допущения, DOCTRINES=0 — все одинаковые).
// attack — во сколько раз армия должна быть сильнее цели; buy — как закупается; minArmy — с какого размера армия выходит с базы.
const DOCTRINE = process.env.DOCTRINES === '0' ? {} : {
  d1: { slot: 'rt2', income: 300, specialCap: 5, banned: ['rt-baneblade'], attack: 1.0, minArmy: 8, buy: 'mass',
    designs: [['rt-guard', []], ['rt-guard', ['Флак-броня']], ['manibeg-glorious-blades', ['Флак-броня']], ['rt-heavy', ['Флак-броня']], ['rt-melta', ['Флак-броня']], ['manibeg-golden-lions', []], ['rt-chimera', []], ['rt-russ', []], ['manibeg-howling-wolves', []]] },
  d2: { slot: 'rt1', income: 200, armor: 1, pen: 1, heavyBonus: 2, quality: 5, vehMove: 1, attack: 1.5, minArmy: 6, buy: 'elite',
    designs: [['rt-guard', ['Флак-броня']], ['rt-heavy', ['Флак-броня']], ['rt-melta', ['Флак-броня']], ['rogal-iron-grip', ['Флак-броня']], ['rogal-steel-bastion', ['Флак-броня']], ['rt-chimera', []], ['rt-russ', []], ['rt-vanquisher', []], ['rogal-wrath-ram', []]] },
  d3: { slot: 'rt3', income: 200, attack: 1.8, minArmy: 4, buy: 'special', raid: true, ambush: true,
    designs: [['rt-guard', ['Флак-броня', 'Ночной плащ']], ['rt-sniper', ['Хамелеолиновый плащ']], ['rt-sapper', ['Флак-броня']], ['carreon-hematite-blade', ['Прыжковый ранец']], ['carreon-silent-hand', ['Хамелеолиновый плащ']], ['carreon-roaming-jackals', []], ['rt-sentinel', ['Маскировочная сеть']], ['rt-melta', ['Флак-броня', 'Прыжковый ранец']]] },
  ork: { attack: 0.8, minArmy: 5, tombRush: true },
  ch: { attack: 1.2, minArmy: 5, tombRush: true },
};
// Разбор Карреона: D3_AMBUSH=0 — без засад; D3_PLAIN=1 — обычный бот (без рейдов, засад и закупки специалистов), дизайны те же.
if (DOCTRINE.d3 && process.env.D3_AMBUSH === '0') Object.assign(DOCTRINE.d3, { ambush: false, ratAmbush: false });
if (DOCTRINE.d3 && process.env.D3_PLAIN === '1') Object.assign(DOCTRINE.d3, { attack: 1.3, minArmy: 6, buy: undefined, raid: false, ambush: false, ratAmbush: false });
const doc = j => DOCTRINE[j] || { attack: 1.3, minArmy: 6 };
// Доктрина в бою: Рогал — броня и пробивание +1 у пехоты, +2 у тяжёлой пехоты и техники; +5 мастерство; техника +1 скорость.
const WAAAGH_SKILL = lv => lv >= 9 ? 17 : lv >= 6 ? 13 : lv >= 3 ? 8 : lv >= 2 ? 3 : 0; // «Мастерство орков +N» из таблицы ВАААГХ
function battleUnit(j, u) { if (data(j)?.factionType === 'orks') { const b = WAAAGH_SKILL(Number(data(j).orkMechanics?.waaaghLevel) || 1); return b ? { ...u, quality: (Number(u.quality) || 35) + b } : u; }
  const d = doc(j); if (u.dynastyTraits || (!d.armor && !d.pen && !d.quality && !d.vehMove)) return u; // 0.110.0: особенности династии уже в отряде
  const inf = ['infantry', 'lightInfantry', 'heavyInfantry'].includes(u.kind), out = { ...u, weapon: { ...(u.weapon || {}) }, talents: { ...(u.talents || {}) } };
  const big = !inf || u.kind === 'heavyInfantry', bonus = big && d.heavyBonus ? d.heavyBonus : null;
  if (d.armor) out.talents.doctrineArmor = { effect: 'armor', value: bonus ?? d.armor };
  if (d.pen) out.weapon.penetration = (Number(out.weapon.penetration) || 0) + (bonus ?? d.pen);
  if (d.quality) out.quality = (Number(out.quality) || 35) + d.quality;
  if (d.vehMove && !inf) out.movement = (Number(out.movement) || 3) + d.vehMove;
  return out; }
for (const [id, name, type] of F) { const u = { id: 'u' + id, isGM: false, active: true, name: 'Бот ' + name }; users.push(u);
  journals.push({ id, name, flags: { koronus: { kind: 'dynasty', data: { name, userIds: [u.id], factionType: type, resources: {} } } }, getFlag, setFlag, unsetFlag }); }
const R = await import(SRC + '/strategy/runtime.mjs'), G = await import(SRC + '/factions/scripts/ground.mjs'), OA = await import(SRC + '/factions/scripts/ork-army.mjs');
await import(SRC + '/strategy/tactical.mjs');
const SP = await import(SRC + '/strategy/spoils.mjs');
if (process.env.CH_SPOILS) SP.CHAOS_TUNE.spoils = Number(process.env.CH_SPOILS); if (process.env.CH_REFUND) SP.CHAOS_TUNE.refund = Number(process.env.CH_REFUND);
const AMB = await import(SRC + '/strategy/ambush.mjs'), H = await import(SRC + '/strategy/hexgrid.mjs'), M = await import(SRC + '/strategy/map.mjs'), UV = await import(SRC + '/battle/scripts/unit-value.mjs');
const map = () => R.mapOf(scene), data = j => journals.get(j).flags.koronus.data, force = j => R.forceOf(j, 'sc'), uOf = j => users.find(u => u.id === 'u' + j);
const stats = { errors: {}, battles: 0, log: [], spent: {}, spoils: {} };
async function req(op, payload, user = gm) { lastErr = null; game.user = user; try { await R.runStrategyRequest(op, { sceneId: 'sc', ...payload }, user); } catch (e) { lastErr = e.message; } finally { game.user = gm; }
  if (lastErr) { const k = op + ': ' + lastErr.replace(/\d+/g, 'N').slice(0, 90); stats.errors[k] = (stats.errors[k] || 0) + 1; return false; } return true; }
const save = async (j, d) => journals.get(j).setFlag('koronus', 'data', d);
const alive = u => u.status !== 'destroyed' && u.hp > 0;
// Результаты лаборатории снаряжения: templateId → {best:{gear,price,score}}; ключ сборки — шаблон + снаряжение.
const SMART_BUY = process.env.SMART_BUY === '1';
const LAB = (() => { try { const fs = process.getBuiltinModule('fs'); const r = JSON.parse(fs.readFileSync(new URL('./data/gear-lab.json', import.meta.url), 'utf8')); return Object.fromEntries((r.results || []).map(x => [x.tpl, x])); } catch { return {}; } })();
const labScore = ds => { const r = LAB[ds?.templateId]; if (!r) return null; const same = (r.best.gear || []).length === (ds.gear || []).length && (r.best.gear || []).every(g => (ds.gear || []).includes(g)); const base = r.log?.[0]; return same ? r.best.score : base && (base.gear || []).every(g => (ds.gear || []).includes(g)) ? base.score : null; };
const power = u => (Number(u.hp) || 0) * (Number(u.basePower) || 4) * (1 + (u.gear?.length || 0) * 0.08 + ((u.chaosRoll?.grade || 0) * 0.04) + (u.upgrades || []).filter(k => String(k).startsWith('ork:')).length * 0.1);
const armyStr = a => (a.units || []).filter(alive).reduce((s, u) => s + power(u), 0);

// ---------- старт ----------
const CAP = { rt: 400, orkTeeth: Number(process.env.ORK_TEETH || 200), orkMetal: Number(process.env.ORK_METAL || 400), chBlood: Number(process.env.CH_BLOOD || 2000), chMetal: Number(process.env.CH_METAL || 400) };
await req('initMap', { cols: 40, regions: 26, seed });
{ const m = structuredClone(map());
  if (process.env.SIGNAL_DOS) m.signalDos = Number(process.env.SIGNAL_DOS);
  m.participants = F.map(x => x[0]); m.events = { enabled: true }; m.income = Object.fromEntries(F.filter(f => f[2] === 'rogue-trader').map(([j]) => [j, Number(process.env.INCOME || doc(j).income || 200)]));
  // местность: холмы, леса, болота, горы, руины — где можно устроить засаду
  { const T = ['h', 'f', 's', 'm', 'u']; m.terrain = [...m.terrain].map(c => rnd() < 0.3 ? T[Math.floor(rnd() * T.length)] : c).join(''); m.regions.forEach(r => { if (r.capital >= 0) m.terrain = m.terrain.slice(0, r.capital) + 'p' + m.terrain.slice(r.capital + 1); }); } await scene.setFlag('koronus', 'strategy', m); }
const DESIGNS = {
  rt: [['rt-guard', []], ['rt-guard', ['Флак-броня']], ['rt-guard', ['Флак-броня', 'Хорошее качество оружия']], ['rt-heavy', ['Флак-броня']], ['rt-melta', ['Панцирная броня']], ['rt-chimera', []], ['rt-russ', []]],
};
for (const [j, , type] of F) { const d = structuredClone(data(j)), b = G.barracksOf(d);
  if (type === 'rogue-trader') { d.resources.supplyPoints = CAP.rt; if (doc(j).slot) d.dynastySlot = doc(j).slot;
    // Умная закупка (SMART_BUY=1): к проектам доктрины добавляются лучшие сборки лаборатории снаряжения (tools/data/gear-lab.json).
    const labBuilds = SMART_BUY ? Object.values(LAB).filter(r => r.ft === 'rogue-trader' && (G.templateAvailable ? G.templateAvailable(d, G.templateById(r.tpl)) !== false : true)).map(r => [r.tpl, r.best.gear]) : [];
    for (const [tid, gear] of [...(doc(j).designs || DESIGNS.rt), ...labBuilds]) { try { const ds = G.createDesign(d, { templateId: tid }); if (gear.length) G.updateDesign(d, ds.id, { gear }, { isGM: true }); G.addToRoster(d, ds.id).free = false; }
      catch (e) { stats.errors['design ' + tid + ': ' + e.message] = 1; } }
    // Рогал: всё дороже на 20%, флак пехоте бесплатно (цена шаблона ведущего с учётом подарка)
    if (doc(j).priceMul) { const b2 = G.barracksOf(d), flak = 9; for (const ds of b2.designs) { const t = G.templateById(ds.templateId); if (!t) continue;
      const inf = ['infantry', 'lightInfantry', 'heavyInfantry'].includes(t.kind); b2.prices[t.id] = Math.max(1, Math.round(UV.templatePrice(t) * doc(j).priceMul - (inf && (ds.gear || []).includes(doc(j).freeGear) ? flak : 0))); } } }
  if (type === 'orks') { d.resources = { teeth: CAP.orkTeeth, orkMetal: CAP.orkMetal }; d.orkMechanics = { waaaghLevel: Number(process.env.ORK_WAAAGH || 3) }; for (const tid of ['ork-gretchin', 'ork-snoriki']) G.addToRoster(d, G.createDesign(d, { templateId: tid }).id).free = false; G.grantUnits(d, 'ork-boyz', 6, { reason: 'старт' }); }
  if (type === 'chaos') { d.resources = { sacrifices: CAP.chBlood, chaosMetal: CAP.chMetal }; d.chaosMechanics = { taintLevel: Number(process.env.CH_TAINT || 1000) }; }
  await save(j, d); }
async function chaosRoster(j) { const d = structuredClone(data(j)), have = new Set(G.barracksOf(d).designs.map(x => x.templateId));
  if (process.env.CH_FLAT) { const b = G.barracksOf(d); for (const t of G.templateChoices(d)) b.prices[t.id] = Math.round(UV.templatePrice(t) * Number(process.env.CH_FLAT)); }
  for (const t of G.templateChoices(d)) if (!have.has(t.id)) { try { G.addToRoster(d, G.createDesign(d, { templateId: t.id }).id).free = false; } catch {} } await save(j, d); }
await chaosRoster('ch');
// Старт (0.107.0): фракции в случайном порядке выбирают случайный регион у края карты (правило выбора старта игры);
// база — укрепление 5 с бесплатным гарнизоном. Склеп — в столице, самой далёкой от всех баз.
const ST = await import(SRC + '/strategy/start.mjs'); stats.starts = {};
for (const [j] of [...F].sort(() => rnd() - 0.5)) { let c = ST.startCandidates(map(), j);
  if (!c.length) { const m = structuredClone(map()), bases = m.regions.filter(r => r.building === 'base').map(r => r.capital); // запасной вариант: самый далёкий от баз
    c = m.regions.filter(r => r.capital >= 0 && !r.owner).sort((a, b) => Math.min(...bases.map(x => H.distance(m.grid, x, b.capital)), 99) - Math.min(...bases.map(x => H.distance(m.grid, x, a.capital)), 99)).slice(0, 1);
    m.regions.find(r => r.id === c[0].id).fortLevel = 1; stats.starts.fallback = (stats.starts.fallback || 0) + 1;
    const r0 = m.regions.find(r => r.id === c[0].id); Object.assign(r0, { owner: j, building: 'base' }); await scene.setFlag('koronus', 'strategy', m); continue; }
  const pick = c[Math.floor(rnd() * c.length)]; await req('startClaim', { jid: j, regionId: pick.id }, uOf(j)); if (lastErr) stats.errors['start ' + j + ': ' + lastErr] = 1; stats.starts[j] = ST.edgeDistance(map().grid, pick.capital); }
{ const m = structuredClone(map()), bases = m.regions.filter(r => r.building === 'base').map(r => r.capital);
  const mid = m.regions.filter(r => r.capital >= 0).map(r => ({ c: r.capital, d: Math.min(...bases.map(b => H.distance(m.grid, r.capital, b))) })).sort((a, b) => b.d - a.d)[0];
  m.secret = { ...(m.secret || {}), tomb: mid.c, keys: 3, foundBy: [] }; await scene.setFlag('koronus', 'strategy', m); }
for (const [j, name] of F) { const base = map().regions.find(r => r.owner === j); await req('createArmy', { jid: j, regionId: base.id, name: name + ' — 1-я' }, uOf(j)); }
// орки: стартовые бойзы из резерва в армию
{ const a = force('ork').armies[0]; await req('deployUnits', { jid: 'ork', armyId: a.id, unitIds: G.barracksOf(data('ork')).reserve.map(u => u.id) }, uOf('ork')); }

// ---------- ход фракции ----------
const cur = j => { const t = data(j).factionType, r = data(j).resources || {}; return t === 'rogue-trader' ? `сн ${Math.round(r.supplyPoints)}` : t === 'orks' ? `зуб ${r.teeth} мет ${r.orkMetal}` : `кр ${r.sacrifices} мет ${r.chaosMetal}`; };
function homeArmy(j) { const base = map().regions.find(r => r.owner === j && r.building === 'base'); return base && force(j).armies.find(a => a.hex === base.capital && !a.engaged && !a.order?.path?.length); }
async function economy(j) {
  const base = map().regions.find(r => r.owner === j && r.building === 'base'); if (!base) return;
  let home = homeArmy(j); if (!home) { await req('createArmy', { jid: j, regionId: base.id, name: `резерв ${map().turn}` }, uOf(j)); home = homeArmy(j); } if (!home) return;
  const d = data(j), type = d.factionType;
  if (type === 'orks') {
    const res = G.barracksOf(d).reserve.filter(u => !u.resting); if (res.length) await req('deployUnits', { jid: j, armyId: home.id, unitIds: res.map(u => u.id) }, uOf(j));
    // эволюции: бойзы → нобы → техника, пока есть зубы и металл
    for (const a of force(j).armies) for (const u of a.units) { if (a.engaged) break; const ev = OA.evolutionsOf ? OA.evolutionsOf(u.templateId) : [];
      const opts = Object.entries(OA.ORK_EVOLUTION).filter(([, e]) => e.from === u.templateId); if (!opts.length) continue;
      const r = data(j).resources; const ok = opts.filter(([, e]) => e.teeth <= r.teeth && e.metal <= r.orkMetal); if (!ok.length || rnd() < 0.4) continue;
      const [tid, e] = ok[Math.floor(rnd() * ok.length)]; if (await req('orkEvolve', { jid: j, armyId: a.id, unitId: u.id, targetId: tid }, uOf(j))) { stats.spent[j] = (stats.spent[j] || 0) + e.teeth + e.metal; } }
    // хорошая драка: здоровые армии вне боя (бот жмёт всегда, когда можно)
    if (process.env.BRAWL !== '0') for (const a of force(j).armies) if (!OA.brawlError(a, map().turn) && (process.env.BOT === 'dumb' ? (process.env.BRAWL !== 'home' || a.hex === base.capital) : (a.hex === base.capital && threatAt(j, base.capital, 6) === 0))) await req('orkBrawl', { jid: j, armyId: a.id }, uOf(j));
    // обменник: бот ждёт хорошего настроения барыги (≥1.4) и меняет половину зубов на металл (техника стоит металл)
    if (process.env.EXCH !== '0') { const d0 = data(j), k = OA.exchangeMood(d0, map().turn), teeth = Number(d0.resources.teeth) || 0;
      if (k >= 1.4 && teeth >= 60) { const d1 = structuredClone(d0); const r = OA.orkExchange(d1, 'teeth', Math.floor(teeth / 2), map().turn); await save(j, d1); stats.exchange = (stats.exchange || 0) + r.got; } }
    // улучшения за металл, пока металла больше 60
    for (const a of force(j).armies) for (const u of a.units) { if (a.engaged || (Number(data(j).resources.orkMetal) || 0) < 60 || rnd() < 0.5) continue;
      const id = ['dakka', 'scrap-armor', 'tough-gits'][Math.floor(rnd() * 3)]; await req('orkUpgrade', { jid: j, armyId: a.id, unitId: u.id, upgradeId: id }, uOf(j)); }
  }
  // пеленгатор (RESEARCH=1): династия строит его в своём регионе без второй постройки, если снабжения хватает (60) и пеленгатора ещё нет
  if (type === 'rogue-trader' && process.env.RESEARCH && process.env.RESEARCH !== 'old' && process.env.AUSPEX !== '0') { const m = map();
    if (!m.regions.some(r => r.owner === j && (r.building === 'auspex' || r.construction?.building === 'auspex')) && (Number(data(j).resources.supplyPoints) || 0) >= 60) {
      const r = m.regions.find(x => x.owner === j && x.capital >= 0 && !x.construction && (!x.building || x.building === 'fort'));
      if (r) { await req('construct', { jid: j, regionId: r.id, building: 'auspex' }, uOf(j)); if (!lastErr) (stats.auspex ??= {})[j] = (stats.auspex[j] || 0) + 1; } } }
  // покупка: до 4 отрядов за раз, случайно из доступного
  for (let k = 0; k < (type === 'rogue-trader' ? 12 : 3); k++) {
    const dd = data(j), bb = G.barracksOf(dd), opts = bb.roster.map(r => ({ r, d: bb.designs.find(x => x.id === r.designId) })).filter(x => x.d).map(x => ({ ...x, price: G.designPriceOf(dd, x.d) }));
    if (!opts.length) break;
    // Разумная закупка: дорогое (техника) — не дороже 60% того, что есть; иначе случайно из доступного.
    const have = type === 'rogue-trader' ? Number(dd.resources.supplyPoints) || 0 : type === 'chaos' ? Math.max(Number(dd.resources.sacrifices) || 0, Number(dd.resources.chaosMetal) || 0) : Number(dd.resources.teeth) || 0;
    const fit = opts.filter(o => o.price <= have && (o.price <= have * 0.6 || o.price <= 40)); if (!fit.length) break;
    // умный бот: 2 из 3 покупок — самый выгодный по силе на очко, иначе случайно (разнообразие)
    const eff = o => { try { const u = G.unitFromDesign(dd, o.d, { rand: () => 0.5 }); return power(u) / Math.max(1, o.price); } catch { return 0; } };
    const D = doc(j), tplOf = o => G.templateById(o.d.templateId), isSpec = o => { const t = tplOf(o); return t && !UV.isVehicleTpl(t) && !UV.isRegularTpl(t); };
    let pool = fit.filter(o => !(D.banned || []).includes(o.d.templateId));
    if (D.specialCap) { const owned = [...force(j).armies.flatMap(a => a.units), ...G.barracksOf(dd).reserve].filter(u => { const t = G.templateById(u.templateId); return t && !UV.isVehicleTpl(t) && !UV.isRegularTpl(t); }).length;
      if (owned >= D.specialCap) pool = pool.filter(o => !isSpec(o)); }
    if (!pool.length) break;
    const r0 = rnd(), byPrice = [...pool].sort((x, y) => x.price - y.price);
    let pick = process.env.BOT === 'dumb' ? pool[Math.floor(rnd() * pool.length)]
      : D.buy === 'mass' && r0 < 0.7 ? (pool.filter(o => UV.isRegularTpl(tplOf(o))).sort((x, y) => x.price - y.price)[Math.floor(rnd() * 2)] || byPrice[0])
      : D.buy === 'elite' && r0 < 0.6 ? byPrice[byPrice.length - 1]
      : D.buy === 'special' && r0 < 0.7 ? (pool.filter(isSpec)[Math.floor(rnd() * pool.filter(isSpec).length)] || byPrice[0])
      : r0 < 0.67 ? pool.sort((x, y) => eff(y) - eff(x))[0] : pool[Math.floor(rnd() * pool.length)];
    if (SMART_BUY && r0 < 0.85) { // умный бот: лучшее по лаборатории (сила на равный бюджет), с уклоном в стиль фракции
      const bias = o => (D.buy === 'mass' && UV.isRegularTpl(tplOf(o)) ? 0.1 : 0) + (D.buy === 'elite' && UV.isVehicleTpl(tplOf(o)) ? 0.1 : 0) + (D.buy === 'special' && isSpec(o) ? 0.1 : 0);
      const scored = pool.map(o => ({ o, s: labScore(o.d) })).filter(x => x.s != null).sort((a, b) => (b.s + bias(b.o)) - (a.s + bias(a.o)));
      if (scored.length) pick = scored[Math.floor(rnd() * Math.min(2, scored.length))].o; }
    if (!pick) break;
    const before = JSON.stringify(dd.resources);
    if (!(await req('buy', { jid: j, armyId: home.id, entryId: pick.r.id, count: 1 }, uOf(j)))) { if (/Закупка — только/.test(lastErr || '')) break; continue; }
    stats.spent[j] = (stats.spent[j] || 0) + pick.price;
  }
}
// Умный бот (по умолчанию; BOT=dumb — старый): объединяет армии, оценивает силу цели, держит оборону базы,
// отходит ослабленными, освобождает колонны пленных. Видит всю карту (упрощение).
const RAT = !!process.env.RAT; // Карреон движется в «режиме крысы»: чужие боты видят его армии только вплотную
const seenBy = (j, x, a) => !(RAT && x === 'd3') || force(j).armies.some(m => m.units?.some(alive) && H.distance(map().grid, m.hex, a.hex) <= 1);
const enemyArmies = j => F.filter(([x]) => x !== j).flatMap(([x]) => force(x).armies.filter(a => seenBy(j, x, a) && a.units?.some(alive)).map(a => ({ a, jid: x })));
function threatAt(j, hex, R = 2) { return enemyArmies(j).filter(e => H.distance(map().grid, e.a.hex, hex) <= R).reduce((s, e) => s + armyStr(e.a), 0); }
function regionDefense(j, r) { const g = r.garrison?.units?.filter(alive).reduce((s, u) => s + power(u), 0) || 0; return g * 1.25 + threatAt(j, r.capital, 1); }
async function route(j, a, to) { const p = M.planRoute(map(), a, a.hex, to); if (p?.length) return req('order', { jid: j, armyId: a.id, path: p.map(s => s.hex ?? s) }, uOf(j)); return false; }
async function moveArmiesSmart(j) {
  const m = map(), base = m.regions.find(r => r.owner === j && r.building === 'base'), carrier = m.finale?.artifact?.carrier;
  // 1) объединить армии в одном гексе
  const byHex = {}; for (const a of force(j).armies) if (a.units?.some(alive) && !a.engaged && a.id !== carrier?.id) (byHex[a.hex] ??= []).push(a.id);
  for (const ids of Object.values(byHex)) if (ids.length > 1) await req('merge', { jid: j, armyIds: ids }, uOf(j));
  const GUARD_R = Number(process.env.GUARD_R || 5), danger = base ? threatAt(j, base.capital, GUARD_R) : 0;
  // база под угрозой: армии в походе тоже пересматривают приказ (иначе рейдовый отряд не вернётся)
  const armies = force(j).armies.filter(a => a.units?.some(alive) && !a.engaged && a.id !== carrier?.id && (!a.order?.path?.length || (danger > 0 && base && H.distance(m.grid, a.hex, base.capital) <= GUARD_R + 3))).sort((x, y) => armyStr(y) - armyStr(x));
  if (process.env.TRACE === j && m.turn <= 9) process.stdout.write(`TRACE т${m.turn} danger=${Math.round(danger)} ` + force(j).armies.filter(a => a.units?.some(alive)).map(a => `[${a.units.filter(alive).length}u d${base ? H.distance(m.grid, a.hex, base.capital) : '-'} path${a.order?.path?.length || 0}${a.engaged ? ' бой' : ''}${a.ambush ? ' засада' : ''}]`).join(' ') + ' | враги≤12: ' + enemyArmies(j).filter(e => base && H.distance(m.grid, e.a.hex, base.capital) <= 12).map(e => e.jid + ':' + H.distance(m.grid, e.a.hex, base.capital)).join(',') + '\n');
  let homeGuard = danger > 0 ? armies.find(a => base && a.hex === base.capital) : null;
  for (const a of armies) {
    if (a === homeGuard) continue;
    const str = armyStr(a), hurt = a.units.filter(alive).reduce((s, u) => s + u.hp, 0) / Math.max(1, a.units.filter(alive).reduce((s, u) => s + (u.maxHp || u.hp), 0));
    // база под угрозой — домой
    if (base && danger > 0 && !homeGuard && H.distance(m.grid, a.hex, base.capital) <= GUARD_R + 3) { homeGuard = a; if (a.hex !== base.capital) await route(j, a, base.capital); continue; }
    // ослабленная — домой лечиться
    if (base && hurt < 0.45 && a.hex !== base.capital) { await route(j, a, base.capital); continue; }
    // Хаос (0.107.0): артефакт > жертвы > удар. 1) склеп известен Хаосу — все армии к склепу, артефакт у врага — на носителя;
    // 2) охота на вражеские армии с пехотой (пленные для ритуала); 3) на регионы и базы — не больше одной армии за ход.
    if (data(j).factionType === 'chaos' && process.env.CH_AI !== 'old' && !(base && a.hex === base.capital && a.units.filter(alive).length < doc(j).minArmy)) {
      const fin = m.finale || {}, cr = fin.artifact?.carrier;
      if (cr && cr.kind === 'army' && cr.jid !== j) { const t = force(cr.jid).armies.find(x => x.id === cr.id); if (t && await route(j, a, t.hex)) { stats.chAim = (stats.chAim || 0) + 1; continue; } }
      if (!cr && tomb.opened && tomb.found[j] && (tomb.lock[j] || 0) <= m.turn && !fin.evacuated) { if (a.hex === tombHex() || await route(j, a, tombHex())) { stats.chTomb = (stats.chTomb || 0) + 1; continue; } }
      const prey = enemyArmies(j).map(e => ({ ...e, inf: e.a.units.filter(u => alive(u) && !UV.isVehicleTpl(G.templateById(u.templateId) || {})).length, d: H.distance(m.grid, a.hex, e.a.hex) }))
        .filter(e => e.inf > 0 && e.d <= 15 && armyStr(e.a) * doc(j).attack <= str).sort((x, y) => (y.inf / (1 + y.d)) - (x.inf / (1 + x.d)))[0];
      if (prey && await route(j, a, prey.a.hex)) { stats.chHunt = (stats.chHunt || 0) + 1; continue; }
      // склеп ещё не найден — осада чужих пеленгаторов (оркам и Хаосу их не построить: только захват)
      if (!tomb.found[j]) { const ax = m.regions.filter(r => r.building === 'auspex' && r.owner !== j && r.capital >= 0).map(r => ({ r, def: regionDefense(j, r), d: H.distance(m.grid, a.hex, r.capital) }))
          .filter(x => x.def * doc(j).attack <= str && x.d <= 20).sort((x, y) => x.d - y.d)[0];
        if (ax && await route(j, a, ax.r.capital)) { stats.auspexRaid = (stats.auspexRaid || 0) + 1; continue; } }
      if ((stats.chStrikeTurn ?? -1) === m.turn) { if (base && a.hex !== base.capital) await route(j, a, base.capital); continue; }
      stats.chStrikeTurn = m.turn; stats.chStrike = (stats.chStrike || 0) + 1;
    }
    // освободить колонну пленных рядом (не Хаос)
    if (data(j).factionType !== 'chaos') { const cv = (m.convoys || []).find(c => c.jid !== j && H.distance(m.grid, a.hex, c.hex) <= 5 && threatAt(j, c.hex, 1) < str * 0.7);
      if (cv) { await route(j, a, cv.hex); continue; } }
    // KEEP: династия оставляет на базе KEEP самых слабых отрядов (по умолчанию 0 — у базы свой гарнизон укрепления 5)
    const KEEP = data(j).factionType === 'rogue-trader' ? Number(process.env.KEEP ?? 0) : 0;
    if (KEEP && base && a.hex === base.capital && a.units.filter(alive).length >= KEEP + doc(j).minArmy) {
      const stay = a.units.filter(alive).sort((x, y) => power(x) - power(y)).slice(0, KEEP).map(u => u.id);
      await req('split', { jid: j, armyId: a.id, unitIds: stay, name: 'гарнизон' }, uOf(j)); }
    // ждать подкрепления на базе, пока армия мала
    if (base && a.hex === base.capital && a.units.filter(alive).length < doc(j).minArmy) continue;
    // Засады (0.108.0): ставятся на любой местности; бот выбирает гекс на маршруте врага, где засаду труднее заметить
    // (джунгли, болото, горы — 15%; холмы, перевал, руины — 40%; равнина — 70%). Карреон охотится так всегда, остальные — в 30% случаев.
    const lanes = enemyArmies(j).filter(e => e.a.order?.path?.length && armyStr(e.a) <= str * 1.5);
    if (a.ambush) { if (lanes.some(l => l.a.order.path.includes(a.hex)) || threatAt(j, a.hex, 3) > 0) continue; await req('ambushOff', { jid: j, armyId: a.id }, uOf(j)); }
    else if (lanes.some(l => l.a.order.path.includes(a.hex)) && !(base && a.hex === base.capital) && a.hex !== tombHex()) { if (await req('ambushOn', { jid: j, armyId: a.id }, uOf(j)) !== false && force(j).armies.find(x => x.id === a.id)?.ambush) { stats.ambushSet = (stats.ambushSet || 0) + 1; continue; } }
    if (!a.ambush && (doc(j).ambush || rnd() < 0.3)) {
      const spot = lanes.flatMap(l => l.a.order.path.map((h, i) => ({ h: h?.hex ?? h, i }))).filter(x => x.i >= 1 && H.distance(m.grid, a.hex, x.h) <= Math.min(6, x.i + 1))
        .map(x => ({ ...x, score: 100 - AMB.spotBase(m.terrain[x.h]) - 5 * H.distance(m.grid, a.hex, x.h) })).sort((x, y) => y.score - x.score)[0];
      if (spot && spot.h !== a.hex && await route(j, a, spot.h)) { stats.spots = (stats.spots || 0) + 1; continue; } }
    // цель: регион, где мы сильнее в 1.3 раза; ценнее — вражеская база и близкое
    const targets = m.regions.filter(r => r.capital >= 0 && r.owner !== j).map(r => ({ r, def: regionDefense(j, r), d: H.distance(m.grid, a.hex, r.capital) }))
      .filter(t => t.def * doc(j).attack <= str).map(t => ({ ...t, score: (doc(j).raid ? (t.def ? 0.5 : 2) : 1) * (t.r.building === 'base' ? 3 : t.r.owner ? 1.5 : 1) * (t.r.building === 'auspex' && !tomb.found[j] ? (data(j).factionType === 'rogue-trader' ? 2 : 5) : 1) / (1 + t.d) })).sort((x, y) => y.score - x.score);
    let moved = false; for (const t of targets.slice(0, 3)) if (await route(j, a, t.r.capital)) { moved = true; break; }
    if (!moved && base && a.hex !== base.capital) await route(j, a, base.capital);
  }
}
async function moveArmies(j) { if (process.env.BOT !== 'dumb') return moveArmiesSmart(j);

  const m = map(), base = m.regions.find(r => r.owner === j && r.building === 'base');
  for (const a of force(j).armies) {
    if (!a.units?.length || a.engaged || a.order?.path?.length) continue;
    const carrier = map().finale?.artifact?.carrier; if (carrier?.id === a.id) continue;
    if (base && a.hex === base.capital && a.units.length < 5) continue;
    if (a.units.filter(alive).every(u => u.hp < u.maxHp * 0.3) && base) { const p = M.planRoute(m, a, a.hex, base.capital); if (p?.length) await req('order', { jid: j, armyId: a.id, path: p.map(s => s.hex ?? s) }, uOf(j)); continue; }
    const targets = m.regions.filter(r => r.capital >= 0 && r.owner !== j).map(r => ({ r, d: H.distance(m.grid, a.hex, r.capital) + (r.owner ? 2 : 0) })).sort((x, y) => x.d - y.d);
    for (const t of targets.slice(0, 4)) { const p = M.planRoute(m, a, a.hex, t.r.capital); if (!p?.length) continue; await req('order', { jid: j, armyId: a.id, path: p.map(s => s.hex ?? s) }, uOf(j)); break; }
  }
}
// Бои на настоящем движке (ENGINE=1): каждый бой кампании разыгрывается в потоке battle-worker.mjs.
let worker = null, wid = 0; const waiting = new Map();
async function engine() { if (worker) return worker; const { Worker } = await import('node:worker_threads');
  worker = new Worker(new URL('./battle-worker.mjs', import.meta.url), { env: { ...process.env, SEED: String(seed) } });
  await new Promise(r => worker.on('message', function first(m) { if (m.ready) { worker.off('message', first); r(); } }));
  worker.on('message', m => { const w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.error ? w.reject(new Error(m.error)) : w.resolve(m.result); } });
  return worker; }
const fightEngine = async (sides, opts) => { const w = await engine(), id = ++wid; return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); w.postMessage({ id, sides, opts }); }); };
const BFACTION = { d1: 'rt1', d2: 'rt2', d3: 'rt3', ork: 'orks', ch: 'chaos' };
stats.engine = { battles: 0, rounds: 0, ms: 0 }; stats.tpl = {}; stats.exch = {};
async function battlesEngine() {
  for (const b of [...(map().battles || [])].filter(x => x.status === 'pending')) {
    const r0 = b.garrison && map().regions.find(x => x.id === b.garrison);
    let sides = b.sides.map(s => { const armies = force(s.jid).armies.filter(a => s.armies.includes(a.id));
      const units = armies.flatMap(a => a.units.filter(alive).map(u => ({ ...u, __army: a.id, __v: power(u) })));
      if (r0?.owner === s.jid) units.push(...(r0.garrison?.units || []).filter(alive).map(u => ({ ...u, __garrison: r0.id, __v: power(u) })));
      return { jid: s.jid, units, str: units.reduce((t, u) => t + power(u), 0) }; }).filter(x => x.units.length).sort((a, b) => b.str - a.str);
    let winner = '', updates = [];
    if (sides.length >= 2) {
      const [A, B] = sides, t0 = Date.now();
      const amb = S => force(S.jid).armies.some(a => b.sides.find(x => x.jid === S.jid)?.armies.includes(a.id) && a.ambush);
      // «режим крысы»: армия Карреона нападает из засады — 70% бьёт первой
      const ratA = RAT && A.jid === 'd3' && rnd() < 0.7, ratB = RAT && B.jid === 'd3' && rnd() < 0.7; if (ratA || ratB) stats.ratStrikes = (stats.ratStrikes || 0) + 1;
      const firstSide = (amb(A) || ratA) && !(amb(B) || ratB) ? 'a' : (amb(B) || ratB) && !(amb(A) || ratA) ? 'b' : rnd() < 0.5 ? 'a' : 'b';
      if (amb(A) || amb(B)) stats.ambushBattles = (stats.ambushBattles || 0) + 1;
      const res = await fightEngine([{ faction: BFACTION[A.jid], units: A.units.map(u => battleUnit(A.jid, u)) }, { faction: BFACTION[B.jid], units: B.units.map(u => battleUnit(B.jid, u)) }], { maxRounds: 12, firstSide, ambusher: amb(A) && !amb(B) ? 'a' : amb(B) && !amb(A) ? 'b' : null });
      stats.engine.battles++; stats.engine.rounds += res.rounds || 0; stats.engine.ms += Date.now() - t0;
      winner = res.winner === 'a' ? A.jid : res.winner === 'b' ? B.jid : '';
      const priceU = (jid, u) => { try { return G.unitPriceOf(data(jid), u); } catch { return 0; } };
      for (const [k, S, O] of [['a', A, B], ['b', B, A]]) for (const r of res.units[k]) { const u = S.units.find(x => x.id === r.id); if (!u) continue;
        const t = (stats.tpl[u.templateId] ??= { fielded: 0, lost: 0, battles: 0, won: 0 }); t.fielded++; if (r.status === 'destroyed') t.lost++;
        if (r.status === 'destroyed') { const v = priceU(S.jid, u); (stats.exch[S.jid] ??= { lost: 0, killed: 0 }).lost += v; (stats.exch[O.jid] ??= { lost: 0, killed: 0 }).killed += v; } }
      for (const [k, S] of [['a', A], ['b', B]]) { const ws = res.winner === k; for (const tid of new Set(S.units.map(u => u.templateId))) { const t = (stats.tpl[tid] ??= { fielded: 0, lost: 0, battles: 0, won: 0 }); t.battles++; if (ws) t.won++; } }
      for (const [k, S] of [['a', A], ['b', B]]) for (const r of res.units[k]) { const u = S.units.find(x => x.id === r.id); if (!u) continue;
        updates.push(u.__garrison ? { garrisonRegion: u.__garrison, unitId: u.id, hp: r.hp, status: r.status === 'destroyed' ? 'destroyed' : 'active' }
          : { jid: S.jid, armyId: u.__army, unitId: u.id, hp: r.hp, status: r.status === 'destroyed' ? 'destroyed' : 'active', moralePenalty: 0 }); }
      stats.log.push(`т${map().turn}: ${journals.get(A.jid).name} ${A.units.length} отр. vs ${journals.get(B.jid).name} ${B.units.length} отр. → ${winner ? journals.get(winner).name : 'ничья'}; потери ${res.units.a.filter(x => x.status === 'destroyed').length}/${res.units.b.filter(x => x.status === 'destroyed').length}; раундов ${res.rounds}`);
    } else if (sides.length === 1) winner = sides[0].jid;
    for (const sd of b.sides) { const nm = journals.get(sd.jid)?.name, fb = ((stats.fb ??= {})[nm] ??= { battles: 0, won: 0, draw: 0 }); fb.battles++; if (!winner) fb.draw++; else if (winner === sd.jid) fb.won++; }
    await R.strategyHandlers.tacticalResult.run({ sceneId: 'sc', battleId: b.id, updates, winner });
    stats.battles++;
  }
}
// Бой: побеждает сильнейший с шансом по соотношению; погибают целые отряды.
async function battles() {
  for (const b of [...(map().battles || [])].filter(x => x.status === 'pending')) {
    const sides = b.sides.map(s => { const armies = force(s.jid).armies.filter(a => s.armies.includes(a.id)); let str = armies.reduce((t, a) => t + armyStr(a), 0);
      const r = b.garrison && map().regions.find(x => x.id === b.garrison); if (r?.owner === s.jid) str += (r.garrison?.units || []).filter(alive).reduce((t, u) => t + power(u), 0) * 1.25;
      return { jid: s.jid, armies, str }; });
    const tot = sides.reduce((t, s) => t + s.str, 0) || 1; let roll = rnd() * tot, w = sides[0]; for (const s of sides) { roll -= s.str; if (roll <= 0) { w = s; break; } }
    const close = sides.every(s => s.str > tot * 0.4) && rnd() < 0.15, winner = close ? '' : w.jid, updates = [];
    for (const s of sides) { const share = s.jid === winner ? 0.15 + 0.35 * (1 - s.str / tot) : winner ? 0.45 + 0.3 * (1 - s.str / tot) : 0.3;
      for (const a of s.armies) { const us = a.units.filter(alive).sort((x, y) => x.hp - y.hp), kill = Math.round(us.length * share);
        us.forEach((u, i) => updates.push({ jid: s.jid, armyId: a.id, unitId: u.id, hp: i < kill ? 0 : Math.max(1, Math.round(u.hp * (1 - share / 2))), status: i < kill ? 'destroyed' : 'active', moralePenalty: 0 })); } }
    const before = Object.fromEntries(F.map(([j]) => [j, cur(j)]));
    const res0 = Object.fromEntries(F.map(([j]) => [j, { ...(data(j).resources || {}) }]));
    for (const sd of b.sides) { const nm = journals.get(sd.jid)?.name, fb = ((stats.fb ??= {})[nm] ??= { battles: 0, won: 0, draw: 0 }); fb.battles++; if (!winner) fb.draw++; else if (winner === sd.jid) fb.won++; }
    await R.strategyHandlers.tacticalResult.run({ sceneId: 'sc', battleId: b.id, updates, winner });
    const RM = Number(process.env.REWARD || 1); if (RM !== 1) for (const [j] of F) { if (!['orks', 'chaos'].includes(data(j).factionType)) continue; const d = structuredClone(data(j));
      for (const k of ['teeth', 'sacrifices', 'orkMetal', 'chaosMetal']) { const gain = (Number(d.resources[k]) || 0) - (Number(res0[j][k]) || 0); if (gain > 0) d.resources[k] = Math.round((Number(res0[j][k]) || 0) + gain * RM); } await save(j, d); }
    stats.battles++; stats.log.push(`т${map().turn}: ${sides.map(s => `${journals.get(s.jid).name} ${Math.round(s.str)}`).join(' vs ')} → ${winner ? journals.get(winner).name : 'ничья'}; потери ${sides.map(s => updates.filter(u => u.jid === s.jid && u.status === 'destroyed').length).join('/')}`);
    for (const [j] of F) if (cur(j) !== before[j] && ['orks', 'chaos'].includes(data(j).factionType)) stats.spoils[j] = (stats.spoils[j] || 0) + 1;
  }
}
// Склеп (имитация): на 50-м ходу ведущий вскрывает; группа героев сильнейшей династии бьётся с НПС (60% успех).
// При успехе династия должна довести армию до склепа, забрать артефакт и унести на базу; остальные охотятся за носителем.
const tomb = { opened: false, result: '', lock: {}, raids: [], found: {} };
// Исследование (RESEARCH=1): склеп ищут очками исследования, +2 за ход у каждой фракции (±1); 100 — склеп найден, фракция идёт к нему.
// Карреон (THEFT=1): «кража данных» — раз в 5 ходов герой лезет на базу самого продвинутого врага: 60% — забирает 10 очков, провал — герой выбывает на 5 ходов.
// Хаос (MISSIONS=1): уникальный герой раз в 5 ходов — «Осквернение святыни» (+500 скверны) или «Кровавая жертва» (+1 благосклонности), 60%.
const research = Object.fromEntries(F.map(([j]) => [j, 0])); stats.research = {}; stats.theft = { ok: 0, fail: 0 }; stats.missions = { taint: 0, favor: 0, fail: 0 };
// Пеленг по правилам игры (0.108.0, RESEARCH=1; RESEARCH=old — старая заглушка +1…3 за ход):
// у каждой фракции 4 героя случайного стиля (16 стилей; пеленг в роли — у Псайкера, Навигатора, Учёного), навык 35–60;
// «Пеленг сигнала» — раз в 10 ходов на героя: успех → 1 + (цель − бросок)/10 ступеней. Пеленгатор своего региона — +1 за ход (в движке)
// и даёт пеленговать одному герою без навыка. Допрос пленных (Учёный) после победы — +1 к следующему пеленгу.
// Кража данных (THEFT=1): каждый герой Карреона раз в 10 ходов у врага с наибольшим запасом ступеней этапа — до 2 ступеней; провал на 30+ — ранен 5 ходов.
// Склеп найден, когда пройдены 3 этапа (12 ступеней на этап — map.signalDos).
const SG = await import(SRC + '/strategy/signal.mjs'), HR = await import(SRC + '/strategy/heroes.mjs');
const STYLES = Object.entries(HR.ROLES).filter(([, r]) => r.style).map(([k]) => k);
const simHeroes = Object.fromEntries(F.map(([j]) => [j, Array.from({ length: 4 }, (_, k) => { const role = STYLES[Math.floor(rnd() * STYLES.length)];
  return { role, signal: HR.ROLES[role].actions.includes('signal'), interrogate: HR.ROLES[role].actions.includes('interrogate'), skill: 35 + Math.floor(rnd() * 26), theft: 35 + Math.floor(rnd() * 26), off: Math.floor(rnd() * 10), wounded: 0 }; })]));
stats.heroes = Object.fromEntries(F.map(([j]) => [j, simHeroes[j].filter(h => h.signal).length]));
const sigOf = j => { const fl = journals.get(j).flags.koronus.strategy.sc; fl.ops = fl.ops || {}; return fl.ops.signal ||= {}; };
const dosOf = (target, r) => r <= target ? 1 + Math.floor((target - r) / 10) : 0;
async function researchV2(t) {
  const m = map(); stats.dos ??= {};
  for (const [j] of F) { if (tomb.found[j]) continue; const st = sigOf(j), fl = journals.get(j).flags.koronus.strategy.sc;
    const auspex = m.regions.some(r => r.owner === j && r.building === 'auspex'); let atAuspex = auspex;
    for (const h of simHeroes[j]) { if (h.wounded > t || (t - h.off) % 10) continue;
      const can = h.signal || (atAuspex && !(atAuspex = false)); if (!can) continue;
      const bonus = Number(fl.ops.signalBonus) || 0; delete fl.ops.signalBonus; const n = dosOf(h.signal ? h.skill : 30, 1 + Math.floor(rnd() * 100)) + bonus;
      if (n) { SG.signalProgress(m, st, n); stats.dos[j] = (stats.dos[j] || 0) + n; } }
    if (simHeroes[j].some(h => h.interrogate) && (Number(fl.ops.victoryTurn) || -99) >= t - 1 && !fl.ops.signalBonus) fl.ops.signalBonus = 1;
    if (process.env.THEFT && j === 'd3') for (const h of simHeroes[j]) { if (h.wounded > t || (t - h.off) % 10) continue;
      const victim = F.map(x => x[0]).filter(x => x !== j && m.regions.some(r => r.owner === x && ['base', 'auspex'].includes(r.building))).sort((a, b) => (Number(sigOf(b).dos) || 0) - (Number(sigOf(a).dos) || 0))[0]; if (!victim) break;
      const r = 1 + Math.floor(rnd() * 100), vs = sigOf(victim);
      if (r <= h.theft) { const n = Math.min(SG.STEAL_SIGNAL, Number(vs.dos) || 0); if (n) { vs.dos -= n; SG.signalProgress(m, st, n); stats.dos[j] = (stats.dos[j] || 0) + n; } stats.theft.ok++; }
      else { stats.theft.fail++; if (r - h.theft >= 30) h.wounded = t + 5; } }
    if ((Number(st.stage) || 0) >= 3 && !tomb.found[j]) { tomb.found[j] = t; stats.research[j] = t; } }
}
async function researchTurn() {
  if (!process.env.RESEARCH) return; const t = map().turn;
  if (process.env.RESEARCH !== 'old') return researchV2(t);
  for (const [j] of F) { if (!force(j).armies.some(a => a.units?.some(alive)) && !map().regions.some(r => r.owner === j)) continue; research[j] += 1 + Math.floor(rnd() * 3); }
  if (process.env.THEFT && t % 5 === 0 && (tomb.lock.theft || 0) <= t && map().regions.some(r => r.owner === 'd3')) {
    const victim = F.map(x => x[0]).filter(x => x !== 'd3').sort((a, b) => research[b] - research[a])[0];
    if (rnd() < 0.6) { const n = Math.min(Number(process.env.THEFT_PTS || 3), research[victim]); research[victim] -= n; research.d3 += n; stats.theft.ok++; } else { tomb.lock.theft = t + 5; stats.theft.fail++; } }
  for (const [j] of F) if (research[j] >= 100 && !tomb.found[j]) { tomb.found[j] = t; stats.research[j] = t; }
}
async function chaosMissions() {
  if (!process.env.MISSIONS) return; const t = map().turn; if (t % 5 !== 0 || !map().regions.some(r => r.owner === 'ch')) return;
  const c = structuredClone(data('ch')); if (rnd() >= 0.6) { stats.missions.fail++; return; }
  if ((t / 5) % 2) { c.chaosMechanics.taintLevel = Math.min(10000, (Number(c.chaosMechanics.taintLevel) || 0) + 500); stats.missions.taint++; }
  else { const fav = c.chaosMechanics.godFavors ||= {}; const god = ['khorne', 'tzeentch', 'nurgle', 'slaanesh'].find(g => (fav[g] || 0) < 3); if (god) { fav[god] = (fav[god] || 0) + 1; stats.missions.favor++; } }
  await save('ch', c); await chaosRoster('ch');
}
const tombHex = () => map().secret?.tomb;
// Склеп (имитация): на 50-м ходу ведущий вскрывает. Любая фракция (и орки, и Хаос) ведёт армию к склепу;
// дошедшая армия — вылазка героев против НПС: 60% успех → артефакт у армии, провал → герои погибли, фракция 10 ходов не может снова.
async function tombRaid() {
  const t = map().turn; if (tomb.opened || (process.env.RESEARCH ? !Object.keys(tomb.found).length : t < Number(process.env.TOMB_TURN || 50))) return;
  tomb.opened = true; tomb.result = `т${t}: склеп найден, гонка`;
}
async function carryArtifact() {
  if (!tomb.opened) return;
  const fin = map().finale || {}; if (fin.evacuated) return;
  const c = fin.artifact?.carrier;
  if (c && tomb.lastCarrier !== c.jid) { tomb.lastCarrier = c.jid; (tomb.carriers ??= []).push(journals.get(c.jid)?.name); }
  if (c && !tomb.took) { tomb.took = map().turn; tomb.result += `; т${map().turn}: ${journals.get(c.jid)?.name} — герои вынесли артефакт`; }
  if (!c) { // 0.113.0: взлом склепа армией (strategy/breach.mjs ведёт счёт сам); боты ведут армии к склепу и держат точку
    const b = fin.breach, ins = fin.inside;
    if (b && !tomb.bStart) { tomb.bStart = map().turn; tomb.result += `; т${map().turn}: ${journals.get(b.holder)?.name} — начали взлом`; }
    if (ins && tomb.inside !== ins.jid) { tomb.inside = ins.jid; tomb.result += `; т${map().turn}: ${journals.get(ins.jid)?.name} — в склепе`; }
    for (const [j] of F) { if (process.env.RESEARCH && !tomb.found[j] && !(b && tomb.revealed)) continue;
      if (force(j).armies.some(a => a.hex === tombHex() && a.units.some(alive))) continue; // держим точку
      const a = force(j).armies.filter(x => x.units.some(alive) && !x.engaged).sort((x, y) => H.distance(map().grid, x.hex, tombHex()) - H.distance(map().grid, y.hex, tombHex()))[0];
      if (a && H.distance(map().grid, a.hex, tombHex()) <= 20) await route(j, a, tombHex()); }
    if (ins) tomb.revealed = true;
    return;
  }
  if (c.kind !== 'army') return;
  const base = map().regions.find(r => r.owner === c.jid && r.building === 'base'); const a = force(c.jid).armies.find(x => x.id === c.id);
  const why = k => { const st = ((stats.carry ??= {})[journals.get(c.jid)?.name] ??= {}); st[k] = (st[k] || 0) + 1; };
  if (!base) return why('нет базы'); if (!a) return why('нет армии-носителя'); if (a.engaged) return why('в бою');
  if (a.hex === base.capital) { if (await req('evacuate', { jid: c.jid }, uOf(c.jid))) stats.winner = `${journals.get(c.jid).name}: артефакт вывезен на ходу ${map().turn}`; else why('эвакуация отказана'); return; }
  if (a.ambush) { why('снял засаду'); await req('ambushOff', { jid: c.jid, armyId: a.id }, uOf(c.jid)); } // 0.113.1: носитель сначала снимает засаду
  const p = M.planRoute(map(), a, a.hex, base.capital); if (!p?.length) return why('нет пути');
  const ok = await req('order', { jid: c.jid, armyId: a.id, path: p.map(s => s.hex ?? s) }, uOf(c.jid)); why(ok ? 'идёт' : 'приказ отклонён');
  (stats.carryDist ??= []).push(H.distance(map().grid, a.hex, base.capital));
}
// Охота за носителем: армии остальных идут к его гексу.
async function hunt(j) {
  const c = map().finale?.artifact?.carrier; if (!c || c.kind !== 'army' || c.jid === j) return false;
  const tgt = force(c.jid).armies.find(x => x.id === c.id); if (!tgt) return false;
  for (const a of force(j).armies) { if (!a.units?.some(alive) || a.engaged || a.order?.path?.length) continue; if (H.distance(map().grid, a.hex, tgt.hex) > 12) continue;
    const p = M.planRoute(map(), a, a.hex, tgt.hex); if (p?.length) await req('order', { jid: j, armyId: a.id, path: p.map(s => s.hex ?? s) }, uOf(j)); }
  return true;
}
const rows = [];
function metric() { const m = map(), row = { t: m.turn };
  for (const [j, name] of F) { const f = force(j); row[name] = `${m.regions.filter(r => r.owner === j).length}р ${f.armies.reduce((s, a) => s + a.units.filter(alive).length, 0)}о ${Math.round(f.armies.reduce((s, a) => s + armyStr(a), 0))}с · ${cur(j)} · рез ${G.barracksOf(data(j)).reserve.length}`; }
  rows.push(row); }
for (let i = 0; i < TURNS && !stats.winner; i++) {
  for (const [j] of F) { await economy(j); }
  await carryArtifact();
  for (const [j] of F) { await hunt(j); await moveArmies(j); }
  await carryArtifact();
  await req('resolveTurn', {});
  await (process.env.ENGINE ? battlesEngine() : battles()); await researchTurn(); await chaosMissions(); await tombRaid();
  const t = map().turn;
  if (t % 10 === 0 && Number(process.env.TOPUP)) { const n = Number(process.env.TOPUP); const o = structuredClone(data('ork')); o.resources.teeth += n; o.resources.orkMetal += n; await save('ork', o); const c = structuredClone(data('ch')); c.resources.sacrifices += n; c.resources.chaosMetal += n; await save('ch', c); }
  if (t % 10 === 0) { const o = structuredClone(data('ork')); o.orkMechanics.waaaghLevel = Math.min(10, o.orkMechanics.waaaghLevel + 1); await save('ork', o);
    const c = structuredClone(data('ch')); c.chaosMechanics.taintLevel = Math.min(10000, Math.floor(c.chaosMechanics.taintLevel / 1000) * 1000 + 1000);
    // Благосклонность богов: +1 раз в 10 ходов (к 100-му ходу 10 из 12): Кхорн, Тзинч, Нургл до 3, затем Слаанеш.
    if (process.env.FAVOR !== '0') { const fav = c.chaosMechanics.godFavors ||= {}; const god = ['khorne', 'tzeentch', 'nurgle', 'slaanesh'].find(g => (fav[g] || 0) < 3); if (god) fav[god] = (fav[god] || 0) + 1;
      const b = G.barracksOf(c); const melee = id => (Number(G.templateById(id)?.weapon?.range) || 1) <= 1;
      for (const ds of b.designs) { const pref = melee(ds.templateId) ? ['khorne', 'slaanesh', 'nurgle', 'tzeentch'] : ['tzeentch', 'nurgle', 'khorne', 'slaanesh']; ds.blessing = pref.find(g => (fav[g] || 0) > 0) || null; } }
    await save('ch', c); await chaosRoster('ch'); }
  for (const [j] of F) { const b0 = (stats.base0 ??= {})[j] ??= map().regions.find(r => r.owner === j && r.building === 'base')?.id; if (!map().regions.some(r => r.owner === j && r.building === 'base') && !(stats.baseLost ??= {})[j]) { const by = map().regions.find(r => r.id === b0)?.owner; stats.baseLost[j] = t + ':' + (by ? journals.get(by)?.name : '-') + ':' + force(j).armies.reduce((s, a) => s + (a.units?.filter(alive).length || 0), 0); } }
  for (const [j] of F) { const n = force(j).armies.reduce((s, a) => s + a.units.filter(alive).length, 0), rg = map().regions.filter(r => r.owner === j).length; (stats.peak ??= {})[j] = Math.max(stats.peak[j] || 0, n); if (!n && !rg && !(stats.deadAt ??= {})[j]) stats.deadAt[j] = t; }
  if (process.env.DIST && !stats.dist && (stats.dist = 1)) { const bs = F.map(([j]) => [j, map().regions.find(r => r.owner === j && r.building === 'base')?.capital]); process.stdout.write('DIST ' + bs.map(([a, x]) => a + ':' + bs.filter(([b]) => b !== a).map(([b, y]) => b + H.distance(map().grid, x, y)).join(',')).join(' | ') + '\n'); }
  for (const r of map().regions) if (r.building === 'auspex' && r.owner) (stats.auspexHeld ??= {})[r.owner] = (stats.auspexHeld[r.owner] || 0) + 1;
  if (t % 10 === 0 || t === 2) metric();
}
metric();
const last = chat.filter(c => /Осталась одна фракция|Артефакт вывезен/.test(c.content || '')).map(c => c.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
const surv = {}; for (const [j, name] of F) { const f = force(j); surv[name] = { units: f.armies.reduce((s, a) => s + a.units.filter(alive).length, 0), regions: map().regions.filter(r => r.owner === j).length, deadAt: stats.deadAt?.[j] ?? null, peak: stats.peak?.[j] || 0 }; }
const txt = chat.map(c => String(c.content || '')).join('\n'), sum = re => [...txt.matchAll(re)].reduce((s, m) => s + Number(m[1]), 0);
const econ = { ritual: sum(/Ритуал: \d+ колонн\(ы\) пленных принесены в жертву — \+(\d+)/g), freed: (txt.match(/освободили|освобождена/g) || []).length, refund: sum(/вернули 20% стоимости — \+(\d+) жертв/g), brawl: sum(/хиты −50%, \+(\d+) зубов/g) };
if (worker) await worker.terminate();
const income = Object.fromEntries(F.map(([j, n]) => [n, stats.spent[j] || 0]));
if (process.env.BRIEF) { console.log(JSON.stringify({ carry: stats.carry || {}, carryLog: (stats.carryDist || []).slice(-40), fb: stats.fb || {}, carriers: tomb.carriers || [], baseLost: Object.fromEntries(Object.entries(stats.baseLost || {}).map(([j, t]) => [journals.get(j).name, t])), engine: stats.engine, tpl: stats.tpl, exch: Object.fromEntries(Object.entries(stats.exch).map(([j, v]) => [journals.get(j).name, v])), spent: income, econ, end: map().turn, winner: stats.winner ? stats.winner.split(':')[0] : null, tomb: tomb.result, raids: tomb.raids, found: Object.fromEntries(Object.entries(tomb.found).map(([j, t]) => [journals.get(j).name, t])), theft: stats.theft, missions: stats.missions, ratStrikes: stats.ratStrikes || 0, ambush: stats.ambushBattles || 0, dos: stats.dos, auspexRaid: stats.auspexRaid || 0, auspexHeld: stats.auspexHeld || {}, sigHeroes: stats.heroes, auspex: stats.auspex || {}, errors: stats.errors, chaosAi: { tomb: stats.chTomb || 0, carrier: stats.chAim || 0, hunt: stats.chHunt || 0, strike: stats.chStrike || 0 }, starts: stats.starts, garrisons: Object.fromEntries(F.map(([j, n]) => [n, map().regions.filter(r => r.owner === j).reduce((t, r) => t + (r.garrison?.units?.filter(alive).length || 0), 0)])), exchange: stats.exchange || 0, ambushSet: stats.ambushSet || 0, carreonSpots: stats.spots || 0, battles: stats.battles, surv })); process.exit(0); }
console.log(JSON.stringify({ engine: stats.engine, rows, battles: stats.battles, tomb: tomb.result, winner: stats.winner || null, signals: last, errors: stats.errors, spent: stats.spent, logTail: stats.log.slice(-12), logHead: stats.log.slice(0, 8) }, null, 1));
