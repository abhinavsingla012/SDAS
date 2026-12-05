export const RISK_WEIGHTS = { high: 3, medium: 2, low: 1 };

const lighter = (a, b) => a.load - b.load || a.highRiskCount - b.highRiskCount || a.id - b.id;

// Students arrive highest risk first. Each goes to the counselor whose risk-weighted
// caseload is lightest at that moment; ties go to fewer high-risk students, then the lower ID.
export function planAssignments(counselors, students) {
  const loads = counselors.map(({ id, load, highRiskCount }) => ({ id, load, highRiskCount }));
  return students.map(({ id, riskLevel }) => {
    const lightest = loads.reduce((best, next) => (lighter(next, best) < 0 ? next : best), loads[0]);
    if (lightest) {
      lightest.load += RISK_WEIGHTS[riskLevel];
      if (riskLevel === 'high') lightest.highRiskCount += 1;
    }
    return { studentId: id, counselorId: lightest?.id ?? null };
  });
}
