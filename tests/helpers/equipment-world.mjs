import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { explorer } from "../../core/catalog.mjs";
import {
  cleanEquipment,
  toggleFeature,
  equipment,
  featureEffects,
  modifiersFor,
  requireResolved,
  effectiveStat,
  effectiveArmor,
  protectionFor,
  movement,
  detectionAllowed,
  environment,
} from "../../features/model.mjs";
import {
  evaluateCondition,
  rollModifiers,
} from "../../features/conditions.mjs";
import { FEATURES, FEATURE_BY_ID } from "../../features/catalog.mjs";
import {
  newWeapon,
  emptyCombat,
  handsRequired,
  changeWeaponHands,
} from "../../character/scripts/combat.mjs";
const callbacks = new Map(),
  docs = new Map(),
  queue = [],
  cards = [],
  fx = [];
let seq = 0;
globalThis.Hooks = {
  once: (k, f) => callbacks.set(k, [...(callbacks.get(k) || []), f]),
  on: (k, f) => callbacks.set(k, [...(callbacks.get(k) || []), f]),
};
globalThis.CONFIG = {
  statusEffects: [],
  Canvas: { visionModes: { lightAmplification: {}, darkvision: {} } },
};
const gm = { id: "gm", isGM: true, active: true },
  player = { id: "p", isGM: false, active: true };
