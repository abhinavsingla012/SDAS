import { findBulkStudents } from './bulkStudents.js';
import { Intervention } from '../models/Intervention.js';
import { Student } from '../models/Student.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { buildPaginationMeta, parseListOptions } from '../utils/queryBuilder.js';
import { logInfo } from '../utils/logger.js';
import { logAuditEvent } from './auditLogService.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';

const INTERVENTION_SORT_FIELDS = new Set([
  'id',
  'studentId',
  'type',
  'createdById',
  'createdAt',
  'updatedAt',
  'date',
]);

export async function listInterventions({ currentUser, query }) {
  const filters = {};
  const options = parseListOptions(query, INTERVENTION_SORT_FIELDS, '-id');

  if (query.studentId) filters.studentId = Number(query.studentId);
  if (query.type) filters.type = String(query.type);
  if (query.createdById) filters.createdById = Number(query.createdById);
  if (query.dateFrom) filters.date = { $gte: new Date(query.dateFrom) };

  if (currentUser?.role === 'counselor') {
    const allowedStudentIds = await Student.find({ assignedCounselor: currentUser._id }).distinct('id');
    filters.studentId = filters.studentId
      ? allowedStudentIds.includes(filters.studentId) ? filters.studentId : -1
      : { $in: allowedStudentIds };
  }

  const [items, total] = await Promise.all([
    Intervention.find(filters)
      .sort(options.sort)
      .skip(options.skip)
      .limit(options.limit)
      .lean(),
    Intervention.countDocuments(filters),
  ]);

  return {
    items: items.map((item) => ({ riskScoreAtLog: null, outcome: null, outcomeRecordedAt: null, ...item })),
    meta: buildPaginationMeta(total, options),
  };
}

export async function createIntervention({ currentUser, payload, io }) {
  const parsedStudentId = Number(payload.studentId);
  const student = await Student.findOne({ id: parsedStudentId });

  if (!student) {
    throw new AppError('Student not found', 404);
  }
  if (currentUser?.role === 'counselor' && String(student.assignedCounselor) !== String(currentUser._id)) {
    throw new AppError('You are not authorized to log interventions for this student', 403);
  }

  const interventionPayload = await saveIntervention(buildIntervention(student, currentUser, payload), student);

  // Notify Admins
  const admins = await User.find({ role: 'admin', _id: { $ne: currentUser?._id } }).select('_id id').lean();
  const adminNotifications = await Notification.insertMany(
    admins.map((admin) => ({
      recipient: admin._id,
      sender: currentUser?._id || null,
      type: 'INTERVENTION',
      title: 'New Intervention Logged',
      message: `${currentUser?.name || 'A counselor'} logged a ${interventionPayload.type} for ${interventionPayload.studentName}.`,
      data: {
        studentId: interventionPayload.studentId,
        interventionId: interventionPayload.id,
      },
    }))
  );

  if (io) {
    adminNotifications.forEach((note, idx) => {
      io.to(`user:${admins[idx].id}`).emit('notification_received', note);
    });
    emitIntervention(io, student, currentUser, interventionPayload);
  }

  logInfo('Intervention logged', {
    interventionId: interventionPayload.id,
    studentId: interventionPayload.studentId,
    createdBy: currentUser?.id,
  });

  await auditIntervention(currentUser, interventionPayload);

  return interventionPayload;
}

export async function deleteIntervention({ currentUser, id }) {
  const intervention = await Intervention.findOne({ id }).select('createdById').lean();
  if (!intervention) {
    throw new AppError('Intervention not found', 404);
  }

  // Admins can remove any record; counselors only the ones they wrote.
  if (currentUser.role !== 'admin' && intervention.createdById !== currentUser.id) {
    await logAuditEvent({
      actor: currentUser,
      action: 'INTERVENTION_DELETE_DENIED',
      entityType: 'intervention',
      entityId: id,
      status: 'failure',
    });
    throw new AppError('You can only delete interventions you created', 403);
  }

  const deleted = await Intervention.findOneAndDelete({ id });
  if (!deleted) {
    throw new AppError('Intervention not found', 404);
  }

  await Student.updateOne({ _id: deleted.student }, { $pull: { interventions: deleted._id } });

  await logAuditEvent({
    actor: currentUser,
    action: 'INTERVENTION_DELETED',
    entityType: 'intervention',
    entityId: id,
    metadata: {
      studentId: deleted.studentId,
      studentName: deleted.studentName,
      type: deleted.type,
    },
  });
}

