import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/sdas_backend_test';

const { connectDB, disconnectDB } = await import('../utils/db.js');
const { Student } = await import('../models/Student.js');
const { backfillRiskScores } = await import('../backfillRisk.js');

const base = {
  grade: 10,
  area: 'rural',
  gender: 'female',
  economicStatus: 'low',
  parentEducation: 'none',
  distanceFromSchool: 22,
  previousFailures: 3,
  hasScholarship: false,
  assignedCounselor: null,
  assignedCounselorId: null,
  interventions: [],
};

before(async () => {
  await connectDB();
});

beforeEach(async () => {
  await Student.deleteMany({});
  // Raw inserts skip the schema's validate hook, like the records missing scores in production.
  await Student.collection.insertMany([
    { ...base, id: 1, name: 'Missing Score', attendance: 40, gpa: 3.5 },
    { ...base, id: 2, name: 'Stale Score', attendance: 95, gpa: 9.1, riskScore: 90, riskLevel: 'high' },
  ]);
  await Student.create({ ...base, id: 3, name: 'Saved Normally', attendance: 80, gpa: 7 });
});

after(async () => {
  await Student.deleteMany({});
  await disconnectDB();
});

test('risk backfill dry run reports missing and stale scores without writing', async () => {
  const result = await backfillRiskScores();

  assert.deepEqual(result, { checked: 3, outdated: 2, updated: 0 });
  const missing = await Student.findOne({ id: 1 }).lean();
  assert.equal(missing.riskScore, undefined);
});

test('risk backfill with apply stores the computed score and level', async () => {
  const result = await backfillRiskScores({ apply: true });

  assert.deepEqual(result, { checked: 3, outdated: 2, updated: 2 });
  const byId = Object.fromEntries((await Student.find().lean()).map((s) => [s.id, s]));
  assert.equal(byId[1].riskScore, 100);
  assert.equal(byId[1].riskLevel, 'high');
  assert.equal(byId[2].riskScore, 40);
  assert.equal(byId[2].riskLevel, 'medium');
  assert.deepEqual(await backfillRiskScores(), { checked: 3, outdated: 0, updated: 0 });
});
