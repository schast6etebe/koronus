/** Draw one visual tracer with a safe PIXI Graphics v7 / v8 API fallback.
 * This is purely cosmetic: no rolls, token updates, or damage calculations.
 */
export function drawShot(g, tail, head, {color=0xffd17d, width=3, alpha=0.9, radius=3}={}) {
  if(!g || !tail || !head) return false;
  if(typeof g.moveTo !== 'function' || typeof g.lineTo !== 'function') return false;
  // PIXI Graphics v8, also works with compatible Graphics extensions.
  if(typeof g.stroke === 'function' && typeof g.circle === 'function' && typeof g.fill === 'function') {
    g.moveTo(tail.x,tail.y).lineTo(head.x,head.y).stroke({color,width,alpha});
    g.circle(head.x,head.y,radius).fill({color:0xffffff,alpha});
    return true;
  }
  // PIXI Graphics v7 / legacy SmoothGraphics: stroke and circle are not available.
  if(typeof g.lineStyle === 'function' && typeof g.drawCircle === 'function' &&
     typeof g.beginFill === 'function' && typeof g.endFill === 'function') {
    g.lineStyle(width,color,alpha);
    g.moveTo(tail.x,tail.y).lineTo(head.x,head.y);
    g.beginFill(0xffffff,alpha);
    g.drawCircle(head.x,head.y,radius);
    g.endFill();
    return true;
  }
  return false;
}

/** Visually distinguish close combat from ranged fire without changing damage. */
export function isMeleeWeapon(weapon){
  if(!weapon)return false;
  if(weapon.attackMode==='melee')return true;
  if(weapon.attackMode==='ranged')return false;
  const r=Number(weapon.range);
  if(Number.isFinite(r)&&r<=1)return true;
  const name=String(weapon.name||'').toLocaleLowerCase('ru-RU');
  return r<=2 && /(клыки|когти|клинок|топор|цепи|пиломясник|варп-молот|щупальц|дробящ|конечности|укус)/.test(name);
}
