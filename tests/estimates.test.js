import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEstimates, compareWithPreviousEstimates, defaultEstimateDays } from '../js/domain/estimates.js';
import { reading } from './helpers.js';

const december = [
  reading('2026-12-24', 'A', 100),
  reading('2026-12-26', 'A', 108),
  reading('2026-12-28', 'A', 112),
];
const values = (list) => list.map((r) => [r.date.slice(8), r.estimate]);

test('estimate = last reading + average per chosen day', () => {
  assert.deepEqual(values(buildEstimates(december, '2026-12', ['2026-12-29', '2026-12-30', '2026-12-31'])),
    [['29', 118], ['30', 124], ['31', 130]]);
});

test('days left out add no hours', () => {
  assert.deepEqual(values(buildEstimates(december, '2026-12', ['2026-12-29', '2026-12-31'])), [['29', 118], ['31', 124]]);
});

test('days with a reading or a photo are not estimated', () => {
  const readings = [...december, reading('2026-12-30', 'A', null, { hasPhoto: true })];
  assert.deepEqual(values(buildEstimates(readings, '2026-12', ['2026-12-28', '2026-12-30', '2026-12-31'])), [['31', 124]]);
});

test('one reading only: the estimate is left blank', () => {
  assert.deepEqual(values(buildEstimates([reading('2026-12-28', 'B', 50)], '2026-12', ['2026-12-31'])), [['31', null]]);
});

test('default days are in the future and skip Sundays', () => {
  assert.deepEqual(defaultEstimateDays('2026-12', '2026-12-28'), ['2026-12-29', '2026-12-30', '2026-12-31']);
  assert.deepEqual(defaultEstimateDays('2027-01', '2027-01-28'), ['2027-01-29', '2027-01-30']); // the 31st is a Sunday
});

test('the next month shows how far the last estimate was', () => {
  const readings = [
    reading('2026-12-30', 'A', null, { estimate: 124 }),
    reading('2026-12-31', 'A', null, { estimate: 130 }),
    reading('2027-01-02', 'A', 127.5),
    reading('2026-12-31', 'B', null, { estimate: 10 }),
  ];
  const result = compareWithPreviousEstimates(readings, '2027-01');
  assert.deepEqual(result.map((r) => [r.estimate.vehicleId, r.actual.date, r.difference]), [['A', '2027-01-02', -2.5]]);
});
