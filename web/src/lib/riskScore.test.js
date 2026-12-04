import { describe, expect, it } from 'vitest';
import { rulePoints, scoreBuildUp } from './riskScore.js';

const student = {
  attendance: 68,
  gpa: 6.1,
  economicStatus: 'low',
  distanceFromSchool: 4,
  previousFailures: 1,
  parentEducation: 'secondary',
  scoreBreakdown: [
    { key: 'attendance', points: 20 },
    { key: 'academics', points: 15 },
    { key: 'economic', points: 15 },
    { key: 'commute', points: 0 },
    { key: 'history', points: 4 },
    { key: 'parentEducation', points: 0 },
    { key: 'scholarship', points: -5 },
  ],
};

describe('scoreBuildUp', () => {
  it('skips rules that added nothing and stacks the rest end to end', () => {
    expect(scoreBuildUp(student)).toEqual([
      { key: 'attendance', label: 'Attendance', value: '68%', points: 20, from: 0, to: 20 },
      { key: 'academics', label: 'GPA', value: '6.1', points: 15, from: 20, to: 35 },
      { key: 'economic', label: 'Income', value: 'low', points: 15, from: 35, to: 50 },
      { key: 'history', label: 'Past failures', value: '1', points: 4, from: 50, to: 54 },
      { key: 'scholarship', label: 'Scholarship', value: 'yes', points: -5, from: 49, to: 54 },
    ]);
  });

  it('returns nothing when the breakdown is missing', () => {
    expect(scoreBuildUp({ ...student, scoreBreakdown: undefined })).toEqual([]);
  });
});

describe('rulePoints', () => {
  it('reads one rule and treats missing rules as zero', () => {
    expect(rulePoints(student, 'attendance')).toBe(20);
    expect(rulePoints(student, 'commute')).toBe(0);
    expect(rulePoints({}, 'attendance')).toBe(0);
  });
});
