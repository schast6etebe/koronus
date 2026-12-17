import test from 'node:test';
import assert from 'node:assert/strict';
import {OW_TALENTS} from '../talents/only-war-catalog.mjs';
import {OW_TALENT_TEXTS} from '../talents/only-war-texts.mjs';
test('0.137.0: у талантов Only War полный текст книги, а не однострочная выжимка',()=>{
  assert.equal(OW_TALENTS.length,112);
  const lacking=OW_TALENTS.filter(t=>!OW_TALENT_TEXTS[t.name]).map(t=>t.name);
  assert.deepEqual(lacking,['Страдалец'],'в русском тексте книги описание «Страдальца» отсутствует');
  for(const [name,text] of Object.entries(OW_TALENT_TEXTS)){
    assert.ok(text.length>80,name);
    assert.ok(!/Новые приказы|Таблица \d|Особенности$/m.test(text),`${name}: лишний текст соседней главы`);
  }
  assert.match(OW_TALENT_TEXTS['Заразительная отвага'],/\+10 к тестам Силы воли/);
  assert.match(OW_TALENTS.find(t=>t.name==='Заразительная отвага').notes,/Only War, стр\. 132/);
  assert.ok(OW_TALENTS.some(t=>t.name==='Не так уж и темно'));
});
