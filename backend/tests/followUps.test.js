import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/sdas_test_follow_ups';
process.env.JWT_SECRET = 'test_secret_key';
process.env.FRONTEND_ORIGIN = '*';

const { connectDB, disconnectDB } = await import('../utils/db.js');
const { createApp } = await import('../app.js');
const { User } = await import('../models/User.js');
const { Student } = await import('../models/Student.js');
const { Intervention } = await import('../models/Intervention.js');
const { Counter } = await import('../models/Counter.js');
const { AuditLog } = await import('../models/AuditLog.js');
const { Notification } = await import('../models/Notification.js');
const { RiskSnapshot } = await import('../models/RiskSnapshot.js');
const { RefreshToken } = await import('../models/RefreshToken.js');

const app = createApp();
app.set('io', {
  to() {
    return {
      emit() {},
    };
  },
});

async function resetFixtures() {
  await Promise.all([Counter, User, Student, Intervention, AuditLog, Notification, RiskSnapshot, RefreshToken]
    .map((model) => model.deleteMany({})));
  const password = 'unused-in-tests';

  const [admin, rahul, priya] = await User.insertMany([
    {
      id: 1,
      name: 'Admin Counselor',
      email: 'admin@sdas.com',
      password,
      role: 'admin',
    },
    {
      id: 2,
      name: 'Rahul Sharma',
      email: 'rahul@sdas.com',
      password,
      role: 'counselor',
    },
    {
      id: 3,
      name: 'Priya Singh',
      email: 'priya@sdas.com',
      password,
      role: 'counselor',
    },
  ]);

  const students = await Student.insertMany([
    {
      id: 1,
      name: 'Anika Mishra',
      grade: 11,
      attendance: 40,
      gpa: 3.5,
      area: 'urban',
      gender: 'female',
      economicStatus: 'low',
      parentEducation: 'primary',
      distanceFromSchool: 4,
      previousFailures: 2,
      hasScholarship: false,
      assignedCounselor: rahul._id,
      assignedCounselorId: rahul.id,
      interventions: [],
    },
    {
      id: 2,
      name: 'Pooja Nair',
      grade: 8,
      attendance: 68,
      gpa: 5.8,
      area: 'semi-urban',
      gender: 'female',
      economicStatus: 'mid',
      parentEducation: 'secondary',
      distanceFromSchool: 8,
      previousFailures: 1,
      hasScholarship: false,
      assignedCounselor: rahul._id,
      assignedCounselorId: rahul.id,
      interventions: [],
    },
    {
      id: 3,
      name: 'Diya Kapoor',
      grade: 10,
      attendance: 72,
      gpa: 6.2,
      area: 'rural',
      gender: 'female',
      economicStatus: 'low',
      parentEducation: 'none',
      distanceFromSchool: 18,
      previousFailures: 0,
      hasScholarship: true,
      assignedCounselor: priya._id,
      assignedCounselorId: priya.id,
      interventions: [],
    },
  ]);
  return { admin, rahul, priya, students };
}

const { notifyOverdueFollowUps } = await import('../services/followUpService.js');
const today = '2026-06-01';
const payload = { type: 'counselling', note: 'Discussed attendance and next steps.' };
let fixtures;

before(connectDB);
beforeEach(async () => { fixtures = await resetFixtures(); });
after(disconnectDB);

const auth = (user) => `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`;
const queue = (user, params = { today }) => request(app).get('/api/v1/follow-ups').query(params).set('Authorization', auth(user));
const patch = (user, id, body) => request(app).patch(`/api/v1/interventions/${id}/follow-up`).set('Authorization', auth(user)).send(body);

function intervention(student, fields = {}) {
  return {
    ...payload, student: student._id, studentId: student.id, studentName: student.name,
    createdBy: fixtures.rahul._id, createdById: fixtures.rahul.id, date: '2026-04-01', ...fields,
  };
}

const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

for (const bulk of [false, true]) {
  test(`validates and persists the optional follow-up date for ${bulk ? 'bulk' : 'single'} logging`, async () => {
    const endpoint = '/api/v1/interventions' + (bulk ? '/bulk' : '');
    const post = (followUpDate) => request(app).post(endpoint).set('Authorization', auth(fixtures.rahul))
      .send({ ...payload, ...(bulk ? { studentIds: [1, 2] } : { studentId: 1 }), followUpDate });
    for (const date of ['2026-02-30', '2026-01-01T00:00:00Z', day(-2), day(368), null]) {
      await post(date).expect(400);
    }
    assert.equal(await Intervention.countDocuments(), 0);
    for (const date of [day(-1), day(367), undefined]) await post(date).expect(201);
    const rows = await Intervention.find().sort({ id: 1 });
    assert.deepEqual(rows.map((row) => row.followUpDate?.toISOString().slice(0, 10) ?? null),
      [day(-1), day(367), null].flatMap((date) => Array(bulk ? 2 : 1).fill(date)));
  });
}

