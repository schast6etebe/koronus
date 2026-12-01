import test from 'node:test';
import assert from 'node:assert/strict';
import {captureViewState,restoreViewState} from '../scripts/view-state.mjs';

// Минимальное дерево элементов вместо DOM.
function el(tag,cls=[],kids=[],extra={}){
  const e={tagName:tag,classList:cls,children:kids,parentElement:null,previousElementSibling:null,scrollTop:0,scrollHeight:100,clientHeight:100,...extra};
  kids.forEach((k,i)=>{k.parentElement=e;k.previousElementSibling=kids[i-1]||null;});
  e.querySelectorAll=sel=>{const out=[];const walk=n=>{for(const k of n.children){if(sel==='*'||k.tagName.toLowerCase()===sel)out.push(k);walk(k);}};walk(e);return out;};
  return e;
}
const build=()=>{
  const d1=el('DETAILS',['g']),d2=el('DETAILS',['g']);
  const pane=el('SECTION',['tab'],[d1,d2],{scrollHeight:2000,clientHeight:500});
  const root=el('DIV',['app'],[el('DIV',['window-content'],[pane])]);
  return {root,pane,d1,d2};
};

test('прокрутка и раскрытые разделы переживают перерисовку', ()=>{
  const a=build();a.pane.scrollTop=840;a.d2.open=true;a.d1.open=false;
  const vs=captureViewState(a.root,'forces','j1');
  const b=build();restoreViewState(b.root,vs);
  assert.equal(b.pane.scrollTop,840);
  assert.equal(b.d2.open,true);assert.equal(b.d1.open,false);
  assert.equal(vs.tab,'forces');
});

test('без окна состояние не снимается', ()=>{
  assert.equal(captureViewState(null,'main'),null);
  restoreViewState(null,{scroll:{},open:{}});
});
