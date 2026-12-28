/**
 * Reads the hours from a photo. Replace this file to use an OCR or another service.
 *
 * A reader is { isReady() => boolean, read(photo) => Promise<{hours: number|null, isSure: boolean}> }.
 * createPhotoReader returns null when no reader is available: hours are then typed by hand.
 * Today the only reader is Claude, available when the app is opened as a claude.ai page.
 */
import { parseHours, roundToTenth } from '../domain/numbers.js';
import { photoToBlob } from './photos.js';

const PROMPT = `La foto mostra il contaore di un mezzo da lavoro. Leggi il totale delle ore di lavoro.
Regole: ignora orologio, giri motore, velocità, chilometri, temperatura, contatori parziali. Se l'ultima cifra è in un colore diverso o dopo un punto, è il decimo di ora: scrivila come decimale. Non inventare: se una cifra non si legge con certezza, "sicura" è false; se il totale ore non si vede, "lettura" è null.
Rispondi solo con JSON: {"lettura": numero con il punto decimale oppure null, "sicura": true oppure false}`;

export async function createPhotoReader() {
  try {
    const sample = await window.claude?.use('sample');
    if (!sample || !(await sample.limits()).images) return null;
    return { isReady: () => navigator.onLine, read: (photo) => readWithClaude(sample, photo) };
  } catch {
    return null;
  }
}

async function readWithClaude(sample, photo) {
  const answer = await sample.json(PROMPT, { images: [photoToBlob(photo)] });
  const value = typeof answer?.lettura === 'string' ? parseHours(answer.lettura) : answer?.lettura;
  const hours = Number.isFinite(value) && value >= 0 ? roundToTenth(value) : null;
  return { hours, isSure: answer?.sicura === true };
}
