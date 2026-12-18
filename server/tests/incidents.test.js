const request = require('supertest');
const app = require('../src/app');
const { Incident, ActivityLog } = require('../src/models');
const { startDb, stopDb, clearDb, makeUser } = require('./setup');

beforeAll(startDb);
afterAll(stopDb);
afterEach(clearDb);

const base = { title: 'Payments API 500s', description: 'Payment webhooks failing intermittently', severity: 'high', service: 'payments' };

async function createIncident(auth, overrides = {}) {
  const res = await request(app).post('/api/incidents').set(auth).send({ ...base, ...overrides });
  expect(res.status).toBe(201);
  return res.body.data.incident;
}

describe('incident CRUD', () => {
  test('create sets status=open, SLA deadline and logs "created"', async () => {
    const { auth, user } = await makeUser();
    const before = Date.now();
    const inc = await createIncident(auth, { severity: 'critical' });
    expect(inc.status).toBe('open');
    expect(inc.createdBy._id).toBe(String(user._id));
    const dueIn = new Date(inc.slaDueAt).getTime() - before;
    expect(dueIn).toBeGreaterThanOrEqual(60 * 60 * 1000 - 1000);
    expect(dueIn).toBeLessThanOrEqual(60 * 60 * 1000 + 5000);
    expect(inc.slaBreached).toBe(false);
    const logs = await ActivityLog.find({ incidentId: inc._id });
    expect(logs.map((l) => l.action)).toEqual(['created']);
  });

  test('create with invalid severity -> 400', async () => {
    const { auth } = await makeUser();
    const res = await request(app).post('/api/incidents').set(auth).send({ ...base, severity: 'urgent' });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('severity');
  });

  test('client cannot set status or createdBy on create', async () => {
    const { auth, user } = await makeUser();
    const other = await makeUser();
    const inc = await createIncident(auth, { status: 'resolved', createdBy: String(other.user._id) });
    expect(inc.status).toBe('open');
    expect(inc.createdBy._id).toBe(String(user._id));
  });

  test('get unknown id -> 404, malformed id -> 400', async () => {
    const { auth } = await makeUser();
    expect((await request(app).get('/api/incidents/64b7f0c2a1b2c3d4e5f60718').set(auth)).status).toBe(404);
    expect((await request(app).get('/api/incidents/not-an-id').set(auth)).status).toBe(400);
  });

  test('severity change re-derives the SLA deadline from the report time and is logged', async () => {
    const { auth } = await makeUser();
    const inc = await createIncident(auth, { severity: 'low' });
    const res = await request(app).patch(`/api/incidents/${inc._id}`).set(auth).send({ severity: 'critical' });
    expect(res.status).toBe(200);
    const diff = new Date(res.body.data.incident.slaDueAt) - new Date(res.body.data.incident.createdAt);
    expect(diff).toBe(60 * 60 * 1000);
    const log = await ActivityLog.findOne({ incidentId: inc._id, action: 'severity_changed' });
    expect(log).toMatchObject({ from: 'low', to: 'critical' });
  });

  test('engineer who is not reporter/assignee cannot edit -> 403', async () => {
    const reporter = await makeUser();
    const stranger = await makeUser();
    const inc = await createIncident(reporter.auth);
    const res = await request(app).patch(`/api/incidents/${inc._id}`).set(stranger.auth).send({ title: 'Hijacked title' });
    expect(res.status).toBe(403);
  });
});

describe('list: search, filter, sort, pagination', () => {
  test('paginates with meta', async () => {
    const { auth } = await makeUser();
    for (let i = 0; i < 12; i += 1) await createIncident(auth, { title: `Incident number ${i}` });
    const p1 = await request(app).get('/api/incidents?page=1&limit=5').set(auth);
    const p3 = await request(app).get('/api/incidents?page=3&limit=5').set(auth);
    expect(p1.status).toBe(200);
    expect(p1.body.data).toHaveLength(5);
    expect(p1.body.meta).toEqual({ page: 1, limit: 5, total: 12, totalPages: 3 });
    expect(p3.body.data).toHaveLength(2);
  });

  test('rejects limit > 100 and unknown status values', async () => {
    const { auth } = await makeUser();
    expect((await request(app).get('/api/incidents?limit=500').set(auth)).status).toBe(400);
    expect((await request(app).get('/api/incidents?status=open,banana').set(auth)).status).toBe(400);
  });

  test('filters by severity/status and full-text search', async () => {
    const { auth } = await makeUser();
    await createIncident(auth, { title: 'Database disk full', severity: 'critical', service: 'orders-db' });
    await createIncident(auth, { title: 'Login page slow', severity: 'low', service: 'web' });
    await createIncident(auth, { title: 'Cache eviction storm', severity: 'critical', service: 'redis' });

    const crit = await request(app).get('/api/incidents?severity=critical').set(auth);
    expect(crit.body.meta.total).toBe(2);

    const search = await request(app).get('/api/incidents?search=disk').set(auth);
    expect(search.body.data.map((i) => i.title)).toEqual(['Database disk full']);

    const open = await request(app).get('/api/incidents?status=resolved').set(auth);
    expect(open.body.meta.total).toBe(0);
  });

  test('sort=severity puts critical first; assignee=me filters', async () => {
    const admin = await makeUser({ role: 'admin' });
    const eng = await makeUser();
    await createIncident(admin.auth, { title: 'Low priority thing', severity: 'low' });
    const crit = await createIncident(admin.auth, { title: 'Critical outage now', severity: 'critical' });
    await request(app).patch(`/api/incidents/${crit._id}/assign`).set(admin.auth).send({ assigneeId: String(eng.user._id) });

    const sorted = await request(app).get('/api/incidents?sort=severity').set(admin.auth);
    expect(sorted.body.data[0].severity).toBe('critical');

    const mine = await request(app).get('/api/incidents?assignee=me').set(eng.auth);
    expect(mine.body.data.map((i) => i.title)).toEqual(['Critical outage now']);
  });

  test('breached=true returns overdue active incidents', async () => {
    const { auth } = await makeUser();
    const inc = await createIncident(auth, { severity: 'critical' });
    await Incident.updateOne({ _id: inc._id }, { slaDueAt: new Date(Date.now() - 60000) });
    await createIncident(auth);
    const res = await request(app).get('/api/incidents?breached=true').set(auth);
    expect(res.body.meta.total).toBe(1);
    expect(res.body.data[0].slaBreached).toBe(true);
  });
});
