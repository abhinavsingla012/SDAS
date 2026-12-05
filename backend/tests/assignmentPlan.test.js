import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcryptjs';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/sdas_test_assignment_plan';
process.env.JWT_SECRET = 'test_secret_key';
process.env.FRONTEND_ORIGIN = '*';

const { connectDB, disconnectDB } = await import('../utils/db.js');
const { createApp } = await import('../app.js');
const { User } = await import('../models/User.js');
const { Student } = await import('../models/Student.js');
const { AuditLog } = await import('../models/AuditLog.js');
const { Notification } = await import('../models/Notification.js');
const { RefreshToken } = await import('../models/RefreshToken.js');
const { planAssignments } = await import('../domain/caseload.js');

const app = createApp();
const path = '/api/v1/users/assign/plan';
const password = 'password123';
const passwordHash = await bcrypt.hash(password, 10);

const LEVELS = {
  high: { attendance: 40, gpa: 3, economicStatus: 'low' },
  medium: { attendance: 70, gpa: 6, economicStatus: 'high' },
  low: { attendance: 95, gpa: 9, economicStatus: 'high' },
};

function student(id, level, extra = {}) {
  return {
    id,
    name: `Student ${id}`,
    grade: 8,
    gender: 'female',
    area: 'urban',
    parentEducation: 'secondary',
    distanceFromSchool: 2,
    previousFailures: 0,
    ...LEVELS[level],
    ...extra,
  };
}

async function clearFixtures() {
  await Promise.all([User, Student, AuditLog, Notification, RefreshToken].map((model) => model.deleteMany({})));
}

before(connectDB);
after(async () => {
  await clearFixtures();
  await disconnectDB();
});

beforeEach(async () => {
  await clearFixtures();
  const [, rahul] = await User.insertMany([
    { id: 1, name: 'Admin', email: 'admin@sdas.com', password: passwordHash, role: 'admin' },
    { id: 2, name: 'Rahul', email: 'rahul@sdas.com', password: passwordHash, role: 'counselor' },
    { id: 3, name: 'Priya', email: 'priya@sdas.com', password: passwordHash, role: 'counselor' },
  ]);
  await Student.insertMany([
    student(1, 'high', { assignedCounselor: rahul._id, assignedCounselorId: rahul.id }),
    student(2, 'high'),
    student(3, 'medium'),
    student(4, 'low'),
    student(5, 'high', { enrollmentStatus: 'dropped_out' }),
    student(6, 'high'),
  ]);
  await Student.collection.updateOne({ id: 6 }, { $unset: { enrollmentStatus: '' } });
});

async function login(email = 'admin@sdas.com') {
  const response = await request(app).post('/api/v1/auth/login').send({ email, password });
  assert.equal(response.status, 200);
  return response.body.data.accessToken;
}

const apply = (token, assignments) => request(app).patch(path).auth(token, { type: 'bearer' }).send({ assignments });

async function assertNothingAssigned() {
  assert.equal(await Student.countDocuments({ assignedCounselorId: { $ne: null } }), 1);
  assert.equal(await Notification.countDocuments(), 0);
  assert.equal(await AuditLog.countDocuments({ action: 'STUDENT_ASSIGNMENT_UPDATED' }), 0);
}

test('the planner gives each student to the lightest weighted caseload, breaking ties by high-risk count, then ID', () => {
  const counselors = [{ id: 2, load: 3, highRiskCount: 1 }, { id: 3, load: 0, highRiskCount: 0 }];
  const students = [{ id: 10, riskLevel: 'high' }, { id: 11, riskLevel: 'high' }, { id: 12, riskLevel: 'medium' }, { id: 13, riskLevel: 'low' }];
  assert.deepEqual(planAssignments(counselors, students).map(({ counselorId }) => counselorId), [3, 2, 3, 3]);
  assert.deepEqual(counselors, [{ id: 2, load: 3, highRiskCount: 1 }, { id: 3, load: 0, highRiskCount: 0 }]);

  const tiedOnLoad = [{ id: 2, load: 3, highRiskCount: 1 }, { id: 3, load: 3, highRiskCount: 0 }];
  assert.equal(planAssignments(tiedOnLoad, [{ id: 10, riskLevel: 'low' }])[0].counselorId, 3);
  assert.deepEqual(planAssignments([], [{ id: 10, riskLevel: 'low' }]), [{ studentId: 10, counselorId: null }]);
});

