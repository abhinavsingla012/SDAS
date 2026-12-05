import { expect, test } from 'vitest';
import { followUpDateBounds, localDate } from './localDate.js';

test('uses local calendar fields and pads single-digit months and days', () => {
  expect(localDate(new Date(2026, 0, 2, 23, 59))).toBe('2026-01-02');
});

test('uses the same calendar date next year and clamps leap day', () => {
  expect(followUpDateBounds(new Date(2025, 11, 5))).toEqual({ min: '2025-12-05', max: '2026-12-05' });
  expect(followUpDateBounds(new Date(2024, 1, 29))).toEqual({ min: '2024-02-29', max: '2025-02-28' });
});
