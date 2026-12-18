const { Incident } = require('../models');

const KB_STATUSES = ['resolved', 'closed'];
const FIELDS = 'title service severity status rootCause resolution resolvedAt createdAt slaDueAt';

const shape = (doc) => ({
  ...doc,
  timeToResolveMinutes: doc.resolvedAt ? Math.round((new Date(doc.resolvedAt) - new Date(doc.createdAt)) / 60000) : null,
  slaBreached: Boolean(doc.resolvedAt && new Date(doc.resolvedAt) > new Date(doc.slaDueAt)),
});

/**
 * Knowledge base = resolved/closed incidents (which are guaranteed to have a
 * rootCause and resolution, because resolving without them is rejected).
 * With a query: MongoDB $text search ranked by textScore. Without: most recent.
 */
async function search({ q, service, page = 1, limit = 10 }) {
  const filter = { status: { $in: KB_STATUSES } };
  if (service) filter.service = service.toLowerCase();

  let query;
  if (q) {
    filter.$text = { $search: q };
    query = Incident.find(filter, { score: { $meta: 'textScore' } })
      .select(FIELDS)
      .sort({ score: { $meta: 'textScore' } });
  } else {
    query = Incident.find(filter).select(FIELDS).sort({ resolvedAt: -1 });
  }

  const [items, total] = await Promise.all([
    query.skip((page - 1) * limit).limit(limit).lean(),
    Incident.countDocuments(filter),
  ]);
  return { items: items.map(shape), meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

/**
 * "Similar past incidents" for the report form: text-search the draft title +
 * description against resolved incidents. No ML, just the weighted text index.
 */
async function similar(text, limit = 5) {
  if (!text || text.trim().length < 3) return [];
  const docs = await Incident.find(
    { status: { $in: KB_STATUSES }, $text: { $search: text } },
    { score: { $meta: 'textScore' } }
  )
    .select(FIELDS)
    .sort({ score: { $meta: 'textScore' } })
    .limit(limit)
    .lean();
  return docs.map(shape);
}

module.exports = { search, similar };
