import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('у каждого вида снаряжения есть удаление, и стартовый набор не блокирует его', () => {
  const sheet = read('character/templates/sheet.hbs'), main = read('character/scripts/main.mjs');
  assert.match(sheet, /data-action="gwWeaponDelete"/);
  assert.doesNotMatch(sheet, /\{\{#unless originRow\}\}<button type="button" data-action="gwWeaponDelete"/);
  assert.match(sheet, /data-action="gwFieldRemove"/);
  assert.match(sheet, /data-action="gwArmorClearZones"/);
  for (const a of ['gwFieldRemove', 'gwArmorClearZones', 'gwItemDelete', 'gwWeaponDelete']) assert.ok(main.includes(`${a}:`), a);
  assert.doesNotMatch(main, /Награда происхождения удаляется при смене выбора/);
  assert.match(read('defenses/armor-ui.mjs'), /button\("remove", '<i class="fa-solid fa-trash"><\/i> Удалить'/);
  assert.doesNotMatch(read('defenses/armor-runtime.mjs'), /Награду происхождения убирают/);
  assert.match(read('cyber/ui.mjs'), /data-action="gwItemDelete" data-group="cyber"/);
  assert.match(read('weapons/stock-ui.mjs'), /data-operation="remove"/);
  assert.match(read('equipment/panels.mjs'), /data-action="gwItemDelete" data-group="gear"/);
});
