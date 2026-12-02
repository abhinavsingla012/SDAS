// Single source of truth for dropout-risk scoring. Pure functions only:
// no database or HTTP access, so the rules are easy to test and reuse.

export const RISK_LEVELS = ['low', 'medium', 'high'];

export function calculateRiskScore(student) {
  let score = 0;

  if (student.attendance < 60) score += 35;
  else if (student.attendance < 75) score += 20;
  else if (student.attendance < 85) score += 10;

  if (student.gpa < 5.0) score += 25;
  else if (student.gpa < 6.5) score += 15;
  else if (student.gpa < 7.5) score += 5;

  if (student.economicStatus === 'low') score += 15;
  else if (student.economicStatus === 'mid') score += 5;

  if (student.distanceFromSchool > 20) score += 10;
  else if (student.distanceFromSchool > 10) score += 6;
  else if (student.distanceFromSchool > 5) score += 3;

  score += Math.min((student.previousFailures || 0) * 4, 10);

  if (student.parentEducation === 'none') score += 5;
  else if (student.parentEducation === 'primary') score += 3;

  if (student.hasScholarship) score = Math.max(score - 5, 0);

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
