const mongoose = require('mongoose');
const ApiError = require('../utils/ApiError');
const { Incident, User, Comment, ActivityLog } = require('../models');
const { ROLES } = require('../constants/incident');
const { computeSlaDueAt } = require('./sla');
const { canTransition, allowedNextStatuses, ACTIVE_STATUSES } = require('./stateMachine');
const activity = require('./activityService');

const POPULATE = [
  { path: 'assignee', select: 'name email role' },
  { path: 'createdBy', select: 'name email role' },
];

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  severity: { severityRank: 1, createdAt: -1 },
  sla: { slaDueAt: 1 },
  updated: { updatedAt: -1 },
};

const isAdmin = (user) => user.role === ROLES.ADMIN;
const sameId = (a, b) => Boolean(a && b) && String(a._id || a) === String(b._id || b);
const userRef = (u) => (u ? { id: String(u._id), name: u.name } : null);

/* ------------------------------------------------------------------ */
/* Permissions                                                         */
/* ------------------------------------------------------------------ */

/** Admins can change any incident's status; engineers only the ones assigned to them. */
function canChangeStatus(user, incident) {
  return isAdmin(user) || sameId(incident.assignee, user._id);
}

/** Field edits: admin, the reporter, or the current assignee. */
function canEdit(user, incident) {
  return isAdmin(user) || sameId(incident.createdBy, user._id) || sameId(incident.assignee, user._id);
}

/** What the current user may do next. The client renders only these actions. */
function permissionsFor(user, incident) {
  const statusAllowed = canChangeStatus(user, incident);
  return {
    canEdit: canEdit(user, incident) && incident.status !== 'closed',
    canAssign: isAdmin(user) && incident.status !== 'closed',
    canDelete: isAdmin(user),
    canChangeStatus: statusAllowed,
    allowedTransitions: statusAllowed ? allowedNextStatuses(incident.status) : [],
  };
}

/* ------------------------------------------------------------------ */
/* Queries                                                             */
/* ------------------------------------------------------------------ */

/**
 * Builds the Mongo filter from validated list query params.
 * `breached=true` mirrors the slaBreached virtual so the list and the
 * dashboard count exactly the same incidents.
 */
function buildFilter(q, user) {
  const filter = {};
  if (q.status) filter.status = { $in: q.status.split(',') };
  if (q.severity) filter.severity = { $in: q.severity.split(',') };
  if (q.service) filter.service = q.service.toLowerCase();
  if (q.assignee === 'me') filter.assignee = user._id;
  else if (q.assignee === 'unassigned') filter.assignee = null;
  else if (q.assignee) filter.assignee = q.assignee;
  if (q.search) filter.$text = { $search: q.search };
  if (q.breached === true) {
    const now = new Date();
    filter.$or = [
      { status: { $in: ACTIVE_STATUSES }, slaDueAt: { $lt: now } },
      { resolvedAt: { $ne: null }, $expr: { $gt: ['$resolvedAt', '$slaDueAt'] } },
    ];
  }
  return filter;
}

