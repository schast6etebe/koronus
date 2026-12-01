/** Rogue Trader RU 1.03.01, table 14-4 (p. 347). */
export const MUTATIONS=Object.freeze([
  [1,5,'Гротеск'],[6,10,'Прочная шкура'],[11,15,'Калека'],[16,20,'Не зная боли'],
  [21,25,'Громила'],[26,30,'Ночник'],[31,35,'Отупление'],[36,40,'Изуродованные руки'],
  [41,45,'Ядовитая кровь'],[46,50,'Здоровяк'],[51,55,'Чудной'],[56,59,'Жуткое уродство'],
  [60,63,'Звероподобие'],[64,67,'Умственная деградация'],[68,71,'Истерзанное тело'],
  [72,74,'Когти и клыки'],[75,78,'Трупоед'],[79,81,'Богохульная плоть'],
  [82,85,'Яд'],[86,89,'Нечеловеческая мощь'],[91,91,'Лишние руки'],[92,93,'Червь'],
  [94,94,'Гость из кошмара'],[95,95,'Податливость'],[96,96,'Крылья'],
  [97,97,'Раздутое тело'],[98,98,'Порождение тьмы'],[99,99,'Едкая желчь'],[100,100,'Отродье Ада'],
].map(([min,max,name])=>({min,max,name})));
export const mutationAt=roll=>Number.isInteger(roll)&&roll>=1&&roll<=100?MUTATIONS.find(m=>roll>=m.min&&roll<=m.max)||null:null;
export const RELICS=Object.freeze([
  {max:20,name:'Археотехнический лазпистолет',kind:'weapon'},
  {max:40,name:'Цепной меч времён Голгеннова похода',kind:'weapon'},
  {max:60,name:'Родовая печать',kind:'gear'},
  {max:80,name:'Панцирь, благословлённый святым',kind:'armor'},
  {max:100,name:'Реликварий святого Друза',kind:'gear'},
]);
export const relicAt=roll=>Number.isInteger(roll)&&roll>=1&&roll<=100?RELICS.find(r=>roll<=r.max)||null:null;
export function originRewardCost(actor){
  const path=actor?.getFlag?.('koronus','originSelections')?.lureOfTheVoid?.path;
  const lure=actor?.system?.bio?.originPath?.lureOfTheVoid?.value;
  if(lure==='Скверна'&&path==='mutant'&&actor.getFlag('koronus','originMutation')?.method==='choose')return 200;
  if((lure==='Преступление'&&path==='convicted')||(lure==='Фанатизм'&&path==='scars')){
    const quality=actor.getFlag('koronus','originImplant')?.quality;
    return quality==='good'?300:quality==='common'?200:0;
  }
  return 0;
}
