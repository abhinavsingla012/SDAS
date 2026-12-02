import { expect, test } from 'vitest';
import { getGuidance } from './riskGuidance.js';

test('maps each server risk factor to a next step, in order', () => {
  const steps = getGuidance([{ key: 'economic' }, { key: 'attendance' }]);
  expect(steps.map((step) => step.type)).toEqual(['financial_aid', 'parent_meeting']);
});

test('ignores unknown factor keys and falls back when nothing applies', () => {
  expect(getGuidance([{ key: 'something_new' }])).toEqual(getGuidance([]));
  expect(getGuidance([])[0].type).toBe('mentorship');
});
