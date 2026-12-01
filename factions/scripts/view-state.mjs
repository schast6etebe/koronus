// Сохранение прокрутки и раскрытых разделов окна фракций между перерисовками.
/** Ключ элемента: путь классов от корня окна с номером среди одинаковых соседей. */
function viewKey(root,el){const parts=[];for(let n=el;n&&n!==root;n=n.parentElement){const sig=n.tagName+'.'+[...n.classList].sort().join('.');
  let i=0;for(let s=n.previousElementSibling;s;s=s.previousElementSibling)if(s.tagName+'.'+[...s.classList].sort().join('.')===sig)i++;parts.push(sig+'#'+i);}return parts.reverse().join('>');}
export function captureViewState(root,tab,jid){
  if(!root?.querySelectorAll)return null;
  const scroll={},open={};
  for(const el of [root,...root.querySelectorAll('*')])if(el.scrollTop>0)scroll[viewKey(root,el)]=el.scrollTop;
  for(const d of root.querySelectorAll('details'))open[viewKey(root,d)]=d.open;
  return {tab,jid,scroll,open};
}
export function restoreViewState(root,vs,{scrollOnly=false}={}){
  if(!root?.querySelectorAll||!vs)return;
  if(!scrollOnly)for(const d of root.querySelectorAll('details')){const k=viewKey(root,d);if(k in vs.open)d.open=vs.open[k];}
  for(const el of [root,...root.querySelectorAll("*")]){if(el.scrollHeight<=el.clientHeight)continue;const k=viewKey(root,el);if(k in vs.scroll)el.scrollTop=vs.scroll[k];}
}
