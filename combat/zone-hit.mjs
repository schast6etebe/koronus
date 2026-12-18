// Ручной ввод попадания по зоне тела: чистый расчёт (без Foundry). Правила те же, что в авто-расчёте оружия:
// броня зоны минус бронебойность, затем Бонус Выносливости; остаток — потеря ран; ниже 0 ран — критический урон.
export const DAMAGE_TYPES = Object.freeze(['Энергетический', 'Взрывной', 'Ударный', 'Режущий']);
export const CRITICAL_DEATH = 10;
/** Особенности оружия, которые можно отметить. calc — влияет на расчёт; иначе — напоминание в чате («не автоматизировано»). */
export const HIT_PROPS = Object.freeze([
  { id: 'ignoreArmor', name: 'Игнорирует броню', calc: true, hint: 'Эфирное оружие, Варп: броня зоны не считается.' },
  { id: 'ignoreToughness', name: 'Игнорирует БВ', calc: true, hint: 'Бонус Выносливости не вычитается.' },
  { id: 'primitive', name: 'Примитивное', calc: true, hint: 'Современная броня удваивается до вычета бронебойности; примитивная не удваивается.' },
  { id: 'scatter', name: 'Разброс (дальняя дистанция)', calc: true, hint: 'На дальней и сверхдальней дистанции броня удваивается.' },
  { id: 'felling', name: 'Разящее', calc: true, number: true, hint: 'Снижает множитель Сверхъестественной Выносливости цели на указанное число.' },
  { id: 'toxic', name: 'Отравленное', calc: false, hint: 'После потери ран: Выносливость −5 за каждую потерянную рану или к10 урона без брони и БВ.' },
  { id: 'shocking', name: 'Шоковое', calc: false, hint: 'Выносливость +10 за очко брони зоны; провал оглушает на половину потерянных ран.' },
  { id: 'snare', name: 'Опутывающее', calc: false, hint: 'Ловкость или путы.' },
  { id: 'flame', name: 'Огненное', calc: false, hint: 'Вторая Ловкость избегает горения.' },
  { id: 'cleansingFire', name: 'Очищающий огонь', calc: false, hint: 'Тест Силы воли или цель загорается.' },
  { id: 'sanctified', name: 'Освящённое', calc: true, hint: 'Игнорирует удвоение Бонуса Выносливости от черт «Демон» и «Отродье Ада».' },
]);
const num = (v, d = 0) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : d; };
/** Броня против этого попадания: части брони [{value,primitive}] с учётом примитивного/разброса, минус бронебойность. */
export function protectionAgainst(parts, { penetration = 0, primitive = false, scatterFar = false } = {}) {
  const eff = a => {
    let v = Number(a.value) || 0;
    if (primitive && !a.primitive) v *= 2;
    if (!primitive && a.primitive) v = Math.ceil(v / 2);
    if (scatterFar) v *= 2;
    return v;
  };
  const ordinary = (parts?.ordinary || []).map(eff).reduce((a, b) => Math.max(a, b), 0);
  const adds = (parts?.adds || []).map(eff).reduce((a, b) => a + b, 0);
  return Math.max(0, ordinary + adds - Math.max(0, num(penetration)));
}
/** Полный расчёт попадания. wounds — текущие раны цели (могут быть ниже 0 у персонажа). */
export function computeHit(i) {
  const damage = Math.max(0, num(i.damage)), flags = i.flags || {}, wounds = num(i.wounds);
  const protection = flags.ignoreArmor ? 0 : protectionAgainst(i.armor, { penetration: i.penetration, primitive: !!flags.primitive, scatterFar: !!flags.scatter });
  const toughness = flags.ignoreToughness ? 0 : Math.max(0, num(i.toughness));
  const afterArmor = Math.max(0, damage - protection);
  const loss = Math.max(0, afterArmor - toughness);
  const normalLoss = Math.min(loss, Math.max(0, wounds));
  const criticalBase = loss - normalLoss;
  const criticalLoss = i.stoneSkin ? Math.ceil(criticalBase / 2) : criticalBase;
  const total = normalLoss + (i.npc ? 0 : criticalLoss);
  const raw = wounds - total;
  const remaining = i.npc ? Math.max(0, raw) : raw;
  const severity = !i.npc && raw < 0 ? -raw : 0;
  return { damage, protection, toughness, afterArmor, loss: total, normalLoss, criticalLoss: i.npc ? 0 : criticalLoss, remaining, severity,
    critical: severity > 0, overkill: severity > CRITICAL_DEATH, dead: i.npc ? loss > 0 && remaining <= 0 : severity > CRITICAL_DEATH };
}
/** Строка расчёта для окна и чата. */
export const hitLine = r => `Урон ${r.damage} − броня ${r.protection} − БВ ${r.toughness} = потеря ран ${r.loss}`;
