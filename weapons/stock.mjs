import {AMMUNITION} from './ammunition.mjs';

const amount=value=>Math.max(0,Math.min(999999,Math.trunc(Number(value)||0)));
export const profileKey=id=>`profile:${id}`;
export const roundsKey=weapon=>`rounds:${weapon.bookTemplate||weapon.name}`;
export const stockKey=(weapon,profileId=weapon?.ammoProfile)=>weapon?.grenadeAmmoId?profileKey(weapon.grenadeAmmoId):weapon?.bookFamily==='launcher'&&profileId?profileKey(profileId):roundsKey(weapon);
export function stockChoices(data){
  const profiles=AMMUNITION.map(a=>({key:profileKey(a.id),name:a.name,weight:a.weight??null,kind:'profile',notes:a.notes||'',applies:a.applies||'',source:a.book||''}));
  const weapons=(data.weapons||[]).filter(w=>w.kind==='ranged'&&(w.bookFamily!=='launcher'||!w.needsAmmoProfile&&!w.ammoProfile)&&!w.grenadeAmmoId&&!w.natural).map(w=>({key:roundsKey(w),name:`Патроны · ${w.bookTemplate||w.name}`,weight:null,kind:'rounds'}));
  return [...new Map([...profiles,...weapons].map(x=>[x.key,x])).values()];
}
export function cleanStock(rows){return (Array.isArray(rows)?rows:[]).filter(x=>x&&typeof x.key==='string'&&x.key.length<=200).map(x=>({key:x.key,quantity:amount(x.quantity),carried:x.carried!==false,unitWeight:x.unitWeight==null||x.unitWeight===''?null:Math.max(0,Math.min(10000,Number(x.unitWeight)||0))}));}
export const reserveCount=(data,key)=>cleanStock(data.ammunition).filter(x=>x.key===key&&x.carried).reduce((n,x)=>n+x.quantity,0);
export function addStock(data,key,quantity,unitWeight){
  const valid=stockChoices(data).find(x=>x.key===key);if(!valid)throw Error('Неизвестный тип боеприпасов.');
  const n=amount(quantity);if(n<1)throw Error('Укажите количество боеприпасов.');
  data.ammunition=cleanStock(data.ammunition);let row=data.ammunition.find(x=>x.key===key);
  if(!row){row={key,quantity:0,carried:true,unitWeight:valid.weight};data.ammunition.push(row);}
  row.carried=true;
  row.quantity=amount(row.quantity+n);if(unitWeight!==undefined&&unitWeight!=='')row.unitWeight=Math.max(0,Math.min(10000,Number(unitWeight)||0));
  return row;
}
export function takeStock(data,key,quantity){
  const n=amount(quantity);if(reserveCount(data,key)<n)throw Error(`Недостаточно боеприпасов при себе: нужно ${n}, осталось ${reserveCount(data,key)}.`);
  data.ammunition=cleanStock(data.ammunition);
  let left=n;for(const row of data.ammunition){if(row.key!==key||!row.carried)continue;const take=Math.min(left,row.quantity);row.quantity-=take;left-=take;if(!left)break;}
  return n;
}
export function stockLabel(key,data){return stockChoices(data).find(x=>x.key===key)?.name||key.replace(/^rounds:/,'Патроны · ').replace(/^profile:/,'Боеприпас · ');}
