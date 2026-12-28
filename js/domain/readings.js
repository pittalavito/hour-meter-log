import { daysBetween, monthOf } from './dates.js';

/**
 * One reading per vehicle per day.
 * @typedef {Object} Reading
 * @property {string} date
 * @property {string} vehicleId
 * @property {string} client
 * @property {string} operator
 * @property {'giorno'|'notte'} shift
 * @property {number|null} hours         value confirmed from the meter
 * @property {number|null} estimate      month-end estimate, kept after the real reading arrives
 * @property {boolean} hasPhoto
 * @property {number|null} detectedHours value read from the photo, not confirmed yet
 */

export const SHIFTS = ['giorno', 'notte'];

export const STATUS = {
  CONFIRMED: 'confirmed',
  TO_CONFIRM: 'to-confirm', // number read from the photo, waiting for the user
  TO_READ: 'to-read', // photo saved without a number
  ESTIMATED: 'estimated',
};

const HOURS_PER_DAY = 24;

export const readingKey = ({ date, vehicleId }) => `${date}|${vehicleId}`;
export const normalizeVehicleId = (text) => text.trim().toUpperCase();
export const byDate = (a, b) => a.date.localeCompare(b.date);

export function statusOf(reading) {
  if (reading.hours != null) return STATUS.CONFIRMED;
  if (!reading.hasPhoto) return STATUS.ESTIMATED;
  return reading.detectedHours != null ? STATUS.TO_CONFIRM : STATUS.TO_READ;
}

/** The value to send to the client: the real one if there is one, else the estimate. */
export const reportedHours = (reading) => reading.hours ?? reading.estimate;

export const inMonth = (readings, month) => readings.filter((r) => monthOf(r.date) === month);

export const confirmedFor = (readings, vehicleId) =>
  readings.filter((r) => r.vehicleId === vehicleId && r.hours != null).sort(byDate);

export const previousReading = (readings, vehicleId, date) =>
  confirmedFor(readings, vehicleId).filter((r) => r.date < date).at(-1);

export const nextReading = (readings, vehicleId, date) =>
  confirmedFor(readings, vehicleId).find((r) => r.date > date);

/**
 * Compares a value with the readings around it.
 * @returns {null | {type: 'below-previous'|'too-many-hours'|'above-next', reference: Reading}}
 */
export function findAnomaly(readings, { vehicleId, date, hours }) {
  if (hours == null) return null;
  const previous = previousReading(readings, vehicleId, date);
  const next = nextReading(readings, vehicleId, date);

  if (previous && hours < previous.hours) return { type: 'below-previous', reference: previous };
  if (previous && hours - previous.hours > HOURS_PER_DAY * daysBetween(previous.date, date)) {
    return { type: 'too-many-hours', reference: previous };
  }
  if (next && hours > next.hours) return { type: 'above-next', reference: next };
  return null;
}
