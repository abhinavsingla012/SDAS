import test from 'node:test';
import assert from 'node:assert/strict';
import { parseListOptions } from '../utils/queryBuilder.js';

test('list sorting always ends with a unique tie-breaker', () => {
  const allowed = new Set(['riskScore', 'name']);
  assert.equal(parseListOptions({ sort: '-riskScore' }, allowed).sort, '-riskScore _id');
  assert.equal(parseListOptions({}, allowed, 'name').sort, 'name _id');
});
