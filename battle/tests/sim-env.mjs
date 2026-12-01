// Имитация Foundry для прогонов боя в node: сцена с гексовой сеткой, токены, актёры, флаги, кубы, хуки.
// Ведущий исполняет приказы игрока через хук createChatMessage — тот же путь, что в игре.
const SQ3 = Math.sqrt(3);
const clone = v => (v === undefined ? v : structuredClone(v));
const getProp = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setProp = (o, path, v) => { const ks = path.split('.'); let a = o; for (const k of ks.slice(0, -1)) a = a[k] ??= {}; a[ks.at(-1)] = v; return true; };
const hasProp = (o, path) => getProp(o, path) !== undefined;

class Coll extends Map {
  [Symbol.iterator]() { return this.values(); }
  get contents() { return [...this.values()]; }
  filter(f) { return this.contents.filter(f); } find(f) { return this.contents.find(f); }
  some(f) { return this.contents.some(f); } map(f) { return this.contents.map(f); }
  get size() { return super.size; }
}
const flagged = target => Object.assign(target, {
  flags: target.flags || {},
  getFlag(scope, key) { return clone(getProp(this.flags, `${scope}.${key}`)); },
  async setFlag(scope, key, value) { setProp(this.flags, `${scope}.${key}`, clone(value)); return this; },
  async unsetFlag(scope, key) { const s = this.flags[scope]; if (s) delete s[key]; return this; },
});

/** Гексы «острым верхом» в осевых координатах; смещение {i:r, j:q}. */
export class HexGrid {
  constructor(size = 100) { this.size = size; this.sizeX = size; this.sizeY = size; this.isHexagonal = true; this.isGridless = false; }
  center(q, r) { return { x: this.size * (q + r / 2) + 500, y: this.size * (SQ3 / 2) * r + 500 }; }
  pointToCube(p) { const r = (p.y - 500) / (this.size * SQ3 / 2), q = (p.x - 500) / this.size - r / 2; return { q, r, s: -q - r }; }
  cubeToOffset(c) { return { i: c.r, j: c.q }; }
  getCenterPoint(o) { return this.center(o.j, o.i); }
  getTopLeftPoint(o) { const c = this.center(o.j, o.i); return { x: c.x - this.size / 2, y: c.y - this.size / 2 }; }
  getOffset(p) { const c = this.pointToCube(p), rq = Math.round(c.q), rr = Math.round(c.r); return { i: rr, j: rq }; }
  getVertices(o) { const c = this.getCenterPoint(o), R = this.size / SQ3; return [...Array(6)].map((_, k) => ({ x: c.x + R * Math.cos(Math.PI / 6 + k * Math.PI / 3), y: c.y + R * Math.sin(Math.PI / 6 + k * Math.PI / 3) })); }
  getAdjacentOffsets(o) { return [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]].map(([dq, dr]) => ({ i: o.i + dr, j: o.j + dq })); }
}

