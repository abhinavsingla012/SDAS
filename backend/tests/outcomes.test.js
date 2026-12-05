import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcryptjs';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/sdas_test_outcomes';
process.env.JWT_SECRET = 'test_secret_key';
process.env.FRONTEND_ORIGIN = '*';

const { connectDB, disconnectDB } = await import('../utils/db.js');
const { createApp } = await import('../app.js');
const { User } = await import('../models/User.js');
const { Student } = await import('../models/Student.js');
const { AuditLog } = await import('../models/AuditLog.js');
const { RefreshToken } = await import('../models/RefreshToken.js');

const app = createApp();
const base = '/api/v1';
const password = 'password123';
const passwordHash = await bcrypt.hash(password, 10);
const exitDate = '2020-12-03T00:00:00.000Z';

async function clearFixtures() {
  await Promise.all([User, Student, AuditLog, RefreshToken].map((model) => model.deleteMany({})));
}

before(connectDB);
after(async () => {
  await clearFixtures();
  await disconnectDB();
});

beforeEach(async () => {
  await clearFixtures();
  const [, counselor] = await User.insertMany([
    { id: 1, name: 'Admin', email: 'admin@sdas.com', password: passwordHash, role: 'admin' },
    { id: 2, name: 'Counselor', email: 'counselor@sdas.com', password: passwordHash, role: 'counselor' },
  ]);
  await Student.insertMany(Array.from({ length: 8 }, (_, index) => ({
    id: index + 1,
    name: `Student ${index + 1}`,
    grade: index === 1 ? 9 : 8,
    attendance: 40,
    gpa: 3,
    gender: 'female',
    area: 'urban',
    economicStatus: 'low',
    parentEducation: 'primary',
    distanceFromSchool: 4,
    previousFailures: 2,
    ...(index % 2 === 0 && { assignedCounselor: counselor._id, assignedCounselorId: counselor.id }),
  })));
  await Student.collection.updateOne({ id: 1 }, { $unset: { enrollmentStatus: '' } });
});

async function login(role = 'admin') {
  const response = await request(app).post(`${base}/auth/login`).send({ email: `${role}@sdas.com`, password });
  assert.equal(response.status, 200);
  return response.body.data.accessToken;
}

const changeStatus = (token, id, body) =>
  request(app).patch(`${base}/students/${id}/status`).auth(token, { type: 'bearer' }).send(body);
const get = (token, path) => request(app).get(`${base}${path}`).auth(token, { type: 'bearer' });

test('status changes capture exit risk, audit the change and clear the snapshot on re-enrolment', async () => {
  const token = await login();
  const before = (await get(token, '/students/1').expect(200)).body.data;
  assert.equal(before.enrollmentStatus, 'enrolled');

  const { body: { data: exited } } = await changeStatus(token, 1, { status: 'dropped_out', date: exitDate }).expect(200);
  assert.equal(exited.enrollmentStatus, 'dropped_out');
  assert.equal(exited.statusChangedAt, exitDate);
  assert.equal(exited.riskScoreAtExit, before.riskScore);
  assert.equal(exited.riskLevelAtExit, 'high');
  assert.deepEqual(exited, (await get(token, '/students/1').expect(200)).body.data);

  const event = await AuditLog.findOne({ action: 'STUDENT_STATUS_CHANGED', entityType: 'student', entityId: '1' });
  assert.equal(event.actorId, 1);
  assert.deepEqual(event.metadata, {
    from: 'enrolled', to: 'dropped_out', date: new Date(exitDate), riskScoreAtExit: before.riskScore,
  });

  await request(app).patch(`${base}/students/1`).auth(token, { type: 'bearer' }).send({ attendance: 100, gpa: 10 }).expect(200);
  const { body: { data: transferred } } = await changeStatus(token, 1, { status: 'transferred' }).expect(200);
  assert.notEqual(transferred.riskScore, before.riskScore);
  assert.equal(transferred.riskScoreAtExit, before.riskScore);

  const { body: { data: enrolled } } = await changeStatus(token, 1, { status: 'enrolled' }).expect(200);
  assert.equal(enrolled.enrollmentStatus, 'enrolled');
  assert.equal(enrolled.statusChangedAt, null);
  assert.equal(enrolled.riskScoreAtExit, null);
  assert.equal(enrolled.riskLevelAtExit, null);
});

