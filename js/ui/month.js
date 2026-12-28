import { BOM, buildReport, csvFilename, toCsv } from '../domain/csv.js';
import { addMonths, formatMonth, formatShort, formatWeekday, monthOf, today } from '../domain/dates.js';
import {
  averageDailyHours, buildEstimates, compareWithPreviousEstimates, defaultEstimateDays, estimableDays, vehiclesReadIn,
} from '../domain/estimates.js';
import { formatHours, parseHours } from '../domain/numbers.js';
import { STATUS, inMonth, previousReading, readingKey, reportedHours, statusOf } from '../domain/readings.js';
import { saveTextFile } from '../services/files.js';
import { html, timestamp, toast } from './dom.js';

const PREVIEW_ROWS = 12;
const isEstimated = (reading) => statusOf(reading) === STATUS.ESTIMATED;
const exportedSetting = (month) => `exported:${month}`;

export function createMonthView({ store, refresh }) {
  let month = monthOf(today());
  let client = '';
  let chosenDays = null; // null: use the saved estimates or the default days

  const monthReadings = () => inMonth(store.readings(), month);
  const monthEstimates = () => monthReadings().filter(isEstimated);
  const report = () => buildReport(store.readings(), month, { client, markEstimates: store.setting('markEstimates') });

  function selectedDays() {
    if (chosenDays) return chosenDays;
    const saved = [...new Set(monthEstimates().map((r) => r.date))].sort();
    return saved.length ? saved : defaultEstimateDays(month, today());
  }

  function header() {
    const readings = monthReadings();
    const count = (test) => readings.filter(test).length;
    const estimates = count((r) => isEstimated(r) && r.estimate != null);
    return html`<div class="stepper">
      <button data-action="moveMonth" data-months="-1" aria-label="Mese prima">‹</button>
      <div>
        <h1>${formatMonth(month)}</h1>
        <p class="small">${vehiclesReadIn(readings, month).length} mezzi, ${count((r) => r.hours != null)} letture, ${estimates} stime</p>
      </div>
      <button data-action="moveMonth" data-months="1" aria-label="Mese dopo" ${month >= monthOf(today()) && html`disabled`}>›</button>
    </div>`;
  }

  function footer() {
    const count = report().rows.length;
    return html`<button class="primary wide" data-action="exportCsv" ${!count && html`disabled`}>Esporta CSV (${count} righe)</button>`;
  }

  function estimateInput(estimate) {
    if (!estimate) return null;
    const value = estimate.estimate == null ? '' : formatHours(estimate.estimate);
    const label = `${estimate.vehicleId}, ${formatWeekday(estimate.date)}`;
    return html`<input inputmode="decimal" data-change="editEstimate" data-key="${readingKey(estimate)}" value="${value}" aria-label="${label}">`;
  }

  function estimatesTable(estimates) {
    const days = [...new Set(estimates.map((r) => r.date))].sort();
    const vehicleIds = [...new Set(estimates.map((r) => r.vehicleId))].sort();
    const row = (id) => {
      const average = averageDailyHours(store.readings(), id, days[0]);
      return html`<tr>
        <td><b>${id}</b><span class="small muted">${average == null ? 'scrivi le ore' : `media ${formatHours(average)}`}</span></td>
        ${days.map((day) => html`<td>${estimateInput(estimates.find((r) => r.vehicleId === id && r.date === day))}</td>`)}
      </tr>`;
    };
    return html`<table class="estimates">
      <tr><th>Mezzo</th>${days.map((day) => html`<th>${formatWeekday(day)}</th>`)}</tr>
      ${vehicleIds.map(row)}
    </table>`;
  }

  function estimatesSection(readings) {
    if (!vehiclesReadIn(readings, month).length) {
      return html`<h2>Stime di fine mese</h2><p class="muted">Servono prima delle letture in questo mese.</p>`;
    }
    const days = selectedDays();
    const estimates = readings.filter(isEstimated);
    return html`<h2>Stime di fine mese</h2>
      <div class="chips even">${estimableDays(month).map((day) => html`
        <button data-action="toggleDay" data-day="${day}" aria-pressed="${String(days.includes(day))}">${formatWeekday(day)}</button>`)}
      </div>
      <div class="actions">
        <button class="primary" data-action="calculate" ${!days.length && html`disabled`}>${estimates.length ? 'Ricalcola le stime' : 'Calcola le stime'}</button>
        ${estimates.length > 0 && html`<button data-action="removeEstimates">Togli le stime</button>`}
      </div>
      <p class="small muted">${estimates.length
        ? 'Tocca un numero per correggerlo. Ricalcolando, le correzioni si perdono.'
        : 'Scegli i giorni: ultima lettura più la media di ore al giorno del mezzo.'}</p>
      ${estimates.length > 0 && estimatesTable(estimates)}`;
  }

  function comparisonSection() {
    const comparisons = compareWithPreviousEstimates(store.readings(), month);
    if (!comparisons.length) return null;
    const signed = (value) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatHours(Math.abs(value))} h`;
    return html`<h2>Stime del mese prima</h2>
      <p class="small muted">Ultima stima e prima lettura vera dopo.</p>
      <ul>${comparisons.map(({ estimate, actual, difference }) => html`<li class="row static">
        <span><b>${estimate.vehicleId}</b><span class="small muted">stima ${formatShort(estimate.date)}: ${formatHours(estimate.estimate)}, letta ${formatShort(actual.date)}: ${formatHours(actual.hours)}</span></span>
        <b>${signed(difference)}</b>
      </li>`)}</ul>`;
  }

  function missingWarning(readings) {
    const missing = readings.filter((r) => reportedHours(r) == null).length;
    if (!missing) return null;
    return html`<p class="error">${missing === 1 ? '1 riga senza ore resta fuori' : `${missing} righe senza ore restano fuori`} dal CSV: foto da confermare o stime vuote.</p>`;
  }

  function csvSection(readings) {
    const clients = [...new Set(readings.map((r) => r.client).filter(Boolean))].sort();
    if (!clients.includes(client)) client = '';
    const { header: columns, rows } = report();
    const exportedAt = store.setting(exportedSetting(month));
    return html`<h2>CSV</h2>
      ${exportedAt && html`<p class="small muted">Già esportato il ${exportedAt}.</p>`}
      <label>Cliente<select data-change="chooseClient">
        <option value="">Tutti</option>
        ${clients.map((name) => html`<option ${name === client && html`selected`}>${name}</option>`)}
      </select></label>
      <label class="switch"><input type="checkbox" data-change="markEstimates" ${store.setting('markEstimates') && html`checked`}>Aggiungi una colonna che segna le stime</label>
      <div class="actions">
        <button data-action="copyCsv" ${!rows.length && html`disabled`}>Copia il CSV</button>
      </div>
      ${rows.length > 0 && html`<details><summary>Anteprima delle ultime righe</summary><div class="scroll"><table class="preview">
        <tr>${columns.map((name) => html`<th>${name}</th>`)}</tr>
        ${rows.slice(-PREVIEW_ROWS).map((row) => html`<tr>${row.map((cell) => html`<td>${cell}</td>`)}</tr>`)}
      </table></div></details>`}`;
  }

  function body() {
    const readings = monthReadings();
    return html`${missingWarning(readings)}${estimatesSection(readings)}${comparisonSection()}${csvSection(readings)}`;
  }

  async function replaceEstimates(days) {
    for (const old of monthEstimates()) await store.deleteReading(readingKey(old));
    const estimates = buildEstimates(store.readings(), month, days);
    for (const estimate of estimates) await store.saveReading(estimate);
    chosenDays = null;
    refresh();
    return estimates.length;
  }

  const actions = {
    moveMonth(button) {
      month = addMonths(month, Number(button.dataset.months));
      chosenDays = null;
      refresh();
    },
    toggleDay({ dataset: { day } }) {
      const days = selectedDays();
      chosenDays = days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort();
      refresh();
    },
    async calculate() {
      const count = await replaceEstimates(selectedDays());
      toast(count ? `${count} stime calcolate` : 'In quei giorni ci sono già letture vere');
    },
    removeEstimates: () => replaceEstimates([]),
    async exportCsv() {
      const exportedMonth = month;
      try {
        await saveTextFile(csvFilename(month, client), BOM + toCsv(report()), 'text/csv');
      } catch {
        return toast('CSV non salvato');
      }
      await store.saveSetting(exportedSetting(exportedMonth), timestamp());
      refresh();
      toast('CSV pronto');
    },
    async copyCsv() {
      try {
        await navigator.clipboard.writeText(toCsv(report()));
        toast('CSV copiato');
      } catch {
        toast('Copia non riuscita');
      }
    },
  };

  const changes = {
    chooseClient(select) {
      client = select.value;
      refresh();
    },
    async markEstimates(checkbox) {
      await store.saveSetting('markEstimates', checkbox.checked);
      refresh();
    },
    async editEstimate(input) {
      const reading = store.reading(input.dataset.key);
      const hours = parseHours(input.value);
      const last = previousReading(store.readings(), reading.vehicleId, reading.date);
      const isLow = hours != null && last && hours < last.hours;
      input.classList.toggle('invalid', Number.isNaN(hours) || Boolean(isLow));
      if (Number.isNaN(hours)) return toast('Scrivi solo il numero');
      await store.saveReading({ ...reading, estimate: hours });
      input.value = hours == null ? '' : formatHours(hours);
      if (isLow) toast(`È meno dell'ultima lettura (${formatHours(last.hours)})`);
    },
  };

  return { header, body, footer, actions, changes, onShow: () => { chosenDays = null; } };
}
