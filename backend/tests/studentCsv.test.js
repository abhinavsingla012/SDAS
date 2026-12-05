import test from 'node:test';
import assert from 'node:assert/strict';
import { csvCell, parseStudentCsv } from '../utils/studentCsv.js';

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

test('parser handles BOM, CRLF, LF, blank lines, and quoted multiline cells', () => {
  assert.deepEqual(parseStudentCsv('\uFEFFID,Name\r\n\r\n1,"A, ""B""\r\nC"\n2,D\n'), [
    { row: 1, cells: ['ID', 'Name'] },
    { row: 3, cells: ['1', 'A, "B"\r\nC'] },
    { row: 5, cells: ['2', 'D'] },
  ]);
});

test('parser reverses formula escaping including literal apostrophes', () => {
  for (const value of ['=a', '+b', '-c', '@d', '\te', '\rf', "'=g", "''@h", "'plain"]) {
    assert.equal(parseStudentCsv(csvCell(value))[0].cells[0], value);
  }
});

test('parser rejects malformed quotes with the physical line', () => {
  for (const cell of ['"open', '"closed"x', 'stray"']) {
    assert.throws(() => parseStudentCsv(`Header\n${cell}`), /line 2/);
  }
});