test('requires authentication and a valid local calendar date', async () => {
  await request(app).get('/api/v1/follow-ups').query({ today }).expect(401);
  await request(app).patch('/api/v1/interventions/1/follow-up').send({ done: true }).expect(401);
  for (const params of [{}, { today: '2026-06-31' }, { today: [today, today] }, { today, counselorId: 'abc' }]) {
    await queue(fixtures.admin, params).expect(400);
  }
});

test('buckets and sorts open follow-ups by the supplied calendar date', async () => {
  const [student] = fixtures.students;
  for (const [id, followUpDate] of Object.entries({
    1: '2026-05-31', 2: '2026-05-30', 3: today, 4: '2026-06-08', 5: '2026-06-02', 6: '2026-06-09',
  })) await Intervention.create(intervention(student, { id: Number(id), followUpDate }));
  await Intervention.create(intervention(student, { id: 7, followUpDate: today, followUpDoneAt: new Date() }));
  const { body: { data } } = await queue(fixtures.admin).expect(200);
  assert.deepEqual(data.overdue.map((item) => item.interventionId), [2, 1]);
  assert.deepEqual(data.upcoming.map((item) => item.interventionId), [5, 4]);
  assert.deepEqual(data.dueToday, [{
    interventionId: 3, studentId: student.id, studentName: student.name, type: payload.type,
    followUpDate: `${today}T00:00:00.000Z`, riskScore: student.riskScore, riskLevel: student.riskLevel,
  }]);
});

test('scopes scheduled and high-risk work to the assigned counselor', async () => {
  const { admin, rahul, priya, students } = fixtures;
  await Student.updateMany({}, { riskLevel: 'high', riskScore: 80 });
  await Intervention.create(intervention(students[0], { id: 1, followUpDate: today }));
  await Intervention.create(intervention(students[2], { id: 2, followUpDate: today }));
  const own = (await queue(rahul, { today, counselorId: priya.id }).expect(200)).body.data;
  assert.deepEqual(own.dueToday.map((item) => item.studentId), [1]);
  assert.deepEqual(own.noRecentContact.map((item) => item.studentId), [2]);
  const filtered = (await queue(admin, { today, counselorId: String(priya.id) }).expect(200)).body.data;
  assert.deepEqual(filtered.dueToday.map((item) => item.studentId), [3]);
  assert.deepEqual(filtered.noRecentContact, []);
  assert.equal((await queue(admin).expect(200)).body.data.dueToday.length, 2);
});

test('high-risk contact list handles the 30-day boundary, never-contacted students and open follow-ups', async () => {
  const [old, boundary, open] = fixtures.students;
  const additions = await Student.insertMany([4, 5].map((id) => {
    const { _id, ...base } = old.toObject();
    return { ...base, id, name: `Student ${id}` };
  }));
  for (const [student, riskScore] of [[old, 80], [boundary, 99], [open, 98], [additions[0], 90]]) {
    await Student.updateOne({ _id: student._id }, { riskScore, riskLevel: 'high' });
  }
  await Student.updateOne({ _id: additions[1]._id }, { riskScore: 20, riskLevel: 'low' });
  await Intervention.create([
    intervention(old, { id: 1, date: '2026-05-01T23:59:59.999Z', followUpDate: today, followUpDoneAt: new Date() }),
    intervention(boundary, { id: 2, date: '2026-05-02T00:00:00.000Z' }),
    intervention(open, { id: 3, followUpDate: '2026-06-20' }),
  ]);
  const { body: { data } } = await queue(fixtures.admin).expect(200);
  assert.deepEqual(data.noRecentContact.map(({ studentId, lastInterventionDate }) => [studentId, lastInterventionDate]), [
    [4, null], [1, '2026-05-01T23:59:59.999Z'],
  ]);
});

test('caps all four lists at 50 and returns uncapped totals', async () => {
  const [student] = fixtures.students;
  const { _id, ...base } = student.toObject();
  await Student.insertMany(Array.from({ length: 51 }, (_, i) => ({ ...base, id: i + 10 })));
  await Student.updateMany({ id: { $gte: 10 } }, { riskScore: 80, riskLevel: 'high' });
  await Intervention.insertMany(['2026-05-01', today, '2026-06-02'].flatMap((followUpDate, bucket) =>
    Array.from({ length: 51 }, (_, i) => intervention(student, { id: 1 + bucket * 51 + i, followUpDate }))));
  const { body: { data } } = await queue(fixtures.admin).expect(200);
  for (const key of ['overdue', 'dueToday', 'upcoming', 'noRecentContact']) {
    assert.equal(data[key].length, 50);
    assert.equal(data.totals[key], 51);
  }
});

