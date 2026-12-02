import { expect, test } from 'vitest';
import { buildFindings } from './findings.js';

const row = (key, value, students, high) => ({ [key]: value, students, high, medium: students - high, low: 0 });

test('buildFindings states the largest high-risk shares and the top factor', () => {
  const findings = buildFindings({
    totals: { students: 30, high: 10 },
    byArea: [row('area', 'rural', 10, 6), row('area', 'urban', 20, 4)],
    byGrade: [row('grade', 9, 15, 3), row('grade', 10, 15, 7)],
    byEconomicStatus: [row('economicStatus', 'low', 12, 8), row('economicStatus', 'high', 18, 2)],
    riskFactors: [{ key: 'attendance', label: 'Attendance below 75%', students: 9, share: 90 }],
  });

  expect(findings).toEqual([
    '60% of rural students are high risk, the highest share of any area.',
    'The most common factor among high-risk students is Attendance below 75% (90%).',
    'Grade 10 has the highest share of high-risk students (47%).',
    '80% of high-risk students come from low-income households.',
  ]);
});

test('buildFindings says nothing when no student is high risk', () => {
  const findings = buildFindings({
    totals: { students: 5, high: 0 },
    byArea: [row('area', 'rural', 5, 0)],
    byGrade: [],
    byEconomicStatus: [],
    riskFactors: [],
  });
  expect(findings).toEqual([]);
});

test('buildFindings skips comparisons when the filter leaves a single group', () => {
  const findings = buildFindings({
    totals: { students: 10, high: 4 },
    byArea: [row('area', 'rural', 10, 4)],
    byGrade: [row('grade', 9, 10, 4)],
    byEconomicStatus: [row('economicStatus', 'mid', 10, 4)],
    riskFactors: [{ key: 'academics', label: 'GPA below 6.5', students: 4, share: 100 }],
  });
  expect(findings).toEqual(['The most common factor among high-risk students is GPA below 6.5 (100%).']);
});
