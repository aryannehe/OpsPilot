const { ActivityLog } = require('../models');

/** Append one audit entry. Accepts an optional session for transactional writes. */
async function log({ incidentId, actor, action, from = null, to = null }) {
  return ActivityLog.create({ incidentId, actor, action, from, to });
}

async function listForIncident(incidentId) {
  return ActivityLog.find({ incidentId }).sort({ timestamp: 1 }).populate('actor', 'name role').lean();
}

async function recent(limit = 10) {
  return ActivityLog.find()
    .sort({ timestamp: -1 })
    .limit(limit)
    .populate('actor', 'name role')
    .populate('incidentId', 'title severity status')
    .lean();
}

module.exports = { log, listForIncident, recent };
