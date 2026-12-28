export const reading = (date, vehicleId, hours, extra = {}) => ({
  date, vehicleId, client: 'Edilnova', operator: 'Marco', shift: 'giorno',
  hours, estimate: null, hasPhoto: false, detectedHours: null, ...extra,
});
