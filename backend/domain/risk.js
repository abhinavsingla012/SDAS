// Single source of truth for dropout-risk scoring. Pure functions only:
// no database or HTTP access, so the rules are easy to test and reuse.

export const RISK_LEVELS = ['low', 'medium', 'high'];

export function getScoreBreakdown(student) {
  const attendance = student.attendance < 60 ? 35 : student.attendance < 75 ? 20 : student.attendance < 85 ? 10 : 0;
  const academics = student.gpa < 5 ? 25 : student.gpa < 6.5 ? 15 : student.gpa < 7.5 ? 5 : 0;
  const economic = student.economicStatus === 'low' ? 15 : student.economicStatus === 'mid' ? 5 : 0;
  const distance = student.distanceFromSchool;
  const commute = distance > 20 ? 10 : distance > 10 ? 6 : distance > 5 ? 3 : 0;
  const history = Math.min((student.previousFailures || 0) * 4, 10);
  const parentEducation = student.parentEducation === 'none' ? 5 : student.parentEducation === 'primary' ? 3 : 0;
  const subtotal = attendance + academics + economic + commute + history + parentEducation;
  const scholarship = student.hasScholarship && subtotal !== 0 ? -Math.min(5, subtotal) : 0;

  return [
    { key: 'attendance', points: attendance },
    { key: 'academics', points: academics },
    { key: 'economic', points: economic },
    { key: 'commute', points: commute },
    { key: 'history', points: history },
    { key: 'parentEducation', points: parentEducation },
    { key: 'scholarship', points: scholarship },
  ];
}

export function calculateRiskScore(student) {
  const score = getScoreBreakdown(student).reduce((total, { points }) => total + points, 0);
  return Math.min(Math.round(score), 100);
}

export function getRiskLevel(score) {
  if (score >= 65) return 'high';
  if (score >= 35) return 'medium';
  return 'low';
}

export const RISK_FACTOR_LABELS = {
  attendance: 'Attendance below 75%',
  academics: 'GPA below 6.5',
  economic: 'Low family income',
  commute: 'Commute over 15 km',
  history: 'Failed a previous year',
};

export function getRiskFactors(student) {
  const factors = [];

  if (student.attendance < 75) {
    factors.push({ key: 'attendance', label: `Low attendance (${student.attendance}%)`, severity: 'high' });
  }
  if (student.gpa < 6.5) {
    factors.push({ key: 'academics', label: `Low GPA (${student.gpa}/10)`, severity: 'medium' });
  }
  if (student.economicStatus === 'low') {
    factors.push({ key: 'economic', label: 'Low family income', severity: 'high' });
  }
  if (student.distanceFromSchool > 15) {
    factors.push({ key: 'commute', label: `Long commute (${student.distanceFromSchool}km)`, severity: 'medium' });
  }
  if (student.previousFailures > 0) {
    factors.push({ key: 'history', label: `${student.previousFailures} previous failures`, severity: 'medium' });
  }

  return factors;
}

// Logistic curve that maps the 0-100 score onto a 0-100 probability.
export function calculateDropoutProbability(score) {
  const k = 0.08;
  const midpoint = 50;
  return Math.round((1 / (1 + Math.exp(-k * (score - midpoint)))) * 100);
}

export function assessRisk(student) {
  const riskScore = calculateRiskScore(student);
  return {
    riskScore,
    riskLevel: getRiskLevel(riskScore),
    riskFactors: getRiskFactors(student),
    dropoutProbability: calculateDropoutProbability(riskScore),
  };
}
