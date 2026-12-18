const { SLA_HOURS } = require('../constants/incident');

const HOUR_MS = 60 * 60 * 1000;

/** Deadline = start time + the severity's resolution target. */
function computeSlaDueAt(severity, from = new Date()) {
  const hours = SLA_HOURS[severity];
  if (hours === undefined) throw new Error(`Unknown severity: ${severity}`);
  return new Date(new Date(from).getTime() + hours * HOUR_MS);
}

module.exports = { computeSlaDueAt, HOUR_MS };
