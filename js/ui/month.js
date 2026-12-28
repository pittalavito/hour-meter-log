import { BOM, buildReport, csvFilename, toCsv } from '../domain/csv.js';
import { addMonths, formatMonth, formatShort, formatWeekday, monthOf, today } from '../domain/dates.js';
import {
  averageDailyHours, buildEstimates, compareWithPreviousEstimates, defaultEstimateDays, estimableDays, vehiclesReadIn,
} from '../domain/estimates.js';
import { formatHours, parseHours } from '../domain/numbers.js';
import { STATUS, byDate, inMonth, previousReading, readingKey, reportedHours, statusOf } from '../domain/readings.js';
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

  const header = () => html`<div class="stepper">
    <button data-action="moveMonth" data-months="-1" aria-label="Mese prima">‹</button>
    <h1>${formatMonth(month)}</h1>
    <button data-action="moveMonth" data-months="1" aria-label="Mese dopo" ${month >= monthOf(today()) && html`disabled`}>›</button>
  </div>`;

  function figures(readings) {
    const count = (test) => readings.filter(test).length;
    return html`<div class="figures">
      <div><b>${vehiclesReadIn(readings, month).length}</b>mezzi</div>
      <div><b>${count((r) => r.hours != null)}</b>letture</div>
      <div><b>${count((r) => isEstimated(r) && r.estimate != null)}</b>stime</div>
    </div>`;
  }

  function estimateItem(vehicleId, estimates) {
    const average = averageDailyHours(store.readings(), vehicleId, estimates[0].date);
    return html`<li class="estimate">
      <b>${vehicleId}</b>
      <span class="small muted">${average == null ? 'una sola lettura: scrivi tu le ore' : `media ${formatHours(average)} ore al giorno`}</span>
      <div class="days">${estimates.map((r) => html`<label>${formatWeekday(r.date)}
        <input inputmode="decimal" data-change="editEstimate" data-key="${readingKey(r)}" value="${r.estimate == null ? '' : formatHours(r.estimate)}">
      </label>`)}</div>
    </li>`;
  }

  function estimatesSection(readings) {
    if (!vehiclesReadIn(readings, month).length) {
      return html`<h2>Stime di fine mese</h2><p class="muted">Servono prima delle letture in questo mese.</p>`;
    }
    const days = selectedDays();
    const estimates = readings.filter(isEstimated).sort(byDate);
    const vehicleIds = [...new Set(estimates.map((r) => r.vehicleId))].sort();
    return html`<h2>Stime di fine mese</h2>
      <p>Scegli i giorni da stimare.</p>
      <div class="chips">${estimableDays(month).map((day) => html`
        <button data-action="toggleDay" data-day="${day}" aria-pressed="${String(days.includes(day))}">${formatWeekday(day)}</button>`)}
      </div>
      <div class="actions">
        <button class="primary" data-action="calculate" ${!days.length && html`disabled`}>${estimates.length ? 'Ricalcola le stime' : 'Calcola le stime'}</button>
        ${estimates.length > 0 && html`<button data-action="removeEstimates">Togli le stime</button>`}
      </div>
      <p class="small muted">Ultima lettura più la media di ore al giorno del mezzo. Ogni numero si può correggere; ricalcolando, le correzioni si perdono.</p>
      <ul>${vehicleIds.map((id) => estimateItem(id, estimates.filter((r) => r.vehicleId === id)))}</ul>`;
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
    const disabled = !rows.length && html`disabled`;
    return html`<h2>CSV</h2>
      ${missingWarning(readings)}
      ${exportedAt && html`<p class="small muted">Già esportato il ${exportedAt}.</p>`}
      <label>Cliente<select data-change="chooseClient">
        <option value="">Tutti</option>
        ${clients.map((name) => html`<option ${name === client && html`selected`}>${name}</option>`)}
      </select></label>
      <label class="switch"><input type="checkbox" data-change="markEstimates" ${store.setting('markEstimates') && html`checked`}>Aggiungi una colonna che segna le stime</label>
      <div class="actions">
        <button class="primary" data-action="exportCsv" ${disabled}>Esporta CSV (${rows.length} righe)</button>
        <button data-action="copyCsv" ${disabled}>Copia</button>
      </div>
      ${rows.length > 0 && html`<details><summary>Anteprima delle ultime righe</summary><div class="scroll"><table>
        <tr>${columns.map((name) => html`<th>${name}</th>`)}</tr>
        ${rows.slice(-PREVIEW_ROWS).map((row) => html`<tr>${row.map((cell) => html`<td>${cell}</td>`)}</tr>`)}
      </table></div></details>`}`;
  }

  function body() {
    const readings = monthReadings();
    return html`${figures(readings)}${estimatesSection(readings)}${comparisonSection()}${csvSection(readings)}`;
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

  return { header, body, actions, changes, onShow: () => { chosenDays = null; } };
}
