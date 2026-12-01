import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  a,
  b,
  W,
  gm,
  player,
  docs,
  queue,
  cards,
  patch,
  callbacks,
} from "./helpers/equipment-world.mjs";
import {
  requestFormation,
  requestJoinCombat,
  requestInitiative,
  handleInitiativeRequest,
  initializeInitiative,
} from "../character/scripts/initiative.mjs";
const collection = (rows) =>
  Object.assign(rows, {
    get(id) {
      return this.find((c) => c.id === id);
    },
  });
let combat;
function member(actor, id, initiative = null) {
  return {
    id,
    actor,
    actorId: actor.id,
    name: actor.name,
    initiative,
    flags: { koronus: {} },
    getFlag(ns, k) {
      return this.flags[ns]?.[k];
    },
    async setFlag(ns, k, v) {
      this.flags[ns][k] = structuredClone(v);
    },
    async unsetFlag(ns, k) {
      delete this.flags[ns][k];
    },
    async update(p) {
      patch(this, p);
    },
  };
}
function request(type, extra = {}, author = gm) {
  return {
    author,
    flags: {
      koronus: {
        initiativeRequest: {
          type,
          combatId: combat.id,
          actorUuid: a.uuid,
          choice: "agility",
          ...extra,
        },
      },
    },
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
}
class NativeCombat {
  async rollInitiative(ids) {
    this.received = ids;
    for (const id of ids) this.combatants.get(id).initiative = 9;
    return this;
  }
  getFlag() {}
}
CONFIG.Combat = { documentClass: NativeCombat };
initializeInitiative();
const offers = () =>
  cards.filter((m) => m.getFlag("koronus", "initiativeOffer"));
const choose = (offer, choice = "formation") =>
  request("choose", { ...offer, choice, formationBonus: offer.formation });
beforeEach(() => {
  a.type = "acolyte";
  b.type = "npc";
  delete a.token;
  delete b.token;
  a.flags.koronus.talents = { formation: { name: "Боевое построение" } };
  a.system.characteristics.intelligence.base = 50;
  game.user = gm;
  game.journal = [
    { id: "f", getFlag: () => ({ leaderActorId: a.id, crewActorIds: [b.id] }) },
  ];
  combat = {
    id: "formation",
    round: 0,
    turn: 0,
    started: false,
    combatants: collection([member(a, "ca"), member(b, "cb")]),
    get turns() {
      return this.combatants;
    },
    get combatant() {
      return this.turns[this.turn];
    },
    getFlag() {},
    async unsetFlag() {},
    async update(p) {
      patch(this, p);
    },
    async createEmbeddedDocuments(type, rows) {
      const added = rows.map((data) => ({
        ...member(
          docs.get("Actor." + data.actorId),
          "new" + this.combatants.length,
        ),
        ...data,
      }));
      this.combatants.push(...added);
      return added;
    },
  };
  for (const c of combat.combatants) c.parent = combat;
  game.combat = combat;
  game.combats = new Map([[combat.id, combat]]);
  game.messages = cards;
  ChatMessage.create = async (data) => {
    const m = {
      ...data,
      author: game.user,
      flags: data.flags || {},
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
    };
    cards.push(m);
    return m;
  };
  Roll.prototype.toMessage = async () => {};
});
test("offer works before combat starts and before any die: PC owner chooses, NPC offer goes to GM", async () => {
  await requestFormation(a);
  assert.equal(offers().length, 2);
  assert.deepEqual(
    offers().map((m) => m.whisper),
    [[player.id], [gm.id]],
  );
  assert.equal(queue.length, 0);
  for (const c of combat.combatants) {
    assert.equal(c.initiative, null);
    assert.equal(c.getFlag("koronus", "initiativePending").formation, 5);
  }
  const npc = offers().find(
    (m) => m.getFlag("koronus", "initiativeOffer").actorUuid === b.uuid,
  );
  queue.push(11);
  await handleInitiativeRequest(
    choose(npc.getFlag("koronus", "initiativeOffer")),
  );
  assert.equal(combat.combatants[1].initiative, 11);
  assert.equal(
    combat.combatants[1].getFlag("koronus", "initiativeSource").bonus,
    5,
  );
  assert.equal(combat.combatants[0].initiative, null);
});
test("formation keeps recipient's Paranoia and never transfers donor's bonus", async () => {
  a.flags.koronus.talents.paranoia={name:'Паранойя'};
  b.flags.koronus.talents={paranoia:{name:'Паранойя'}};
  await requestFormation(a);
  const npc=offers().find(m=>m.getFlag('koronus','initiativeOffer').actorUuid===b.uuid);
  assert.equal(npc.getFlag('koronus','initiativeOffer').formation,5);
  assert.equal(npc.getFlag('koronus','initiativeOffer').formationTotal,7);
  queue.push(11);
  await handleInitiativeRequest(choose(npc.getFlag('koronus','initiativeOffer')));
  assert.equal(combat.combatants[1].getFlag('koronus','initiativeSource').bonus,7);
  assert.equal(combat.combatants[1].initiative,11);
});
test("sheet join creates actor-backed participant without token or initiative, idempotently", async () => {
  combat.combatants = collection([]);
  game.user = player;
  const msg = await requestJoinCombat(a);
  assert.equal(msg.getFlag("koronus", "initiativeRequest").type, "join");
  game.user = gm;
  await Promise.all([
    W.serial(() => handleInitiativeRequest(msg)),
    W.serial(() => handleInitiativeRequest(request("join"))),
  ]);
  assert.equal(combat.combatants.length, 1);
  assert.equal(combat.combatants[0].actorId, a.id);
  assert.equal(combat.combatants[0].initiative, null);
  assert.equal(combat.combatants[0].tokenId, undefined);
  assert.equal(queue.length, 0);
});
test("offering automatically joins only source without rolling; faction actors outside combat stay out", async () => {
  combat.combatants = collection([]);
  await requestFormation(a);
  assert.equal(combat.combatants.length, 1);
  assert.equal(combat.combatants[0].actor, a);
  assert.equal(combat.combatants[0].initiative, null);
  assert.equal(offers().length, 1);
});
test("player proposal uses the same GM path and can join unrolled source", async () => {
  combat.combatants = collection([member(b, "cb")]);
  game.user = player;
  const msg = await requestFormation(a);
  assert.equal(msg.getFlag("koronus", "initiativeRequest").type, "propose");
  game.user = gm;
  await handleInitiativeRequest(msg);
  assert.equal(combat.combatants.length, 2);
  assert.equal(offers().length, 2);
  assert.equal(combat.combatants.find((c) => c.actor === a).initiative, null);
});
test("synthetic NPC token inherits faction of base actor", async () => {
  const tokenActor = {
    ...b,
    id: "synthetic",
    uuid: "Scene.scene.Token.npc",
    token: { actorId: b.id },
  };
  combat.combatants[1].actor = tokenActor;
  await requestFormation(a);
  assert.ok(
    offers().some(
      (m) =>
        m.getFlag("koronus", "initiativeOffer").actorUuid === tokenActor.uuid,
    ),
  );
});
test("already rolled 6/4 are preserved; diagnostic names ordering rather than missing allies", async () => {
  combat.combatants[0].initiative = 6;
  combat.combatants[1].initiative = 4;
  await assert.rejects(() => requestFormation(a), /уже брошена.*до броска/);
  assert.equal(offers().length, 0);
  assert.deepEqual(
    combat.combatants.map((c) => c.initiative),
    [6, 4],
  );
});
test("rolled source can still offer to unrolled ally; existing result is untouched", async () => {
  combat.combatants[0].initiative = 6;
  await requestFormation(a);
  assert.equal(offers().length, 1);
  assert.equal(
    offers()[0].getFlag("koronus", "initiativeOffer").actorUuid,
    b.uuid,
  );
  assert.equal(combat.combatants[0].initiative, 6);
});
test("second proposal does not duplicate invitations or replace pending source", async () => {
  await requestFormation(a);
  const pending = combat.combatants[0].getFlag("koronus", "initiativePending");
  await assert.rejects(() => requestFormation(a), /ожидает выбора/);
  assert.equal(offers().length, 2);
  assert.deepEqual(
    combat.combatants[0].getFlag("koronus", "initiativePending"),
    pending,
  );
});
test("pending initiative can be chosen from sheet/HUD instead of requiring chat search", async () => {
  await requestFormation(a);
  let dialog;
  foundry.applications = {
    api: {
      DialogV2: {
        input: async (options) => {
          dialog = options;
          return { choice: "formation" };
        },
      },
    },
  };
  game.user = player;
  await requestInitiative(a);
  const msg = cards.at(-1);
  assert.match(dialog.content, /1к10 \+ 5/);
  assert.equal(msg.getFlag("koronus", "initiativeRequest").type, "choose");
  game.user = gm;
  queue.push(12);
  await handleInitiativeRequest(msg);
  assert.equal(combat.combatants[0].initiative, 12);
  assert.equal(
    combat.combatants[0].getFlag("koronus", "initiativePending"),
    undefined,
  );
});
test("personal bonus remains an option and duplicate choices cannot reroll result", async () => {
  await requestFormation(a);
  const offer = offers()[0].getFlag("koronus", "initiativeOffer");
  queue.push(9);
  const msg = choose(offer, "agility");
  await handleInitiativeRequest(msg);
  await handleInitiativeRequest(msg);
  await handleInitiativeRequest(choose(offer));
  assert.equal(combat.combatants[0].initiative, 9);
  assert.equal(
    combat.combatants[0].getFlag("koronus", "initiativeSource").bonus,
    4,
  );
  assert.equal(queue.length, 0);
});
test("stale combat, forged formation number and mismatched actor cannot alter initiative", async () => {
  await requestFormation(a);
  const offer = offers()[0].getFlag("koronus", "initiativeOffer");
  await handleInitiativeRequest(
    request("choose", { ...offer, choice: "formation", formationBonus: 99 }),
  );
  assert.equal(combat.combatants[0].initiative, null);
  await assert.rejects(
    () =>
      handleInitiativeRequest(
        request("choose", {
          ...offer,
          actorUuid: b.uuid,
          choice: "formation",
          formationBonus: offer.formation,
        }),
      ),
    /не соответствует/,
  );
  game.combat = { id: "new" };
  await assert.rejects(
    () => handleInitiativeRequest(request("propose")),
    /больше не выбран/,
  );
  assert.equal(combat.combatants[0].initiative, null);
});
test("user account membership alone is not actor membership and gets specific explanation", async () => {
  game.journal = [
    {
      id: "f",
      getFlag: () => ({ userIds: [gm.id, player.id], crewActorIds: [] }),
    },
  ];
  await assert.rejects(() => requestFormation(a), /капитана.*свиты/);
});
test("pending proposal does not block rolling unaffected enemy and null initiative never enters tie group", async () => {
  combat.combatants[1].flags.koronus.initiativeSource = { base: 9 };
  combat.combatants[1].initiative = null;
  queue.push(9);
  await handleInitiativeRequest(request("roll"));
  assert.equal(combat.combatants[0].initiative, 9);
  assert.equal(combat.combatants[1].initiative, null);
  assert.equal(queue.length, 0);
});

test("native bulk roll leaves pending formation choices untouched", async () => {
  const native = new NativeCombat();
  native.id = "native";
  native.combatants = combat.combatants;
  await native.combatants[0].setFlag("koronus", "initiativePending", {
    id: "pending",
  });
  await native.rollInitiative(["ca", "cb"]);
  assert.deepEqual(native.received, ["cb"]);
  assert.equal(native.combatants[0].initiative, null);
  assert.equal(native.combatants[1].initiative, 9);
});
test("clearing initiative drops old source/pending and refreshes open character sheet without reopening closed sheets", async () => {
  const c = combat.combatants[0];
  c.flags.koronus.initiativeSource = { base: 6 };
  c.flags.koronus.initiativePending = { id: "old" };
  let rendered = 0;
  a.apps = {
    open: {
      rendered: true,
      render() {
        rendered++;
      },
    },
    closed: {
      rendered: false,
      render() {
        throw Error("closed sheet opened");
      },
    },
  };
  for (const cb of callbacks.get("updateCombatant") || [])
    await cb(c, { initiative: null }, {}, gm.id);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(c.getFlag("koronus", "initiativeSource"), undefined);
  assert.equal(c.getFlag("koronus", "initiativePending"), undefined);
  assert.equal(rendered, 1);
});