function buildIntervention(student, currentUser, payload) {
  return new Intervention({
    student: student._id,
    studentId: student.id,
    studentName: student.name,
    createdBy: currentUser?._id || null,
    createdById: currentUser?.id || null,
    createdByName: currentUser?.name || null,
    riskScoreAtLog: student.riskScore,
    followUpDate: payload.followUpDate,
    type: payload.type,
    note: payload.note.trim(),
  });
}

async function saveIntervention(intervention, student) {
  await intervention.save();
  student.interventions.push(intervention._id);
  await student.save();
  return intervention.toJSON();
}

function emitIntervention(io, student, currentUser, interventionPayload) {
  if (!io) return;
  const socketPayload = {
    ...interventionPayload,
    createdBy: currentUser?.id || null,
    at: new Date().toISOString(),
  };
  if (student.assignedCounselorId) {
    io.to(`counselor:${student.assignedCounselorId}`).emit('intervention_logged', socketPayload);
  }
  io.to('role:admin').emit('intervention_logged', socketPayload);
}

async function auditIntervention(currentUser, interventionPayload) {
  await logAuditEvent({
    actor: currentUser,
    action: 'INTERVENTION_CREATED',
    entityType: 'intervention',
    entityId: interventionPayload.id,
    metadata: {
      studentId: interventionPayload.studentId,
      studentName: interventionPayload.studentName,
      type: interventionPayload.type,
    },
  });
}

export async function createBulkInterventions({ currentUser, payload, io }) {
  const students = await findBulkStudents(payload.studentIds);
  if (currentUser.role === 'counselor'
      && students.some((student) => String(student.assignedCounselor) !== String(currentUser._id))) {
    throw new AppError('You are not authorized to log interventions for all of these students', 403);
  }

  const drafts = students.map((student) => buildIntervention(student, currentUser, payload));
  await Promise.all([...students, ...drafts].map((doc) => doc.validate()));
  const interventions = [];
  for (const [index, student] of students.entries()) {
    const intervention = await saveIntervention(drafts[index], student);
    interventions.push(intervention);
    emitIntervention(io, student, currentUser, intervention);
    await auditIntervention(currentUser, intervention);
  }

  const admins = await User.find({ role: 'admin', _id: { $ne: currentUser._id } }).select('_id id').lean();
  const notifications = await Notification.insertMany(admins.map((admin) => ({
    recipient: admin._id,
    sender: currentUser._id,
    type: 'INTERVENTION',
    title: 'New Interventions Logged',
    message: `${currentUser.name} logged a ${payload.type} for ${students.length === 1 ? students[0].name : `${students.length} students`}.`,
    data: { studentIds: payload.studentIds, interventionIds: interventions.map(({ id }) => id) },
  })));
  notifications.forEach((notification, index) => {
    io?.to(`user:${admins[index].id}`).emit('notification_received', notification);
  });
  return interventions;
}

export async function updateInterventionOutcome(currentUser, id, outcome) {
  const intervention = await Intervention.findOne({ id }).populate('student', 'assignedCounselor');
  if (!intervention) throw new AppError('Intervention not found', 404);

  if (currentUser.role !== 'admin' && intervention.createdById !== currentUser.id
      && !currentUser._id.equals(intervention.student?.assignedCounselor)) {
    throw new AppError('You are not authorized to update this outcome', 403);
  }

  const outcomeRecordedAt = outcome === null ? null : new Date();
  const updated = await Intervention.findOneAndUpdate(
    { _id: intervention._id }, { outcome, outcomeRecordedAt }, { returnDocument: 'after' },
  );
  if (!updated) throw new AppError('Intervention not found', 404);

  await logAuditEvent({
    actor: currentUser, action: 'INTERVENTION_OUTCOME_RECORDED', entityType: 'intervention',
    entityId: id, metadata: { outcome, outcomeRecordedAt },
  });
  return updated;
}
