import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/sdas_backend_test';
process.env.JWT_SECRET = 'test_secret_key';
process.env.TRUST_PROXY = '1';
process.env.AUTH_RATE_LIMIT_MAX = '2';
process.env.DEBUG_CLIENT_IP = '1';
process.env.CLIENT_IP_HEADER = 'cf-connecting-ip';

const { connectDB, disconnectDB } = await import('../utils/db.js');
const { createApp } = await import('../app.js');
const { AuditLog } = await import('../models/AuditLog.js');

const app = createApp();

const failedLogin = (forwardedFor, headers = {}) =>
  request(app)
    .post('/api/v1/auth/login')
    .set('X-Forwarded-For', forwardedFor)
    .set(headers)
    .send({ email: 'nobody@sdas.com', password: 'wrong-password' });

before(connectDB);

after(async () => {
  await AuditLog.deleteMany({});
  await disconnectDB();
});

test('behind a proxy, each client gets its own login rate limit', async () => {
  for (const client of ['198.51.100.1', '198.51.100.2', '198.51.100.3']) {
    assert.equal((await failedLogin(client)).status, 401);
  }
});

test('a client cannot dodge the limit by forging X-Forwarded-For', async () => {
  const statuses = [];
  for (const forged of ['1.1.1.1', '2.2.2.2', '3.3.3.3']) {
    statuses.push((await failedLogin(`${forged}, 198.51.100.9`)).status);
  }
  assert.deepEqual(statuses, [401, 401, 429]);
});

test('the client IP header keys the limit, whichever proxies the request passed through', async () => {
  const statuses = [];
  for (const proxy of ['10.0.0.1', '10.0.0.2', '10.0.0.3']) {
    statuses.push((await failedLogin(proxy, { 'CF-Connecting-IP': '192.0.2.10' })).status);
  }
  assert.deepEqual(statuses, [401, 401, 429]);

  assert.equal((await failedLogin('10.0.0.1', { 'CF-Connecting-IP': '192.0.2.11' })).status, 401);
});

test('the client-ip diagnostic reports the address the rate limiter keys on', async () => {
  const response = await request(app).get('/api/v1/debug/client-ip').set('X-Forwarded-For', '1.1.1.1, 198.51.100.9');

  assert.equal(response.status, 200);
  assert.equal(response.body.ip, '198.51.100.9');
  assert.equal(response.body.forwardedFor, '1.1.1.1, 198.51.100.9');
});