test('the plan covers enrolled unassigned students, highest risk first, from current weighted caseloads', async () => {
  const token = await login();
  const { body: { data } } = await request(app).get(path).auth(token, { type: 'bearer' }).expect(200);
  assert.deepEqual(data.counselors.map(({ id, assignedCount, highRiskCount, load }) => [id, assignedCount, highRiskCount, load]), [
    [3, 0, 0, 0],
    [2, 1, 1, 3],
  ]);
  assert.deepEqual(data.students.map(({ id, riskLevel, counselorId }) => [id, riskLevel, counselorId]), [
    [2, 'high', 3],
    [6, 'high', 2],
    [3, 'medium', 3],
    [4, 'low', 3],
  ]);
  assert.equal(data.unassignedTotal, 4);
  assert.equal(await Notification.countDocuments(), 0);
});

test('the plan lists at most 100 students and reports the full unassigned total', async () => {
  await Student.insertMany(Array.from({ length: 100 }, (_, index) => student(100 + index, 'low')));
  const token = await login();
  const { body: { data } } = await request(app).get(path).auth(token, { type: 'bearer' }).expect(200);
  assert.equal(data.students.length, 100);
  assert.deepEqual(data.students.slice(0, 3).map(({ id }) => id), [2, 6, 3]);
  assert.equal(data.unassignedTotal, 104);
});

test('applying a plan assigns each group with one notification per counselor and an audit per student', async () => {
  const token = await login();
  const response = await apply(token, [{ studentId: 2, counselorId: 3 }, { studentId: 6, counselorId: 2 }, { studentId: 3, counselorId: 3 }]);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data, { assigned: 3, counselors: 2 });
  const assigned = await Student.find({ id: { $in: [2, 3, 6] } }).sort({ id: 1 }).lean();
  assert.deepEqual(assigned.map(({ assignedCounselorId }) => assignedCounselorId), [3, 3, 2]);
  const [rahul, priya] = await Promise.all([User.findOne({ id: 2 }), User.findOne({ id: 3 })]);
  assert.ok(assigned[2].assignedCounselor.equals(rahul._id));
  const notes = await Notification.find({ type: 'ASSIGNMENT' }).lean();
  assert.equal(notes.length, 2);
  assert.deepEqual(notes.find(({ recipient }) => recipient.equals(priya._id)).data.studentIds, [2, 3]);
  assert.equal(await AuditLog.countDocuments({ action: 'STUDENT_ASSIGNMENT_UPDATED', 'metadata.previousCounselorId': null }), 3);
});

test('applying rejects students that already have a counselor or left, before writing', async () => {
  const token = await login();
  for (const taken of [1, 5]) {
    const response = await apply(token, [{ studentId: 2, counselorId: 3 }, { studentId: taken, counselorId: 3 }]);
    assert.equal(response.status, 409);
    assert.match(response.body.error, new RegExp(`: ${taken}$`));
  }
  await assertNothingAssigned();
});

test('applying rejects missing students and non-counselor destinations, before writing', async () => {
  const token = await login();
  assert.equal((await apply(token, [{ studentId: 2, counselorId: 3 }, { studentId: 99, counselorId: 3 }])).status, 404);
  for (const counselorId of [1, 99]) {
    const response = await apply(token, [{ studentId: 2, counselorId: 3 }, { studentId: 3, counselorId }]);
    assert.equal(response.status, 404);
    assert.equal(response.body.error, `Counselors not found: ${counselorId}`);
  }
  await assertNothingAssigned();
});

test('applying validates the body', async () => {
  const token = await login();
  for (const assignments of [
    [],
    [{ studentId: 2, counselorId: 3 }, { studentId: 2, counselorId: 2 }],
    [{ studentId: '2', counselorId: 3 }],
    [{ studentId: 2 }],
    [null],
    Array.from({ length: 101 }, (_, index) => ({ studentId: index + 1, counselorId: 3 })),
  ]) {
    assert.equal((await apply(token, assignments)).status, 400);
  }
  assert.equal((await request(app).patch(path).auth(token, { type: 'bearer' }).send({})).status, 400);
  await assertNothingAssigned();
});

test('the plan is admin-only', async () => {
  await request(app).get(path).expect(401);
  const token = await login('rahul@sdas.com');
  await request(app).get(path).auth(token, { type: 'bearer' }).expect(403);
  assert.equal((await apply(token, [{ studentId: 2, counselorId: 2 }])).status, 403);
  await assertNothingAssigned();
});
