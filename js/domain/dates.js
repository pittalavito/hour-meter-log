// Dates are 'YYYY-MM-DD' strings and months 'YYYY-MM' strings, always in local time.

export function toIso(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function fromIso(iso) {
  const [year, month, day = 1] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export const today = () => toIso(new Date());
export const monthOf = (iso) => iso.slice(0, 7);
export const isSunday = (iso) => fromIso(iso).getDay() === 0;

export function addDays(iso, count) {
  const date = fromIso(iso);
  date.setDate(date.getDate() + count);
  return toIso(date);
}

export function addMonths(month, count) {
  const date = fromIso(month);
  date.setMonth(date.getMonth() + count);
  return monthOf(toIso(date));
}

export function daysBetween(from, to) {
  return Math.round((fromIso(to) - fromIso(from)) / 86_400_000);
}

/** The last `count` calendar days of a month, in order. */
export function lastDaysOfMonth(month, count) {
  const end = addDays(`${addMonths(month, 1)}-01`, -1);
  return Array.from({ length: count }, (_, i) => addDays(end, i - count + 1));
}

const format = (iso, options) => fromIso(iso).toLocaleDateString('it-IT', options);
const capitalize = (text) => text[0].toUpperCase() + text.slice(1);

export const formatLong = (iso) => capitalize(format(iso, { weekday: 'long', day: 'numeric', month: 'long' }));
export const formatWeekday = (iso) => format(iso, { weekday: 'short', day: 'numeric' });
export const formatMonth = (month) => capitalize(format(month, { month: 'long', year: 'numeric' }));
export const formatShort = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
export const formatFull = (iso) => iso.split('-').reverse().join('/');
