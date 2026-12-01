// Транспорт (своё правило): пехота садится в соседнюю свою машину за 1 ОД (токен уходит с поля),
// высаживается на соседнюю с машиной клетку и в этот ход сохраняет 1 ОД.
// Если машину уничтожают, пассажиры выскакивают рядом и получают d10 урона без брони; нет места — отряд погибает.
// Вместимость — в отрядах, по шаблону машины. Чистые функции.
import { isInfantryKind } from './army-gear.mjs';

export const TRANSPORTS = Object.freeze({
  'rt-chimera': 1, 'rt-lander': 2,
  'chaos-cargo8': 1, 'chaos-eater-dropship': 2,
  'ork-trukk': 1, 'ork-wartruck': 1, 'ork-battlewagon': 2,
});
export const BAIL_OUT_DIE = 10;
export const capacityOf = unit => TRANSPORTS[String(unit?.templateId || '')] || 0;
export const cargoOf = unit => (Array.isArray(unit?.cargo) ? unit.cargo.map(String) : []);
export const freeSeats = unit => Math.max(0, capacityOf(unit) - cargoOf(unit).length);

/** Почему отряд не может сесть в машину (null — может). */
export function embarkError(passenger, vehicle) {
  if (!passenger || !vehicle) return 'Нет отряда или машины.';
  if (!isInfantryKind(passenger.kind)) return 'В транспорт садится только пехота.';
  if (passenger.embarkedIn) return 'Отряд уже в машине.';
  if (!capacityOf(vehicle)) return 'Эта машина не перевозит пехоту.';
  if (!freeSeats(vehicle)) return 'В машине нет мест.';
  if (vehicle.hp <= 0 || vehicle.status !== 'active') return 'Машина не может принять отряд.';
  return null;
}
