export const RISK_BANDS = { medium: 35, high: 65 };

const INCOME = { low: 'low', mid: 'middle', high: 'high' };

const RULES = {
  attendance: ['Attendance', (s) => `${s.attendance}%`],
  academics: ['GPA', (s) => s.gpa.toFixed(1)],
  economic: ['Income', (s) => INCOME[s.economicStatus] ?? s.economicStatus],
  commute: ['Commute', (s) => `${s.distanceFromSchool} km`],
  history: ['Past failures', (s) => String(s.previousFailures)],
  parentEducation: ['Parent education', (s) => s.parentEducation],
  scholarship: ['Scholarship', () => 'yes'],
};

export function rulePoints(student, key) {
  return student.scoreBreakdown?.find((rule) => rule.key === key)?.points ?? 0;
}

// Each rule that changed the score, with the span it covers on a 0–100 axis,
// so the bars stack into a waterfall that ends at the student's score.
export function scoreBuildUp(student) {
  let total = 0;
  return (student.scoreBreakdown ?? [])
    .filter(({ points }) => points !== 0)
    .map(({ key, points }) => {
      const start = total;
      total += points;
      const [label, value] = RULES[key] ?? [key, () => ''];
      return { key, label, value: value(student), points, from: Math.min(start, total), to: Math.max(start, total) };
    });
}
