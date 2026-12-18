import test from 'node:test';import assert from 'node:assert/strict';
import {DISCIPLINE_SOURCES,disciplineSourceText,powerSourceText,bookKeyOf} from '../psychic/discipline-sources.mjs';
import {DISCIPLINES,POWERS} from '../psychic/catalog.mjs';
test('у каждой дисциплины указаны книга и страницы',()=>{
  for(const id of Object.keys(DISCIPLINES)){assert.ok(DISCIPLINE_SOURCES[id]?.length,id);assert.match(disciplineSourceText(id),/стр\. \d+/,id);}
});
test('источник приёма — книга самого приёма и страницы его дисциплины',()=>{
  assert.equal(bookKeyOf(undefined),'base');assert.equal(bookKeyOf('Сквозь шторм RU 1.03'),'storm');
  const storm=POWERS.find(p=>p.discipline==='telepathy'&&/шторм/.test(p.source||''));
  if(storm)assert.match(powerSourceText(storm),/Сквозь шторм RU 1\.03, стр\. 178/);
  const v=POWERS.find(p=>p.discipline==='voidChill');assert.match(powerSourceText(v),/Руководство по силам Варпа RU 1\.03, стр\. 81–83/);
});
