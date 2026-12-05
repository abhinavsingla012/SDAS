import { Intervention } from '../models/Intervention.js';
import { Notification } from '../models/Notification.js';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { logAuditEvent } from './auditLogService.js';

const open = { followUpDoneAt: null, followUpDate: { $type: 'date' } };
const enrolled = { $in: ['enrolled', null] };
const studentLookup = {
  $lookup: { from: Student.collection.name, localField: 'student', foreignField: '_id', as: 'student' },
};
const dayOffset = (date, days) => new Date(date.getTime() + days * 86400000);

function capped(sort) {
  return { $group: { _id: null, items: { $topN: { sortBy: sort, output: '$$ROOT', n: 50 } }, total: { $sum: 1 } } };
}

export async function listFollowUps(user, { today, counselorId }) {
  const date = new Date(today);
  const scope = user.role === 'counselor'
    ? { assignedCounselor: user._id }
    : counselorId ? { assignedCounselorId: Number(counselorId) } : {};
  const studentScope = Object.fromEntries(Object.entries(scope).map(([key, value]) => [`student.${key}`, value]));
  const followingDay = dayOffset(date, 1);
  const range = {
    overdue: { $lt: date },
    dueToday: { $gte: date, $lt: followingDay },
    upcoming: { $gte: followingDay, $lt: dayOffset(date, 8) },
  };
  const buckets = Object.fromEntries(Object.entries(range).map(([key, followUpDate]) => [
    key, [{ $match: { followUpDate } }, capped({ followUpDate: 1, interventionId: 1 })],
  ]));

  const [[scheduled], [noRecentContact]] = await Promise.all([
    Intervention.aggregate([
      { $match: { ...open, followUpDate: { ...open.followUpDate, $lt: dayOffset(date, 8) } } },
      studentLookup,
      { $unwind: '$student' },
      { $match: { ...studentScope, 'student.enrollmentStatus': enrolled } },
      { $project: {
        _id: 0, interventionId: '$id', studentId: 1, studentName: '$student.name',
        type: 1, followUpDate: 1, riskScore: '$student.riskScore', riskLevel: '$student.riskLevel',
      } },
      { $facet: buckets },
    ]),
    Student.aggregate([
      { $match: { ...scope, enrollmentStatus: enrolled, riskLevel: 'high' } },
      { $lookup: {
        from: Intervention.collection.name, localField: '_id', foreignField: 'student',
        pipeline: [
          { $group: {
            _id: null, lastInterventionDate: { $max: '$date' },
            hasOpen: { $max: { $and: [
              { $eq: [{ $type: '$followUpDate' }, 'date'] },
              { $eq: [{ $ifNull: ['$followUpDoneAt', null] }, null] },
            ] } },
          } },
        ],
        as: 'contact',
      } },
      { $set: {
        lastInterventionDate: { $ifNull: [{ $first: '$contact.lastInterventionDate' }, null] },
        hasOpen: { $first: '$contact.hasOpen' },
      } },
      { $match: {
        $or: [{ lastInterventionDate: null }, { lastInterventionDate: { $lt: dayOffset(date, -30) } }],
        hasOpen: { $ne: true },
      } },
      { $project: { _id: 0, studentId: '$id', studentName: '$name', riskScore: 1, lastInterventionDate: 1 } },
      capped({ riskScore: -1, studentId: 1 }),
    ]),
  ]);

  const lists = { ...Object.fromEntries(Object.keys(range).map((key) => [key, scheduled[key][0]])), noRecentContact };
  return {
    ...Object.fromEntries(Object.entries(lists).map(([key, result]) => [key, result?.items ?? []])),
    totals: Object.fromEntries(Object.entries(lists).map(([key, result]) => [key, result?.total ?? 0])),
  };
}

export async function updateFollowUp(user, id, { done, followUpDate }) {
  const intervention = await Intervention.findOne({ id }).populate('student', 'assignedCounselor');
  if (!intervention) throw new AppError('Intervention not found', 404);

  if (user.role !== 'admin' && intervention.createdById !== user.id
      && !user._id.equals(intervention.student?.assignedCounselor)) {
    throw new AppError('You are not authorized to update this follow-up', 403);
  }

  const change = done
    ? { followUpDoneAt: new Date() }
    : { followUpDate: new Date(followUpDate), followUpNotifiedAt: null };
  const updated = await Intervention.findOneAndUpdate({ id, ...open }, change, { returnDocument: 'after' });
  if (!updated) throw new AppError('Intervention has no open follow-up', 400);

  await logAuditEvent({
    actor: user, action: 'FOLLOW_UP_UPDATED', entityType: 'intervention', entityId: id, metadata: change,
  });
  return updated;
}

export async function notifyOverdueFollowUps(io, now = new Date()) {
  const today = new Date(now.toISOString().slice(0, 10));
  const pending = { ...open, followUpDate: { ...open.followUpDate, $lt: today }, followUpNotifiedAt: null };
  const groups = await Intervention.aggregate([
    { $match: pending },
    studentLookup,
    { $unwind: '$student' },
    { $match: { 'student.enrollmentStatus': enrolled } },
    { $group: { _id: { $ifNull: ['$student.assignedCounselor', '$createdBy'] }, items: {
      $push: { _id: '$_id', id: '$id', followUpDate: '$followUpDate' },
    } } },
    { $lookup: { from: User.collection.name, localField: '_id', foreignField: '_id', as: 'recipient' } },
    { $unwind: '$recipient' },
  ]);

  for (const group of groups) {
    const interventionIds = [];
    let notification;
    try {
      for (const item of group.items) {
        const claimed = await Intervention.updateOne(
          { ...pending, _id: item._id, followUpDate: item.followUpDate },
          { followUpNotifiedAt: now },
        );
        if (claimed.modifiedCount) interventionIds.push(item.id);
      }
      if (!interventionIds.length) continue;
      notification = await Notification.create({
        recipient: group._id, type: 'FOLLOW_UP', title: 'Overdue follow-ups',
        message: `${interventionIds.length} follow-up${interventionIds.length === 1 ? ' is' : 's are'} overdue`, data: { interventionIds },
      });
    } catch (error) {
      await Intervention.updateMany({ id: { $in: interventionIds }, followUpNotifiedAt: now }, { followUpNotifiedAt: null });
      throw error;
    }
    io?.to(`user:${group.recipient.id}`).emit('notification_received', notification);
  }
}
