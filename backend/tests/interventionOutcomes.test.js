import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/sdas_test_codex_outcomes';

const { connectDB, disconnectDB } = await import('../utils/db.js');
const { createApp } = await import('../app.js');
const { generateToken } = await import('../middleware/authMiddleware.js');
const { User } = await import('../models/User.js');
const { Student } = await import('../models/Student.js');
const { Intervention } = await import('../models/Intervention.js');
const { RiskSnapshot } = await import('../models/RiskSnapshot.js');
const { AuditLog } = await import('../models/AuditLog.js');
const { Notification } = await import('../models/Notification.js');

const app = createApp();
const types = ['counselling', 'parent_meeting', 'academic_support', 'financial_aid', 'mentorship'];
const payload = { type: 'counselling', note: 'Met with the student.' };
const day = 86400000;
const now = Date.now();
const at = (days) => new Date(now + days * day);
let students;
const api = (method, path, actor = 1) =>
  request(app)[method](`/api/v1${path}`).auth(generateToken(actor, '5m'), { type: 'bearer' });
const patch = (id, actor, body) => api('patch', `/interventions/${id}/outcome`, actor).send(body);
const analytics = async (query = '', actor = 1) =>
  (await api('get', `/analytics/interventions${query}`, actor).expect(200)).body.data;

async function clear() {
  await Promise.all([User, Student, Intervention, RiskSnapshot, AuditLog, Notification].map((model) => model.deleteMany({})));
}

before(connectDB);
after(async () => {
  await clear();
  await disconnectDB();
});
beforeEach(async () => {
  await clear();
  const users = await User.insertMany([1, 2, 3, 4].map((id) => ({
    id, name: `Staff ${id}`, email: `staff${id}@example.com`, password: 'unused', role: id === 1 ? 'admin' : 'counselor',
  })));
  students = await Student.create([1, 2, 3].map((id) => ({
    id, name: `Student ${id}`, grade: id === 2 ? 9 : 8, attendance: 40 + id * 20, gpa: 3, gender: 'female',
    area: id === 3 ? 'rural' : 'urban', economicStatus: 'low', parentEducation: 'primary',
    distanceFromSchool: 4, previousFailures: 2,
    assignedCounselor: users[id === 1 ? 2 : 3]._id, assignedCounselorId: id === 1 ? 3 : 4,
  })));
});

function intervention(studentIndex, fields = {}) {
  const student = students[studentIndex];
  return Intervention.create({
    ...payload, student: student._id, studentId: student.id, studentName: student.name,
    date: at(-80), ...fields,
  });
}

test('single and bulk logging store each student’s current risk score', async () => {
  const single = await api('post', '/interventions').send({ ...payload, studentId: 1 }).expect(201);
  const bulk = await api('post', '/interventions/bulk').send({ ...payload, studentIds: [1, 2] }).expect(201);
  assert.equal(single.body.data.riskScoreAtLog, students[0].riskScore);
  for (const item of [single.body.data, ...bulk.body.data]) {
    assert.equal(item.riskScoreAtLog, students[item.studentId - 1].riskScore);
    assert.equal((await Intervention.findOne({ id: item.id })).riskScoreAtLog, item.riskScoreAtLog);
    assert.equal(item.outcome, null);
    assert.equal(item.outcomeRecordedAt, null);
  }
});

test('admin, author and assigned counselor can record outcomes; another counselor cannot', async () => {
  const { id } = await intervention(0, { createdById: 2, riskScoreAtLog: 70 });
  await patch(id, 4, { outcome: 'worse' }).expect(403);
  for (const [actor, outcome] of [[1, 'improved'], [2, 'no_change'], [3, 'worse']]) {
    const { body: { data } } = await patch(id, actor, { outcome }).expect(200);
    assert.equal(data.outcome, outcome);
    assert.equal(data.riskScoreAtLog, 70);
    assert.ok(Date.parse(data.outcomeRecordedAt) >= now);
    const list = await api('get', '/interventions?studentId=1', 3).expect(200);
    assert.equal(list.body.data[0].outcome, outcome);
    assert.equal(list.body.data[0].outcomeRecordedAt, data.outcomeRecordedAt);
    assert.equal(list.body.data[0].riskScoreAtLog, 70);
    const audit = await AuditLog.findOne({ action: 'INTERVENTION_OUTCOME_RECORDED', entityId: String(id), actorId: actor });
    assert.equal(audit?.metadata.outcome, outcome);
  }
  const cleared = await patch(id, 3, { outcome: null }).expect(200);
  assert.equal(cleared.body.data.outcome, null);
  assert.equal(cleared.body.data.outcomeRecordedAt, null);
});

test('outcome updates reject unknown IDs and invalid bodies', async () => {
  const { id } = await intervention(0);
  await patch(id + 1, 1, { outcome: 'improved' }).expect(404);
  for (const body of [{}, { outcome: 'unknown' }, { outcome: ['improved'] }, { outcome: null, extra: true }]) {
    await patch(id, 1, body).expect(400);
  }
});

test('analytics includes all types, rates and analytics cohort and counselor scope', async () => {
  await intervention(0, { outcome: 'improved' });
  await intervention(0);
  await intervention(1, { outcome: 'no_change' });
  await intervention(2, { outcome: 'worse' });
  const rows = await analytics();
  assert.deepEqual(rows.map(({ type }) => type), types);
  assert.deepEqual(rows[0], {
    type: types[0], logged: 4, rated: 3, improved: 1, noChange: 1, worse: 1, improvedRate: 1 / 3,
    measured: 0, avgRiskChange: null,
  });
  assert.deepEqual(rows[1], {
    type: types[1], logged: 0, rated: 0, improved: 0, noChange: 0, worse: 0, improvedRate: null,
    measured: 0, avgRiskChange: null,
  });
  assert.equal((await analytics('', 3))[0].logged, 2);
  assert.equal((await analytics('?area=urban'))[0].logged, 3);
  assert.equal((await analytics('?grade=8'))[0].logged, 3);
  assert.equal((await analytics('?area=urban&grade=8'))[0].logged, 2);
  await api('get', '/analytics/interventions?grade=13').expect(400);
});

test('measured changes use the latest eligible snapshot and skip immature or missing measurements', async () => {
  await intervention(0, { riskScoreAtLog: 60 });
  await intervention(0, { riskScoreAtLog: 61.5 });
  await intervention(0, { riskScoreAtLog: 20, date: at(-29) });
  const legacy = await intervention(0);
  await Intervention.collection.updateOne({ _id: legacy._id }, { $unset: { riskScoreAtLog: '' } });
  await intervention(0, { riskScoreAtLog: 20, date: at(-160) });
  await intervention(1, { riskScoreAtLog: 20 });
  const snapshot = (student, offset, riskScore) => ({
    student: student._id, studentId: student.id, recordedAt: at(offset), riskScore,
    riskLevel: 'medium', reason: 'metrics_update',
  });
  await RiskSnapshot.insertMany([
    snapshot(students[0], -80, 10), snapshot(students[0], -70, 58), snapshot(students[0], -20, 55),
    snapshot(students[0], -19, 90), snapshot(students[1], -80, 30),
  ]);
  const [row] = await analytics();
  assert.equal(row.logged, 6);
  assert.equal(row.measured, 2);
  assert.equal(row.avgRiskChange, -5.8);
});
