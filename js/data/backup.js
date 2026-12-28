// The backup is a JSON file with readings and vehicles. Photos are left out: too heavy.
import { SHIFTS } from '../domain/readings.js';

const APP = 'hour-meter-log';
const VERSION = 1;

export const createBackup = (store) =>
  JSON.stringify({
    app: APP,
    version: VERSION,
    markEstimates: Boolean(store.setting('markEstimates')),
    vehicles: store.vehicles(),
    readings: store.readings(),
  });

const text = (value) => String(value ?? '');
const numberOrNull = (value) => (Number.isFinite(value) ? value : null);
const shift = (value) => (SHIFTS.includes(value) ? value : SHIFTS[0]);

function parseReading(raw) {
  const isValid = raw?.vehicleId && /^\d{4}-\d{2}-\d{2}$/.test(raw.date);
  const hours = numberOrNull(raw?.hours);
  const estimate = numberOrNull(raw?.estimate);
  if (!isValid || (hours == null && estimate == null)) return [];
  return {
    date: raw.date,
    vehicleId: text(raw.vehicleId),
    client: text(raw.client),
    operator: text(raw.operator),
    shift: shift(raw.shift),
    hours,
    estimate,
    hasPhoto: false,
    detectedHours: null,
  };
}

function parseVehicle(raw) {
  if (!raw?.id) return [];
  return {
    id: text(raw.id),
    client: text(raw.client),
    operator: text(raw.operator),
    shift: shift(raw.shift),
    active: raw.active !== false,
  };
}

/** Checks a backup file. Throws if it is not one. */
export function parseBackup(json) {
  const raw = JSON.parse(json);
  if (raw?.app !== APP || !Array.isArray(raw.readings) || !Array.isArray(raw.vehicles)) {
    throw new Error('Not a backup of this app');
  }
  return {
    markEstimates: raw.markEstimates === true,
    vehicles: raw.vehicles.flatMap(parseVehicle),
    readings: raw.readings.flatMap(parseReading),
  };
}

/** Replaces all the data in the store with the backup. */
export async function restoreBackup(store, backup) {
  await store.clear();
  await store.saveSetting('initialized', true);
  await store.saveSetting('markEstimates', backup.markEstimates);
  for (const vehicle of backup.vehicles) await store.saveVehicle(vehicle);
  for (const reading of backup.readings) await store.saveReading(reading);
}
