import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, addMonths, daysBetween, lastDaysOfMonth } from '../js/domain/dates.js';
import { formatHours, parseHours } from '../js/domain/numbers.js';

test('dates cross months, years and leap days', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(daysBetween('2026-03-28', '2026-03-30'), 2); // clocks change on the 29th
  assert.deepEqual(lastDaysOfMonth('2028-02', 2), ['2028-02-28', '2028-02-29']);
});

test('hours are read in Italian and English style', () => {
  assert.equal(parseHours('1234,5'), 1234.5);
  assert.equal(parseHours('1.234,5'), 1234.5);
  assert.equal(parseHours('1234.5'), 1234.5);
  assert.equal(parseHours('1.234'), 1234);
  assert.equal(parseHours(' '), null);
  assert.ok(Number.isNaN(parseHours('12a')));
  assert.equal(formatHours(1234), '1234,0');
});