test('PATCH lets the assigned counselor reschedule and the author complete, with an audit for each', async () => {
  const { rahul, priya, students } = fixtures;
  await Intervention.create(intervention(students[2], { id: 1, followUpDate: today, followUpNotifiedAt: new Date() }));
  const { body: { data: updated } } = await patch(priya, 1, { followUpDate: day(2) }).expect(200);
  assert.equal(updated.followUpDate, `${day(2)}T00:00:00.000Z`);
  assert.equal(updated.followUpNotifiedAt, null);
  const { body: { data: completed } } = await patch(rahul, 1, { done: true }).expect(200);
  assert.ok(completed.followUpDoneAt);
  await patch(fixtures.admin, 1, { done: true }).expect(400);
  assert.equal(await AuditLog.countDocuments({ action: 'FOLLOW_UP_UPDATED' }), 2);
});

test('PATCH rejects unauthorized users, malformed changes and records without a follow-up', async () => {
  const { admin, priya, students } = fixtures;
  await Intervention.create([
    intervention(students[0], { id: 1, followUpDate: today }),
    intervention(students[0], { id: 2 }),
  ]);
  await patch(priya, 1, { done: true }).expect(403);
  for (const body of [{}, { done: 'true' }, { done: true, followUpDate: day(1) }, { followUpDate: '2026-02-30' }, { followUpDate: day(-2) }]) {
    await patch(admin, 1, body).expect(400);
  }
  await patch(admin, 2, { done: true }).expect(400);
  await patch(admin, 100, { done: true }).expect(404);
  await patch(admin, 1, { done: true }).expect(200);
});

test('sends one overdue summary per recipient, skips notified items and rechecks rescheduled items', async () => {
  const { admin, rahul, priya, students } = fixtures;
  await Student.updateOne({ id: 2 }, { assignedCounselor: null, assignedCounselorId: null });
  for (const [id, student, fields] of [
    [1, students[0], {}], [2, students[0], {}], [3, students[2], {}],
    [4, students[1], { createdBy: admin._id, createdById: admin.id }],
    [5, students[0], { followUpDate: today }], [6, students[0], { followUpDoneAt: new Date() }],
  ]) await Intervention.create(intervention(student, { id, followUpDate: '2026-05-31', ...fields }));
  const emitted = [];
  const io = { to: (room) => ({ emit: (event, note) => emitted.push([room, event, note]) }) };
  const now = new Date(`${today}T19:00:00Z`);
  await notifyOverdueFollowUps(io, now);
  await notifyOverdueFollowUps(io, now);
  assert.equal(await Notification.countDocuments({ type: 'FOLLOW_UP' }), 3);
  assert.equal(emitted.length, 3);
  for (const [user, ids, message] of [
    [admin, [4], '1 follow-up is overdue'], [rahul, [1, 2], '2 follow-ups are overdue'], [priya, [3], '1 follow-up is overdue'],
  ]) {
    const [, event, note] = emitted.find(([room]) => room === `user:${user.id}`);
    assert.equal(event, 'notification_received');
    assert.equal(note.message, message);
    assert.deepEqual(note.data.interventionIds.sort(), ids);
  }
  await patch(admin, 1, { followUpDate: day(1) }).expect(200);
  await notifyOverdueFollowUps(io, new Date(`${day(2)}T12:00:00Z`));
  const next = emitted.slice(3).map(([room, , note]) => [room, note.data.interventionIds]);
  assert.equal(next.length, 1);
  assert.equal(next[0][0], `user:${rahul.id}`);
  assert.deepEqual([...next[0][1]].sort(), [1, 5]);
});

test('leaves students who are no longer enrolled out of the queue and overdue reminders', async () => {
  const { admin, students } = fixtures;
  await Student.updateMany({}, { riskScore: 80, riskLevel: 'high' });
  await Student.collection.updateOne({ id: 1 }, { $set: { enrollmentStatus: 'dropped_out' } });
  await Student.collection.updateOne({ id: 2 }, { $set: { enrollmentStatus: 'enrolled' } });
  await Student.collection.updateOne({ id: 3 }, { $set: { enrollmentStatus: 'graduated' } });
  await Intervention.create([
    intervention(students[0], { id: 1, followUpDate: '2026-05-31' }),
    intervention(students[1], { id: 2, followUpDate: '2026-05-31' }),
  ]);
  const { body: { data } } = await queue(admin).expect(200);
  assert.deepEqual(data.overdue.map((item) => item.interventionId), [2]);
  assert.deepEqual(data.noRecentContact, []);
  await notifyOverdueFollowUps(null, new Date(`${today}T19:00:00Z`));
  const notes = await Notification.find({ type: 'FOLLOW_UP' });
  assert.deepEqual(notes.map((note) => note.data.interventionIds), [[2]]);
});
