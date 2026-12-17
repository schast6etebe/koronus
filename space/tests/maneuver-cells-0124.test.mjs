import test from 'node:test';
import assert from 'node:assert/strict';
import {groupByCell} from '../preview.mjs';
const o=(x,y,rot,mod,turns=0)=>({end:{x,y},rotation:rot,mod,turns:Array(turns).fill({}),difficulty:{},hazards:[]});
test('манёвр: одна метка на клетку, лучший курс — без теста и с меньшим числом поворотов', () => {
  const opts=[o(5,1,90,-10,1),o(5,1,0,null,0),o(5,1,180,0,2),o(6,1,90,10,1)];
  const cells=groupByCell(opts);
  assert.equal(cells.length,2);
  const a=cells.find(c=>c.key==='5:1');
  assert.equal(a.best,1); assert.deepEqual(a.list,[0,1,2]);
  assert.equal(cells.find(c=>c.key==='6:1').best,3);
});
