import test from 'node:test';
import assert from 'node:assert/strict';
const store=new Map();
globalThis.Hooks={once(){},on(){}};
globalThis.game={settings:{settings:new Map([['koronus.partGround',{}],['koronus.partCampaign',{}]]),get:(m,k)=>store.has(k)?store.get(k):true}};
const {partOn,PARTS}=await import('../core/parts.mjs');
test('части: по умолчанию всё включено', () => {
  store.clear();
  assert.equal(partOn('ground'), true);
  assert.equal(partOn('campaign'), true);
  assert.equal(PARTS.length, 3);
});
test('части: кампания выключается вместе с наземным боем', () => {
  store.clear(); store.set('partGround', false);
  assert.equal(partOn('ground'), false);
  assert.equal(partOn('campaign'), false);
  store.clear(); store.set('partCampaign', false);
  assert.equal(partOn('ground'), true);
  assert.equal(partOn('campaign'), false);
});
test('части: без зарегистрированных настроек (тесты, ранняя загрузка) — включено', () => {
  const saved=game.settings.settings; game.settings.settings=new Map();
  store.set('partGround', false);
  assert.equal(partOn('ground'), true);
  game.settings.settings=saved; store.clear();
});
