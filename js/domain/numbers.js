export const roundToTenth = (value) => Math.round(value * 10) / 10;

/** 1234.5 -> "1234,5" */
export const formatHours = (value) => value.toFixed(1).replace('.', ',');

/**
 * Reads hours typed in Italian or English style ("1.234,5", "1234.5", "1.234").
 * Returns null for empty text and NaN for text that is not a number.
 */
export function parseHours(text) {
  let clean = String(text).replace(/\s/g, '');
  if (clean === '') return null;

  const hasThousandsDots = /^\d{1,3}(\.\d{3})+$/.test(clean);
  if (clean.includes(',')) clean = clean.replace(/\./g, '').replace(',', '.');
  else if (hasThousandsDots) clean = clean.replace(/\./g, '');

  return /^\d+(\.\d*)?$/.test(clean) ? roundToTenth(Number(clean)) : NaN;
}
