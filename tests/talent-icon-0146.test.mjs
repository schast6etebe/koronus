import test from 'node:test';import assert from 'node:assert/strict';
import {talentIcon,DEFAULT_TALENT_ICON} from '../features/talent-icon.mjs';
import {mutationIcon,decorateMutation} from '../origins/mutation-view.mjs';
import {MUTATIONS} from '../origins/rewards.mjs';
test('значки талантов: правила и запасной значок',()=>{
  assert.equal(talentIcon('Меткий стрелок'),'fa-crosshairs');
  assert.equal(talentIcon('Бесстрашие'),'fa-brain');
  assert.equal(talentIcon('Что-то непонятное'),DEFAULT_TALENT_ICON);assert.equal(talentIcon(),DEFAULT_TALENT_ICON);
});
test('у каждой мутации есть значок, карточка получает источник и тон',()=>{
  for(const m of MUTATIONS)assert.match(mutationIcon(m.name),/^fa-/,m.name);
  assert.equal(mutationIcon('Неведомая'),'fa-dna');
  const d=decorateMutation({name:'Крылья',manual:true,status:'Автоматический эффект',detail:'x'.repeat(300)});
  assert.equal(d.source,'Вручную');assert.equal(d.tone,'ok');assert.equal(d.ts,'auto');assert.ok(d.short.length<=150);
  assert.equal(decorateMutation({name:'А',navigator:true,status:'Частичный эффект',detail:''}).tone,'warn');
});
