import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/sdas_backend_test';
process.env.JWT_SECRET = 'test_secret_key';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
process.env.CLIENT_IP_HEADER = 'cf-connecting-ip';
process.env.AUTH_RATE_LIMIT_MAX = '10';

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

test('the legacy login endpoint is gone', async () => {
  const response = await request(app).post('/api/auth/login').send({ email: 'rahul@sdas.com', password: PASSWORD });

  assert.equal(response.status, 404);
});

const NEW_PASSWORD = 'updated-password';
const changePassword = (accessToken, fields = {}) => {
  const req = request(app).post('/api/v1/auth/password').send({
    currentPassword: PASSWORD,
    newPassword: NEW_PASSWORD,
    ...fields,
  });
  return accessToken ? req.set('Authorization', `Bearer ${accessToken}`) : req;
};

test('password change requires authentication', async () => {
  assert.equal((await changePassword()).status, 401);
});

test('wrong current password returns 400 and leaves the password unchanged', async () => {
  const { accessToken } = (await login()).body.data;
  const response = await changePassword(accessToken, { currentPassword: 'wrong-password' }).set('cf-connecting-ip', '192.0.2.4');
  assert.equal(response.status, 400);
  assert.equal(response.body.error, 'Current password is incorrect');
  assert.equal(getRefreshCookie(response), undefined);
  assert.equal((await login()).status, 200);
});

test('password change rejects a short new password', async () => {
  const { accessToken } = (await login()).body.data;
  assert.equal((await changePassword(accessToken, { newPassword: 'short' }).set('cf-connecting-ip', '192.0.2.4')).status, 400);
});

test('password change rejects reusing the current password', async () => {
  const { accessToken } = (await login()).body.data;
  assert.equal((await changePassword(accessToken, { newPassword: PASSWORD }).set('cf-connecting-ip', '192.0.2.4')).status, 400);
});

test('password change requires both fields to be nonempty strings', async () => {
  const { accessToken } = (await login()).body.data;
  for (const fields of [
    { currentPassword: [] }, { currentPassword: '' }, { currentPassword: undefined },
    { newPassword: ['long-password'] }, { newPassword: '' }, { newPassword: undefined },
  ]) {
    const response = await changePassword(accessToken, fields).set('cf-connecting-ip', '192.0.2.1');
    assert.equal(response.status, 400);
    assert.match(response.body.error, /required|at least 8/);
  }
});

test('password change replaces credentials and refresh sessions and writes a safe audit event', async () => {
  const first = await login();
  const second = await loginCookie();
  const response = await changePassword(first.body.data.accessToken).set('cf-connecting-ip', '192.0.2.4');

  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(response.body.data).sort(), ['accessToken', 'user']);
  assert.deepEqual(response.body.data.user, { id: 2, name: 'Rahul Sharma', email: 'rahul@sdas.com', role: 'counselor' });
  assert.notEqual(response.body.data.accessToken, first.body.data.accessToken);
  assert.ok(jwt.decode(response.body.data.accessToken).jti);
  assert.equal((await request(app).get('/api/v1/notifications')
    .set('Authorization', `Bearer ${response.body.data.accessToken}`)).status, 200);
  assert.equal((await login()).status, 401);
  assert.equal((await request(app).post('/api/v1/auth/login')
    .send({ email: 'rahul@sdas.com', password: NEW_PASSWORD })).status, 200);
  assert.equal((await refresh(cookiePair(getRefreshCookie(first)))).status, 401);
  assert.equal((await refresh(second)).status, 401);

  const freshCookie = getRefreshCookie(response);
  assert.match(freshCookie, /HttpOnly/);
  assert.match(freshCookie, /Path=\/api\/v1\/auth/);
  assert.equal((await refresh(cookiePair(freshCookie))).status, 200);

  const event = await AuditLog.findOne({ action: 'PASSWORD_CHANGED', actorId: 2 }).lean();
  assert.ok(event);
  assert.equal(event.entityId, '2');
  assert.equal(event.entityType, 'user');
  assert.equal(event.status, 'success');
  assert.deepEqual(event.metadata ?? {}, {});
  const { password: hash } = await User.findOne({ id: 2 }).lean();
  for (const secret of [PASSWORD, NEW_PASSWORD, hash]) {
    assert.ok(!JSON.stringify(event).includes(secret));
    assert.ok(!response.text.includes(secret));
  }
});

test('password change throttles failed attempts per client without counting successes', async () => {
  const { accessToken } = (await login()).body.data;
  const client = '192.0.2.2';
  assert.equal((await changePassword(accessToken).set('cf-connecting-ip', client)).status, 200);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    assert.equal((await changePassword(accessToken).set('cf-connecting-ip', client)).status, 400);
  }
  assert.equal((await changePassword(accessToken).set('cf-connecting-ip', client)).status, 429);
  assert.equal((await changePassword(accessToken).set('cf-connecting-ip', '192.0.2.3')).status, 400);
});

test('password change falls back to the request IP when the configured header is absent', async () => {
  const { accessToken } = (await login()).body.data;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    assert.equal((await changePassword(accessToken, { currentPassword: 'wrong-password' })).status, 400);
  }
  assert.equal((await changePassword(accessToken, { currentPassword: 'wrong-password' })).status, 429);
});