export function makeEnv({ seed = 1 } = {}) {
  const hooks = new Map(), notes = [], chat = [];
  const on = (k, f) => hooks.set(k, [...(hooks.get(k) || []), f]);
  const call = (k, ...a) => (hooks.get(k) || []).map(f => f(...a));
  let s = seed >>> 0 || 1;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const queue = [];
  class Roll {
    constructor(f) { this.formula = f; }
    async evaluate() {
      const m = /^(\d*)d(\d+)$/.exec(this.formula.trim()); const n = Number(m?.[1] || 1), d = Number(m?.[2] || 10);
      let t = 0; for (let i = 0; i < n; i++) t += queue.length ? queue.shift() : 1 + Math.floor(rand() * d);
      this.total = t; return this;
    }
  }
  const grid = new HexGrid(100);
  const users = new Coll([['gm', { id: 'gm', isGM: true, active: true, name: 'ГМ' }], ['p1', { id: 'p1', isGM: false, active: true, name: 'Игрок' }], ['p2', { id: 'p2', isGM: false, active: true, name: 'Игрок 2' }]]);
  const actors = new Coll();
  const scene = flagged({ id: 'scene1', name: 'Битва', grid, dimensions: { sceneRect: { x: 0, y: 0, width: 3000, height: 3000 } }, tokens: new Coll(), regions: [], walls: [],
    async createEmbeddedDocuments(type, list) {
      if (type !== 'Token') return [];
      return list.map(d => { const actor = actors.get(d.actorId); const doc = makeTokenDoc(actor, { x: d.x, y: d.y }); scene.tokens.set(doc.id, doc); return doc; });
    }, async deleteEmbeddedDocuments() { return []; },
    async update(ch) { if (ch['background.src']) this.background = { src: ch['background.src'] }; return this; } });
  const tokenObjFor = doc => ({ id: doc.id, document: doc, get actor() { return doc.actor; }, get name() { return doc.name; }, get x() { return doc.x; }, get y() { return doc.y; },
    w: 100, h: 100, get center() { return { x: doc.x + 50, y: doc.y + 50 }; }, isVisible: true, isOwner: true, controlled: false });
  const placeables = () => scene.tokens.contents.map(d => d._obj ||= tokenObjFor(d));
  globalThis.Hooks = { on, once: on, call: (k, ...a) => call(k, ...a), callAll: (k, ...a) => call(k, ...a) };
  globalThis.foundry = {
    utils: { setProperty: setProp, getProperty: getProp, hasProperty: hasProp, deepClone: clone, randomID: () => Math.random().toString(36).slice(2, 12), mergeObject: (a, b) => Object.assign(a, b) },
    applications: { api: { ApplicationV2: class {}, HandlebarsApplicationMixin: B => class extends B {}, DialogV2: {
      confirm: async () => true, input: async () => null, prompt: async () => null,
      wait: async o => o.buttons?.find(b => b.default)?.action ?? o.buttons?.[0]?.action ?? null } },
    apps: { FilePicker: { implementation: { createDirectory: async () => {}, upload: async () => ({ path: 'x.webp' }) } } } },
  };
  globalThis.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 } };
  globalThis.Roll = Roll;
  globalThis.ui = { notifications: { warn: m => notes.push(['warn', m]), info: m => notes.push(['info', m]), error: m => notes.push(['error', m]) } };
  globalThis.ChatMessage = { create: async d => { chat.push(d); if (d.flags?.koronus?.order) { const msg = flagged({ flags: clone(d.flags) }); await Promise.all(call('createChatMessage', msg, {}, 'p1')); } return d; }, getSpeaker: () => ({}) };
  globalThis.game = { user: users.get('gm'), users, actors, socket: {}, koronus: { battle: {} }, settings: { register() {}, get() { return false; } }, keybindings: { register() {} }, scenes: new Coll([['scene1', scene]]), world: { id: 'w' }, combats: new Coll() };
  globalThis.canvas = { ready: false, scene, grid, tokens: { get: id => placeables().find(t => t.id === id), get placeables() { return placeables(); } }, stage: null, dimensions: scene.dimensions };
  globalThis.document ??= { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ getContext: () => null }), addEventListener() {}, removeEventListener() {}, activeElement: null, body: { appendChild() {} } };
  globalThis.window ??= globalThis;

  let nextId = 1, nextTok = 1; const usedIds = new Set();
  function makeTokenDoc(actor, pos) {
    const base = `t${actor.id}`, tid = scene.tokens.get(base) || usedIds.has(base) ? `${base}-${nextTok++}` : base; usedIds.add(tid);
    return flagged({ id: tid, actorId: actor.id, actor, name: actor.name, x: pos.x, y: pos.y, width: 1, height: 1, elevation: 0, parent: scene,
        async update(changes, options = {}) {
          const ok = call('preUpdateToken', this, changes, options, game.user.id);
          if (ok.includes(false)) return null;
          for (const [k, v] of Object.entries(changes)) { if (k === 'flags') continue; if (k.includes('.')) setProp(this, k, v); else this[k] = v; }
          if (changes.flags) for (const [sc, obj] of Object.entries(changes.flags)) for (const [k, v] of Object.entries(obj)) setProp(this.flags, `${sc}.${k}`, clone(v));
          await Promise.all(call('updateToken', this, changes, options, game.user.id)); return this; },
        async delete() { scene.tokens.delete(this.id); } });
  }
  const env = {
    hooks, notes, chat, queue, scene, grid, actors, Roll,
    /** Положить кубы, которые выпадут следующими (по порядку). */
    dice: (...v) => queue.push(...v),
    addUnit(unit, { side, q, r, name }) {
      const id = `a${nextId++}`;
      const actor = flagged({ id, name: name || unit.name || id, img: '', type: 'npc', testUserPermission: () => true,
        async getTokenDocument(d) { return { toObject: () => ({ ...clone(d), actorId: id }) }; } });
      actor.flags.koronus = { unit: clone(unit) };
      actors.set(id, actor);
      const pos = grid.getTopLeftPoint({ i: r, j: q });
      const doc = makeTokenDoc(actor, pos);
      scene.tokens.set(doc.id, doc);
      const roster = scene.getFlag('koronus', 'battleRoster') || { a: [], b: [] };
      roster[side].push(id); scene.flags.koronus.battleRoster = roster;
      return placeables().find(t => t.id === doc.id);
    },
    unit: t => t.actor.getFlag('koronus', 'unit'),
    turn: t => t.document.getFlag('koronus', 'turn'),
    /** Игрок отдаёт приказ ведущему (createChatMessage → processPlayerCommand). */
    async order(action, payload, side = 'a') {
      const msg = flagged({ flags: { koronus: { order: { action, side, sceneId: scene.id, payload } } } });
      await Promise.all(call('createChatMessage', msg, {}, side === 'a' ? 'p1' : 'p2'));
      await env.settle();
    },
    /** Дождаться очереди приказов ведущего и отложенных хуков. */
    async settle() { const { inScene } = await import('../../core/scene-context.mjs'); for (let i = 0; i < 3; i++) { await inScene(scene, () => {}); await new Promise(r => setTimeout(r, 0)); } },
    log: () => (scene.getFlag('koronus', 'battleEvents') || []).map(e => `${e.title}: ${e.summary}`),
  };
  return env;
}

/** Начать бой: две стороны, игрок p1 — сторона a, ходит a, раунд 1. */
export async function startBattle(env, { a = 'rt1', b = 'orks' } = {}) {
  const s = env.scene;
  await s.setFlag('koronus', 'battleSetup', { sides: { a: { faction: a, userId: 'p1', name: 'Династия' }, b: { faction: b, userId: 'p2', name: 'Орки' } },
    activeSide: 'a', initiative: { winner: 'a' }, battleId: 'b1', sideActivations: { a: 1, b: 0 }, ready: { a: true, b: true } });
  await s.setFlag('koronus', 'battleActive', true);
  await s.setFlag('koronus', 'round', 1);
}
