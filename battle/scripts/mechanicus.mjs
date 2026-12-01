/** Освящение Техножреца Механикус: одно улучшение сверх базы ростера на отряд (как улучшения Орков, но одно).
 * Ключ в unit.upgrades — `mech:<id>`; эффекты числовые и действуют в тактическом бою. Чистые функции. */
const one=(id,name,effect,bonus,scope='any')=>Object.freeze({id,name,effect,scope,bonus:Object.freeze(bonus)});
export const MECH_UPGRADES=Object.freeze([
  one('blessed-plating','Освящённая броня','+1 к броне.',{armor:1}),
  one('machine-wrath','Гнев машинного духа','+1 к урону.',{damage:1}),
  one('servo-motors','Сервоприводы','+1 к движению.',{movement:1}),
  one('auspex-link','Ауспик-наводка','+1 клетка к дальности стрельбы.',{range:1},'ranged'),
  one('rad-rounds','Радиевые заряды','+1 к пробиванию.',{penetration:1}),
  one('reinforced-chassis','Усиленный корпус','+10 основных HP (технике +15).',{hp:10,vehicleHp:15}),
]);
export const MECH_UPGRADE_BY_ID=Object.freeze(Object.fromEntries(MECH_UPGRADES.map(x=>[x.id,x])));
/** Цена освящения в очках снабжения. */
export const MECH_UPGRADE_COST=10;
/** Сколько отрядов один Техножрец освящает за цикл стратегической карты. */
export const MECH_CYCLE_LIMIT=3;
export const VEHICLE_KINDS=Object.freeze(['lightVehicle','mediumTank','heavyTank','artillery']);
export const isVehicle=u=>VEHICLE_KINDS.includes(u?.kind);
export const isMechUpgrade=key=>/^mech:[a-z-]+$/.test(String(key||''));
export const mechUpgradeOf=u=>{const key=(u?.upgrades||[]).find(isMechUpgrade);return key?MECH_UPGRADE_BY_ID[key.slice(5)]||null:null;};
export const mechUpgradeLabel=key=>MECH_UPGRADE_BY_ID[String(key).slice(5)]?.name||String(key);
/** Почему освящение невозможно (или null). Одно улучшение Техножреца на отряд. */
export function mechAvailability(u,id){
  const info=MECH_UPGRADE_BY_ID[id];if(!info)return 'Улучшение не найдено.';
  if(!u||!((Number(u.hp)||0)>0)||u.status==='destroyed')return 'Отряд уничтожен.';
  if(mechUpgradeOf(u))return `У отряда уже есть освящение Техножреца: «${mechUpgradeOf(u).name}».`;
  if(info.scope==='ranged'&&Number(u.weapon?.range||0)<=1)return 'Нужно дальнобойное оружие.';
  return null;
}
/** Отряд с освящением: ключ в upgrades, HP сразу в основной запас. */
export function grantMechUpgrade(u,id){
  const why=mechAvailability(u,id);if(why)throw new Error(why);
  const info=MECH_UPGRADE_BY_ID[id],hp=isVehicle(u)?(info.bonus.vehicleHp??info.bonus.hp??0):(info.bonus.hp||0);
  return {...u,upgrades:[...(u.upgrades||[]),`mech:${id}`],
    ...(hp?{maxHp:Math.max(1,(Number(u.maxHp)||1)+hp),hp:Math.max(0,(Number(u.hp)||0)+hp)}:{})};
}
/** Числовые бонусы боя. */
export function mechEffects(u){
  const out={damage:0,armor:0,movement:0,range:0,penetration:0},info=u?.mechSuspended?null:mechUpgradeOf(u);
  if(info)for(const k of Object.keys(out))out[k]+=Number(info.bonus[k])||0;
  return out;
}
/** Отряд карты → поля для тактического боя: эмбарго (−2) отключает освящение, союз (+3) — техника +10% HP. */
export function mechBattleUnit(u,{suspended=false,boost=1}={}){
  const out={...u};if(suspended&&mechUpgradeOf(u))out.mechSuspended=true;
  if(boost>1&&isVehicle(u)){const max=Number(u.maxHp)||0,hp=Number(u.hp)||0;out.maxHp=Math.floor(max*boost);out.hp=Math.min(out.maxHp,Math.floor(hp*boost));out.mechHpBoost=boost;}
  return out;
}
/** Обратно на карту: HP без бонуса союза. */
export function mechMapHp(hp,maxHp,boost){const b=Number(boost)||1;if(b===1)return {hp,maxHp};return {hp:Math.round(hp/b),maxHp:Math.round(maxHp/b)};}
/** Связи в бою: Сороритас — сдвиг морали (в %), Ульевики — HP пехоты (в %). HP-множитель копится в mechHpBoost. */
export function connectionBattleUnit(u,{morale=0,hivers=0}={}){
  const out={...u};
  if(morale){const o=out.omen||{label:'Сороритас'};out.omen={...o,moraleShift:(Number(o.moraleShift)||0)+morale/100};}
  if(hivers&&['infantry','lightInfantry','heavyInfantry'].includes(out.kind)){const b=1+hivers/100,max=Number(out.maxHp)||0,hp=Number(out.hp)||0;
    out.maxHp=Math.max(1,Math.floor(max*b));out.hp=Math.min(out.maxHp,Math.floor(hp*b));out.mechHpBoost=(Number(out.mechHpBoost)||1)*b;}
  return out;
}
