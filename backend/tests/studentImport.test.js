import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { HEADER } from '../utils/studentCsv.js';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/sdas_test_student_import';
process.env.JWT_SECRET = 'student_import_test';
process.env.FRONTEND_ORIGIN = '*';

const { connectDB, disconnectDB } = await import('../utils/db.js');
const { createApp } = await import('../app.js');
const { Student } = await import('../models/Student.js');
const { User } = await import('../models/User.js');
const { Counter } = await import('../models/Counter.js');
const { RiskSnapshot } = await import('../models/RiskSnapshot.js');
const { AuditLog } = await import('../models/AuditLog.js');

const app = createApp();
const endpoint = '/api/v1/students/import';
const header = HEADER.split(',').slice(0, 12).join(',');
const row = ({ id = '', name = 'New student', attendance = 90, scholarship = 'NO' } = {}) =>
  `${id},${name},9,${attendance},8,URBAN,Female,HIGH,Graduate,2,0,${scholarship}`;
const csv = (...rows) => [header, ...rows].join('\n');
const auth = (id) => `Bearer ${jwt.sign({ id }, process.env.JWT_SECRET)}`;
const send = (body, query = '', id = 1) =>
  request(app).post(endpoint + query).set('Authorization', auth(id)).type('text/csv').send(body);

before(connectDB);
after(disconnectDB);
beforeEach(async () => {
  await Promise.all([Student, User, Counter, RiskSnapshot, AuditLog].map((model) => model.deleteMany({})));
  const [, counselor] = await User.insertMany([
    { id: 1, name: 'Admin', email: 'admin@example.com', password: 'unused', role: 'admin' },
    { id: 2, name: 'Counselor', email: 'counselor@example.com', password: 'unused', role: 'counselor' },
  ]);
  await Student.create({
    id: 40, name: "'=Existing, \"student\"", grade: 9, attendance: 90, gpa: 8, area: 'urban',
    gender: 'female', economicStatus: 'high', parentEducation: 'graduate',
    distanceFromSchool: 2, previousFailures: 0, enrollmentStatus: 'graduated',
    assignedCounselor: counselor._id, assignedCounselorId: 2,
  });
});

test('student import requires authentication', async () => {
  await request(app).post(endpoint).type('text/csv').send(csv(row())).expect(401);
});

test('student import is admin only', async () => {
  await send(csv(row()), '', 2).expect(403);
});

test('student import rejects JSON', async () => {
  await request(app).post(endpoint).set('Authorization', auth(1)).send({ csv: csv(row()) }).expect(415);
});

test('student import rejects invalid dryRun values', async () => {
  await send(csv(row()), '?dryRun=no').expect(400);
});

test('default preview shows changes without writing', async () => {
  const { body: { data } } = await send(csv(row(), row({ id: 40, attendance: 50 }))).expect(200);
  assert.deepEqual([data.dryRun, data.created, data.updated, data.unchanged], [true, 1, 1, 0]);
  assert.equal(data.preview[0].id, 'new');
  assert.deepEqual(data.preview[1].changes.attendance, { from: 90, to: 50 });
  assert.equal(await Student.countDocuments(), 1);
  assert.equal((await Student.findOne({ id: 40 })).attendance, 90);
  for (const model of [Counter, RiskSnapshot, AuditLog]) assert.equal(await model.countDocuments(), 0);
});

