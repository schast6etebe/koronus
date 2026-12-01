import test from 'node:test';
import assert from 'node:assert/strict';
import { battleSnapshot, battleSpoils } from '../spoils.mjs';
import * as SP from '../spoils.mjs';
import { killReward, templatePrice, vehicleTier, isRegularTpl } from '../../battle/scripts/unit-value.mjs';
import { ALL_ROSTER_BY_ID as T } from '../../battle/scripts/roster.mjs';
import { supplyWindow, nextSupplyTurn, factionIncome, cycleIncome } from '../turn.mjs';

test('цены шаблонов (0.104.0) и трофеи по таблице ведущего', () => {
  assert.equal(templatePrice(T['rt-guard']), 20); assert.equal(templatePrice(T['rt-heavy']), 25); assert.equal(templatePrice(T['rt-russ']), 350);
  assert.equal(templatePrice(T['astartes-tactical']), 25, 'космодесант — не обычная гвардия');
  assert.equal(templatePrice(T['ork-deff-dread']), 180); assert.equal(templatePrice(T['chaos-soulgrinder']), 480, 'тяжёлый шагоход: 1200 × 0,4');
  assert.ok(isRegularTpl(T['chaos-cultist'])); assert.ok(!isRegularTpl(T['chaos-space-marine']));
  assert.deepEqual([vehicleTier(T['rt-chimera']), vehicleTier(T['rt-russ']), vehicleTier(T['rt-baneblade']), vehicleTier(T['ork-gargant'])], [200, 350, 1200, 4000]);
  assert.deepEqual(killReward(T['rt-russ']), { blood: 20, metal: 35 });
  assert.deepEqual(killReward(T['ork-boyz']), { blood: 10, metal: 0 });
});

test('трофеи: только уничтоженные; победа и ничья — полностью, поражение — половина', () => {
  const u = (id, tid, hp = 10) => ({ id, templateId: tid, hp, status: 'active' });
  const forces = [
    { jid: 'ork', armies: [{ id: 'a1', units: [u('o1', 'ork-boyz'), u('o2', 'ork-nobz')] }] },
    { jid: 'rt', armies: [{ id: 'b1', units: [u('g1', 'rt-guard'), u('g2', 'rt-heavy'), u('t1', 'rt-russ')] }] },
  ];
  const map = { regions: [] }, battle = { sides: [{ jid: 'ork', armies: ['a1'] }, { jid: 'rt', armies: ['b1'] }] };
  const before = battleSnapshot(map, battle, forces);
  forces[1].armies[0].units = [forces[1].armies[0].units[1]]; // гвардия и танк уничтожены
  forces[0].armies[0].units = [forces[0].armies[0].units[0]]; // нобы уничтожены
  const tpl = id => T[id];
  const win = battleSpoils(map, battle, forces, before, { winner: 'ork', who: j => j === 'ork', tpl });
  assert.deepEqual(win, { ork: { blood: 30, metal: 35, count: 2 } });
  const lose = battleSpoils(map, battle, forces, before, { winner: 'rt', who: j => j === 'ork', tpl });
  assert.deepEqual(lose, { ork: { blood: 15, metal: 17, count: 2 } });
  assert.deepEqual(battleSpoils(map, battle, forces, before, { winner: '', who: () => false, tpl }), {});
});

test('поставка вольникам: 200 раз в цикл, закупка только в ход поставки; регионы не дают', () => {
  assert.ok(supplyWindow(1, 10)); assert.ok(!supplyWindow(5, 10)); assert.ok(supplyWindow(20, 10));
  assert.equal(nextSupplyTurn(5, 10), 10); assert.equal(nextSupplyTurn(10, 10), 20);
  const map = { income: {}, regions: [{ owner: 'x', supply: 25 }] };
  assert.equal(factionIncome(map, 'x', 'rogue-trader'), 200); assert.equal(factionIncome(map, 'x', 'orks'), 0);
  assert.equal(cycleIncome(map, 'x', { income: { x: 200 } }), 200);
  assert.equal(cycleIncome(map, 'x', { broken: true, income: { x: 200 } }), 0);
});
test('потери по фракциям для возврата Хаоса: снимок хранит снаряжение', async () => {
  const { lostUnits } = await import('../spoils.mjs');
  const forces = [{ jid: 'ch', armies: [{ id: 'a', units: [{ id: 'x', templateId: 'chaos-cultist', hp: 5, gear: ['Флак-броня'] }] }] }];
  const battle = { sides: [{ jid: 'ch', armies: ['a'] }] }, map = { regions: [] };
  const before = battleSnapshot(map, battle, forces); forces[0].armies[0].units = [];
  assert.deepEqual(lostUnits(map, battle, forces, before), { ch: [{ id: 'x', jid: 'ch', templateId: 'chaos-cultist', gear: ['Флак-броня'], improvements: [] }] });
});

test('металлолом штурмбоев: +5/+10/+15 за живых, потолок 40', () => {
  assert.equal(SP.orkScrap([{ templateId: 'ork-stormboyz', hp: 3 }, { templateId: 'ork-mek', hp: 1 }, { templateId: 'ork-boyz', hp: 5 }]), 20);
  assert.equal(SP.orkScrap([{ templateId: 'ork-mek', hp: 0 }]), 0);
  assert.equal(SP.orkScrap(Array.from({ length: 5 }, () => ({ templateId: 'ork-mek', hp: 2 }))), 40);
});
