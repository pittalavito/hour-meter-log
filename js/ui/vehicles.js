import { createBackup, parseBackup, restoreBackup } from '../data/backup.js';
import { formatShort, today } from '../domain/dates.js';
import { formatHours } from '../domain/numbers.js';
import { confirmedFor } from '../domain/readings.js';
import { saveTextFile } from '../services/files.js';
import { $, confirmTap, html, joinFilled, pickFile, timestamp, toast } from './dom.js';

export function createVehiclesView({ store, refresh, reset }) {
  const header = () => html`<h1>Mezzi</h1><p>${store.vehicles().filter((v) => v.active).length} in uso</p>`;

  function vehicleItem(vehicle) {
    const last = confirmedFor(store.readings(), vehicle.id).at(-1);
    return html`<li><details>
      <summary class="row">
        <span><b>${vehicle.id}</b><span class="small muted">${joinFilled(vehicle.client, vehicle.operator)}</span></span>
        ${vehicle.active ? last && html`<span class="small muted">${formatHours(last.hours)}</span>` : html`<span class="tag">Non in uso</span>`}
      </summary>
      <div class="vehicle-details">
        <span class="small muted">${last ? `Ultima lettura il ${formatShort(last.date)}` : 'Nessuna lettura'}, turno di ${vehicle.shift}</span>
        <button data-action="toggleActive" data-vehicle="${vehicle.id}">${vehicle.active ? 'Non più in uso' : 'Rimetti in uso'}</button>
      </div>
    </details></li>`;
  }

  function body() {
    const lastBackup = store.setting('lastBackup');
    return html`<ul>${store.vehicles().map(vehicleItem)}</ul>
      <p class="muted small">Un mezzo si aggiunge da solo alla prima lettura. Cliente, utilizzatore e turno seguono l'ultima lettura salvata.</p>
      <h2>Backup</h2>
      <p>I dati stanno solo su questo telefono. Salva un backup ogni tanto: contiene letture e mezzi, non le foto.</p>
      ${lastBackup && html`<p class="small muted">Ultimo backup: ${lastBackup}</p>`}
      <div class="actions">
        <button class="primary" data-action="saveBackup">Salva backup</button>
        <button data-action="restore">Ripristina</button>
        <button data-action="clearAll">Cancella tutto</button>
      </div>`;
  }

  const actions = {
    async toggleActive(button) {
      const vehicle = store.vehicle(button.dataset.vehicle);
      await store.saveVehicle({ ...vehicle, active: !vehicle.active });
      refresh();
    },
    async saveBackup() {
      try {
        await saveTextFile(`backup-letture-${today()}.json`, createBackup(store), 'application/json');
      } catch {
        return toast('Backup non salvato');
      }
      await store.saveSetting('lastBackup', timestamp());
      refresh();
      toast('Backup pronto');
    },
    async restore(button) {
      const hasOwnData = store.readings().length > 0 && !store.setting('demo');
      if (hasOwnData && !confirmTap(button, 'Sostituisce i dati: tocca ancora')) return;
      const file = await pickFile($('#backup-input'));
      let backup;
      try {
        backup = parseBackup(await file.text());
      } catch {
        return toast('Questo file non è un backup');
      }
      await restoreBackup(store, backup);
      refresh();
      toast(`Ripristinate ${store.readings().length} letture`);
    },
    async clearAll(button) {
      if (confirmTap(button, 'Tocca ancora per cancellare tutto')) await reset();
    },
  };

  return { header, body, actions };
}
