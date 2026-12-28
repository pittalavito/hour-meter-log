import { formatHours } from '../domain/numbers.js';

export const $ = (selector) => document.querySelector(selector);

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

class SafeHtml {
  constructor(text) { this.text = text; }
  toString() { return this.text; }
}

function render(value) {
  if (value == null || value === false) return '';
  if (value instanceof SafeHtml) return value.text;
  if (Array.isArray(value)) return value.map(render).join('');
  return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

/** Template tag: every value is escaped, except nested html`...`. null and false print nothing. */
export const html = (strings, ...values) =>
  new SafeHtml(strings.reduce((out, string, i) => out + render(values[i - 1]) + string));

export const joinFilled = (...parts) => parts.filter(Boolean).join(', ');

/** Hours drawn as the drums of a meter, with the tenth in red. */
export function meter(hours) {
  const digits = [...formatHours(hours).replace(',', '').padStart(5, '0')];
  return html`<span class="drum" role="img" aria-label="${formatHours(hours)} ore">${digits.map((d) => html`<i>${d}</i>`)}</span>`;
}

let toastTimer;
export function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.hidden = true; }, 3200);
}

/** First tap asks for confirmation, second tap returns true. */
export function confirmTap(button, question) {
  if (button.dataset.confirming) return true;
  button.dataset.confirming = 'true';
  button.textContent = question;
  return false;
}

export function pickFile(input) {
  return new Promise((resolve) => {
    input.onchange = () => {
      const file = input.files[0];
      input.value = '';
      if (file) resolve(file);
    };
    input.click();
  });
}

export const timestamp = () => new Date().toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });
