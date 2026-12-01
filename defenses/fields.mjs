import { animate } from "../weapons/effects.mjs";
import {FIELD_OVERLOAD} from './field-catalog.mjs';
import {center,scale} from '../play/geometry.mjs';
export function cleanField(raw = {}) {
  return {
    ...raw,
    name: String(raw.name || ""),
    rating: Math.max(0, Math.min(100, Number(raw.rating) || 0)),
    active: raw.active === true,
    profileId:String(raw.profileId||''),
    weight:raw.weight==null||raw.weight===''?null:Math.max(0,Number(raw.weight)||0),
    carried:raw.carried!==false,
    quality:FIELD_OVERLOAD[raw.quality]?raw.quality:'common',
    overloaded:raw.overloaded===true,
    protectedArm:raw.protectedArm==='rightArm'?'rightArm':'leftArm',
    source: String(raw.source || "Прежняя запись персонажа"),
    notes: String(raw.notes || ""),
  };
}
export function fieldBlocks(roll, rating) {
  return Number(roll) <= Number(rating);
}
export async function resolveField(
  target,
  log,
  event,
  { sourceToken, targetToken, zone, weapon, distance } = {},
) {
  const field = cleanField(target?.getFlag?.("koronus", "combatData")?.field);
  if (!field.active || !field.carried || field.overloaded || field.rating <= 0) return false;
  if(field.profileId==='mirror'&&zone&&!['body',field.protectedArm].includes(zone)){
    log.lines.push(`${target.name}: зеркальный щит не закрывает ${zone}; бросок поля не нужен.`);
    return false;
  }
  let measured=distance;
  if(!Number.isFinite(measured)&&sourceToken?.parent&&sourceToken.parent===targetToken?.parent){
    try{const a=center(sourceToken),b=center(targetToken);measured=Math.hypot(a.x-b.x,a.y-b.y)/scale(sourceToken.parent);}catch{/* Сцена без метрического масштаба. */}
  }
  if(['rizaPersonal','rizaFortification'].includes(field.profileId)&&(weapon?.kind==='melee'||(Number.isFinite(measured)&&measured<=3))){
    log.lines.push(`${target.name}: поле «Риза» не защищает от этой атаки в ближнем бою или с дистанции до 3 м.`);
    return false;
  }
  const d = await log.roll("1d100"),
    blocked = fieldBlocks(d.total, field.rating);
  log.lines.push(
    `${target.name}: ${field.name || "Силовое поле"} (${field.source}), ${d.total} / номинал ${field.rating} — ${blocked ? "попадание заблокировано, урон и эффекты попадания отменены" : "атака прошла через поле"}.`,
  );
  if(d.total<=FIELD_OVERLOAD[field.quality]){
    log.lines.push(`${target.name}: защитное поле перегружено (порог ${FIELD_OVERLOAD[field.quality]} для качества «${field.quality}»). До перезарядки или ремонта не действует.`);
    if(target?.update){
      const combat=structuredClone(target.getFlag('koronus','combatData')||{});
      combat.field={...combat.field,overloaded:true,active:false};
      await target.update({'flags.koronus.combatData':combat});
    }
  }
  const token =
    targetToken || target.token || target.getActiveTokens?.()[0]?.document;
  // Поле переноса: при блокировании носитель переносится на 2к10 м в случайном направлении.
  if (blocked && field.profileId === "displacer") {
    const dir = await log.roll("1d10"), dist = await log.roll("2d10");
    const dice = [dir.total, ...dist.dice.flatMap((x) => x.results.map((r) => r.result))];
    if (dice.length === 3 && dice.every((v) => v === dice[0])) {
      const gone = (await log.roll("1d5")).total;
      log.lines.push(`${target.name}: поле переноса — три одинаковые кости! Носитель пропадает на ${gone} раунд(а) и получает 1 очко порчи.`);
      if (target?.update) await target.update({ "system.corruption": (Number(target.system?.corruption) || 0) + 1 });
      if (token?.update) await token.update({ hidden: true });
    } else if (token?.update && token.parent) {
      const angle = ((dir.total - 1) * 36 * Math.PI) / 180, g = token.parent.grid, perMeter = g.size / (g.distance || 1);
      const x = Math.max(0, Math.min(token.parent.width - g.size, token.x + Math.cos(angle) * dist.total * perMeter));
      const y = Math.max(0, Math.min(token.parent.height - g.size, token.y + Math.sin(angle) * dist.total * perMeter));
      await token.update({ x: Math.round(x), y: Math.round(y) }, { koronusDisplacer: true });
      log.lines.push(`${target.name}: поле переноса бросает носителя на ${dist.total} м (направление ${dir.total}). Если там стена или пропасть — ведущий сдвигает токен на ближайшее свободное место.`);
    } else log.lines.push(`${target.name}: поле переноса — ${dist.total} м в направлении ${dir.total}.`);
  }
  animate(
    blocked ? "gear:fieldBlock" : "gear:fieldPass",
    sourceToken,
    token,
    event,
  );
  return blocked;
}
