import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/sdas_backend_test';
process.env.JWT_SECRET = 'test_secret_key';
process.env.FRONTEND_ORIGIN = '*';

const { connectDB, disconnectDB } = await import('../utils/db.js');
const { createApp } = await import('../app.js');
const { User } = await import('../models/User.js');
const { RefreshToken } = await import('../models/RefreshToken.js');
const { AuditLog } = await import('../models/AuditLog.js');
const { setUserPassword } = await import('../setPassword.js');

const app = createApp();
const OLD_PASSWORD = 'admin123';
const NEW_PASSWORD = 'a-much-longer-private-passphrase';

function login(password) {
  return request(app).post('/api/v1/auth/login').send({ email: 'admin@sdas.com', password });
}

async function clear() {
  await Promise.all([User.deleteMany({}), RefreshToken.deleteMany({}), AuditLog.deleteMany({})]);
}

before(async () => {
  await connectDB();
});

beforeEach(async () => {
  await clear();
  await User.create({ id: 1, name: 'Admin', email: 'admin@sdas.com', password: OLD_PASSWORD, role: 'admin' });
});

after(async () => {
  await clear();
  await disconnectDB();
});

test('password reset replaces the password and signs out existing sessions', async () => {
  const session = await login(OLD_PASSWORD);
  assert.equal(session.status, 200);
  const cookie = session.headers['set-cookie'];

  const result = await setUserPassword(' Admin@SDAS.com ', NEW_PASSWORD);

  assert.deepEqual(result, { email: 'admin@sdas.com', sessionsRevoked: 1 });
  assert.equal((await login(OLD_PASSWORD)).status, 401);
  assert.equal((await login(NEW_PASSWORD)).status, 200);
  assert.equal((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie)).status, 401);
});

test('password reset rejects short passwords and unknown emails', async () => {
  await assert.rejects(setUserPassword('admin@sdas.com', 'short'), /at least 8 characters/);
  await assert.rejects(setUserPassword('admin@sdas.com', undefined), /at least 8 characters/);
  await assert.rejects(setUserPassword('nobody@sdas.com', NEW_PASSWORD), /No user with email/);
  assert.equal((await login(OLD_PASSWORD)).status, 200);
});
