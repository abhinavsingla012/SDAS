import { ENROLLED_FILTER, Student } from '../models/Student.js';
import { RiskSnapshot } from '../models/RiskSnapshot.js';
import { Notification } from '../models/Notification.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { buildPaginationMeta, escapeRegex, parseListOptions } from '../utils/queryBuilder.js';
import { calculateDropoutProbability, getRiskFactors, getRiskLevers, getScoreBreakdown } from '../domain/risk.js';
import { logInfo } from '../utils/logger.js';
import { logAuditEvent } from './auditLogService.js';

const UPDATABLE_METRICS = ['attendance', 'gpa', 'grade'];

const STUDENT_SORT_FIELDS = new Set([
  'id',
  'name',
  'grade',
  'attendance',
  'gpa',
  'area',
  'economicStatus',
  'assignedCounselorId',
  'riskScore',
  'createdAt',
  'updatedAt',
]);

// riskScore and riskLevel are stored; factors, breakdown and probability are
// cheap to derive, so they are added on the way out instead of being persisted.
export function withRiskDetails(student) {
  return {
    ...student,
    enrollmentStatus: student.enrollmentStatus ?? 'enrolled',
    riskFactors: getRiskFactors(student),
    scoreBreakdown: getScoreBreakdown(student),
    dropoutProbability: calculateDropoutProbability(student.riskScore),
  };
}

function withStudentDetail(student) {
  return { ...withRiskDetails(student), riskLevers: getRiskLevers(student) };
}

function assertCanAccess(currentUser, student) {
  if (currentUser?.role === 'counselor' && String(student.assignedCounselor) !== String(currentUser._id)) {
    throw new AppError('You are not authorized to access this student', 403);
  }
}

export async function updateStudent({ currentUser, id, payload, io }) {
  const student = await Student.findOne({ id });
  if (!student) {
    throw new AppError('Student not found', 404);
  }

  const previous = { riskScore: student.riskScore, riskLevel: student.riskLevel };
  const changes = {};

  for (const field of UPDATABLE_METRICS) {
    if (payload[field] !== undefined && Number(payload[field]) !== student[field]) {
      changes[field] = { from: student[field], to: Number(payload[field]) };
      student[field] = Number(payload[field]);
    }
  }

  if (!Object.keys(changes).length) {
    return withStudentDetail(student.toJSON());
  }

  await student.save();

  if (student.riskScore !== previous.riskScore) {
    await RiskSnapshot.create({
      student: student._id,
      studentId: student.id,
      riskScore: student.riskScore,
      riskLevel: student.riskLevel,
      attendance: student.attendance,
      gpa: student.gpa,
      reason: 'metrics_update',
    });
  }

  // Alert only on the transition into "high", using the same scoring rules the
  // UI displays, so a student never shows as high risk without an alert.
  const becameHighRisk = student.riskLevel === 'high' && previous.riskLevel !== 'high';

  if (becameHighRisk && student.assignedCounselor) {
    const alert = await Notification.create({
      recipient: student.assignedCounselor,
      sender: currentUser?._id || null,
      type: 'RISK_ALERT',
      title: 'High risk alert',
      message: `${student.name} moved to high risk (score ${student.riskScore}, attendance ${student.attendance}%, GPA ${student.gpa}). Intervention recommended.`,
      data: { studentId: student.id },
    });

    io?.to(`user:${student.assignedCounselorId}`).emit('notification_received', alert);
    logInfo('Risk alert triggered', { studentId: student.id, counselorId: student.assignedCounselorId });
  }

  await logAuditEvent({
    actor: currentUser,
    action: 'STUDENT_METRICS_UPDATED',
    entityType: 'student',
    entityId: student.id,
    metadata: {
      changes,
      riskScore: { from: previous.riskScore, to: student.riskScore },
    },
  });

  return withStudentDetail(student.toJSON());
}

export async function updateStudentStatus({ currentUser, id, status, date = new Date() }) {
  const student = await Student.findOne({ id });
  if (!student) throw new AppError('Student not found', 404);
  assertCanAccess(currentUser, student);

  const from = student.enrollmentStatus ?? 'enrolled';
  if (from === status) throw new AppError('Student already has this status', 400);

  student.enrollmentStatus = status;
  student.statusChangedAt = status === 'enrolled' ? null : date;

  if (status === 'enrolled') {
    student.riskScoreAtExit = null;
    student.riskLevelAtExit = null;
  } else if (from === 'enrolled') {
    student.riskScoreAtExit = student.riskScore;
    student.riskLevelAtExit = student.riskLevel;
  }

  await student.save();

  await logAuditEvent({
    actor: currentUser,
    action: 'STUDENT_STATUS_CHANGED',
    entityType: 'student',
    entityId: id,
    metadata: { from, to: status, date, riskScoreAtExit: student.riskScoreAtExit },
  });

  return withStudentDetail(student.toObject());
}

