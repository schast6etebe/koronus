// Очки безумия на листе = записанное значение + добавки происхождения и мутаций (origins/runtime.mjs).
// Чтобы добавки не записывались в сам актёр второй раз, все изменения идут от записанного значения.
export const insanitySource=actor=>Number(actor?._source?.system?.insanity??actor?.system?.insanity)||0;
/** Добавка происхождения и мутаций к записанному значению. */
export const insanityExtras=actor=>(Number(actor?.system?.insanity)||0)-insanitySource(actor);
/** Данные для actor.update: изменить очки безумия на delta (результат не меньше 0). */
export const insanityPatch=(actor,delta)=>({'system.insanity':Math.max(0,insanitySource(actor)+Math.trunc(Number(delta)||0))});
