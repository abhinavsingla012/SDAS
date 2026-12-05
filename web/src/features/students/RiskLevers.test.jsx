import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { leverRows, RiskLevers } from './RiskLevers.jsx';

const step = (target, riskScore, riskLevel, change) => ({ target, riskScore, riskLevel, change });
const levers = {
  attendance: [step(60, 60, 'medium', -15), step(85, 40, 'medium', -35)],
  gpa: [step(6.5, 55, 'medium', -20)],
  scholarship: { riskScore: 70, riskLevel: 'high', change: -5 },
  allLevers: { riskScore: 10, riskLevel: 'low', change: -65 },
};
const breakdown = [{ key: 'attendance', points: 35 }, { key: 'economic', points: 15 }, { key: 'commute', points: 0 }];

test('lists attendance, GPA and scholarship steps, and drops a scholarship that would not change the score', () => {
  expect(leverRows(levers).map(({ label, riskScore }) => [label, riskScore])).toEqual([
    ['Attendance 60%', 60], ['Attendance 85%', 40], ['GPA 6.5', 55], ['Scholarship awarded', 70],
  ]);
  expect(leverRows({ ...levers, scholarship: { riskScore: 75, riskLevel: 'high', change: 0 } })).toHaveLength(3);
});

test('summarises all levers together and names the factors the school cannot change', () => {
  const html = renderToStaticMarkup(<RiskLevers student={{ riskScore: 75, riskLevers: levers, scoreBreakdown: breakdown }} />);
  expect(html).toContain('width:60%');
  expect(html).toContain('left:60%;width:15%');
  expect(html).toContain('With all of these, the score would be 10 (low).');
  expect(html).toContain('The rest comes from family income, which the school can’t change directly.');
});

test('explains when no lever applies', () => {
  const none = { attendance: [], gpa: [], scholarship: null, allLevers: { riskScore: 15, riskLevel: 'low', change: 0 } };
  const html = renderToStaticMarkup(<RiskLevers student={{ riskScore: 15, riskLevers: none, scoreBreakdown: breakdown }} />);
  expect(html).toContain('Attendance, GPA and scholarship add no points. The score comes from family income.');
});
