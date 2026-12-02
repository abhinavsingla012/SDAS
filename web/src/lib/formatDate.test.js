import { expect, test } from 'vitest';
import { formatRelative } from './formatDate.js';

const now = Date.parse('2026-12-02T12:00:00Z');

test('formatRelative picks the largest whole unit', () => {
  expect(formatRelative('2026-12-02T11:59:30Z', now)).toBe('just now');
  expect(formatRelative('2026-12-02T11:55:00Z', now)).toBe('5 minutes ago');
  expect(formatRelative('2026-12-02T09:00:00Z', now)).toBe('3 hours ago');
  expect(formatRelative('2026-12-01T12:00:00Z', now)).toBe('yesterday');
});
