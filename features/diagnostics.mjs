import { evaluateCondition, get } from "./conditions.mjs";
const labels = {
  "item.carried": [
    "Предмет находится у персонажа",
    "Возьмите предмет с собой.",
  ],
  "item.equipped": ["Предмет надет или подготовлен", "Нажмите «Экипировать»."],
  "item.active": ["Устройство включено", "Включите устройство."],
  "item.damaged": [
    "Предмет исправен",
    "Отремонтируйте предмет или подтвердите исправность у ведущего.",
  ],
  "environment.darkness": [
    "В точке проверки темно",
    "Укажите освещение для этой проверки; ведущий может подтвердить его для токена, зоны или на время.",
  ],
  "query.sense": [
    "Проверка использует нужный орган чувств",
    "Укажите способ восприятия в проверке.",
  ],
  "query.purpose": [
    "Проверка соответствует назначению эффекта",
    "Выберите цель проверки.",
  ],
  "query.using": [
    "Инструмент используется в этой попытке",
    "Выберите инструмент при броске.",
  ],
  "item.parameters.hood": [
    "Капюшон поднят",
    "Поднимите капюшон на карточке плаща.",
  ],
  "item.parameters.anchored": ["Страховка закреплена", "Закрепите страховку."],
  "character.otherArmor": ["Учтена другая броня", "Проверьте надетую броню."],
  "character.powerArmor": [
    "Учтена силовая броня поверх",
    "Уточните тип брони у ведущего.",
  ],
  "item.resources.air.value": ["В баллоне есть кислород", "Замените баллон."],
  "character.jumpTrained": [
    "Изучено Пилотирование прыжкового ранца",
    "Изучите специализацию или уточните её у ведущего.",
  ],
};
export function conditionDetails(condition, context) {
  if (!condition) return [];
  if (Array.isArray(condition))
    return condition.flatMap((c) => conditionDetails(c, context));
  if (condition.all || condition.any)
    return (condition.all || condition.any).flatMap((c) =>
      conditionDetails(c, context),
    );
  const r = evaluateCondition(condition, context),
    known = get(context, condition.path),
    [name, remedy] = labels[condition.path] || [
      condition.reason || "Дополнительное условие",
      "Уточните условие в описании предмета или у ведущего.",
    ];
  return [
    {
      path: condition.path,
      name,
      state: r.ok ? "passed" : r.unknown ? "unknown" : "failed",
      value: known,
      remedy: r.ok ? "Выполнено" : remedy,
      confirmer: condition.path.startsWith("environment.")
        ? "Игрок для этой проверки или ведущий для токена/региона"
        : "Владелец предмета; спорное подтверждает ведущий",
    },
  ];
}
export function conditionMessage(detail) {
  return `${detail.state === "passed" ? "✓" : detail.state === "unknown" ? "?" : "✗"} ${detail.name}: ${detail.state === "passed" ? "выполнено" : detail.state === "unknown" ? "неизвестно" : "не выполнено"}. ${detail.remedy}`;
}