const users = Object.assign([gm, player], {
  activeGM: gm,
  get: (id) => (id === "gm" ? gm : player),
});
globalThis.game = {
  user: gm,
  users,
  time: {
    worldTime: 0,
    advance: async (n) => {
      game.time.worldTime += n;
    },
  },
  settings: { register() {}, get: () => false },
  socket: { emit: (_c, p) => fx.push(p), on() {} },
  actors: [],
  scenes: [],
  combat: null,
};
globalThis.canvas = { ready: false };
globalThis.ui = {
  notifications: {
    warn() {},
    info() {},
    error(m) {
      throw Error(m);
    },
  },
};
globalThis.fromUuid = async (u) => docs.get(u);
globalThis.foundry = {
  utils: {
    escapeHTML: String,
    randomID: () => String(++seq),
    deepClone: structuredClone,
  },
};
globalThis.ChatMessage = {
  getSpeaker: ({ actor } = {}) => ({ actor: actor?.id }),
  create: async (data) => {
    cards.push(data);
    return data;
  },
};
globalThis.Roll = class {
  constructor(f) {
    this.formula = f;
  }
  async evaluate() {
    const v = queue.shift();
    assert.notEqual(v, undefined, "Unexpected roll " + this.formula);
    this.total = v;
    this.dice = [{ results: [{ result: Math.min(10, v) }] }];
    return this;
  }
};
function patch(o, p) {
  for (const [key, v] of Object.entries(p)) {
    const parts = key.split("."),
      last = parts.pop();
    let at = o;
    for (const k of parts) at = at[k] ??= {};
    if (last.startsWith("-=")) delete at[last.slice(2)];
    else at[last] = structuredClone(v);
  }
}
function makeActor(id) {
  const a = {
    id,
    name: id,
    uuid: "Actor." + id,
    documentName: "Actor",
    system: explorer(),
    items: Object.assign([], {
      get(id) {
        return this.find((i) => i.id === id);
      },
    }),
    flags: { koronus: { combatData: emptyCombat() } },
    effects: [],
    isOwner: true,
    owner: "p",
    get statuses() {
      return new Set(
        this.effects.filter((e) => !e.disabled).flatMap((e) => [...e.statuses]),
      );
    },
    getFlag(ns, k) {
      return this.flags[ns]?.[k];
    },
    async setFlag(ns, k, v) {
      this.flags[ns] ??= {};
      this.flags[ns][k] = structuredClone(v);
    },
    async update(p) {
      patch(this, p);
    },
    testUserPermission: (u) => u.id === "gm" || u.id === "p",
    getActiveTokens() {
      return [];
    },
    async createEmbeddedDocuments(type, rows) {
      const result = [];
      for (const row of rows) {
        if (type === "ActiveEffect") {
          const e = {
            ...structuredClone(row),
            id: "e" + ++seq,
            statuses: new Set(row.statuses),
            getFlag(ns, k) {
              return this.flags?.[ns]?.[k];
            },
            async update(p) {
              patch(this, p);
            },
          };
          this.effects.push(e);
          result.push(e);
        } else {
          const i = {
            ...structuredClone(row),
            id: "i" + ++seq,
            documentName: "Item",
            parent: this,
            isOwner: true,
            getFlag(ns, k) {
              return this.flags?.[ns]?.[k];
            },
            async update(p) {
              patch(this, p);
            },
            async delete() {
              this.parent.items.splice(this.parent.items.indexOf(this), 1);
            },
          };
          i.uuid = this.uuid + ".Item." + i.id;
          this.items.push(i);
          docs.set(i.uuid, i);
          result.push(i);
        }
      }
      return result;
    },
    async deleteEmbeddedDocuments(type, ids) {
      if (type === "ActiveEffect")
        this.effects = this.effects.filter((e) => !ids.includes(e.id));
    },
  };
  for (const c of Object.values(a.system.characteristics)) c.base = 40;
  a.system.wounds = { value: 100, max: 100 };
  docs.set(a.uuid, a);
  game.actors.push(a);
  return a;
}
let a, b, scene, ta, tb;
function makeToken(actor, id, x) {
  const t = {
    id,
    uuid: "Scene.s.Token." + id,
    actor,
    x,
    y: 0,
    width: 1,
    height: 1,
    elevation: 0,
    disposition: id === "a" ? 1 : -1,
    parent: scene,
    flags: { koronus: {} },
    sight: { enabled: true, visionMode: "basic" },
    light: { bright: 0, dim: 0 },
    getFlag(ns, k) {
      return this.flags[ns]?.[k];
    },
    async setFlag(ns, k, v) {
      this.flags[ns][k] = v;
    },
    async update(p) {
      patch(this, p);
    },
  };
  scene.tokens.push(t);
  actor.token = t;
  docs.set(t.uuid, t);
  return t;
}
function gear(actor, id, extra = {}) {
  const d = FEATURE_BY_ID[id];
  let raw = cleanEquipment({
    id: "g" + ++seq,
    name: d.name,
    category: d.category === "drug" ? "drug" : "wearable",
    equipped: true,
    carried: true,
    active: true,
    damaged: false,
    resourceTime: game.time.worldTime,
    features: [],
    ...extra,
  });
  raw = toggleFeature(raw, id);
  raw.ref = "legacy:" + raw.id;
  actor.flags.koronus.combatData.gear.push(raw);
  return raw;
}
const R = await import("../../features/runtime.mjs");
const W = await import("../../weapons/runtime.mjs");
const { hasCondition, condition, canAct } = await import(
  "../../weapons/states.mjs"
);
for (const f of callbacks.get("init") || []) f();
beforeEach(() => {
  docs.clear();
  queue.length = cards.length = fx.length = 0;
  game.actors = [];
  game.scenes = [];
  game.combat = null;
  game.time.worldTime = 0;
  game.user = gm;
  scene = {
    id: "s",
    name: "Scene",
    width: 20000,
    height: 20000,
    grid: { size: 100, distance: 1, units: "м" },
    environment: { darknessLevel: 0.5 },
    tokens: [],
    walls: [],
    regions: [],
    flags: { koronus: { environment: {} } },
    getFlag(ns, k) {
      return this.flags[ns]?.[k];
    },
    templates: [],
    async createEmbeddedDocuments(type, rows) {
      this.templates.push(...rows);
      return rows;
    },
  };
  game.scenes.push(scene);
  game.scenes.get = (id) => (id === "s" ? scene : null);
  a = makeActor("a");
  b = makeActor("b");
  ta = makeToken(a, "a", 0);
  tb = makeToken(b, "b", 500);
});
const log = () => W.createEventLog();
const act = (item, operation, extra = {}) =>
  R.equipmentAction(
    a,
    { item: item?.ref, operation, ...extra },
    "ev" + ++seq,
    gm,
  );

export {
  callbacks,
  a,
  b,
  scene,
  ta,
  tb,
  gear,
  act,
  log,
  R,
  W,
  queue,
  cards,
  fx,
  gm,
  player,
  makeActor,
  makeToken,
  docs,
  patch,
};
