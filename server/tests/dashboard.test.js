const request = require('supertest');
const app = require('../src/app');
const { Incident } = require('../src/models');
const { startDb, stopDb, clearDb, makeUser } = require('./setup');

beforeAll(startDb);
afterAll(stopDb);
afterEach(clearDb);

const HOUR = 60 * 60 * 1000;

async function insert(admin, fields) {
  const createdAt = fields.createdAt || new Date();
  return Incident.collection.insertOne({
    title: 'Seeded incident', description: 'seeded for dashboard test', service: 'svc',
    severityRank: { critical: 1, high: 2, medium: 3, low: 4 }[fields.severity],
    createdBy: admin.user._id, assignee: null, resolvedAt: null, rootCause: '', resolution: '',
    updatedAt: createdAt, ...fields, createdAt,
  });
}

test('dashboard counts, SLA breaches and MTTR are correct', async () => {
  const admin = await makeUser({ role: 'admin' });
  const now = Date.now();
  // active, critical, overdue
  await insert(admin, { severity: 'critical', status: 'investigating', createdAt: new Date(now - 3 * HOUR), slaDueAt: new Date(now - 2 * HOUR) });
  // active, open, within SLA
  await insert(admin, { severity: 'low', status: 'open', slaDueAt: new Date(now + 72 * HOUR) });
  // resolved in 2h, within its 4h SLA
  await insert(admin, { severity: 'high', status: 'resolved', createdAt: new Date(now - 10 * HOUR), slaDueAt: new Date(now - 6 * HOUR), resolvedAt: new Date(now - 8 * HOUR), rootCause: 'a', resolution: 'b' });
  // resolved in 4h, after its 1h SLA
  await insert(admin, { severity: 'critical', status: 'closed', createdAt: new Date(now - 10 * HOUR), slaDueAt: new Date(now - 9 * HOUR), resolvedAt: new Date(now - 6 * HOUR), rootCause: 'a', resolution: 'b' });

  const res = await request(app).get('/api/dashboard/stats').set(admin.auth);
  expect(res.status).toBe(200);
  const d = res.body.data;
  expect(d.totals).toMatchObject({ all: 4, open: 1, investigating: 1, active: 2, criticalActive: 1, slaBreachedActive: 1, slaBreachedTotal: 2 });
  expect(d.byStatus).toEqual({ open: 1, investigating: 1, identified: 0, resolved: 1, closed: 1 });
  expect(d.bySeverity).toEqual({ critical: 2, high: 1, medium: 0, low: 1 });
  expect(d.mttrMinutes).toBe(180); // (2h + 4h) / 2
  expect(d.slaComplianceRate).toBe(50);
});

test('empty database returns zeros, not errors', async () => {
  const eng = await makeUser();
  const res = await request(app).get('/api/dashboard/stats').set(eng.auth);
  expect(res.status).toBe(200);
  expect(res.body.data.totals.all).toBe(0);
  expect(res.body.data.mttrMinutes).toBeNull();
});

test('knowledge base only returns resolved/closed incidents and ranks by text relevance', async () => {
  const admin = await makeUser({ role: 'admin' });
  await insert(admin, { title: 'Redis memory eviction', severity: 'high', status: 'resolved', slaDueAt: new Date(), resolvedAt: new Date(), rootCause: 'maxmemory too low', resolution: 'raised maxmemory' });
  await insert(admin, { title: 'Redis memory pressure ongoing', severity: 'high', status: 'investigating', slaDueAt: new Date() });
  const res = await request(app).get('/api/knowledge-base?q=redis memory').set(admin.auth);
  expect(res.status).toBe(200);
  expect(res.body.data.map((i) => i.title)).toEqual(['Redis memory eviction']);
  expect(res.body.data[0].rootCause).toBe('maxmemory too low');

  const similar = await request(app).get('/api/knowledge-base/similar?text=redis eviction').set(admin.auth);
  expect(similar.body.data).toHaveLength(1);
});
