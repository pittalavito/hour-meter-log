import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, csvFilename, toCsv } from '../js/domain/csv.js';
import { reading } from './helpers.js';

const readings = [
  reading('2026-12-31', 'A', null, { estimate: 130 }),
  reading('2026-12-28', 'B', 50.5, { client: 'Rossi; "figli"' }),
  reading('2026-12-28', 'A', 112),
  reading('2026-12-29', 'A', null, { hasPhoto: true }),
  reading('2026-11-30', 'A', 90),
];

test('rows are sorted, Italian style, without unread photos', () => {
  assert.equal(toCsv(buildReport(readings, '2026-12')), [
    'data;cliente;giorno/notte;lettura ore fine giornata;utilizzatore;id mezzo',
    '28/12/2026;Edilnova;giorno;112,0;Marco;A',
    '28/12/2026;"Rossi; ""figli""";giorno;50,5;Marco;B',
    '31/12/2026;Edilnova;giorno;130,0;Marco;A',
    '',
  ].join('\r\n'));
});

test('client filter and estimate column', () => {
  const report = buildReport(readings, '2026-12', { client: 'Edilnova', markEstimates: true });
  assert.deepEqual(report.rows.map((row) => row.at(-1)), ['effettiva', 'stima']);
});

test('file name', () => {
  assert.equal(csvFilename('2026-12', ''), 'letture-2026-12.csv');
  assert.equal(csvFilename('2026-12', 'Scavi Costa'), 'letture-2026-12-scavi-costa.csv');
});
