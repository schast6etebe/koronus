import test from 'node:test';
import assert from 'node:assert/strict';
import {prepare,filterPicker,facetCounts,matchesText} from '../equipment/picker-model.mjs';
import {ARMOR_KINDS,armorKind} from '../equipment/kinds.mjs';
const rows=prepare([
 {id:'a',name:'Флак-жилет',facets:{Вид:'Флак',Источник:'База'},description:'лёгкая защита'},
 {id:'b',name:'Силовая броня',facets:{Вид:'Силовая',Источник:'База'}},
 {id:'c',name:'Скафандр',facets:{Вид:'Пустотная',Источник:'Шторм'}},
]);
test('поиск по словам, фильтры и «только чего нет»',()=>{
 assert.deepEqual(filterPicker(rows,{query:'жилет'}).map(r=>r.entry.id),['a']);
 assert.deepEqual(filterPicker(rows,{query:'защита флак'}).map(r=>r.entry.id),['a']);
 assert.deepEqual(filterPicker(rows,{facets:{Источник:'База'}}).map(r=>r.entry.id),['b','a']);
 assert.deepEqual(filterPicker(rows,{missing:true,owned:{a:1}}).map(r=>r.entry.id).sort(),['b','c']);
});
test('счётчики фильтров учитывают остальные фильтры',()=>{
 const c=facetCounts(rows,['Вид','Источник'],{facets:{Источник:'База'}});
 assert.equal(c['Вид'].reduce((n,f)=>n+f.n,0),2);
 assert.equal(c['Источник'].reduce((n,f)=>n+f.n,0),3);
});
test('текстовый фильтр карточек и значки брони',()=>{
 assert.ok(matchesText('Флак-жилет · Надет','флак надет'));assert.ok(!matchesText('Флак-жилет','силовая'));
 assert.equal(armorKind({type:'power'})[0],'fa-bolt');assert.equal(armorKind({type:'нет'})[0],'fa-shield-halved');
 assert.ok(Object.keys(ARMOR_KINDS).length>=13);
});
