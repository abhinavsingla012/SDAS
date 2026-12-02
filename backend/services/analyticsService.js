import { Student } from '../models/Student.js';
import { calculateRiskScore, getRiskFactors, getRiskLevel, RISK_FACTOR_LABELS } from '../domain/risk.js';

const GROUPINGS = ['area', 'grade', 'economicStatus'];

const riskBreakdown = {
  students: { $sum: 1 },
  high: { $sum: { $cond: [{ $eq: ['$riskLevel', 'high'] }, 1, 0] } },
  medium: { $sum: { $cond: [{ $eq: ['$riskLevel', 'medium'] }, 1, 0] } },
  low: { $sum: { $cond: [{ $eq: ['$riskLevel', 'low'] }, 1, 0] } },
  avgRiskScore: { $avg: '$riskScore' },
  avgAttendance: { $avg: '$attendance' },
  avgGpa: { $avg: '$gpa' },
};

const EMPTY_TOTALS = { students: 0, high: 0, medium: 0, low: 0, unassigned: 0, avgRiskScore: null, avgAttendance: null, avgGpa: null };

const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
const roundTo = (value, digits = 0) => (value == null ? null : Number(value.toFixed(digits)));

function tidy({ avgRiskScore, avgAttendance, avgGpa, ...counts }) {
  return { ...counts, avgRiskScore: roundTo(avgRiskScore), avgAttendance: roundTo(avgAttendance), avgGpa: roundTo(avgGpa, 1) };
}

function enumOrder(field) {
  const values = Student.schema.path(field).enumValues;
  return values?.length ? (a, b) => values.indexOf(a[field]) - values.indexOf(b[field]) : (a, b) => a[field] - b[field];
}

function scopeFilter(currentUser, query) {
  const match = {};
  if (currentUser.role === 'counselor') match.assignedCounselor = currentUser._id;
  if (query.area) match.area = query.area;
  if (query.economicStatus) match.economicStatus = query.economicStatus;
  if (query.grade) match.grade = query.grade;
  return match;
}

function tallyRiskFactors(students) {
  const counts = Object.fromEntries(Object.keys(RISK_FACTOR_LABELS).map((key) => [key, 0]));
  for (const student of students) {
    for (const factor of getRiskFactors(student)) counts[factor.key] += 1;
  }
  return Object.entries(counts)
    .map(([key, count]) => ({ key, label: RISK_FACTOR_LABELS[key], students: count, share: percent(count, students.length) }))
    .sort((a, b) => b.students - a.students);
}

export async function getOverview({ currentUser, query }) {
  const match = scopeFilter(currentUser, query);
  const groupStages = Object.fromEntries(
    GROUPINGS.map((field) => [field, [{ $group: { _id: `$${field}`, ...riskBreakdown } }]])
  );

  const [[facets], highRisk] = await Promise.all([
    Student.aggregate([
      { $match: match },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                ...riskBreakdown,
                unassigned: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$assignedCounselor', null] }, null] }, 1, 0] } },
              },
            },
          ],
          ...groupStages,
        },
      },
    ]),
    Student.find({ ...match, riskLevel: 'high' })
      .select('attendance gpa economicStatus distanceFromSchool previousFailures -_id')
      .lean(),
  ]);

  const [totals] = facets.totals;
  const breakdowns = Object.fromEntries(
    GROUPINGS.map((field) => [
      field,
      facets[field].map(({ _id, ...rest }) => ({ [field]: _id, ...tidy(rest) })).sort(enumOrder(field)),
    ])
  );

  return {
    totals: totals ? tidy({ ...totals, _id: undefined }) : EMPTY_TOTALS,
    byArea: breakdowns.area,
    byGrade: breakdowns.grade,
    byEconomicStatus: breakdowns.economicStatus,
    riskFactors: tallyRiskFactors(highRisk),
  };
}

function summarize(scores) {
  const levels = { high: 0, medium: 0, low: 0 };
  for (const score of scores) levels[getRiskLevel(score)] += 1;
  const total = scores.reduce((sum, score) => sum + score, 0);
  return { ...levels, avgRiskScore: scores.length ? Math.round(total / scores.length) : null };
}

export async function simulateAttendanceGain({ currentUser, query }) {
  const students = await Student.find(scopeFilter(currentUser, query))
    .select('attendance gpa economicStatus parentEducation distanceFromSchool previousFailures hasScholarship riskScore -_id')
    .lean();

  const improved = students.map((student) =>
    calculateRiskScore({ ...student, attendance: Math.min(100, student.attendance + query.gain) })
  );

  return {
    gain: query.gain,
    students: students.length,
    before: summarize(students.map((student) => student.riskScore)),
    after: summarize(improved),
  };
}