function buildStudentFilters(currentUser, query) {
  const filters = {};
  const status = query.status ?? 'enrolled';
  if (status !== 'all') filters.enrollmentStatus = status === 'enrolled' ? ENROLLED_FILTER : status;

  if (currentUser?.role === 'counselor') {
    filters.assignedCounselor = currentUser._id;
  }
  if (query.area && query.area !== 'all') filters.area = String(query.area);
  if (query.economicStatus && query.economicStatus !== 'all') filters.economicStatus = String(query.economicStatus);
  if (query.riskLevel && query.riskLevel !== 'all') filters.riskLevel = String(query.riskLevel);
  if (query.assignedCounselorId === 'none') filters.assignedCounselorId = null;
  else if (query.assignedCounselorId && query.assignedCounselorId !== 'all') filters.assignedCounselorId = Number(query.assignedCounselorId);
  if (query.grade) filters.grade = Number(query.grade);
  if (query.search) filters.name = { $regex: escapeRegex(String(query.search)), $options: 'i' };
  if (query.attendanceMin || query.attendanceMax) {
    filters.attendance = {};
    if (query.attendanceMin) filters.attendance.$gte = Number(query.attendanceMin);
    if (query.attendanceMax) filters.attendance.$lte = Number(query.attendanceMax);
  }
  if (query.gpaMin || query.gpaMax) {
    filters.gpa = {};
    if (query.gpaMin) filters.gpa.$gte = Number(query.gpaMin);
    if (query.gpaMax) filters.gpa.$lte = Number(query.gpaMax);
  }

  return filters;
}

export function getStudentsForExport({ currentUser, query }) {
  const filters = buildStudentFilters(currentUser, query);
  const { sort } = parseListOptions(query, STUDENT_SORT_FIELDS, 'id');

  return Student.find(filters).sort(sort).populate('assignedCounselor', 'name').lean();
}

export async function listStudents({ currentUser, query }) {
  const filters = buildStudentFilters(currentUser, query);
  const options = parseListOptions(query, STUDENT_SORT_FIELDS, 'id');

  const [items, total] = await Promise.all([
    Student.find(filters)
      .sort(options.sort)
      .skip(options.skip)
      .limit(options.limit)
      .lean(),
    Student.countDocuments(filters),
  ]);

  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const start = new Date(Date.UTC(year, month - 5, 1));
  const end = new Date(Date.UTC(year, month + 1, 1));
  const trends = items.length ? await RiskSnapshot.aggregate([
    { $match: { studentId: { $in: items.map(({ id }) => id) }, recordedAt: { $gte: start, $lt: end } } },
    { $sort: { studentId: 1, recordedAt: 1, _id: 1 } },
    {
      $group: {
        _id: { studentId: '$studentId', month: { $dateTrunc: { date: '$recordedAt', unit: 'month' } } },
        riskScore: { $last: '$riskScore' },
      },
    },
    { $sort: { '_id.month': 1 } },
    { $group: { _id: '$_id.studentId', points: { $push: '$riskScore' } } },
  ]) : [];
  const pointsByStudentId = new Map(trends.map(({ _id, points }) => [_id, points]));

  return {
    items: items.map((student) => {
      const points = pointsByStudentId.get(student.id) ?? [];
      return {
        ...withRiskDetails(student),
        trend: { points, change: points.length >= 2 ? student.riskScore - points[0] : null },
      };
    }),
    meta: buildPaginationMeta(total, options),
  };
}

export async function getStudentById({ currentUser, id }) {
  const student = await Student.findOne({ id }).lean();

  if (!student) {
    throw new AppError('Student not found', 404);
  }
  assertCanAccess(currentUser, student);

  return withStudentDetail(student);
}

export async function getRiskHistory({ currentUser, id }) {
  const student = await Student.findOne({ id }).select('assignedCounselor').lean();

  if (!student) {
    throw new AppError('Student not found', 404);
  }
  assertCanAccess(currentUser, student);

  return RiskSnapshot.find({ studentId: id })
    .sort({ recordedAt: 1 })
    .select('-_id -student')
    .lean();
}