test('status rejects duplicate, unknown, malformed and future changes', async () => {
  const token = await login();
  await changeStatus(token, 1, { status: 'enrolled' }).expect(400);
  await changeStatus(token, 1, { status: 'unknown' }).expect(400);
  await changeStatus(token, 1, { status: 'graduated', date: 'yesterday' }).expect(400);
  await changeStatus(token, 1, { status: 'graduated', date: '2999-01-01' }).expect(400);
});

test('status changes require authentication and counselor ownership', async () => {
  await request(app).patch(`${base}/students/1/status`).send({ status: 'graduated' }).expect(401);
  const token = await login('counselor');
  await changeStatus(token, 2, { status: 'graduated' }).expect(403);
  const start = Date.now();
  const { body: { data } } = await changeStatus(token, 1, { status: 'graduated' }).expect(200);
  assert.ok(Date.parse(data.statusChangedAt) >= start && Date.parse(data.statusChangedAt) <= Date.now());
});

async function setOutcome(id, enrollmentStatus, riskLevelAtExit) {
  await Student.collection.updateOne({ id }, { $set: { enrollmentStatus, ...(riskLevelAtExit && { riskLevelAtExit }) } });
}

test('list and CSV share the enrolled default and allow status overrides', async () => {
  await setOutcome(3, 'dropped_out', 'high');
  await setOutcome(4, 'graduated', 'low');
  const token = await login();
  for (const [query, ids] of [
    ['', [1, 2, 5, 6, 7, 8]],
    ['?status=enrolled', [1, 2, 5, 6, 7, 8]],
    ['?status=all', [1, 2, 3, 4, 5, 6, 7, 8]],
    ['?status=dropped_out', [3]],
  ]) {
    const roster = await get(token, `/students${query}`).expect(200);
    assert.deepEqual(roster.body.data.map(({ id }) => id), ids);
    const csv = await get(token, `/students/export${query}`).expect(200);
    assert.deepEqual(csv.text.trim().split(/\r?\n/).slice(1).map((row) => Number(row.split(',')[0])), ids);
  }
  await get(token, '/students?status=unknown').expect(400);
  await get(token, '/students/export?status=unknown').expect(400);
});

test('overview, simulation and counselor caseloads count enrolled students', async () => {
  await setOutcome(3, 'graduated', 'high');
  const token = await login();
  const overview = await get(token, '/analytics/overview?grade=8').expect(200);
  assert.equal(overview.body.data.totals.students, 6);
  assert.equal(overview.body.data.riskFactors[0].students, 6);
  const simulation = await get(token, '/analytics/attendance-simulation?gain=5').expect(200);
  assert.equal(simulation.body.data.students, 7);
  const staff = await get(token, '/users/staff').expect(200);
  assert.equal(staff.body.data[0].assignedCount, 3);
  assert.equal(staff.body.data[0].highRiskCount, 3);
});

test('outcomes report rates by exit band and apply current counselor and cohort scope', async () => {
  await Promise.all([
    setOutcome(2, 'graduated', 'high'),
    setOutcome(3, 'dropped_out', 'high'),
    setOutcome(4, 'transferred', 'high'),
    setOutcome(5, 'dropped_out', 'low'),
    setOutcome(6, 'transferred', 'medium'),
    setOutcome(7, 'dropped_out'),
  ]);
  await request(app).get(`${base}/analytics/outcomes`).expect(401);
  const token = await login();
  const { body: { data } } = await get(token, '/analytics/outcomes').expect(200);
  assert.deepEqual(data, {
    bands: [
      { level: 'low', droppedOut: 1, graduated: 0, transferred: 0, dropoutRate: 1 },
      { level: 'medium', droppedOut: 0, graduated: 0, transferred: 1, dropoutRate: null },
      { level: 'high', droppedOut: 1, graduated: 1, transferred: 1, dropoutRate: 0.5 },
    ],
    dropouts: 2, flaggedBeforeDropout: 0.5, knownOutcomes: 5, missingRisk: 1,
  });
  const counselor = await login('counselor');
  const scoped = await get(counselor, '/analytics/outcomes').expect(200);
  assert.equal(scoped.body.data.knownOutcomes, 2);
  assert.equal(scoped.body.data.bands.find(({ level }) => level === 'high').dropoutRate, 1);
  assert.equal(scoped.body.data.missingRisk, 1);
  const grade = await get(token, '/analytics/outcomes?grade=9').expect(200);
  assert.equal(grade.body.data.knownOutcomes, 1);
  assert.equal(grade.body.data.flaggedBeforeDropout, null);
});
