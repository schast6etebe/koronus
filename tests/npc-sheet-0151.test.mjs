import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkResult, SHARED_ACTIONS } from '../npc/sheet.mjs';

test('проверка к100: 1–5 всегда успех, 96–100 всегда провал, степени по десяткам', () => {
  assert.deepEqual(checkResult(3, 1), { success: true, degrees: 1 });
  assert.equal(checkResult(97, 99).success, false);
  assert.equal(checkResult(40, 45).success, true);
  assert.equal(checkResult(10, 45).degrees, 4);
  assert.equal(checkResult(60, 45).success, false);
});

test('шаблон листа НПС компилируется (Handlebars) и используемые действия существуют', async () => {
  const src = fs.readFileSync(new URL('../npc/templates/sheet.hbs', import.meta.url), 'utf8');
  try { const Handlebars = (await import('handlebars')).default; assert.doesNotThrow(() => Handlebars.precompile(src)); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
  const sheet = fs.readFileSync(new URL('../npc/sheet.mjs', import.meta.url), 'utf8');
  const main = fs.readFileSync(new URL('../character/scripts/main.mjs', import.meta.url), 'utf8');
  for (const m of src.matchAll(/data-action="(\w+)"/g)) {
    const a = m[1];
    assert.ok(sheet.includes(`${a}:`) || SHARED_ACTIONS.includes(a), `действие ${a} не определено`);
  }
  for (const a of SHARED_ACTIONS) assert.ok(main.includes(`${a}:`), `в большом листе нет ${a}`);
});
