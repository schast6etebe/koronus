import {PATHS as paths,DEFAULT_ARMOR_LEVELS,armorVisual} from './figure-shapes.mjs';
import {figureModel} from './figure-model.mjs';
import {renderFigure} from './figure-styles.mjs';
export {DEFAULT_ARMOR_LEVELS,armorVisual};
export function healthFigure(percent=100,history=[]){
  const names={head:'Голова',body:'Туловище',leftArm:'Левая рука',rightArm:'Правая рука',leftLeg:'Левая нога',rightLeg:'Правая нога'};
  const health=Math.max(0,Math.min(100,Number(percent)||0));
  const fill=health>66?'#609a72':health>33?'#c9964e':'#b65252';
  return `<svg class="kor-health-figure" viewBox="0 0 200 280" role="img" aria-label="Зоны попадания; раны общие для персонажа">${Object.entries(paths).map(([id,path])=>{
    const recent=history.filter(hit=>hit.zone===id).slice(-3);
    const title=`${names[id]} · последние попадания: ${recent.length?recent.map(hit=>`${hit.loss} ран`).join(', '):'нет'}`;
    return `<g data-hit-zone="${id}" role="button" tabindex="0" aria-label="${title}"><title>${title}</title><path d="${path}" fill="${fill}" stroke="#e8c48b" stroke-width="2"/></g>`;
  }).join('')}</svg>`;
}
export function armorFigure(
  zones,
  levels = DEFAULT_ARMOR_LEVELS,
  editable = true,
  toughnessBonus = 0,
) {
  return `<svg viewBox="0 0 200 280" role="img" aria-label="Броня по шести зонам; бонус Выносливости ${toughnessBonus}"><defs><linearGradient id="korArmorPlate" x2="1" y2="1"><stop stop-color="#849ca9"/><stop offset="1" stop-color="#283b4b"/></linearGradient></defs><path d="M18 20H4V4H36 M164 4H196V20 M4 260V276H36 M164 276H196V260" fill="none" stroke="#4b727f"/>${Object.entries(
    paths,
  )
    .map(([id, path]) => {
      const z = zones.find((z) => z.id === id) || { rating: 0, name: id },
        v = armorVisual(z.visualRating??z.rating, levels);
      return `<g ${editable ? 'data-action="gwArmorEdit" data-zone="' + id + '" role="button" tabindex="0"' : ""} class="kor-armor-part armor-level-${v.level}" aria-label="${z.name}: бонус Выносливости ${toughnessBonus} + броня ${z.rating} = ${toughnessBonus+z.rating}"><title>${z.name}: ${toughnessBonus} + ${z.rating} = ${toughnessBonus+z.rating}</title><path d="${path}" fill="#18242d" stroke="${toughnessBonus>0?'#89bc86':'#536c78'}" stroke-width="${toughnessBonus>0?3:1}"/><path class="armor-plate" d="${path}" fill="url(#korArmorPlate)" opacity="${v.opacity}" stroke="#a9d0dc" stroke-width="${1 + v.level}"/>${v.level >= 2 ? `<path d="${path}" fill="none" stroke="#d2b975" stroke-width="${v.level === 3 ? 6 : 3}" stroke-dasharray="${v.level === 3 ? "14 3" : "7 6"}" opacity=".7"/>` : ""}</g>`;
    })
    .join(
      "",
    )}<path d="M86 32 Q100 25 114 32 M85 40 Q100 47 115 40 M79 72 H121 M79 132 H121 M79 202 H95 M105 202 H121" fill="none" stroke="#d4c6a2" stroke-width="1.5" opacity=".7" pointer-events="none"/><path d="M93 73H107L111 105 100 118 89 105Z" fill="none" stroke="#77bfd2" opacity=".6" pointer-events="none"/><text x="100" y="271" text-anchor="middle" fill="#a9d9a4" font-size="12">БВ ${toughnessBonus}</text></svg>`;
}

/** Compact protection diagram for the permanent character status column (default style). */
export function statusFigure(zones,levels=DEFAULT_ARMOR_LEVELS,toughnessBonus=0,field={},healthPercent=100){
  return renderFigure('plates',figureModel({zones,levels,toughnessBonus,field,healthPercent:healthPercent==null?100:healthPercent}));
}
