import { addDays, formatLong, formatShort, today } from '../domain/dates.js';
import { formatHours } from '../domain/numbers.js';
import { STATUS, previousReading, readingKey, statusOf } from '../domain/readings.js';
import { readPendingPhotos } from '../services/pending-photos.js';
import { $, html, joinFilled, meter, pickFile, toast } from './dom.js';

const CAMERA_ICON = html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/></svg>`;

const byVehicle = (a, b) => a.vehicleId.localeCompare(b.vehicleId);

export function createTodayView({ store, form, getReader, refresh }) {
  let date = today();
  let isReading = false;

  function lists() {
    const done = store.readings().filter((r) => r.date === date && statusOf(r) !== STATUS.ESTIMATED).sort(byVehicle);
    const doneIds = new Set(done.map((r) => r.vehicleId));
    const todo = store.vehicles().filter((v) => v.active && !doneIds.has(v.id));
    return { done, todo };
  }

  const pendingCount = () => store.readings().filter((r) => statusOf(r) === STATUS.TO_READ).length;

  function header() {
    const { done, todo } = lists();
    const total = done.length + todo.length;
    const isToday = date === today();
    return html`
      <div class="stepper">
        <button data-action="moveDay" data-days="-1" aria-label="Giorno prima">‹</button>
        <div><h1>${isToday ? 'Oggi' : formatLong(date)}</h1>${isToday && formatLong(date)}</div>
        <button data-action="moveDay" data-days="1" aria-label="Giorno dopo" ${isToday && html`disabled`}>›</button>
      </div>
      ${total > 0 && html`
        <div class="progress-line">
          <div class="progress"><i style="width:${(done.length / total) * 100}%"></i></div>
          ${done.length} di ${total} fatti
        </div>`}`;
  }

  const footer = () => html`<button class="primary wide" id="take-photo" data-action="takePhoto">${CAMERA_ICON}Fotografa il contaore</button>`;

  function pendingNote() {
    const count = pendingCount();
    if (!count) return null;
    const isReady = getReader()?.isReady();
    const label = isReading ? 'Leggo...' : isReady ? 'Leggi ora' : 'Senza rete';
    return html`<div class="note">
      <span>${count === 1 ? '1 foto ancora da leggere' : `${count} foto ancora da leggere`}</span>
      ${getReader() && html`<button class="plain" data-action="readPending" ${(isReading || !isReady) && html`disabled`}>${label}</button>`}
    </div>`;
  }

  function todoItem(vehicle) {
    const last = previousReading(store.readings(), vehicle.id, date);
    return html`<li><button class="row" data-action="addReading" data-vehicle="${vehicle.id}">
      <span><b>${vehicle.id}</b><span class="small muted">${vehicle.client}</span></span>
      <span class="small muted">${last ? `${formatShort(last.date)}: ${formatHours(last.hours)}` : 'nessuna lettura'}</span>
    </button></li>`;
  }

  function doneItem(reading) {
    const status = statusOf(reading);
    return html`<li><button class="row" data-action="editReading" data-key="${readingKey(reading)}">
      <span><b>${reading.vehicleId}</b><span class="small muted">${joinFilled(reading.client, reading.operator, reading.shift)}</span></span>
      ${status === STATUS.CONFIRMED
        ? meter(reading.hours)
        : html`<span class="tag">${status === STATUS.TO_READ ? 'Da leggere' : 'Da confermare'}</span>`}
    </button></li>`;
  }

  function body() {
    const { done, todo } = lists();
    if (!done.length && !todo.length) {
      return html`<h2>Nessun mezzo ancora</h2>
        <p>Fotografa il primo contaore e scrivi l'id del mezzo: l'app se lo ricorda per i giorni dopo.</p>`;
    }
    return html`${pendingNote()}
      ${todo.length > 0 && html`<h2>Da fare</h2><ul>${todo.map(todoItem)}</ul>`}
      ${done.length > 0 && html`<h2>Fatti</h2><ul>${done.map(doneItem)}</ul>`}`;
  }

  async function readPending() {
    if (isReading || !pendingCount() || !getReader()?.isReady()) return;
    isReading = true;
    refresh();
    const { read, failed } = await readPendingPhotos(store, getReader());
    isReading = false;
    refresh();
    if (!read) toast('Non sono riuscito a leggere le foto');
    else toast(`${read} da confermare${failed ? `, ${failed} da scrivere a mano` : ''}`);
  }

  const actions = {
    moveDay(button) {
      date = addDays(date, Number(button.dataset.days));
      refresh();
    },
    async takePhoto() {
      const file = await pickFile($('#camera-input'));
      form.open({ date }, file);
    },
    addReading(button) {
      const { id, client, operator, shift } = store.vehicle(button.dataset.vehicle);
      form.open({ date, vehicleId: id, client, operator, shift });
    },
    editReading: (button) => form.open(store.reading(button.dataset.key)),
    readPending,
  };

  return { header, body, footer, actions, readPending, showDate: (value) => { date = value; } };
}
