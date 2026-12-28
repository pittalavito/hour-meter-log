import { STORES } from './db.js';
import { readingKey } from '../domain/readings.js';

/**
 * App data. Readings, vehicles and settings are kept in memory and written
 * through to the database; photos are heavy and are loaded one at a time.
 */
export async function createStore(db) {
  const readings = new Map(await db.entries('readings'));
  const vehicles = new Map(await db.entries('vehicles'));
  const settings = new Map(await db.entries('settings'));

  const store = {
    readings: () => [...readings.values()],
    reading: (key) => readings.get(key),
    vehicles: () => [...vehicles.values()].sort((a, b) => a.id.localeCompare(b.id)),
    vehicle: (id) => vehicles.get(id),
    setting: (name) => settings.get(name),
    photo: (key) => db.get('photos', key),

    async saveReading(reading) {
      const key = readingKey(reading);
      await db.put('readings', key, reading);
      readings.set(key, reading);
    },

    /** `photo` is a data URL, or null for none. */
    async saveReadingWithPhoto(reading, photo) {
      const key = readingKey(reading);
      if (photo) await db.put('photos', key, photo);
      else await db.delete('photos', key);
      await store.saveReading({ ...reading, hasPhoto: Boolean(photo) });
    },

    async deleteReading(key) {
      await db.delete('readings', key);
      await db.delete('photos', key);
      readings.delete(key);
    },

    /** Removes what was read from the meter; an estimate for that day stays. */
    async discardMeasurement(key) {
      const reading = readings.get(key);
      if (reading.estimate == null) return store.deleteReading(key);
      await store.saveReadingWithPhoto({ ...reading, hours: null, detectedHours: null }, null);
    },

    async saveVehicle(vehicle) {
      await db.put('vehicles', vehicle.id, vehicle);
      vehicles.set(vehicle.id, vehicle);
    },

    async saveSetting(name, value) {
      await db.put('settings', name, value);
      settings.set(name, value);
    },

    async clear() {
      for (const name of STORES) await db.clear(name);
      [readings, vehicles, settings].forEach((map) => map.clear());
    },
  };
  return store;
}
