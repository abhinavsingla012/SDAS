import { AREA_LABELS, percent } from '../../lib/cohortLabels.js';

function highestHighRiskShare(rows) {
  return rows
    .filter((row) => row.students > 0)
    .map((row) => ({ ...row, share: percent(row.high, row.students) }))
    .sort((a, b) => b.share - a.share)[0];
}

export function buildFindings({ totals, byArea, byGrade, byEconomicStatus, riskFactors }) {
  if (!totals.high) return [];
  const findings = [];

  const area = byArea.length > 1 && highestHighRiskShare(byArea);
  if (area?.share > 0) {
    findings.push(`${area.share}% of ${AREA_LABELS[area.area].toLowerCase()} students are high risk, the highest share of any area.`);
  }

  const [topFactor] = riskFactors;
  if (topFactor?.students > 0) {
    findings.push(`The most common factor among high-risk students is ${topFactor.label} (${topFactor.share}%).`);
  }

  const grade = byGrade.length > 1 && highestHighRiskShare(byGrade);
  if (grade?.share > 0) {
    findings.push(`Grade ${grade.grade} has the highest share of high-risk students (${grade.share}%).`);
  }

  const lowIncome = byEconomicStatus.find((row) => row.economicStatus === 'low');
  if (lowIncome?.high > 0) {
    findings.push(`${percent(lowIncome.high, totals.high)}% of high-risk students come from low-income households.`);
  }

  return findings;
}
