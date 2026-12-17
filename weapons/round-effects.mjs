// 0.116.2: числовые эффекты особых патронов — применяются к профилю оружия сами (effectiveWeapon).
// Поля: dmg — к урону; pen — к ББ; penSet — ББ становится; type — тип урона; formula — новый урон;
// add / remove — свойства; radius — Взрыв (X); rangeMul / rangeAdd — дальность; mag — магазин; rate — режимы;
// attack — к попаданию; attackAuto — к попаданию длинной очередью; byClass — урон по классу оружия.
// manual — что остаётся ведущему (условия по цели, тесты после попадания и т.п.).
export const ROUND_EFFECTS=Object.freeze({
  stormGasAir:{add:['scatter','overheat'],rangeMul:0.5},
  stormGnawing:{manual:'При нанесении ран: Выносливость с −10 за каждую рану, провал — 2к10 режущего урона без брони и БВ.'},
  stormNephium:{dmg:2,manual:'−10 к Ловкости для уклонения от урона.'},
  stormAcid:{formula:'2d10',type:'Энергетический',penSet:0,manual:'Последствия горения; броня цели теряет 1 ОБ за попадание.'},
  stormMicroplasma:{dmg:-2,pen:2,rangeAdd:10,remove:['overheat'],manual:'Нет максимального режима; +1 кг.'},
  stormPoisonRounds:{add:['toxic'],manual:'При осечке стрелок получает 1к5 урона без брони и БВ.'},
  stormSnareRounds:{dmg:-2,add:['snare']},
  stormVoidRounds:{manual:'Стрельба в вакууме; в обычной атмосфере −1 к урону.'},
  stormTracer:{attackAuto:5,manual:'Скрытого стрелка в этот ход легче поразить (+5).'},
  coreStormBolts:{type:'Энергетический',add:['shocking'],manual:'+3 урона по цели с особенностью «Машина».'},
  coreArmorPiercing:{pen:3},
  coreExplosiveArrows:{attack:-10,type:'Взрывной',remove:['primitive']},
  coreAmputator:{dmg:2},
  coreInferno:{manual:'После попадания цель проходит Ловкость или загорается.'},
  coreBleeder:{manual:'+3 урона только по живым целям; не действует на Демонов и Машин.'},
  corePenetratorCharge:{dmg:1,penSet:4,mag:1,remove:['reliable'],manual:'Два броска урона, берётся лучший.'},
  coreDumDum:{dmg:2,manual:'Очки брони цели удваиваются.'},
  coreExpanding:{dmg:1,pen:1},
  tauKrootSniperRounds:{formula:'1d10+7',type:'Энергетический',penSet:5,mag:1,rate:'1/-/-',add:['accurate']},
  blackScreamingShurikens:{manual:'Пугающий звук и действие по описанию книги.'},
  blackGasRounds:{manual:'Результат зависит от вида газа.'},
  blackIncendiaryRounds:{type:'Энергетический'},
  blackMicroExplosiveNeedles:{dmg:4,type:'Взрывной',add:['tearing'],remove:['toxic']},
  blackModifiedBolts:{formula:'1d10+5',type:'Взрывной',penSet:4,add:['tearing'],remove:['scatter'],rangeAdd:30,unreliable:true},
  blackMonoDarts:{rangeMul:1.1,penSet:2},
  blackPoisonMonoDarts:{rangeMul:1.1,penSet:2,add:['toxic']},
  blackShockRounds:{add:['shocking'],remove:['scatter']},
  blackSlugs:{dmg:1,pen:2,remove:['scatter']},
  blackToxicPromethium:{add:['toxic']},
  blackFuzeline:{type:'Взрывной',byClass:{'Пистолет':0,'Основное':1,'Тяжёлое':3}},
  owPoisonArrows:{add:['toxic'],manual:'Отравленное (2).'},
  faithBlessed:{add:['sanctified']},
  faithCapacitor:{dmg:-1,add:['shocking']},
  faithDragonfire:{dmg:-1,add:['blast'],radius:2,manual:'Цель проходит Рутинный (+20) тест Ловкости или загорается.'},
  faithHellfire:{pen:-2,add:['toxic'],manual:'−30 к тесту Выносливости против токсина.'},
  faithHighExplosive:{type:'Взрывной',pen:-2,add:['blast'],radius:1},
  faithKraken:{dmg:-1,pen:4},
  faithPurgatus:{add:['sanctified'],manual:'Поражённый псайкер или варп-сущность: Серьёзный (+0) тест Силы воли, иначе бросок «Опасности варпа».'},
  faithPyre:{add:['sanctified','cleansingFire'],manual:'Горящий псайкер проваливает Силу воли при силе и получает ещё 1к10 энергетического урона.'},
  faithVengeance:{dmg:3,pen:3,add:['unstable','overheat']},
});
const signed=n=>n?`${n>0?'+':''}${n}`:'';
/** Профиль оружия с заряженными особыми патронами (только для обычного стрелкового оружия). */
export function applyRounds(w){
  const e=w?.specialRounds&&w.kind==='ranged'&&w.bookFamily!=='launcher'?ROUND_EFFECTS[w.specialRounds]:null;
  if(!e||w.roundsApplied)return w;
  const traits=new Set(w.traits||[]);
  for(const id of e.remove||[])traits.delete(id);
  for(const id of e.add||[])traits.add(id);
  if(e.unreliable){if(traits.has('reliable'))traits.delete('reliable');else traits.add('unreliable');}
  const dmg=(e.dmg||0)+(e.byClass?.[w.weaponClass]||0);
  const base=e.formula||String(w.damage||'0');
  let range=Number(w.range)||0;if(e.rangeMul)range=Math.round(range*e.rangeMul);if(e.rangeAdd)range+=e.rangeAdd;
  const m=/^(.*?)([+-]\d+)$/.exec(base),sum=m?Number(m[2])+dmg:dmg;
  const damage=dmg?(m?m[1]+(sum?signed(sum):''):base+signed(dmg)):base;
  const out={...w,roundsApplied:true,traits:[...traits],damage,
    penetration:Math.max(0,e.penSet!=null?e.penSet:(Number(w.penetration)||0)+(e.pen||0)),range:Math.max(1,range)};
  if(e.type)out.damageType=e.type;
  if(e.radius)out.propertyParameters={...(w.propertyParameters||{}),radius:e.radius};
  if(e.mag)out.ammoMax=e.mag;
  if(e.rate){const [a,b,c]=e.rate.split('/').map(n=>n==='-'?0:Number(n));out.modes={single:!!a,semi:!!b,auto:!!c};if(!out.modes[out.mode])out.mode=a?'single':b?'semi':'auto';}
  return out;
}
/** Бонус к попаданию от патронов. */
export function roundsAttackBonus(w){
  const e=w?.specialRounds&&w.kind==='ranged'?ROUND_EFFECTS[w.specialRounds]:null;
  return e?(e.attack||0)+(e.attackAuto&&w.mode==='auto'?e.attackAuto:0):0;
}
/** Короткое описание: что учтено само и что остаётся ведущему. */
export function roundsSummary(id,weaponClass){
  const e=ROUND_EFFECTS[id];if(!e)return '';
  const NAMES={scatter:'Разброс',overheat:'Перегревающееся',toxic:'Отравленное',snare:'Опутывающее',shocking:'Шоковое',primitive:'Примитивное',reliable:'Надёжное',
    accurate:'Точное',tearing:'Разрывающее',sanctified:'Освящённое',blast:'Взрыв',cleansingFire:'Очищающий огонь',unstable:'Нестабильное'};
  const dmg=(e.dmg||0)+(e.byClass?.[weaponClass]||0),parts=[];
  if(e.formula)parts.push(`урон ${e.formula}`);if(dmg)parts.push(`урон ${signed(dmg)}`);
  if(e.penSet!=null)parts.push(`ББ ${e.penSet}`);if(e.pen)parts.push(`ББ ${signed(e.pen)}`);
  if(e.type)parts.push(`тип ${e.type.toLowerCase()}`);
  if(e.add?.length)parts.push('+'+e.add.map(t=>NAMES[t]||t).join(', +'));if(e.remove?.length)parts.push('без '+e.remove.map(t=>NAMES[t]||t).join(', '));
  if(e.radius)parts.push(`Взрыв (${e.radius})`);if(e.rangeMul)parts.push(`дальность ×${e.rangeMul}`);if(e.rangeAdd)parts.push(`дальность +${e.rangeAdd} м`);
  if(e.mag)parts.push(`магазин ${e.mag}`);if(e.rate)parts.push(`режимы ${e.rate}`);if(e.attack)parts.push(`попадание ${signed(e.attack)}`);if(e.attackAuto)parts.push(`длинная очередь ${signed(e.attackAuto)}`);
  if(e.unreliable)parts.push('теряет Надёжное или становится Ненадёжным');
  return [parts.length?`Учтено само: ${parts.join('; ')}.`:'',e.manual?`Ведущий: ${e.manual}`:''].filter(Boolean).join(' ');
}
