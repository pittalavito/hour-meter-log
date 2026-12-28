import { formatFull } from './dates.js';
import { formatHours } from './numbers.js';
import { byDate, inMonth, reportedHours } from './readings.js';

// Semicolon, decimal comma and BOM: what Excel in Italian opens correctly.
const SEPARATOR = ';';
const LINE_END = '\r\n';
export const BOM = '\ufeff';

const COLUMNS = [
  ['data', (r) => formatFull(r.date)],
  ['cliente', (r) => r.client],
  ['giorno/notte', (r) => r.shift],
  ['lettura ore fine giornata', (r) => formatHours(reportedHours(r))],
  ['utilizzatore', (r) => r.operator],
  ['id mezzo', (r) => r.vehicleId],
];
const TYPE_COLUMN = ['tipo', (r) => (r.hours != null ? 'effettiva' : 'stima')];

/** @returns {{header: string[], rows: string[][]}} */
export function buildReport(readings, month, { client = '', markEstimates = false } = {}) {
  const columns = markEstimates ? [...COLUMNS, TYPE_COLUMN] : COLUMNS;
  const rows = inMonth(readings, month)
    .filter((r) => reportedHours(r) != null && (!client || r.client === client))
    .sort((a, b) => byDate(a, b) || a.vehicleId.localeCompare(b.vehicleId))
    .map((r) => columns.map(([, value]) => value(r)));
  return { header: columns.map(([name]) => name), rows };
}

const escapeCell = (text) => (/[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

export const toCsv = ({ header, rows }) =>
  [header, ...rows].map((row) => row.map(escapeCell).join(SEPARATOR) + LINE_END).join('');

export function csvFilename(month, client) {
  const slug = client.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `letture-${month}${slug ? `-${slug}` : ''}.csv`;
}
