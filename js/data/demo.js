// Invented vehicles and readings, shown until the user starts with their own.
import { addDays, isSunday } from '../domain/dates.js';
import { roundToTenth } from '../domain/numbers.js';

const CLIENTS = ['Edilnova', 'Scavi Costa', 'Porto Est'];
const OPERATORS = ['Marco', 'Luca', 'Giovanni', 'Paolo', 'Rosario'];
const VEHICLE_IDS = ['ESC-01', 'ESC-02', 'ESC-03', 'PALA-01', 'PALA-02', 'GRU-01', 'RULLO-01', 'MULETTO-01', 'MULETTO-02', 'TERNA-01'];
const HISTORY_DAYS = 40;
const READ_TODAY = 4;

export async function loadDemo(store, today) {
  for (const [index, id] of VEHICLE_IDS.entries()) {
    const details = {
      client: CLIENTS[index % CLIENTS.length],
      operator: OPERATORS[index % OPERATORS.length],
      shift: index % 5 === 4 ? 'notte' : 'giorno',
    };
    await store.saveVehicle({ id, ...details, active: true });

    let hours = 480 + index * 613.7;
    const lastDay = index < READ_TODAY ? today : addDays(today, -1);
    for (let date = addDays(today, -HISTORY_DAYS), n = 0; date <= lastDay; date = addDays(date, 1), n++) {
      if (isSunday(date)) continue;
      hours = roundToTenth(hours + 4 + ((index * 7 + n * 5) % 9) * 0.5);
      await store.saveReading({ date, vehicleId: id, ...details, hours, estimate: null, hasPhoto: false, detectedHours: null });
    }
  }
  await store.saveSetting('demo', true);
}
