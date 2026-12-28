import { STATUS, readingKey, statusOf } from '../domain/readings.js';

const STOP_CODES = ['rate_limited', 'not_granted'];

/** Reads the photos saved without a number. Numbers found still have to be confirmed. */
export async function readPendingPhotos(store, reader) {
  const pending = store.readings().filter((r) => statusOf(r) === STATUS.TO_READ);
  let read = 0;
  let failed = 0;

  for (const key of pending.map(readingKey)) {
    try {
      const { hours } = await reader.read(await store.photo(key));
      const current = store.reading(key); // it may have changed in the meantime
      if (!current || statusOf(current) !== STATUS.TO_READ) continue;
      if (hours == null) {
        failed++;
      } else {
        await store.saveReading({ ...current, detectedHours: hours });
        read++;
      }
    } catch (error) {
      failed++;
      if (STOP_CODES.includes(error?.code)) break;
    }
  }
  return { read, failed };
}
