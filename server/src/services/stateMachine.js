/**
 * Incident lifecycle state machine.
 *
 *   open -> investigating -> identified -> resolved -> closed
 *                 ^                           |
 *                 +--------- reopen ----------+
 *
 * The table is the single source of truth: the API enforces it and the
 * client renders only the buttons it returns, so they can never disagree.
 */
const TRANSITIONS = Object.freeze({
  open: ['investigating'],
  investigating: ['identified'],
  identified: ['resolved', 'investigating'],
  resolved: ['closed', 'investigating'],
  closed: [],
});

const ACTIVE_STATUSES = Object.freeze(['open', 'investigating', 'identified']);

function allowedNextStatuses(current) {
  return TRANSITIONS[current] ? [...TRANSITIONS[current]] : [];
}

function canTransition(from, to) {
  return allowedNextStatuses(from).includes(to);
}

function isActive(status) {
  return ACTIVE_STATUSES.includes(status);
}

module.exports = { TRANSITIONS, ACTIVE_STATUSES, allowedNextStatuses, canTransition, isActive };
