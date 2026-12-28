import { loadDemo } from './data/demo.js';
import { createMemoryDb, openDb } from './data/db.js';
import { createStore } from './data/store.js';
import { today } from './domain/dates.js';
import { createPhotoReader } from './services/photo-reader.js';
import { $, html, toast } from './ui/dom.js';
import { createMonthView } from './ui/month.js';
import { createReadingForm } from './ui/reading-form.js';
import { fitToPhone } from './ui/screen-fit.js';
import { createTodayView } from './ui/today.js';
import { createVehiclesView } from './ui/vehicles.js';

fitToPhone();

let isPersistent = true;
let reader = null; // set later, if a photo reader is available
let currentTab = 'today';

const store = await openStore();
const getReader = () => reader;

const form = createReadingForm({
  store,
  getReader,
  onSaved(reading) {
    views.today.showDate(reading.date);
    refresh();
    toast(reading.hours == null ? 'Salvata: numero da leggere' : 'Lettura salvata');
  },
  onDeleted() {
    refresh();
    toast('Lettura eliminata');
  },
});

const views = {
  today: createTodayView({ store, form, getReader, refresh }),
  month: createMonthView({ store, refresh }),
  vehicles: createVehiclesView({ store, refresh, reset }),
};

async function openStore() {
  let db;
  try {
    db = await openDb();
    navigator.storage?.persist?.(); // asks the browser not to evict the data
  } catch {
    db = createMemoryDb();
    isPersistent = false;
  }
  const opened = await createStore(db);
  if (!opened.setting('initialized')) {
    await loadDemo(opened, today());
    await opened.saveSetting('initialized', true);
  }
  return opened;
}

async function reset() {
  await store.clear();
  await store.saveSetting('initialized', true);
  refresh();
  toast('Pronta: fotografa il primo contaore');
}

function notices() {
  return html`
    ${!isPersistent && html`<p class="error">Questo browser non salva i dati: chiudendo la pagina si perdono.</p>`}
    ${store.setting('demo') && html`<div class="note"><span>Dati di esempio</span><button class="plain" data-action="reset">Svuota e inizia</button></div>`}`;
}

function refresh() {
  const view = views[currentTab];
  const scroll = scrollY;
  $('#view-header').innerHTML = view.header();
  $('#view-body').innerHTML = html`${notices()}${view.body()}`;
  $('#view-footer').innerHTML = view.footer?.() ?? '';
  document.querySelectorAll('[data-tab]').forEach((button) => {
    if (button.dataset.tab === currentTab) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  scrollTo(0, scroll);
}

function showTab(tab) {
  currentTab = tab;
  views[tab].onShow?.();
  refresh();
  scrollTo(0, 0);
}

// A view gives header, body and an optional footer, kept above the tabs.
// It declares handlers by name: data-action for clicks, data-change for fields.
document.addEventListener('click', (event) => {
  const { action, tab } = event.target.closest('button')?.dataset ?? {};
  if (tab) showTab(tab);
  else if (action === 'reset') reset();
  else if (action) views[currentTab].actions[action](event.target.closest('button'));
});
document.addEventListener('change', (event) => {
  const { change } = event.target.dataset;
  if (change) views[currentTab].changes[change](event.target);
});

addEventListener('online', () => {
  refresh();
  views.today.readPending();
});
addEventListener('offline', refresh);

// The app can stay open overnight: move to the new day when it comes back to the front.
let lastSeenDay = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || today() === lastSeenDay) return;
  lastSeenDay = today();
  views.today.showDate(lastSeenDay);
  refresh();
});

refresh();

createPhotoReader().then((created) => {
  if (!created) return;
  reader = created;
  form.updateReadButton();
  refresh();
});

if (!window.claude) navigator.serviceWorker?.register('sw.js').catch(() => {});
