import test from 'node:test';
import assert from 'node:assert/strict';
import { blankMap, growRegions } from '../map.mjs';
import { toIndex } from '../hexgrid.mjs';
import { startConvoy, moveConvoys, ritual, captiveValue, convoyNear, freeConvoy, CONVOY_SPEED } from '../convoy.mjs';

const setup = () => { let map = blankMap({ width: 1200, height: 600, cols: 24 }); const g = map.grid;
  map = growRegions(map, [toIndex(g, 2, 5), toIndex(g, 20, 5)], ['Храм', 'Поле']); map.regions[0].owner = 'ch'; map.regions[0].building = 'base'; return map; };

test('конвой: 20% цены пехоты, идёт к базе по 3 гекса, ритуал забирает дошедших', () => {
  assert.equal(captiveValue([19, 31, 10]), 12);
  const map = setup(), from = map.regions[1].capital;
  const { convoy } = startConvoy(map, { jid: 'ch', hex: from, value: 12 });
  assert.ok(convoy && convoy.path.length > CONVOY_SPEED);
  const len = convoy.path.length; moveConvoys(map, []); assert.equal(map.convoys[0].path.length, len - CONVOY_SPEED);
  for (let i = 0; i < 20 && !map.convoys[0].arrived; i++) moveConvoys(map, []);
  assert.equal(map.convoys[0].hex, map.regions[0].capital);
  assert.deepEqual(ritual(map, 'ch'), { value: 12, count: 1 }); assert.equal(map.convoys.length, 0);
});

test('конвой: армию врага в гексе освобождает, рядом с армией Хаоса — нет; без храмов — жертва сразу', () => {
  const map = setup(), hex = map.regions[1].capital;
  startConvoy(map, { jid: 'ch', hex, value: 5 }); const c = map.convoys[0];
  const next = c.path[CONVOY_SPEED - 1];
  const foe = { jid: 'rt', armies: [{ hex: next, units: [{ hp: 5 }] }] }, guard = { jid: 'ch', armies: [{ hex: next, units: [{ hp: 5 }] }] };
  assert.equal(moveConvoys(structuredClone(map), [foe, guard]).freed.length, 0);
  const r = moveConvoys(map, [foe]); assert.equal(r.freed[0].by, 'rt'); assert.equal(map.convoys.length, 0);
  map.regions[0].owner = 'rt'; assert.deepEqual(startConvoy(map, { jid: 'ch', hex, value: 7 }), { instant: 7 });
  map.regions[0].owner = 'ch'; startConvoy(map, { jid: 'ch', hex, value: 3 }); map.regions[0].owner = 'rt';
  assert.equal(moveConvoys(map, []).instant[0].value, 3);
});

test('конвой: герой рядом находит и освобождает', () => {
  const map = setup(), hex = map.regions[1].capital; startConvoy(map, { jid: 'ch', hex, value: 4 });
  const c = convoyNear(map, 'rt', hex); assert.ok(c); assert.equal(convoyNear(map, 'ch', hex), null);
  freeConvoy(map, c.id); assert.equal(map.convoys.length, 0);
});
