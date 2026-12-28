import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackup, parseBackup, restoreBackup } from '../js/data/backup.js';
import { createMemoryDb } from '../js/data/db.js';
import { createStore } from '../js/data/store.js';
import { reading } from './helpers.js';

const vehicle = { id: 'A', client: 'Edilnova', operator: 'Marco', shift: 'notte', active: false };

test('data survives reopening the store', async () => {
  const db = createMemoryDb();
  const store = await createStore(db);
  await store.saveReadingWithPhoto(reading('2026-12-28', 'A', 112), 'data:photo');
  const reopened = await createStore(db);
  assert.equal(reopened.reading('2026-12-28|A').hasPhoto, true);
  assert.equal(await reopened.photo('2026-12-28|A'), 'data:photo');
});

test('deleting a real reading keeps the estimate already sent', async () => {
  const store = await createStore(createMemoryDb());
  await store.saveReading(reading('2026-12-31', 'A', 128, { estimate: 130 }));
  await store.saveReading(reading('2026-12-30', 'A', 120));
  await store.discardMeasurement('2026-12-31|A');
  await store.discardMeasurement('2026-12-30|A');
  assert.deepEqual(store.readings().map((r) => [r.date, r.hours, r.estimate]), [['2026-12-31', null, 130]]);
});

test('backup round trip', async () => {
  const source = await createStore(createMemoryDb());
  await source.saveVehicle(vehicle);
  await source.saveReading(reading('2026-12-28', 'A', 112));
  await source.saveReading(reading('2026-12-31', 'A', null, { estimate: 130 }));
  const target = await createStore(createMemoryDb());
  await target.saveReading(reading('2020-01-01', 'OLD', 1));
  await restoreBackup(target, parseBackup(createBackup(source)));
  assert.deepEqual(target.readings(), source.readings());
  assert.deepEqual(target.vehicles(), [vehicle]);
});

test('other files are refused', () => {
  assert.throws(() => parseBackup('ciao'));
  assert.throws(() => parseBackup('{"app":"other"}'));
});
