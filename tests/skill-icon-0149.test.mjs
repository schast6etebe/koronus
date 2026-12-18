import test from 'node:test';import assert from 'node:assert/strict';
import {skillIcon} from '../features/skill-icon.mjs';
test('значки умений',()=>{
  assert.equal(skillIcon('Бдительность'),'fa-eye');assert.equal(skillIcon('Скрытность'),'fa-user-ninja');assert.equal(skillIcon('Гибкость тела'),'fa-child-reaching');
  assert.equal(skillIcon('Лазание'),'fa-hill-rockslide');assert.match(skillIcon('что-то своё'),/^fa-/);assert.equal(skillIcon('Обман'),'fa-masks-theater');
});
