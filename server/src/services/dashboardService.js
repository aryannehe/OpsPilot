const { Incident } = require('../models');
const { ACTIVE_STATUSES } = require('./stateMachine');
const { SEVERITIES, STATUSES } = require('../constants/incident');
const activity = require('./activityService');

const zeroed = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));
const toMap = (rows, keys) => rows.reduce((acc, r) => ({ ...acc, [r._id]: r.count }), zeroed(keys));

/**
 * One $facet pipeline computes every dashboard number in a single round trip:
 *  - counts by status and by severity
 *  - active critical incidents
 *  - SLA breaches (active past deadline, or resolved after deadline)
 *  - MTTR: mean (resolvedAt - createdAt) over resolved incidents, in minutes
 *  - active incidents per assignee (workload)
 */
async function stats(user) {
  const now = new Date();
  const [facet] = await Incident.aggregate([
    {
      $facet: {
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        bySeverity: [{ $group: { _id: '$severity', count: { $sum: 1 } } }],
        activeBySeverity: [
          { $match: { status: { $in: ACTIVE_STATUSES } } },
          { $group: { _id: '$severity', count: { $sum: 1 } } },
        ],
        breached: [
          {
            $match: {
              $or: [
                { status: { $in: ACTIVE_STATUSES }, slaDueAt: { $lt: now } },
                { resolvedAt: { $ne: null }, $expr: { $gt: ['$resolvedAt', '$slaDueAt'] } },
              ],
            },
          },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              active: { $sum: { $cond: [{ $in: ['$status', ACTIVE_STATUSES] }, 1, 0] } },
            },
          },
        ],
        mttr: [
          { $match: { resolvedAt: { $ne: null } } },
          {
            $group: {
              _id: null,
              avgMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } },
              resolvedCount: { $sum: 1 },
              withinSla: { $sum: { $cond: [{ $lte: ['$resolvedAt', '$slaDueAt'] }, 1, 0] } },
            },
          },
        ],
        mine: [
          { $match: { assignee: user._id, status: { $in: ACTIVE_STATUSES } } },
          { $count: 'count' },
        ],
        workload: [
          { $match: { status: { $in: ACTIVE_STATUSES }, assignee: { $ne: null } } },
          { $group: { _id: '$assignee', count: { $sum: 1 } } },
          { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
          { $unwind: '$user' },
          { $project: { _id: 0, userId: '$_id', name: '$user.name', count: 1 } },
          { $sort: { count: -1 } },
        ],
        total: [{ $count: 'count' }],
      },
    },
  ]);

  const byStatus = toMap(facet.byStatus, STATUSES);
  const activeBySeverity = toMap(facet.activeBySeverity, SEVERITIES);
  const breached = facet.breached[0] || { total: 0, active: 0 };
  const mttr = facet.mttr[0];

  return {
    totals: {
      all: facet.total[0] ? facet.total[0].count : 0,
      open: byStatus.open,
      investigating: byStatus.investigating,
      active: ACTIVE_STATUSES.reduce((s, k) => s + byStatus[k], 0),
      criticalActive: activeBySeverity.critical,
      slaBreachedActive: breached.active,
      slaBreachedTotal: breached.total,
      assignedToMe: facet.mine[0] ? facet.mine[0].count : 0,
    },
    byStatus,
    bySeverity: toMap(facet.bySeverity, SEVERITIES),
    activeBySeverity,
    mttrMinutes: mttr ? Math.round(mttr.avgMs / 60000) : null,
    resolvedCount: mttr ? mttr.resolvedCount : 0,
    slaComplianceRate: mttr && mttr.resolvedCount ? Math.round((mttr.withinSla / mttr.resolvedCount) * 100) : null,
    workload: facet.workload,
    recentActivity: await activity.recent(10),
  };
}

module.exports = { stats };
