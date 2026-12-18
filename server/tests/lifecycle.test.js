const request = require('supertest');
const app = require('../src/app');
const { ActivityLog, Comment } = require('../src/models');
const { startDb, stopDb, clearDb, makeUser } = require('./setup');

beforeAll(startDb);
afterAll(stopDb);
afterEach(clearDb);

let admin;
let eng;
let other;
let incident;

beforeEach(async () => {
  admin = await makeUser({ role: 'admin' });
  eng = await makeUser({ name: 'Assigned Engineer' });
  other = await makeUser({ name: 'Other Engineer' });
  const res = await request(app)
    .post('/api/incidents')
    .set(eng.auth)
    .send({ title: 'Queue consumer stuck', description: 'Consumer lag growing on orders topic', severity: 'medium', service: 'orders' });
  incident = res.body.data.incident;
  await request(app).patch(`/api/incidents/${incident._id}/assign`).set(admin.auth).send({ assigneeId: String(eng.user._id) });
});

const setStatus = (who, body) => request(app).patch(`/api/incidents/${incident._id}/status`).set(who.auth).send(body);

describe('RBAC', () => {
  test('engineer cannot assign -> 403', async () => {
    const res = await request(app).patch(`/api/incidents/${incident._id}/assign`).set(eng.auth).send({ assigneeId: String(other.user._id) });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  test('engineer cannot delete -> 403; admin can and cascades', async () => {
    await request(app).post(`/api/incidents/${incident._id}/comments`).set(eng.auth).send({ body: 'looking' });
    expect((await request(app).delete(`/api/incidents/${incident._id}`).set(eng.auth)).status).toBe(403);
    expect((await request(app).delete(`/api/incidents/${incident._id}`).set(admin.auth)).status).toBe(200);
    expect(await Comment.countDocuments({ incidentId: incident._id })).toBe(0);
    expect(await ActivityLog.countDocuments({ incidentId: incident._id })).toBe(0);
    expect((await request(app).get(`/api/incidents/${incident._id}`).set(admin.auth)).status).toBe(404);
  });

  test('engineer not assigned cannot change status -> 403', async () => {
    const res = await setStatus(other, { status: 'investigating' });
    expect(res.status).toBe(403);
  });

  test('assigned engineer can change status', async () => {
    const res = await setStatus(eng, { status: 'investigating' });
    expect(res.status).toBe(200);
    expect(res.body.data.incident.status).toBe('investigating');
  });

  test('detail exposes per-user permissions and allowed transitions', async () => {
    const asEng = await request(app).get(`/api/incidents/${incident._id}`).set(eng.auth);
    const asOther = await request(app).get(`/api/incidents/${incident._id}`).set(other.auth);
    expect(asEng.body.data.permissions).toMatchObject({ canChangeStatus: true, allowedTransitions: ['investigating'], canAssign: false });
    expect(asOther.body.data.permissions).toMatchObject({ canChangeStatus: false, allowedTransitions: [] });
  });

  test('non-admin cannot list users or change roles', async () => {
    expect((await request(app).get('/api/users').set(eng.auth)).status).toBe(403);
    expect((await request(app).patch(`/api/users/${other.user._id}/role`).set(eng.auth).send({ role: 'admin' })).status).toBe(403);
    expect((await request(app).get('/api/users/directory').set(eng.auth)).status).toBe(200);
  });

  test('admin cannot demote themselves', async () => {
    const res = await request(app).patch(`/api/users/${admin.user._id}/role`).set(admin.auth).send({ role: 'engineer' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SELF_DEMOTION');
  });
});

describe('role management', () => {
  test('admin can promote an engineer and demote another admin', async () => {
    const promoted = await request(app).patch(`/api/users/${other.user._id}/role`).set(admin.auth).send({ role: 'admin' });
    expect(promoted.status).toBe(200);
    expect(promoted.body.data.role).toBe('admin');
    const demoted = await request(app).patch(`/api/users/${other.user._id}/role`).set(admin.auth).send({ role: 'engineer' });
    expect(demoted.status).toBe(200);
    expect(demoted.body.data.role).toBe('engineer');
  });

  test('a promoted user gets admin rights on the next request without a new token', async () => {
    expect((await request(app).get('/api/users').set(other.auth)).status).toBe(403);
    await request(app).patch(`/api/users/${other.user._id}/role`).set(admin.auth).send({ role: 'admin' });
    expect((await request(app).get('/api/users').set(other.auth)).status).toBe(200);
  });
});

describe('concurrency', () => {
  test('two simultaneous transitions: exactly one wins, the other gets 409, one audit entry', async () => {
    const [a, b] = await Promise.all([setStatus(eng, { status: 'investigating' }), setStatus(admin, { status: 'investigating' })]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 409]);
    const loser = a.status === 409 ? a : b;
    expect(['STALE_STATUS', 'INVALID_TRANSITION']).toContain(loser.body.error.code);
    expect(await ActivityLog.countDocuments({ incidentId: incident._id, action: 'status_changed' })).toBe(1);
  });
});

describe('state machine over HTTP', () => {
  test('invalid transition open -> resolved -> 409', async () => {
    const res = await setStatus(eng, { status: 'resolved', rootCause: 'x', resolution: 'y' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_TRANSITION');
  });

  test('resolving without rootCause/resolution -> 400', async () => {
    await setStatus(eng, { status: 'investigating' });
    await setStatus(eng, { status: 'identified' });
    const res = await setStatus(eng, { status: 'resolved' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toEqual(['rootCause', 'resolution']);
  });

  test('whitespace-only root cause is rejected', async () => {
    await setStatus(eng, { status: 'investigating' });
    await setStatus(eng, { status: 'identified' });
    const res = await setStatus(eng, { status: 'resolved', rootCause: '   ', resolution: 'restarted' });
    expect(res.status).toBe(400);
  });

  test('full lifecycle with reopen, every transition audited', async () => {
    expect((await setStatus(eng, { status: 'investigating' })).status).toBe(200);
    expect((await setStatus(eng, { status: 'identified' })).status).toBe(200);
    const resolved = await setStatus(eng, { status: 'resolved', rootCause: 'Poison message', resolution: 'Skipped offset and added DLQ' });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.incident.resolvedAt).toBeTruthy();

    const reopened = await setStatus(eng, { status: 'investigating' });
    expect(reopened.status).toBe(200);
    expect(reopened.body.data.incident.resolvedAt).toBeFalsy();

    await setStatus(eng, { status: 'identified' });
    // rootCause/resolution kept from the first resolve, so they need not be re-sent.
    expect((await setStatus(eng, { status: 'resolved' })).status).toBe(200);
    expect((await setStatus(admin, { status: 'closed' })).status).toBe(200);
    expect((await setStatus(admin, { status: 'investigating' })).status).toBe(409);

    const timeline = await request(app).get(`/api/incidents/${incident._id}/activity`).set(eng.auth);
    expect(timeline.body.data.map((a) => a.action)).toEqual([
      'created', 'assigned', 'status_changed', 'status_changed', 'resolved', 'reopened', 'status_changed', 'resolved', 'status_changed',
    ]);
  });

  test('closed incident cannot be edited or reassigned', async () => {
    await setStatus(eng, { status: 'investigating' });
    await setStatus(eng, { status: 'identified' });
    await setStatus(eng, { status: 'resolved', rootCause: 'a', resolution: 'b' });
    await setStatus(eng, { status: 'closed' });
    expect((await request(app).patch(`/api/incidents/${incident._id}`).set(admin.auth).send({ title: 'New title here' })).status).toBe(409);
    expect((await request(app).patch(`/api/incidents/${incident._id}/assign`).set(admin.auth).send({ assigneeId: null })).status).toBe(409);
  });
});

describe('comments', () => {
  test('any user can comment; comments come back oldest first with author', async () => {
    await request(app).post(`/api/incidents/${incident._id}/comments`).set(eng.auth).send({ body: 'first' });
    await request(app).post(`/api/incidents/${incident._id}/comments`).set(other.auth).send({ body: 'second' });
    const res = await request(app).get(`/api/incidents/${incident._id}/comments`).set(admin.auth);
    expect(res.body.data.map((c) => [c.body, c.author.name])).toEqual([['first', 'Assigned Engineer'], ['second', 'Other Engineer']]);
  });

  test('empty comment -> 400', async () => {
    const res = await request(app).post(`/api/incidents/${incident._id}/comments`).set(eng.auth).send({ body: '  ' });
    expect(res.status).toBe(400);
  });
});
