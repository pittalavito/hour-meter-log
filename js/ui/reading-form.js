import { formatShort, formatWeekday, today } from '../domain/dates.js';
import { formatHours, parseHours } from '../domain/numbers.js';
import { STATUS, findAnomaly, normalizeVehicleId, previousReading, readingKey, statusOf } from '../domain/readings.js';
import { shrinkPhoto } from '../services/photos.js';
import { $, confirmTap, html, joinFilled, pickFile } from './dom.js';

const ANOMALY_MESSAGES = {
  'below-previous': (last) => `Attenzione: è meno dell'ultima lettura (${last}).`,
  'too-many-hours': (last) => `Attenzione: sono più ore di quelle passate dall'ultima lettura (${last}).`,
  'above-next': (next) => `Attenzione: è più della lettura dopo (${next}).`,
};
const describe = (reading) => `${formatHours(reading.hours)} del ${formatShort(reading.date)}`;

/** The dialog to add or edit a reading. */
export function createReadingForm({ store, getReader, onSaved, onDeleted }) {
  const dialog = $('#reading-dialog');
  const message = $('#form-message');
  const image = $('#form-photo');
  const readButton = $('#form-read');
  const deleteButton = $('#form-delete');
  const fields = {
    hours: $('#field-hours'),
    vehicle: $('#field-vehicle'),
    client: $('#field-client'),
    operator: $('#field-operator'),
    date: $('#field-date'),
  };

  // One object per opening: async work compares it to know if the form is still the same.
  let session = null;

  const vehicleId = () => normalizeVehicleId(fields.vehicle.value);
  const currentKey = () => readingKey({ date: fields.date.value, vehicleId: vehicleId() });
  const hasMeasurement = (key) => {
    const reading = store.reading(key);
    return Boolean(reading) && statusOf(reading) !== STATUS.ESTIMATED;
  };

  function say(text, isWarning = false) {
    message.textContent = text;
    message.classList.toggle('error', isWarning);
  }

  function setShift(shift) {
    session.shift = shift;
    document.querySelectorAll('[data-shift]').forEach((button) =>
      button.setAttribute('aria-pressed', button.dataset.shift === shift));
  }

  function setPhoto(photo) {
    session.photo = photo;
    image.hidden = !photo;
    if (photo) image.src = photo;
    else image.removeAttribute('src');
    updateReadButton();
  }

  function updateReadButton() {
    readButton.hidden = !session?.photo || !getReader();
  }

  /**
   * Shows only what the user has to fill in: the vehicle if it is not chosen yet,
   * its details if the vehicle is new, otherwise a one-line summary.
   */
  function updateLayout() {
    const id = vehicleId();
    const isNewVehicle = id !== '' && !store.vehicle(id);
    const showDetails = session.isEditingDetails || isNewVehicle;
    $('#form-vehicle').hidden = session.isVehicleGiven && !session.isEditingDetails;
    $('#form-details').hidden = !showDetails;
    $('#form-summary').hidden = showDetails || id === '';
    const { client, operator, date } = fields;
    const day = date.value === today() ? 'oggi' : date.value && formatWeekday(date.value);
    $('#form-summary-text').textContent = joinFilled(client.value, operator.value, session.shift, day);
  }

  function editDetails() {
    session.isEditingDetails = true;
    updateLayout();
  }

  function drawVehicleChips() {
    const id = vehicleId();
    const isKnown = Boolean(store.vehicle(id));
    const isFree = (vehicle) => !hasMeasurement(readingKey({ date: fields.date.value, vehicleId: vehicle.id }));
    const suggested = store.vehicles().filter((v) =>
      v.id === id || (v.active && isFree(v) && (isKnown || v.id.includes(id))));
    $('#form-vehicles').innerHTML = html`${suggested.map((v) => html`
      <button type="button" data-vehicle="${v.id}" aria-pressed="${String(v.id === id)}">${v.id}</button>`)}`;
  }

  function fillFromVehicle(id) {
    const vehicle = store.vehicle(id);
    fields.vehicle.value = id;
    fields.client.value = vehicle.client;
    fields.operator.value = vehicle.operator;
    setShift(vehicle.shift);
    drawVehicleChips();
    updateLayout();
    showCheck();
  }

  /** What to tell the user about the values typed so far. */
  function check() {
    const hours = parseHours(fields.hours.value);
    const id = vehicleId();
    const date = fields.date.value;
    const warn = (text) => ({ text, isWarning: true });

    if (Number.isNaN(hours)) return warn('Scrivi solo il numero, per esempio 1234,5.');
    if (!id || !date) return { text: '', isWarning: false };
    const anomaly = findAnomaly(store.readings(), { vehicleId: id, date, hours });
    if (anomaly) return warn(ANOMALY_MESSAGES[anomaly.type](describe(anomaly.reference)));
    if (currentKey() !== session.originalKey && hasMeasurement(currentKey())) {
      return warn('Questo mezzo ha già una lettura in questa data: salvando la sostituisci.');
    }
    const last = previousReading(store.readings(), id, date);
    if (!last) return { text: 'Prima lettura di questo mezzo.', isWarning: false };
    const added = hours == null ? '' : `, +${formatHours(hours - last.hours)} ore`;
    return { text: `Ultima lettura: ${describe(last)}${added}.`, isWarning: false };
  }

  function showCheck(prefix = '', isUnsure = false) {
    const { text, isWarning } = check();
    say(isWarning ? text : prefix + text, isWarning || isUnsure);
  }

  function open(reading, photoFile) {
    const key = reading.vehicleId ? readingKey(reading) : null;
    const isEdit = key != null && hasMeasurement(key);
    session = {
      originalKey: isEdit ? key : null,
      shift: null,
      photo: null,
      detectedHours: reading.detectedHours ?? null,
      readCount: 0,
      isVehicleGiven: key != null,
      isEditingDetails: false,
    };
    const hours = reading.hours ?? session.detectedHours;

    $('#form-title').textContent = reading.vehicleId ?? 'Nuova lettura';
    fields.hours.value = hours == null ? '' : formatHours(hours);
    fields.vehicle.value = reading.vehicleId ?? '';
    fields.client.value = reading.client ?? '';
    fields.operator.value = reading.operator ?? '';
    fields.date.value = reading.date;
    fields.date.max = today();
    deleteButton.hidden = !isEdit;
    deleteButton.textContent = 'Elimina lettura';
    delete deleteButton.dataset.confirming;

    setPhoto(null);
    setShift(reading.shift ?? 'giorno');
    drawVehicleChips();
    updateLayout();
    const isDetected = reading.hours == null && session.detectedHours != null;
    showCheck(isDetected ? 'Numero letto dalla foto: controllalo e salva. ' : '');
    dialog.showModal();
    $('#form-body').scrollTop = 0;

    if (photoFile) usePhoto(photoFile);
    else if (isEdit && reading.hasPhoto) session.savedPhotoLoading = loadSavedPhoto(key);
  }

  function close() {
    session = null;
    dialog.close();
  }

  async function loadSavedPhoto(key) {
    const opened = session;
    const photo = await store.photo(key);
    if (session === opened && photo && !session.photo) setPhoto(photo);
  }

  async function usePhoto(file) {
    const opened = session;
    let photo;
    try {
      photo = await shrinkPhoto(file);
    } catch {
      if (session === opened) say('Non riesco ad aprire questa foto.', true);
      return;
    }
    if (session !== opened) return;
    session.detectedHours = null;
    setPhoto(photo);
    if (getReader()?.isReady()) await readPhoto();
    else if (getReader()) say('Sei senza rete: scrivi il numero, oppure salva e la leggo dopo.');
    else say('Scrivi il numero che vedi nella foto.');
  }

  async function readPhoto() {
    if (!getReader().isReady()) return say('Sei senza rete.', true);
    const opened = session;
    const readNumber = ++session.readCount;
    const typedBefore = fields.hours.value;
    const isStale = () => session !== opened || readNumber !== session.readCount;

    say('Leggo il numero...');
    try {
      const { hours, isSure } = await getReader().read(session.photo);
      if (isStale()) return;
      if (hours == null) return say('Non riesco a leggerlo: scrivilo a mano.', true);
      session.detectedHours = hours;
      if (fields.hours.value !== typedBefore) {
        return say(`Dalla foto leggo ${formatHours(hours)}. Ho lasciato il numero che hai scritto.`);
      }
      fields.hours.value = formatHours(hours);
      showCheck(isSure ? 'Letto dalla foto, controllalo. ' : 'Non sono sicuro di qualche cifra: controlla bene. ', !isSure);
    } catch (error) {
      if (isStale()) return;
      say(error?.code === 'not_granted'
        ? 'Lettura automatica non autorizzata: scrivi il numero a mano.'
        : 'Lettura non riuscita: scrivi il numero, oppure salva e riprova dopo.', true);
    }
  }

  async function save() {
    const hours = parseHours(fields.hours.value);
    const id = vehicleId();
    const date = fields.date.value;
    if (Number.isNaN(hours)) return showCheck();
    if (!id) {
      say("Manca l'id del mezzo.", true);
      return fields.vehicle.focus();
    }
    if (!date || date > today()) {
      editDetails();
      return say('Controlla la data.', true);
    }
    await session.savedPhotoLoading; // saving earlier would lose the photo
    if (!session) return; // closed in the meantime
    if (hours == null && !session.photo) return say('Scrivi le ore o scatta una foto.', true);

    const { originalKey, photo, shift, detectedHours } = session;
    const details = { client: fields.client.value.trim(), operator: fields.operator.value.trim(), shift };
    const reading = {
      date, vehicleId: id, ...details, hours, detectedHours,
      estimate: store.reading(currentKey())?.estimate ?? null,
    };
    try {
      await store.saveReadingWithPhoto(reading, photo);
      if (originalKey && originalKey !== readingKey(reading)) await store.discardMeasurement(originalKey);
      await store.saveVehicle({ id, ...details, active: true });
    } catch {
      return say('Non sono riuscito a salvare: memoria del telefono piena?', true);
    }
    close();
    onSaved(store.reading(readingKey(reading)));
  }

  async function remove() {
    if (!confirmTap(deleteButton, 'Tocca ancora per eliminare')) return;
    await store.discardMeasurement(session.originalKey);
    close();
    onDeleted();
  }

  const actions = {
    close,
    camera: async () => usePhoto(await pickFile($('#camera-input'))),
    gallery: async () => usePhoto(await pickFile($('#gallery-input'))),
    read: readPhoto,
    editDetails,
    delete: remove,
  };

  dialog.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const { formAction, shift, vehicle } = button.dataset;
    if (formAction) actions[formAction]();
    else if (shift) setShift(shift);
    else if (vehicle) fillFromVehicle(vehicle);
  });
  dialog.addEventListener('cancel', () => { session = null; });
  $('#reading-form').addEventListener('submit', (event) => {
    event.preventDefault();
    save();
  });
  fields.hours.addEventListener('input', () => showCheck());
  fields.date.addEventListener('input', () => { drawVehicleChips(); showCheck(); });
  fields.vehicle.addEventListener('input', () => {
    if (store.vehicle(vehicleId())) return fillFromVehicle(vehicleId());
    drawVehicleChips();
    updateLayout();
    showCheck();
  });

  return { open, updateReadButton };
}
