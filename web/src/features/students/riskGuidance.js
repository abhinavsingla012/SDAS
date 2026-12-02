const GUIDANCE = {
  attendance: { action: 'Start weekly attendance checks and contact the family.', type: 'parent_meeting' },
  academics: { action: 'Arrange remedial support and track progress by subject.', type: 'academic_support' },
  economic: { action: 'Check eligibility for scholarships, fee waivers or financial aid.', type: 'financial_aid' },
  commute: { action: 'Discuss transport options or a study centre closer to home.', type: 'counselling' },
  history: { action: 'Pair the student with a mentor to rebuild confidence after past failures.', type: 'mentorship' },
};

const NO_FACTORS = { action: 'No current risk factors. Keep up regular check-ins.', type: 'mentorship' };

export function getGuidance(riskFactors) {
  const steps = riskFactors.map((factor) => GUIDANCE[factor.key]).filter(Boolean);
  return steps.length ? steps : [NO_FACTORS];
}
