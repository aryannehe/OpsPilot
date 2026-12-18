const { Joi, objectId } = require('./common');
const { SEVERITIES, STATUSES } = require('../constants/incident');

const csvOf = (allowed) =>
  Joi.string().custom((value, helpers) => {
    const parts = value.split(',').map((p) => p.trim()).filter(Boolean);
    const bad = parts.filter((p) => !allowed.includes(p));
    if (!parts.length || bad.length) return helpers.message(`must be one or more of: ${allowed.join(', ')}`);
    return parts.join(',');
  });

const listQuery = Joi.object({
  search: Joi.string().trim().max(200).allow(''),
  status: csvOf(STATUSES),
  severity: csvOf(SEVERITIES),
  service: Joi.string().trim().max(60),
  assignee: Joi.alternatives().try(Joi.string().valid('me', 'unassigned'), objectId),
  breached: Joi.boolean(),
  sort: Joi.string().valid('newest', 'oldest', 'severity', 'sla', 'updated').default('newest'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
});

const create = Joi.object({
  title: Joi.string().trim().min(5).max(140).required(),
  description: Joi.string().trim().min(10).max(5000).required(),
  severity: Joi.string().valid(...SEVERITIES).required(),
  service: Joi.string().trim().min(2).max(60).required(),
});

const update = Joi.object({
  title: Joi.string().trim().min(5).max(140),
  description: Joi.string().trim().min(10).max(5000),
  severity: Joi.string().valid(...SEVERITIES),
  service: Joi.string().trim().min(2).max(60),
}).min(1);

const assign = Joi.object({
  assigneeId: objectId.allow(null).required(),
});

const status = Joi.object({
  status: Joi.string().valid(...STATUSES).required(),
  rootCause: Joi.string().trim().max(3000).allow(''),
  resolution: Joi.string().trim().max(3000).allow(''),
});

const comment = Joi.object({
  body: Joi.string().trim().min(1).max(2000).required(),
});

module.exports = { listQuery, create, update, assign, status, comment };