async function list(q, user) {
  const page = q.page || 1;
  const limit = q.limit || 10;
  const filter = buildFilter(q, user);

  const [items, total] = await Promise.all([
    Incident.find(filter)
      .sort(SORTS[q.sort] || SORTS.newest)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(POPULATE),
    Incident.countDocuments(filter),
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

async function findOrThrow(id) {
  const incident = await Incident.findById(id).populate(POPULATE);
  if (!incident) throw ApiError.notFound('Incident not found');
  return incident;
}

async function getById(id, user) {
  const incident = await findOrThrow(id);
  return { incident, permissions: permissionsFor(user, incident) };
}

/* ------------------------------------------------------------------ */
/* Commands                                                            */
/* ------------------------------------------------------------------ */

async function create(data, user) {
  const incident = await Incident.create({
    ...data,
    status: 'open',
    createdBy: user._id,
    slaDueAt: computeSlaDueAt(data.severity),
  });
  await activity.log({ incidentId: incident._id, actor: user._id, action: 'created', to: { severity: incident.severity } });
  return findOrThrow(incident._id);
}

/** Edits title / description / service / severity. A severity change re-derives the SLA deadline. */
async function update(id, changes, user) {
  const incident = await findOrThrow(id);
  if (!canEdit(user, incident)) throw ApiError.forbidden('Only an admin, the reporter or the assignee can edit this incident');
  if (incident.status === 'closed') throw ApiError.conflict('Closed incidents cannot be edited', 'INCIDENT_CLOSED');

  const edited = [];
  for (const field of ['title', 'description', 'service']) {
    if (changes[field] !== undefined && changes[field] !== incident[field]) {
      incident[field] = changes[field];
      edited.push(field);
    }
  }

  let severityChange = null;
  if (changes.severity && changes.severity !== incident.severity) {
    severityChange = { from: incident.severity, to: changes.severity };
    incident.severity = changes.severity;
    // Deadline is measured from when the incident was reported, not from the edit.
    incident.slaDueAt = computeSlaDueAt(changes.severity, incident.createdAt);
  }

  if (!edited.length && !severityChange) return incident;
  await incident.save();

  if (edited.length) {
    await activity.log({ incidentId: incident._id, actor: user._id, action: 'updated', to: { fields: edited } });
  }
  if (severityChange) {
    await activity.log({ incidentId: incident._id, actor: user._id, action: 'severity_changed', ...severityChange });
  }
  return findOrThrow(id);
}

async function assign(id, assigneeId, user) {
  const incident = await findOrThrow(id);
  if (incident.status === 'closed') throw ApiError.conflict('Closed incidents cannot be reassigned', 'INCIDENT_CLOSED');

  let assignee = null;
  if (assigneeId) {
    assignee = await User.findById(assigneeId);
    if (!assignee) throw ApiError.badRequest('Assignee does not exist');
  }
  if (sameId(incident.assignee, assignee && assignee._id)) return incident;

  const from = userRef(incident.assignee);
  incident.assignee = assignee ? assignee._id : null;
  await incident.save();
  await activity.log({ incidentId: incident._id, actor: user._id, action: 'assigned', from, to: userRef(assignee) });
  return findOrThrow(id);
}

/**
 * Moves an incident through the lifecycle.
 *  1. permission  -> 403 if the user may not change this incident
 *  2. transition  -> 409 if the state machine forbids from -> to
 *  3. resolving   -> 400 unless rootCause and resolution are present
 *  4. write       -> conditional update on the *old* status, so two people
 *                    changing the same incident at once cannot both win (409)
 */
async function changeStatus(id, { status: to, rootCause, resolution }, user) {
  const incident = await findOrThrow(id);
  const from = incident.status;

  if (!canChangeStatus(user, incident)) {
    throw ApiError.forbidden('Only an admin or the assigned engineer can change the status of this incident');
  }
  if (!canTransition(from, to)) {
    throw ApiError.conflict(
      `Cannot move an incident from "${from}" to "${to}". Allowed: ${allowedNextStatuses(from).join(', ') || 'none'}`,
      'INVALID_TRANSITION'
    );
  }

  const set = { status: to };
  const unset = {};
  let action = 'status_changed';

  if (to === 'resolved') {
    const rc = (rootCause ?? incident.rootCause ?? '').trim();
    const res = (resolution ?? incident.resolution ?? '').trim();
    const missing = [];
    if (!rc) missing.push({ field: 'rootCause', message: 'rootCause is required to resolve an incident' });
    if (!res) missing.push({ field: 'resolution', message: 'resolution is required to resolve an incident' });
    if (missing.length) throw ApiError.validation('Root cause and resolution are required to resolve an incident', missing);
    Object.assign(set, { rootCause: rc, resolution: res, resolvedAt: new Date() });
    action = 'resolved';
  } else if (from === 'resolved' && to === 'investigating') {
    unset.resolvedAt = 1;
    action = 'reopened';
  } else if (to === 'closed') {
    set.closedAt = new Date();
  }

  const update = { $set: set };
  if (Object.keys(unset).length) update.$unset = unset;
  const updated = await Incident.findOneAndUpdate({ _id: incident._id, status: from }, update, { returnDocument: 'after' });
  if (!updated) throw ApiError.conflict('Incident was changed by someone else. Reload and try again.', 'STALE_STATUS');

  await activity.log({ incidentId: incident._id, actor: user._id, action, from, to });
  return findOrThrow(id);
}

/** Admin-only hard delete; removes the incident's comments and audit trail too. */
async function remove(id) {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const deleted = await Incident.findByIdAndDelete(id, { session });
      if (!deleted) throw ApiError.notFound('Incident not found');
      await Comment.deleteMany({ incidentId: id }, { session });
      await ActivityLog.deleteMany({ incidentId: id }, { session });
    });
  } catch (err) {
    // Standalone MongoDB (no replica set) cannot run transactions: fall back to sequential deletes.
    if (err instanceof ApiError) throw err;
    if (!/Transaction|replica set/i.test(err.message)) throw err;
    const deleted = await Incident.findByIdAndDelete(id);
    if (!deleted) throw ApiError.notFound('Incident not found');
    await Comment.deleteMany({ incidentId: id });
    await ActivityLog.deleteMany({ incidentId: id });
  } finally {
    await session.endSession();
  }
}

module.exports = {
  list,
  getById,
  findOrThrow,
  create,
  update,
  assign,
  changeStatus,
  remove,
  permissionsFor,
  buildFilter,
};
