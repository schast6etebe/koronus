export const DEFAULT_ARMOR_LEVELS = [1, 4, 7];
const paths = {
  head: "M86 22 Q100 10 114 22 L117 41 110 53 90 53 83 41Z",
  body: "M83 58 L117 58 128 81 122 137 109 152 91 152 78 137 72 81Z",
  leftArm: "M74 64 L59 70 48 111 42 144 55 149 65 118 79 89Z",
  rightArm: "M126 64 L141 70 152 111 158 144 145 149 135 118 121 89Z",
  leftLeg: "M79 148 L98 158 95 205 92 245 76 252 70 245 75 201Z",
  rightLeg: "M121 148 L102 158 105 205 108 245 124 252 130 245 125 201Z",
};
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
export function armorVisual(value, levels = DEFAULT_ARMOR_LEVELS) {
  const n = Math.max(0, Number(value) || 0),
    cuts =
      levels.length === 3 &&
      levels.every((v, i) => Number(v) > 0 && (!i || v > levels[i - 1]))
        ? levels
        : DEFAULT_ARMOR_LEVELS;
  return {
    level: n >= cuts[2] ? 3 : n >= cuts[1] ? 2 : n >= cuts[0] ? 1 : 0,
    opacity: Math.min(0.9, 0.15 + n * 0.075),
  };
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
    )}<path d="M86 32 Q100 25 114 32 M85 40 Q100 47 115 40 M79 72 H121 M79 132 H121 M75 202 H93 M107 202 H125" fill="none" stroke="#d4c6a2" stroke-width="1.5" opacity=".7" pointer-events="none"/><path d="M93 73H107L111 105 100 118 89 105Z" fill="none" stroke="#77bfd2" opacity=".6" pointer-events="none"/><text x="100" y="271" text-anchor="middle" fill="#a9d9a4" font-size="12">БВ ${toughnessBonus}</text></svg>`;
}

/** Compact protection diagram for the permanent character status column. */
export function statusFigure(zones,levels=DEFAULT_ARMOR_LEVELS,toughnessBonus=0,field={},healthPercent=100){
  const health=Math.max(0,Math.min(100,healthPercent==null?100:Number(healthPercent)||0));
  const inner=health>66?'#597d69':health>33?'#ae8551':'#a74d50';
  const fieldReady=field.active&&field.carried&&!field.overloaded&&field.rating>0;
  const fieldState=fieldReady?`АКТИВНО · ${field.rating}`:field.overloaded?'ПЕРЕГРУЗКА':field.rating>0?'ВЫКЛЮЧЕНО':'НЕТ ПОЛЯ';
  const halo=fieldReady?`<ellipse cx="100" cy="135" rx="84" ry="125" fill="#68c5df" fill-opacity=".07" stroke="#80d9f4" stroke-width="3"/><ellipse cx="100" cy="135" rx="89" ry="130" fill="none" stroke="#80d9f4" stroke-width="1" stroke-dasharray="4 7" opacity=".75"/>`:'';
  return `<svg class="gwcs-protection-figure" viewBox="0 0 200 280" role="img" aria-label="Защита персонажа: броня по шести зонам, бонус Выносливости ${toughnessBonus}, силовое поле ${fieldState}, раны ${health}%"><defs><linearGradient id="gwcsStatusPlate" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#9db0b4"/><stop offset=".47" stop-color="#566978"/><stop offset="1" stop-color="#26353e"/></linearGradient><linearGradient id="gwcsStatusCore" x1="0" x2="1" y1="0" y2="1"><stop stop-color="${inner}"/><stop offset="1" stop-color="#1b2727"/></linearGradient></defs><path d="M15 25 V8 H38 M162 8 H185 V25 M15 255 V272 H38 M162 272 H185 V255" fill="none" stroke="#9c8158" stroke-width="2"/>${halo}${Object.entries(paths).map(([id,path])=>{const z=zones.find(row=>row.id===id)||{name:id,rating:0};const level=armorVisual(z.visualRating??z.rating,levels).level;return `<g><title>${z.name}: БВ ${toughnessBonus} + броня ${z.rating} = ${toughnessBonus+z.rating}</title><path d="${path}" fill="url(#gwcsStatusCore)" stroke="#85ab86" stroke-width="${toughnessBonus>0?2.5:1}"/><path d="${path}" fill="url(#gwcsStatusPlate)" opacity="${level?Math.min(.82,.28+level*.18):.07}" stroke="${level?'#d5c190':'#66807a'}" stroke-width="${level?1.5:1}"/></g>`;}).join('')}<path d="M85 32 Q100 24 115 32 M85 39 Q100 46 115 39 M79 71 L121 71 M78 135 L122 135 M75 202 L93 202 M107 202 L125 202" fill="none" stroke="#d4c6a2" stroke-width="1.5" opacity=".65"/><path d="M91 82 L109 82 L112 105 L100 117 L88 105 Z" fill="#192c30" stroke="#93bfce" stroke-width="1.5"/><circle cx="100" cy="96" r="5" fill="${fieldReady?'#86e6f7':'#bda576'}"/><text x="100" y="269" text-anchor="middle" fill="${fieldReady?'#a6e8f3':'#d8c59f'}" font-size="9" letter-spacing="1">ПОЛЕ: ${fieldState}</text></svg>`;
}
