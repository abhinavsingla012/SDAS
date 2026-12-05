import { findBulkStudents } from './bulkStudents.js';
import { User } from '../models/User.js';
import { ENROLLED_FILTER, Student } from '../models/Student.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { logInfo } from '../utils/logger.js';
import { logAuditEvent } from './auditLogService.js';
import { Notification } from '../models/Notification.js';
import { Counter, getNextSequence } from '../models/Counter.js';
import { planAssignments, RISK_WEIGHTS } from '../domain/caseload.js';

const PLAN_LIMIT = 100;

export async function createStaff({ currentUser, payload }) {
  const { name, email, password, role = 'counselor' } = payload;

  // Check if email already exists
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new AppError('A user with this email already exists', 400);
  }

  // Ensure counter is synced with the highest existing user ID
  const maxUser = await User.findOne().sort({ id: -1 }).select('id').lean();
  const maxId = maxUser?.id ?? 0;
  await Counter.updateOne({ key: 'user_id' }, { $max: { value: maxId } }, { upsert: true });

  // Get next numeric ID (now guaranteed to be above all existing IDs)
  const id = await getNextSequence('user_id');

  // Create user (Password will be hashed by Mongoose pre-save hook)
  const newUser = await User.create({
    id,
    name,
    email,
    password, 
    role,
  });

  await logAuditEvent({
    actor: currentUser,
    action: 'USER_CREATED',
    entityType: 'user',
    entityId: id,
    metadata: { email, role },
  });

  return {
    id: newUser.id,
    name: newUser.name,
    email: newUser.email,
    role: newUser.role,
  };
}

export async function listStaff() {
  const [counselors, rosters] = await Promise.all([
    User.find({ role: 'counselor' }).select('-_id id name email').sort({ name: 1 }).lean(),
    Student.aggregate([
      { $match: { assignedCounselorId: { $ne: null }, enrollmentStatus: ENROLLED_FILTER } },
      {
        $group: {
          _id: '$assignedCounselorId',
          assignedCount: { $sum: 1 },
          highRiskCount: { $sum: { $cond: [{ $eq: ['$riskLevel', 'high'] }, 1, 0] } },
          load: {
            $sum: {
              $switch: {
                branches: Object.entries(RISK_WEIGHTS).map(([level, weight]) => ({ case: { $eq: ['$riskLevel', level] }, then: weight })),
                default: 0,
              },
            },
          },
        },
      },
    ]),
  ]);

  const rosterById = new Map(rosters.map((roster) => [roster._id, roster]));
  return counselors.map((counselor) => ({
    ...counselor,
    assignedCount: rosterById.get(counselor.id)?.assignedCount ?? 0,
    highRiskCount: rosterById.get(counselor.id)?.highRiskCount ?? 0,
    load: rosterById.get(counselor.id)?.load ?? 0,
  }));
}

export async function getAssignmentPlan() {
  const unassigned = { assignedCounselorId: null, enrollmentStatus: ENROLLED_FILTER };
  const [counselors, students, unassignedTotal] = await Promise.all([
    listStaff(),
    Student.find(unassigned)
      .sort({ riskScore: -1, id: 1 })
      .limit(PLAN_LIMIT)
      .select('-_id id name grade riskScore riskLevel')
      .lean(),
    Student.countDocuments(unassigned),
  ]);
  const plan = planAssignments(counselors, students);
  return {
    counselors,
    students: students.map((student, index) => ({ ...student, counselorId: plan[index].counselorId })),
    unassignedTotal,
  };
}

export async function applyAssignmentPlan({ currentUser, assignments, io }) {
  const students = await findBulkStudents(assignments.map(({ studentId }) => studentId));
  const taken = students.filter((student) => student.assignedCounselorId !== null || student.enrollmentStatus !== 'enrolled');
  if (taken.length) {
    throw new AppError(`Students already have a counselor or are no longer enrolled: ${taken.map(({ id }) => id).join(', ')}`, 409);
  }

  const byCounselor = Map.groupBy(assignments, ({ counselorId }) => counselorId);
  const counselors = await User.find({ id: { $in: [...byCounselor.keys()] }, role: 'counselor' }).select('id').lean();
  const missing = [...byCounselor.keys()].filter((id) => !counselors.some((counselor) => counselor.id === id));
  if (missing.length) {
    throw new AppError(`Counselors not found: ${missing.join(', ')}`, 404);
  }

  for (const [counselorId, group] of byCounselor) {
    await assignStudentsToCounselor({ currentUser, payload: { counselorId, studentIds: group.map(({ studentId }) => studentId) }, io });
  }
  return { assigned: assignments.length, counselors: byCounselor.size };
}

