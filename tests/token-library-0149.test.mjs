import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {expandCatalog,factionsOf,filterEntries,defaultActorType,actorTypesFor} from '../tokens/model.mjs';
const raw=JSON.parse(fs.readFileSync(new URL('../tokens/catalog.json',import.meta.url)));
const E=expandCatalog(raw);
test('каталог: записи, уникальные id и файлы',()=>{
  assert.ok(E.filter(e=>e.group==='unit').length>400);assert.ok(E.filter(e=>e.group==='ship').length>150);
  assert.equal(new Set(E.map(e=>e.id)).size,E.length);assert.equal(new Set(E.map(e=>e.file)).size,E.length);
  for(const e of E)assert.match(e.file,/^tokens\/[us]\/[US]\d+\.(webp|png)$/);
});
test('фильтры и типы листов',()=>{
  assert.ok(factionsOf(E,'ship').some(f=>f.name==='Хаос'));
  const q=filterEntries(E,{group:'ship',query:'крейсер хаос'});assert.ok(q.length>3&&q.every(e=>e.fac==='Хаос'));
  assert.equal(defaultActorType(E.find(e=>e.type==='техника')),'vehicle');assert.equal(defaultActorType(E.find(e=>e.group==='ship')),'voidship');
  assert.equal(defaultActorType(E.find(e=>e.type==='боец')),'npc');assert.deepEqual(actorTypesFor(E.find(e=>e.group==='ship')),['voidship']);
});
