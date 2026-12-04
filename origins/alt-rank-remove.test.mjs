import test from 'node:test';import assert from 'node:assert/strict';
globalThis.Hooks??={once(){},on(){}};
const {altRankGrants}=await import('./career-advances-ui.mjs');
const {ALT_RANK_BY_ID,VIA_CAREER}=await import('./career-advances.mjs');
test('удаление альт. ранга находит его покупки и таланты, не трогая обычные',()=>{
  const a=ALT_RANK_BY_ID.alt01,first=a.rows[0][0];
  const flags={xpHistory:[{id:'1',label:first,cost:200,rank:4,via:VIA_CAREER,altRank:'alt01'},{id:'2',label:'Старое',cost:100,rank:4,via:VIA_CAREER},{id:'3',label:a.rows[1][0],cost:200,rank:4,via:VIA_CAREER}],
    talents:{t1:{id:'t1',name:'X',altRank:'alt01'},t2:{id:'t2',name:'Y',source:'Покупка за ОО'}}};
  const actor={getFlag:(m,k)=>flags[k]};
  const g=altRankGrants(actor,{id:'alt01',rank:4});
  assert.deepEqual(g.rows.map(r=>r.id),['1','3']);assert.deepEqual(g.talents.map(t=>t.id),['t1']);});
