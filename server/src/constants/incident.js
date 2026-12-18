const ROLES = Object.freeze({ ADMIN: 'admin', ENGINEER: 'engineer' });

const SEVERITIES = Object.freeze(['critical', 'high', 'medium', 'low']);

const STATUSES = Object.freeze(['open', 'investigating', 'identified', 'resolved', 'closed']);

// Resolution target per severity, in hours.
const SLA_HOURS = Object.freeze({ critical: 1, high: 4, medium: 24, low: 72 });

const ACTIVITY_ACTIONS = Object.freeze([
  'created',
  'updated',
  'assigned',
  'status_changed',
  'severity_changed',
  'resolved',
  'reopened',
  'commented',
]);

module.exports = { ROLES, SEVERITIES, STATUSES, SLA_HOURS, ACTIVITY_ACTIONS };
