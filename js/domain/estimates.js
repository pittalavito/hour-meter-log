import { addMonths, daysBetween, isSunday, lastDaysOfMonth } from './dates.js';
import { roundToTenth } from './numbers.js';
import { byDate, confirmedFor, inMonth, previousReading, readingKey } from './readings.js';

export const MAX_ESTIMATED_DAYS = 4;
const AVERAGE_WINDOW_DAYS = 35;

export const estimableDays = (month) => lastDaysOfMonth(month, MAX_ESTIMATED_DAYS);

/** Days selected by default: those still to come, without Sundays. */
export const defaultEstimateDays = (month, today) =>
  estimableDays(month).filter((day) => day > today && !isSunday(day));

export const vehiclesReadIn = (readings, month) =>
  [...new Set(inMonth(readings, month).filter((r) => r.hours != null).map((r) => r.vehicleId))].sort();

/** Average hours between one reading and the next, or null with fewer than two readings. */
export function averageDailyHours(readings, vehicleId, before) {
  const recent = confirmedFor(readings, vehicleId).filter(
    (r) => r.date < before && daysBetween(r.date, before) <= AVERAGE_WINDOW_DAYS,
  );
  if (recent.length < 2) return null;
  return Math.max(0, (recent.at(-1).hours - recent[0].hours) / (recent.length - 1));
}

/**
 * Estimates the chosen days for every vehicle read in the month:
 * last reading + average daily hours for each chosen day since then.
 * Days that already have a reading or a photo are skipped. With no average
 * available the estimate is null, for the user to fill in.
 */
export function buildEstimates(readings, month, days) {
  const taken = new Set(readings.map(readingKey));

  return vehiclesReadIn(readings, month).flatMap((vehicleId) =>
    days
      .filter((date) => !taken.has(readingKey({ date, vehicleId })))
      .flatMap((date) => {
        const last = previousReading(readings, vehicleId, date);
        if (!last) return [];
        const average = averageDailyHours(readings, vehicleId, date);
        const workedDays = days.filter((day) => day > last.date && day <= date).length;
        return {
          date,
          vehicleId,
          client: last.client,
          operator: last.operator,
          shift: last.shift,
          hours: null,
          estimate: average == null ? null : roundToTenth(last.hours + average * workedDays),
          hasPhoto: false,
          detectedHours: null,
        };
      }),
  );
}

/** Last estimate of the previous month against the first real reading from that day on. */
export function compareWithPreviousEstimates(readings, month) {
  const estimated = inMonth(readings, addMonths(month, -1)).filter((r) => r.estimate != null).sort(byDate);
  const lastByVehicle = new Map(estimated.map((r) => [r.vehicleId, r]));

  return [...lastByVehicle.values()]
    .map((estimate) => {
      const actual = confirmedFor(readings, estimate.vehicleId).find((r) => r.date >= estimate.date);
      return actual && { estimate, actual, difference: roundToTenth(actual.hours - estimate.estimate) };
    })
    .filter(Boolean)
    .sort((a, b) => a.estimate.vehicleId.localeCompare(b.estimate.vehicleId));
}
