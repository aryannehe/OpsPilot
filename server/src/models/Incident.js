const mongoose = require('mongoose');
const { SEVERITIES, STATUSES } = require('../constants/incident');

const { ObjectId } = mongoose.Schema.Types;

const incidentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 5, maxlength: 140 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    severity: { type: String, enum: SEVERITIES, required: true },
    // Numeric copy of severity (critical=1 ... low=4) so lists can sort by it.
    severityRank: { type: Number, select: true },
    status: { type: String, enum: STATUSES, default: 'open' },
    service: { type: String, required: true, trim: true, lowercase: true, maxlength: 60 },
    assignee: { type: ObjectId, ref: 'User', default: null },
    createdBy: { type: ObjectId, ref: 'User', required: true },
    slaDueAt: { type: Date, required: true },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    rootCause: { type: String, trim: true, maxlength: 3000, default: '' },
    resolution: { type: String, trim: true, maxlength: 3000, default: '' },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

/**
 * slaBreached is derived, never stored, so it can never drift out of date:
 *  - resolved/closed incidents: breached if they were resolved after the deadline
 *  - active incidents: breached if the deadline has already passed
 */
incidentSchema.virtual('slaBreached').get(function slaBreached() {
  if (!this.slaDueAt) return false;
  if (this.resolvedAt) return this.resolvedAt > this.slaDueAt;
  return Date.now() > this.slaDueAt.getTime();
});

incidentSchema.pre('validate', function setSeverityRank() {
  if (this.severity) this.severityRank = SEVERITIES.indexOf(this.severity) + 1;
});

incidentSchema.index({ status: 1, severity: 1 });
incidentSchema.index({ assignee: 1, status: 1 });
incidentSchema.index({ createdAt: -1 });
// Full-text index powers list search and the knowledge base.
incidentSchema.index(
  { title: 'text', description: 'text', service: 'text', rootCause: 'text', resolution: 'text' },
  { weights: { title: 10, rootCause: 5, resolution: 5, service: 3, description: 1 }, name: 'incident_text' }
);

incidentSchema.set('toJSON', {
  virtuals: true,
  transform: (doc, ret) => {
    delete ret.__v;
    delete ret.id;
    return ret;
  },
});

module.exports = mongoose.model('Incident', incidentSchema);