export async function assignStudentToCounselor({ currentUser, studentId, counselorId, io }) {
  const parsedStudentId = Number(studentId);
  const parsedCounselorId = counselorId ? Number(counselorId) : null;

  const student = await Student.findOne({ id: parsedStudentId });
  if (!student) {
    throw new AppError('Student not found', 404);
  }

  const previousCounselorId = student.assignedCounselorId ?? null;
  if (previousCounselorId === parsedCounselorId) {
    throw new AppError('Student is already assigned to this counselor', 400);
  }

  let counselor = null;
  if (parsedCounselorId !== null) {
    counselor = await User.findOne({ id: parsedCounselorId, role: 'counselor' });
    if (!counselor) {
      throw new AppError('Counselor not found', 404);
    }
  }

  student.assignedCounselor = counselor?._id || null;
  student.assignedCounselorId = counselor?.id || null;
  await student.save();

  if (counselor) {
    const notification = await Notification.create({
      recipient: counselor._id,
      sender: currentUser?._id || null,
      type: 'ASSIGNMENT',
      title: 'New Student Assigned',
      message: `${student.name} has been added to your roster.`,
      data: { studentId: student.id },
    });
    
    if (io) {
      io.to(`user:${counselor.id}`).emit('notification_received', notification);
      io.to(`counselor:${counselor.id}`).emit('student_assigned', {
        studentId: student.id,
        studentName: student.name,
        counselorId: counselor.id,
        counselorName: counselor.name,
        assignedBy: currentUser.id,
        at: new Date().toISOString(),
      });
    }
  }

  if (previousCounselorId && previousCounselorId !== parsedCounselorId) {
    // Also notify old counselor of removal
    const oldCounselor = await User.findOne({ id: previousCounselorId });
    if (oldCounselor) {
      const removalNote = await Notification.create({
        recipient: oldCounselor._id,
        sender: currentUser?._id || null,
        type: 'ASSIGNMENT',
        title: 'Student Reassigned',
        message: `${student.name} was moved off your roster.`,
        data: { studentId: student.id },
      });
      if (io) {
        io.to(`user:${oldCounselor.id}`).emit('notification_received', removalNote);
      }
    }

    if (io) {
      io.to(`counselor:${previousCounselorId}`).emit('student_unassigned', {
        studentId: student.id,
        studentName: student.name,
        counselorId: previousCounselorId,
        updatedBy: currentUser.id,
        at: new Date().toISOString(),
      });
    }
  }

  logInfo('Student assignment updated', {
    studentId: student.id,
    counselorId: parsedCounselorId,
    assignedBy: currentUser.id,
  });

  await logAuditEvent({
    actor: currentUser,
    action: 'STUDENT_ASSIGNMENT_UPDATED',
    entityType: 'student',
    entityId: student.id,
    metadata: {
      previousCounselorId,
      nextCounselorId: parsedCounselorId,
    },
  });

  return {
    previousCounselorId,
    student: student.toJSON(),
  };
}

export async function assignStudentsToCounselor({ currentUser, payload, io }) {
  const nextCounselorId = payload.counselorId ? Number(payload.counselorId) : null;
  const students = await findBulkStudents(payload.studentIds);
  const counselor = nextCounselorId === null
    ? null
    : await User.findOne({ id: nextCounselorId, role: 'counselor' });
  if (nextCounselorId !== null && !counselor) {
    throw new AppError('Counselor not found', 404);
  }

  const changed = [];
  const unchanged = [];
  const removals = new Map();
  for (const student of students) {
    const previousCounselorId = student.assignedCounselorId ?? null;
    if (previousCounselorId === nextCounselorId) {
      unchanged.push(student.id);
      continue;
    }
    student.assignedCounselor = counselor?._id ?? null;
    student.assignedCounselorId = nextCounselorId;
    changed.push({ student, previousCounselorId });
    if (previousCounselorId !== null) {
      if (!removals.has(previousCounselorId)) removals.set(previousCounselorId, []);
      removals.get(previousCounselorId).push(student);
    }
  }

  await Promise.all(changed.map(({ student }) => student.validate()));
  for (const { student } of changed) await student.save();

  async function notify(recipient, roster, added) {
    const subject = roster.length === 1 ? roster[0].name : `${roster.length} students`;
    const notification = await Notification.create({
      recipient: recipient._id,
      sender: currentUser._id,
      type: 'ASSIGNMENT',
      title: added ? 'Student Assignment' : 'Student Reassignment',
      message: `${subject} ${added ? 'added to' : 'moved off'} your roster.`,
      data: { studentIds: roster.map((student) => student.id) },
    });
    io?.to(`user:${recipient.id}`).emit('notification_received', notification);
  }

  if (counselor && changed.length) await notify(counselor, changed.map(({ student }) => student), true);
  const previousCounselors = await User.find({ id: { $in: [...removals.keys()] } });
  for (const previous of previousCounselors) await notify(previous, removals.get(previous.id), false);

  for (const { student, previousCounselorId } of changed) {
    const event = { studentId: student.id, studentName: student.name, at: new Date().toISOString() };
    if (counselor) {
      io?.to(`counselor:${counselor.id}`).emit('student_assigned', {
        ...event, counselorId: counselor.id, counselorName: counselor.name, assignedBy: currentUser.id,
      });
    }
    if (previousCounselorId !== null) {
      io?.to(`counselor:${previousCounselorId}`).emit('student_unassigned', {
        ...event, counselorId: previousCounselorId, updatedBy: currentUser.id,
      });
    }
    await logAuditEvent({
      actor: currentUser,
      action: 'STUDENT_ASSIGNMENT_UPDATED',
      entityType: 'student',
      entityId: student.id,
      metadata: { previousCounselorId, nextCounselorId },
    });
  }
  return { updated: changed.map(({ student }) => student.id), unchanged };
}
