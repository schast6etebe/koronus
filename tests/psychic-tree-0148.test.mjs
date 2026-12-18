import test from 'node:test';import assert from 'node:assert/strict';
import {layoutTree,searchPowers,unmetPrereqs,powerIcon,disciplineIcon,depthOf} from '../psychic/tree-model.mjs';
import {POWERS,DISCIPLINES} from '../psychic/catalog.mjs';
test('дерево каждой дисциплины: все приёмы разложены, связи ведут в предыдущие колонки',()=>{
  for(const id of Object.keys(DISCIPLINES)){
    const {columns,edges}=layoutTree(POWERS,id),flat=columns.flat();
    assert.equal(flat.length,POWERS.filter(p=>p.discipline===id).length,id);
    const col=Object.fromEntries(columns.flatMap((c,i)=>c.map(p=>[p.id,i])));
    for(const [a,b] of edges)assert.ok(col[a]<col[b],`${id}: ${a}→${b}`);
    assert.ok(columns[0].length>0,id+' есть базовый приём');
  }
});
test('телепатия: «Изменение разума» глубже «Чтения разума» и «Господства»',()=>{
  const by=Object.fromEntries(POWERS.map(p=>[p.id,p]));
  assert.ok(depthOf(by.dominate,by)>=1);assert.ok(depthOf(by.puppetMaster,by)>depthOf(by.dominate,by));
});
test('поиск и требования',()=>{
  assert.ok(searchPowers(POWERS,'господ').length>0);assert.equal(searchPowers(POWERS,'').length,0);
  const p=POWERS.find(x=>x.id==='puppetMaster');assert.deepEqual(unmetPrereqs(p,new Set()),p.prerequisites);assert.deepEqual(unmetPrereqs(p,new Set(p.prerequisites)),[]);
});
test('значки: у каждой дисциплины и приёма есть',()=>{
  for(const id of Object.keys(DISCIPLINES))assert.match(disciplineIcon(id),/^fa-/);
  for(const p of POWERS)assert.match(powerIcon(p),/^fa-/);
});
