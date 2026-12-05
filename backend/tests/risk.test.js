import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessRisk,
  calculateDropoutProbability,
  calculateRiskScore,
  getRiskLevel,
  getRiskLevers,
  getScoreBreakdown,
} from '../domain/risk.js';

const baseline = {
  attendance: 95,
  gpa: 8.5,
  economicStatus: 'high',
  distanceFromSchool: 2,
  previousFailures: 0,
  parentEducation: 'graduate',
  hasScholarship: false,
};

test('a student with no risk signals scores 0', () => {
  assert.equal(calculateRiskScore(baseline), 0);
});

test('attendance bands add 10, 20 or 35 points', () => {
  assert.equal(calculateRiskScore({ ...baseline, attendance: 80 }), 10);
  assert.equal(calculateRiskScore({ ...baseline, attendance: 70 }), 20);
  assert.equal(calculateRiskScore({ ...baseline, attendance: 50 }), 35);
});

test('previous failures are capped at 10 points', () => {
  assert.equal(calculateRiskScore({ ...baseline, previousFailures: 1 }), 4);
  assert.equal(calculateRiskScore({ ...baseline, previousFailures: 5 }), 10);
});

test('scholarship reduces the score but never below 0', () => {
  assert.equal(calculateRiskScore({ ...baseline, hasScholarship: true }), 0);
  assert.equal(calculateRiskScore({ ...baseline, attendance: 70, hasScholarship: true }), 15);
});

test('level thresholds are 35 and 65', () => {
  assert.equal(getRiskLevel(34), 'low');
  assert.equal(getRiskLevel(35), 'medium');
  assert.equal(getRiskLevel(64), 'medium');
  assert.equal(getRiskLevel(65), 'high');
});

test('probability is 50% at the midpoint and increases with score', () => {
  assert.equal(calculateDropoutProbability(50), 50);
  assert.ok(calculateDropoutProbability(80) > calculateDropoutProbability(20));
});

test('assessRisk bundles score, level, factors and probability', () => {
  const result = assessRisk({ ...baseline, attendance: 50, gpa: 4.5, economicStatus: 'low' });
  assert.equal(result.riskScore, 75);
  assert.equal(result.riskLevel, 'high');
  assert.deepEqual(result.riskFactors.map((factor) => factor.key), ['attendance', 'academics', 'economic']);
});

test('score breakdown sums to the score at threshold edges and with a partial scholarship deduction', () => {
  const cases = [
    [baseline, 0],
    [{ attendance: 60, gpa: 5, distanceFromSchool: 5 }, 35],
    [{ attendance: 75, gpa: 6.5, distanceFromSchool: 10 }, 18],
    [{ attendance: 85, gpa: 7.5, distanceFromSchool: 20 }, 6],
    [{ parentEducation: 'primary', hasScholarship: true }, 0],
  ];

  for (const [overrides, expected] of cases) {
    const student = { ...baseline, ...overrides };
    assert.equal(getScoreBreakdown(student).reduce((sum, { points }) => sum + points, 0), expected);
    assert.equal(calculateRiskScore(student), expected);
  }

  assert.deepEqual(getScoreBreakdown({ ...baseline, parentEducation: 'primary', hasScholarship: true }).at(-1),
    { key: 'scholarship', points: -3 });
});

test('score breakdown reports each rule in order', () => {
  const student = {
    attendance: 59,
    gpa: 4.9,
    economicStatus: 'low',
    distanceFromSchool: 21,
    previousFailures: 3,
    parentEducation: 'none',
    hasScholarship: true,
  };

  assert.deepEqual(getScoreBreakdown(student), [
    { key: 'attendance', points: 35 },
    { key: 'academics', points: 25 },
    { key: 'economic', points: 15 },
    { key: 'commute', points: 10 },
    { key: 'history', points: 10 },
    { key: 'parentEducation', points: 5 },
    { key: 'scholarship', points: -5 },
  ]);
});

test('risk levers rescore each attendance and GPA tier the student has not reached, a scholarship, and all together', () => {
  const levers = getRiskLevers({ ...baseline, attendance: 45, gpa: 4.5, economicStatus: 'low' });
  const steps = (list) => list.map(({ target, riskScore, riskLevel, change }) => [target, riskScore, riskLevel, change]);
  assert.deepEqual(steps(levers.attendance), [[60, 60, 'medium', -15], [75, 50, 'medium', -25], [85, 40, 'medium', -35]]);
  assert.deepEqual(steps(levers.gpa), [[5, 65, 'high', -10], [6.5, 55, 'medium', -20], [7.5, 50, 'medium', -25]]);
  assert.deepEqual(levers.scholarship, { riskScore: 70, riskLevel: 'high', change: -5 });
  assert.deepEqual(levers.allLevers, { riskScore: 10, riskLevel: 'low', change: -65 });
});

test('risk levers skip tiers already reached and an existing scholarship', () => {
  const partial = getRiskLevers({ ...baseline, attendance: 60, gpa: 7.5 });
  assert.deepEqual(partial.attendance.map(({ target }) => target), [75, 85]);
  assert.deepEqual(partial.gpa, []);
  assert.deepEqual(getRiskLevers({ ...baseline, hasScholarship: true }), {
    attendance: [], gpa: [], scholarship: null, allLevers: { riskScore: 0, riskLevel: 'low', change: 0 },
  });
});
