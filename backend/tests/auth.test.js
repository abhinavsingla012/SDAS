import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/sdas_backend_test';
process.env.JWT_SECRET = 'test_secret_key';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { connectDB, disconnectDB } = await import('../utils/db.js');
const { createApp } = await import('../app.js');
const { User } = await import('../models/User.js');
const { AuditLog } = await import('../models/AuditLog.js');
const { RefreshToken } = await import('../models/RefreshToken.js');

const app = createApp();
const PASSWORD = 'password123';

const getRefreshCookie = (response) =>
  (response.headers['set-cookie'] || []).find((cookie) => cookie.startsWith('sdas_refresh='));

const cookiePair = (setCookie) => setCookie.split(';')[0];

const login = () =>
  request(app).post('/api/v1/auth/login').send({ email: 'rahul@sdas.com', password: PASSWORD });

const refresh = (cookie) => {
  const req = request(app).post('/api/v1/auth/refresh');
  return cookie ? req.set('Cookie', cookie) : req;
};

async function loginCookie() {
  const response = await login();
  assert.equal(response.status, 200);
  return cookiePair(getRefreshCookie(response));
}

async function clearCollections() {
  await Promise.all([User.deleteMany({}), AuditLog.deleteMany({}), RefreshToken.deleteMany({})]);
}

before(async () => {
  await connectDB();
});

beforeEach(async () => {
  await clearCollections();
  await User.create({ id: 2, name: 'Rahul Sharma', email: 'rahul@sdas.com', password: PASSWORD, role: 'counselor' });
});

after(async () => {
  await clearCollections();
  await disconnectDB();
});

test('login returns a 15-minute access token and sets an httpOnly refresh cookie', async () => {
  const response = await login();

  assert.equal(response.status, 200);
  const { accessToken, refreshToken, user } = response.body.data;
  assert.equal(user.name, 'Rahul Sharma');
  assert.equal(refreshToken, undefined);

  const { iat, exp } = jwt.decode(accessToken);
  assert.equal(exp - iat, 15 * 60);

  const cookie = getRefreshCookie(response);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Path=\/api\/v1\/auth/);

  const rawToken = cookiePair(cookie).split('=')[1];
  assert.equal(await RefreshToken.countDocuments(), 1);
  assert.equal(await RefreshToken.countDocuments({ tokenHash: rawToken }), 0);
});

test('refresh rotates the cookie and returns a working access token', async () => {
  const first = await loginCookie();

  const response = await refresh(first);
  assert.equal(response.status, 200);
  const second = cookiePair(getRefreshCookie(response));
  assert.notEqual(second, first);

  const notifications = await request(app)
    .get('/api/v1/notifications')
    .set('Authorization', `Bearer ${response.body.data.accessToken}`);
  assert.equal(notifications.status, 200);
});

test('refresh without a cookie is rejected', async () => {
  const response = await refresh();
  assert.equal(response.status, 401);
});

test('reusing a rotated token after the grace window revokes the whole family', async () => {
  const first = await loginCookie();
  const second = cookiePair(getRefreshCookie(await refresh(first)));

  await RefreshToken.updateOne({ rotatedAt: { $ne: null } }, { rotatedAt: new Date(Date.now() - 60 * 1000) });

  assert.equal((await refresh(first)).status, 401);
  assert.equal((await refresh(second)).status, 401);
  assert.ok(await AuditLog.findOne({ action: 'AUTH_REFRESH_REUSE_DETECTED', actorId: 2 }).lean());
});

test('a just-rotated token still works inside the grace window without rotating again', async () => {
  const first = await loginCookie();
  const second = cookiePair(getRefreshCookie(await refresh(first)));

  const retry = await refresh(first);
  assert.equal(retry.status, 200);
  assert.ok(retry.body.data.accessToken);
  assert.equal(getRefreshCookie(retry), undefined);

  assert.equal((await refresh(second)).status, 200);
});

test('concurrent refreshes with the same token rotate it only once', async () => {
  const first = await loginCookie();

  const responses = await Promise.all([refresh(first), refresh(first)]);

  assert.deepEqual(responses.map((r) => r.status), [200, 200]);
  assert.equal(responses.filter((r) => getRefreshCookie(r)).length, 1);
  assert.equal(await RefreshToken.countDocuments(), 2);
});

test('logout revokes the session and clears the cookie', async () => {
  const first = await loginCookie();

  const response = await request(app).post('/api/v1/auth/logout').set('Cookie', first);
  assert.equal(response.status, 200);
  assert.match(getRefreshCookie(response), /^sdas_refresh=;.*Expires=Thu, 01 Jan 1970/);

  assert.equal((await refresh(first)).status, 401);
  assert.ok(await AuditLog.findOne({ action: 'AUTH_LOGOUT', actorId: 2 }).lean());
});

test('refresh from a disallowed origin is rejected before the token is used', async () => {
  const first = await loginCookie();

  const forged = await refresh(first).set('Origin', 'https://evil.example');
  assert.equal(forged.status, 403);

  const genuine = await refresh(first).set('Origin', 'http://localhost:5173');
  assert.equal(genuine.status, 200);
  assert.ok(getRefreshCookie(genuine));
});

test('failed refreshes do not use up login attempts', async () => {
  for (let i = 0; i < 10; i += 1) {
    assert.equal((await refresh()).status, 401);
  }

  assert.equal((await login()).status, 200);
});

test('legacy login still returns a bearer token and sets no cookie', async () => {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ email: 'rahul@sdas.com', password: PASSWORD });

  assert.equal(response.status, 200);
  assert.ok(response.body.token);
  assert.equal(getRefreshCookie(response), undefined);
});
