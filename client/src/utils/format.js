export const SEVERITIES = ['critical', 'high', 'medium', 'low'];
export const STATUSES = ['open', 'investigating', 'identified', 'resolved', 'closed'];

export const cap = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);

export function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function timeAgo(d) {
  if (!d) return '';
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

/** 95 -> "1h 35m", 3000 -> "2d 2h" */
export function formatMinutes(min) {
  if (min === null || min === undefined) return '—';
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h}h ${min % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

/** Remaining (or overdue) time until the SLA deadline, for active incidents. */
export function slaRemaining(due) {
  const diffMin = Math.round((new Date(due).getTime() - Date.now()) / 60000);
  return diffMin >= 0 ? `${formatMinutes(diffMin)} left` : `${formatMinutes(-diffMin)} overdue`;
}

/** Map API validation details to { field: message } for forms. */
export const fieldErrors = (err) =>
  Object.fromEntries((err?.details || []).map((d) => [d.field, d.message]));
