import test from 'node:test';
import assert from 'node:assert/strict';
import { STATUS, findAnomaly, statusOf } from '../js/domain/readings.js';
import { reading } from './helpers.js';

const readings = [reading('2026-12-01', 'A', 100), reading('2026-12-03', 'A', 110)];
const anomaly = (date, hours) => findAnomaly(readings, { vehicleId: 'A', date, hours })?.type;

test('odd values are reported', () => {
  assert.equal(anomaly('2026-12-04', 105), 'below-previous');
  assert.equal(anomaly('2026-12-04', 135), 'too-many-hours');
  assert.equal(anomaly('2026-12-02', 111), 'above-next');
});

test('normal values, first readings and empty values are fine', () => {
  assert.equal(anomaly('2026-12-04', 118), undefined);
  assert.equal(anomaly('2026-12-02', 105), undefined);
  assert.equal(anomaly('2026-12-04', null), undefined);
  assert.equal(findAnomaly(readings, { vehicleId: 'B', date: '2026-12-04', hours: 9 }), null);
});

test('status follows hours, photo and detected number', () => {
  assert.equal(statusOf(reading('2026-12-01', 'A', 1)), STATUS.CONFIRMED);
  assert.equal(statusOf(reading('2026-12-01', 'A', null, { hasPhoto: true })), STATUS.TO_READ);
  assert.equal(statusOf(reading('2026-12-01', 'A', null, { hasPhoto: true, detectedHours: 5 })), STATUS.TO_CONFIRM);
  assert.equal(statusOf(reading('2026-12-01', 'A', null, { estimate: 5 })), STATUS.ESTIMATED);
});