test('apply assigns IDs after roster maximum, stores scores, preserves assignment and enrollment, and audits', async () => {
  await Counter.create({ key: 'student_id', value: 3 });
  const { body: { data } } = await send(csv(
    row({ id: 40, attendance: 50 }), row({ attendance: 50, scholarship: ' TrUe ' }), row(),
  ), '?dryRun=false').expect(200);
  assert.deepEqual(data, { dryRun: false, created: 2, updated: 1, unchanged: 0 });
  const [updated, created, second] = await Student.find().sort('id');
  assert.deepEqual([updated.id, created.id, second.id], [40, 41, 42]);
  assert.deepEqual([updated.riskScore, updated.riskLevel, created.riskScore, created.riskLevel], [35, 'medium', 30, 'low']);
  assert.deepEqual([updated.enrollmentStatus, updated.assignedCounselorId], ['graduated', 2]);
  assert.deepEqual([created.enrollmentStatus, created.assignedCounselorId, created.hasScholarship], ['enrolled', null, true]);
  assert.deepEqual((await RiskSnapshot.find().sort('studentId')).map((s) => [s.studentId, s.reason, s.riskScore]),
    [[40, 'import', 35], [41, 'import', 30], [42, 'import', 0]]);
  const [audit] = await AuditLog.find();
  assert.equal(await AuditLog.countDocuments(), 1);
  assert.equal(audit.action, 'STUDENTS_IMPORTED');
  assert.deepEqual(audit.metadata, { created: 2, updated: 1, unchanged: 0 });
});

test('applied edits with the same risk score do not add risk history', async () => {
  await send(csv(row({ id: 40, attendance: 95 })), '?dryRun=false').expect(200);
  assert.equal((await Student.findOne({ id: 40 })).attendance, 95);
  assert.equal(await RiskSnapshot.countDocuments(), 0);
});

test('one invalid row prevents all writes and reports its physical line number', async () => {
  const { body } = await send(csv(row({ name: '"A\nB"' }), '', row({ attendance: 101 })), '?dryRun=false').expect(400);
  assert.equal(body.errorCount, 1);
  assert.deepEqual(body.errors.map(({ row, field, message }) => [row, field, message]), [[5, 'Attendance (%)', 'Must be at most 100']]);
  assert.equal(await Student.countDocuments(), 1);
  for (const model of [Counter, RiskSnapshot, AuditLog]) assert.equal(await model.countDocuments(), 0);
});

test('duplicate IDs are rejected', async () => {
  const { body } = await send(csv(row({ id: 40 }), row({ id: 40 }))).expect(400);
  assert.match(body.errors[0].message, /duplicate/i);
});

test('unknown IDs are rejected', async () => {
  const { body } = await send(csv(row({ id: 45 }))).expect(400);
  assert.match(body.errors[0].message, /unknown/i);
});

test('missing headers are named', async () => {
  const { body } = await send(header.replace('Scholarship', 'Ignored')).expect(400);
  assert.match(body.error, /Scholarship/);
});

test('imports are limited to 2,000 data rows', async () => {
  await send(csv(...Array(2001).fill(row()))).expect(400);
});

test('validation details are capped at 100 with the total retained', async () => {
  const { body } = await send(csv(...Array(101).fill(row({ scholarship: '?' })))).expect(400);
  assert.equal(body.errorCount, 101);
  assert.equal(body.errors.length, 100);
});

test('reordered headers and unknown columns are accepted', async () => {
  const { body } = await send(`Ignored,${header.split(',').reverse().join(',')}\nextra,${row().split(',').reverse().join(',')}`).expect(200);
  assert.equal(body.data.preview[0].name, 'New student');
});

test('exported CSV round-trips as unchanged', async () => {
  const exported = await request(app).get('/api/v1/students/export?status=all').set('Authorization', auth(1)).expect(200);
  const { body: { data } } = await send(exported.text).expect(200);
  assert.deepEqual(data, { dryRun: true, created: 0, updated: 0, unchanged: 1, preview: [] });
});

test('grade and previous failures must be whole numbers, with grade from 1 to 12', async () => {
  const rows = ['8.5,90,8,urban,female,high,graduate,2,0', '13,90,8,urban,female,high,graduate,2,0', '9,90,8,urban,female,high,graduate,2,1.5']
    .map((cells) => `,Whole number check,${cells},no`);
  const { body } = await send(csv(...rows), '?dryRun=false').expect(400);
  assert.deepEqual(body.errors.map(({ row, field, message }) => [row, field, message]), [
    [2, 'Grade', 'Must be a whole number'], [3, 'Grade', 'Must be at most 12'], [4, 'Previous failures', 'Must be a whole number'],
  ]);
  assert.equal(await Student.countDocuments(), 1);
});
