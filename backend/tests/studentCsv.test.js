import test from 'node:test';
import assert from 'node:assert/strict';
import { csvCell } from '../utils/studentCsv.js';

test('CSV cells neutralize all formula prefixes in text', () => {
  for (const prefix of ['=', '+', '-', '@', '\t']) {
    assert.equal(csvCell(prefix + 'text'), "'" + prefix + 'text');
  }
  assert.equal(csvCell('\rtext'), `"'\rtext"`);
  assert.equal(csvCell(-1), '-1');
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell(null), '');
});

test('CSV cells quote each RFC 4180 special character', () => {
  for (const value of ['a,b', 'a\rb', 'a\nb']) {
    assert.equal(csvCell(value), `"${value}"`);
  }
  assert.equal(csvCell('a"b'), '"a""b"');
});
