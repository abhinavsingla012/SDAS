import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { errorHandler } from '../middleware/errorMiddleware.js';

function respond(error) {
  const res = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
    },
  };
  errorHandler(error, { method: 'GET', originalUrl: '/test' }, res, () => {});
  return res;
}

test('production refuses to start without JWT_SECRET', () => {
  const env = { ...process.env, NODE_ENV: 'production' };
  delete env.JWT_SECRET;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', "await import('./config/appConfig.js')"], {
    env,
    encoding: 'utf8',
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /JWT_SECRET must be set in production/);
});

test('production hides unexpected error details but keeps client errors', (t) => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  t.after(() => {
    process.env.NODE_ENV = previous;
  });

  const crash = respond(new Error('E11000 duplicate key error collection: sdas.users'));
  assert.equal(crash.statusCode, 500);
  assert.deepEqual(crash.body, { error: 'Internal Server Error', stack: null });

  const badInput = Object.assign(new Error('studentId must be a positive integer'), { statusCode: 400 });
  assert.equal(respond(badInput).body.error, 'studentId must be a positive integer');
});
