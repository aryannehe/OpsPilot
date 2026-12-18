const mongoose = require('mongoose');
const { ACTIVITY_ACTIONS } = require('../constants/incident');

/**
 * Append-only audit trail. Entries are written by the services layer and are
 * never updated or deleted through the API.
 */
const activityLogSchema = new mongoose.Schema(
  {
    incidentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Incident', required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, enum: ACTIVITY_ACTIONS, required: true },
    from: { type: mongoose.Schema.Types.Mixed, default: null },
    to: { type: mongoose.Schema.Types.Mixed, default: null },
    timestamp: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

activityLogSchema.index({ incidentId: 1, timestamp: 1 });
activityLogSchema.index({ timestamp: -1 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
