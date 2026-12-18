const request = require('supertest');
const app = require('../src/app');
const { startDb, stopDb, clearDb, makeUser } = require('./setup');

beforeAll(startDb);
afterAll(stopDb);
afterEach(clearDb);

describe('auth', () => {
  test('register creates an engineer and returns a token without the hash', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'Asha', email: 'Asha@Test.dev', password: 'Password@123' });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user).toMatchObject({ email: 'asha@test.dev', role: 'engineer' });
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  test('register ignores a role sent by the client', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'Mallory', email: 'm@test.dev', password: 'Password@123', role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('engineer');
  });

  test('duplicate email -> 409', async () => {
    await makeUser({ email: 'dup@test.dev' });
    const res = await request(app).post('/api/auth/register').send({ name: 'Dup', email: 'dup@test.dev', password: 'Password@123' });
    expect(res.status).toBe(409);
  });

  test('invalid body -> 400 with field details', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'not-an-email', password: '1' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.field)).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  test('login success', async () => {
    await makeUser({ email: 'ok@test.dev', password: 'Secret@123' });
    const res = await request(app).post('/api/auth/login').send({ email: 'ok@test.dev', password: 'Secret@123' });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toEqual(expect.any(String));
  });

  test('login with wrong password -> 401', async () => {
    await makeUser({ email: 'ok@test.dev', password: 'Secret@123' });
    const res = await request(app).post('/api/auth/login').send({ email: 'ok@test.dev', password: 'wrong-pass' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  test('login with unknown email gives the same 401 message', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'ghost@test.dev', password: 'whatever1' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  test('protected route without token -> 401', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
  });

  test('protected route with garbage token -> 401', async () => {
    const res = await request(app).get('/api/incidents').set('Authorization', 'Bearer not.a.jwt');
    expect(res.status).toBe(401);
  });

  test('/me returns the current user', async () => {
    const { auth, user } = await makeUser({ name: 'Me' });
    const res = await request(app).get('/api/auth/me').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data.user._id).toBe(String(user._id));
  });
});
