import { ENROLLED_FILTER, ENROLLMENT_STATUSES, Student } from '../models/Student.js';
import { INTERVENTION_TYPES, Intervention } from '../models/Intervention.js';
import { RiskSnapshot } from '../models/RiskSnapshot.js';
import { calculateRiskScore, getRiskFactors, getRiskLevel, RISK_FACTOR_LABELS, RISK_LEVELS } from '../domain/risk.js';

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
  const match = { ...scopeFilter(currentUser, query), enrollmentStatus: ENROLLED_FILTER };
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
  const students = await Student.find({ ...scopeFilter(currentUser, query), enrollmentStatus: ENROLLED_FILTER })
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

export async function getOutcomes({ currentUser, query }) {
  const counts = await Student.aggregate([
    { $match: { ...scopeFilter(currentUser, query), enrollmentStatus: { $in: ENROLLMENT_STATUSES.slice(1) } } },
    { $group: {
      _id: { level: '$riskLevelAtExit', status: '$enrollmentStatus' },
      count: { $sum: 1 },
    } },
  ]);

  const countFor = (level, status) => counts.find(({ _id }) => _id.level === level && _id.status === status)?.count ?? 0;
  const bands = RISK_LEVELS.map((level) => {
    const droppedOut = countFor(level, 'dropped_out');
    const graduated = countFor(level, 'graduated');
    const transferred = countFor(level, 'transferred');
    const completed = droppedOut + graduated;
    return { level, droppedOut, graduated, transferred, dropoutRate: completed ? droppedOut / completed : null };
  });
  const dropouts = bands.reduce((sum, band) => sum + band.droppedOut, 0);
  const lowRiskDropouts = bands.find(({ level }) => level === 'low').droppedOut;

  return {
    bands,
    dropouts,
    flaggedBeforeDropout: dropouts ? (dropouts - lowRiskDropouts) / dropouts : null,
    knownOutcomes: bands.reduce((sum, band) => sum + band.droppedOut + band.graduated + band.transferred, 0),
    missingRisk: counts.reduce((sum, { _id, count }) => sum + (RISK_LEVELS.includes(_id.level) ? 0 : count), 0),
  };
}

export async function getInterventionAnalytics({ currentUser, query }) {
  const day = 86400000;
  const cutoff = new Date(Date.now() - 30 * day);
  const countOutcome = (outcome) => ({ $sum: { $cond: [{ $eq: ['$outcome', outcome] }, 1, 0] } });

  const rows = await Intervention.aggregate([
    { $lookup: {
      from: Student.collection.name, localField: 'student', foreignField: '_id',
      pipeline: [{ $match: scopeFilter(currentUser, query) }, { $project: { _id: 1 } }],
      as: 'scopedStudent',
    } },
    { $match: { 'scopedStudent.0': { $exists: true } } },
    { $lookup: {
      from: RiskSnapshot.collection.name, localField: 'studentId', foreignField: 'studentId',
      let: { loggedAt: '$date', baseline: { $ifNull: ['$riskScoreAtLog', null] } },
      pipeline: [
        { $match: { $expr: { $and: [
          { $ne: ['$$baseline', null] },
          { $lte: ['$$loggedAt', cutoff] },
          { $gt: ['$recordedAt', '$$loggedAt'] },
          { $lte: ['$recordedAt', { $add: ['$$loggedAt', 60 * day] }] },
        ] } } },
        { $sort: { recordedAt: -1, _id: -1 } },
        { $limit: 1 },
        { $project: { _id: 0, change: { $subtract: ['$riskScore', '$$baseline'] } } },
      ],
      as: 'snapshot',
    } },
    { $group: {
      _id: '$type',
      logged: { $sum: 1 },
      improved: countOutcome('improved'),
      noChange: countOutcome('no_change'),
      worse: countOutcome('worse'),
      measured: { $sum: { $size: '$snapshot' } },
      avgRiskChange: { $avg: { $first: '$snapshot.change' } },
    } },
  ]);

  return INTERVENTION_TYPES.map((type) => {
    const { logged = 0, improved = 0, noChange = 0, worse = 0, measured = 0, avgRiskChange } =
      rows.find((row) => row._id === type) ?? {};
    const rated = improved + noChange + worse;
    return {
      type, logged, rated, improved, noChange, worse,
      improvedRate: rated ? improved / rated : null,
      measured, avgRiskChange: roundTo(avgRiskChange, 1),
    };
  });
}
