import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcryptjs';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/sdas_backend_test';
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

const TEST_ADMIN_PASSWORD = 'admin123';
const TEST_COUNSELOR_PASSWORD = 'password123';

async function seedFixtures() {
  await Promise.all([
    Counter.deleteMany({}),
    User.deleteMany({}),
    Student.deleteMany({}),
    Intervention.deleteMany({}),
    AuditLog.deleteMany({}),
    Notification.deleteMany({}),
    RiskSnapshot.deleteMany({}),
    RefreshToken.deleteMany({}),
  ]);

  await Counter.create({ key: 'interventionId', value: 0 });
  const [adminPasswordHash, counselorPasswordHash] = await Promise.all([
    bcrypt.hash(TEST_ADMIN_PASSWORD, 10),
    bcrypt.hash(TEST_COUNSELOR_PASSWORD, 10),
  ]);

  const [admin, rahul, priya] = await User.insertMany([
    {
      id: 1,
      name: 'Admin Counselor',
      email: 'admin@sdas.com',
      password: adminPasswordHash,
      role: 'admin',
    },
    {
      id: 2,
      name: 'Rahul Sharma',
      email: 'rahul@sdas.com',
      password: counselorPasswordHash,
      role: 'counselor',
    },
    {
      id: 3,
      name: 'Priya Singh',
      email: 'priya@sdas.com',
      password: counselorPasswordHash,
      role: 'counselor',
    },
  ]);

  await Student.insertMany([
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
}

async function login(email, password) {
  const response = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password });

  assert.equal(response.status, 200);
  return response.body.data.accessToken;
}

before(async () => {
  await connectDB();
});

beforeEach(async () => {
  await seedFixtures();
});

after(async () => {
  await Promise.all([
    Counter.deleteMany({}),
    User.deleteMany({}),
    Student.deleteMany({}),
    Intervention.deleteMany({}),
    AuditLog.deleteMany({}),
    Notification.deleteMany({}),
    RiskSnapshot.deleteMany({}),
    RefreshToken.deleteMany({}),
  ]);
  await disconnectDB();
});

test('versioned login returns envelope and writes audit log', async () => {
  const response = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'rahul@sdas.com', password: TEST_COUNSELOR_PASSWORD });

  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'success');
  assert.equal(response.body.data.user.name, 'Rahul Sharma');
  assert.ok(response.body.data.accessToken);

  const auditLog = await AuditLog.findOne({ action: 'AUTH_LOGIN_SUCCEEDED', actorId: 2 }).lean();
  assert.ok(auditLog);
});

test('unversioned legacy routes are gone', async () => {
  const token = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);

  const response = await request(app).get('/api/students').set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 404);
});

test('versioned students route supports pagination and metadata', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);

  const response = await request(app)
    .get('/api/v1/students?page=1&limit=2&sort=-attendance')
    .set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'success');
  assert.equal(response.body.data.length, 2);
  assert.equal(response.body.meta.page, 1);
  assert.equal(response.body.meta.limit, 2);
  assert.equal(response.body.meta.total, 3);
});

test('counselor cannot fetch another counselors student', async () => {
  const token = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);

  const response = await request(app)
    .get('/api/v1/students/3')
    .set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 403);
});

test('counselor can create intervention and audit log is written', async () => {
  const token = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);

  const response = await request(app)
    .post('/api/v1/interventions')
    .set('Authorization', `Bearer ${token}`)
    .send({
      studentId: 1,
      studentName: 'Anika Mishra',
      type: 'parent_meeting',
      note: 'Parents were contacted and agreed to monitor attendance closely.',
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.data.createdById, 2);
  assert.equal(response.body.data.createdByName, 'Rahul Sharma');

  const intervention = await Intervention.findOne({ studentId: 1 }).lean();
  assert.ok(intervention);

  const auditLog = await AuditLog.findOne({ action: 'INTERVENTION_CREATED', actorId: 2 }).lean();
  assert.ok(auditLog);

  const adminNotification = await Notification.findOne({ type: 'INTERVENTION', 'data.studentId': 1 }).lean();
  assert.ok(adminNotification);
  assert.equal(adminNotification.title, 'New Intervention Logged');
});

test('admin can assign student and audit logs can be listed via v1 API', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);

  const assignResponse = await request(app)
    .patch('/api/v1/users/assign')
    .set('Authorization', `Bearer ${token}`)
    .send({ studentId: 3, counselorId: 2 });

  assert.equal(assignResponse.status, 200);
  assert.equal(assignResponse.body.data.student.assignedCounselorId, 2);

  const logsResponse = await request(app)
    .get('/api/v1/audit-logs?page=1&limit=10&sort=-createdAt')
    .set('Authorization', `Bearer ${token}`);

  assert.equal(logsResponse.status, 200);
  assert.ok(Array.isArray(logsResponse.body.data));
  assert.ok(logsResponse.body.data.some((log) => log.action === 'STUDENT_ASSIGNMENT_UPDATED'));

  const counselorToken = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);
  const notificationsResponse = await request(app)
    .get('/api/v1/notifications')
    .set('Authorization', `Bearer ${counselorToken}`);

  assert.equal(notificationsResponse.status, 200);
  assert.ok(notificationsResponse.body.data.some((note) => note.type === 'ASSIGNMENT' && note.data.studentId === 3));
  assert.ok(notificationsResponse.body.unreadCount >= 1);
});

test('admin metric update creates risk alert notification for assigned counselor', async () => {
  const adminToken = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);

  const updateResponse = await request(app)
    .patch('/api/v1/students/2')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ attendance: 45, gpa: 4.8 });

  assert.equal(updateResponse.status, 200);

  const counselorToken = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);
  const notificationsResponse = await request(app)
    .get('/api/v1/notifications')
    .set('Authorization', `Bearer ${counselorToken}`);

  assert.equal(notificationsResponse.status, 200);
  assert.ok(notificationsResponse.body.data.some((note) => note.type === 'RISK_ALERT' && note.data.studentId === 2));
});

async function createIntervention(token, studentId) {
  const response = await request(app)
    .post('/api/v1/interventions')
    .set('Authorization', `Bearer ${token}`)
    .send({ studentId, type: 'counselling', note: 'Discussed attendance and agreed on a weekly check-in.' });
  assert.equal(response.status, 201);
  return response.body.data;
}

test('counselor cannot delete an intervention written by someone else', async () => {
  const adminToken = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const rahulToken = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);
  const priyaToken = await login('priya@sdas.com', TEST_COUNSELOR_PASSWORD);

  const rahulsNote = await createIntervention(rahulToken, 1);

  const denied = await request(app)
    .delete(`/api/v1/interventions/${rahulsNote.id}`)
    .set('Authorization', `Bearer ${priyaToken}`);
  assert.equal(denied.status, 403);
  assert.ok(await Intervention.findOne({ id: rahulsNote.id }).lean());
  assert.ok(await AuditLog.findOne({ action: 'INTERVENTION_DELETE_DENIED', actorId: 3 }).lean());

  const ownDelete = await request(app)
    .delete(`/api/v1/interventions/${rahulsNote.id}`)
    .set('Authorization', `Bearer ${rahulToken}`);
  assert.equal(ownDelete.status, 200);

  const another = await createIntervention(rahulToken, 2);
  const adminDelete = await request(app)
    .delete(`/api/v1/interventions/${another.id}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminDelete.status, 200);
});

test('intervention date is stored as a real date', async () => {
  const token = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);
  const created = await createIntervention(token, 1);

  assert.ok(!Number.isNaN(Date.parse(created.date)));
  const stored = await Intervention.findOne({ id: created.id }).lean();
  assert.ok(stored.date instanceof Date);
});

test('intervention type must be one of the known types', async () => {
  const token = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);

  const response = await request(app)
    .post('/api/v1/interventions')
    .set('Authorization', `Bearer ${token}`)
    .send({ studentId: 1, type: 'home_visit', note: 'Visited the family to discuss attendance.' });

  assert.equal(response.status, 400);
  assert.equal(await Intervention.countDocuments(), 0);
});

test('intervention records the stored student name, not the one sent by the client', async () => {
  const token = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);

  const response = await request(app)
    .post('/api/v1/interventions')
    .set('Authorization', `Bearer ${token}`)
    .send({ studentId: 1, studentName: 'Someone Else', type: 'counselling', note: 'Discussed attendance and agreed on a weekly check-in.' });

  assert.equal(response.status, 201);
  assert.equal(response.body.data.studentName, 'Anika Mishra');

  const adminNotification = await Notification.findOne({ type: 'INTERVENTION', 'data.studentId': 1 }).lean();
  assert.match(adminNotification.message, /Anika Mishra/);
});

test('admin can list students without a counselor', async () => {
  await Student.create({
    id: 4,
    name: 'Kabir Rao',
    grade: 9,
    attendance: 90,
    gpa: 8,
    area: 'urban',
    gender: 'male',
    economicStatus: 'high',
    parentEducation: 'graduate',
    distanceFromSchool: 2,
    previousFailures: 0,
    hasScholarship: false,
  });
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);

  const response = await request(app)
    .get('/api/v1/students?assignedCounselorId=none')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data.map((student) => student.id), [4]);

  const invalid = await request(app)
    .get('/api/v1/students?assignedCounselorId=nobody')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(invalid.status, 400);
});

test('admin can add staff one after another with increasing ids', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const ids = [];

  for (const name of ['Meera Nair', 'Arjun Rao']) {
    const response = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${token}`)
      .send({ name, email: `${name.split(' ')[0].toLowerCase()}@sdas.com`, password: 'password123' });

    assert.equal(response.status, 200);
    ids.push(response.body.data.id);
  }

  assert.deepEqual(ids, [4, 5]);
});

test('staff list reports each counselor roster size and high-risk count', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);

  const response = await request(app)
    .get('/api/v1/users/staff')
    .set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 200);
  const byName = Object.fromEntries(response.body.data.map((counselor) => [counselor.name, counselor]));
  assert.equal(byName['Rahul Sharma'].assignedCount, 2);
  assert.equal(byName['Rahul Sharma'].highRiskCount, 1);
  assert.equal(byName['Priya Singh'].assignedCount, 1);
  assert.equal(byName['Priya Singh'].highRiskCount, 0);
  assert.equal(byName['Priya Singh'].password, undefined);
});

test('analytics overview aggregates risk across the cohort', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const response = await request(app).get('/api/v1/analytics/overview').set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 200);
  const { totals, byArea, byGrade, byEconomicStatus, riskFactors } = response.body.data;
  assert.deepEqual(totals, {
    students: 3,
    high: 1,
    medium: 2,
    low: 0,
    unassigned: 0,
    avgRiskScore: 63,
    avgAttendance: 60,
    avgGpa: 5.2,
  });
  assert.deepEqual(byArea.map((row) => [row.area, row.students, row.high]), [
    ['rural', 1, 0],
    ['semi-urban', 1, 0],
    ['urban', 1, 1],
  ]);
  assert.deepEqual(byGrade.map((row) => row.grade), [8, 10, 11]);
  assert.deepEqual(byEconomicStatus.map((row) => [row.economicStatus, row.students]), [
    ['low', 2],
    ['mid', 1],
  ]);
  assert.deepEqual(
    riskFactors.map((factor) => [factor.key, factor.students, factor.share]),
    [
      ['attendance', 1, 100],
      ['academics', 1, 100],
      ['economic', 1, 100],
      ['history', 1, 100],
      ['commute', 0, 0],
    ]
  );
});

test('analytics are scoped to a counselor and honour filters', async () => {
  const token = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);
  const get = (query) =>
    request(app).get('/api/v1/analytics/overview').query(query).set('Authorization', `Bearer ${token}`);

  const all = await get({});
  assert.equal(all.body.data.totals.students, 2);
  assert.equal(all.body.data.totals.high, 1);

  const byGrade = await get({ grade: '11' });
  assert.equal(byGrade.body.data.totals.students, 1);

  const otherCounselors = await get({ area: 'rural' });
  assert.equal(otherCounselors.body.data.totals.students, 0);
  assert.equal(otherCounselors.body.data.totals.avgRiskScore, null);

  const invalid = await get({ area: 'mars' });
  assert.equal(invalid.status, 400);
});

test('attendance simulation rescores students with improved attendance', async () => {
  const adminToken = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const rahulToken = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);
  const simulate = (token, gain) =>
    request(app)
      .get('/api/v1/analytics/attendance-simulation')
      .query(gain === undefined ? {} : { gain })
      .set('Authorization', `Bearer ${token}`);

  const admin = await simulate(adminToken, 20);
  assert.equal(admin.status, 200);
  assert.deepEqual(admin.body.data.before, { high: 1, medium: 2, low: 0, avgRiskScore: 63 });
  assert.deepEqual(admin.body.data.after, { high: 1, medium: 1, low: 1, avgRiskScore: 45 });

  const rahul = await simulate(rahulToken, 35);
  assert.equal(rahul.body.data.students, 2);
  assert.deepEqual(rahul.body.data.after, { high: 0, medium: 1, low: 1, avgRiskScore: 44 });

  assert.equal((await simulate(adminToken)).status, 400);
  assert.equal((await simulate(adminToken, 0)).status, 400);
});

test('an admin is not notified about an intervention they logged themselves', async () => {
  const otherAdmin = await User.create({
    id: 9,
    name: 'Second Admin',
    email: 'second@sdas.com',
    password: TEST_ADMIN_PASSWORD,
    role: 'admin',
  });
  const admin = await User.findOne({ id: 1 });
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);

  await createIntervention(token, 1);

  assert.equal(await Notification.countDocuments({ type: 'INTERVENTION', recipient: admin._id }), 0);
  assert.equal(await Notification.countDocuments({ type: 'INTERVENTION', recipient: otherAdmin._id }), 1);
});

test('notifications can only be read by their recipient and reject malformed ids', async () => {
  const [rahul, priya] = await Promise.all([User.findOne({ id: 2 }), User.findOne({ id: 3 })]);
  const [rahulsNote] = await Notification.insertMany([
    { recipient: rahul._id, type: 'SYSTEM', title: 'For Rahul', message: 'First' },
    { recipient: rahul._id, type: 'SYSTEM', title: 'For Rahul', message: 'Second' },
    { recipient: priya._id, type: 'SYSTEM', title: 'For Priya', message: 'Only' },
  ]);
  const rahulToken = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);
  const priyaToken = await login('priya@sdas.com', TEST_COUNSELOR_PASSWORD);

  const malformed = await request(app)
    .patch('/api/v1/notifications/not-an-id/read')
    .set('Authorization', `Bearer ${rahulToken}`);
  assert.equal(malformed.status, 400);

  const someoneElses = await request(app)
    .patch(`/api/v1/notifications/${rahulsNote._id}/read`)
    .set('Authorization', `Bearer ${priyaToken}`);
  assert.equal(someoneElses.status, 404);

  const own = await request(app)
    .patch(`/api/v1/notifications/${rahulsNote._id}/read`)
    .set('Authorization', `Bearer ${rahulToken}`);
  assert.equal(own.status, 200);
  assert.equal(own.body.data.isRead, true);

  const readAll = await request(app)
    .patch('/api/v1/notifications/read-all')
    .set('Authorization', `Bearer ${rahulToken}`);
  assert.equal(readAll.status, 200);

  const list = await request(app).get('/api/v1/notifications').set('Authorization', `Bearer ${rahulToken}`);
  assert.equal(list.body.unreadCount, 0);
  assert.equal(list.body.data.length, 2);

  const priyaList = await request(app).get('/api/v1/notifications').set('Authorization', `Bearer ${priyaToken}`);
  assert.equal(priyaList.body.unreadCount, 1);
});

test('query sanitizers apply, so a padded search still matches', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const response = await request(app)
    .get('/api/v1/students')
    .query({ search: '  Anika ' })
    .set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data.map((student) => student.name), ['Anika Mishra']);
});

test('search treats regex characters literally', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);

  const malicious = await request(app)
    .get('/api/v1/students')
    .query({ search: '(a+)+$' })
    .set('Authorization', `Bearer ${token}`);
  assert.equal(malicious.status, 200);
  assert.equal(malicious.body.data.length, 0);

  const normal = await request(app)
    .get('/api/v1/students')
    .query({ search: 'nair' })
    .set('Authorization', `Bearer ${token}`);
  assert.equal(normal.body.data.length, 1);
});

test('students carry server-computed risk and can be filtered by it', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);

  const response = await request(app)
    .get('/api/v1/students?riskLevel=high&sort=-riskScore')
    .set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 200);
  assert.ok(response.body.data.length >= 1);
  for (const student of response.body.data) {
    assert.equal(student.riskLevel, 'high');
    assert.equal(typeof student.riskScore, 'number');
    assert.equal(typeof student.dropoutProbability, 'number');
    assert.ok(Array.isArray(student.riskFactors));
  }
});

test('metric update rejects out-of-range values', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);

  const response = await request(app)
    .patch('/api/v1/students/2')
    .set('Authorization', `Bearer ${token}`)
    .send({ attendance: 150 });

  assert.equal(response.status, 400);
});

test('metric update records a risk snapshot visible in risk history', async () => {
  const adminToken = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);

  const update = await request(app)
    .patch('/api/v1/students/2')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ attendance: 45, gpa: 4.8 });
  assert.equal(update.status, 200);
  assert.equal(update.body.data.riskLevel, 'high');

  const rahulToken = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);
  const history = await request(app)
    .get('/api/v1/students/2/risk-history')
    .set('Authorization', `Bearer ${rahulToken}`);
  assert.equal(history.status, 200);
  assert.equal(history.body.data.length, 1);
  assert.equal(history.body.data[0].riskScore, update.body.data.riskScore);

  const priyaToken = await login('priya@sdas.com', TEST_COUNSELOR_PASSWORD);
  const forbidden = await request(app)
    .get('/api/v1/students/2/risk-history')
    .set('Authorization', `Bearer ${priyaToken}`);
  assert.equal(forbidden.status, 403);

  assert.ok(await AuditLog.findOne({ action: 'STUDENT_METRICS_UPDATED', entityId: '2' }).lean());
});

test('no duplicate risk alert when a student is already high risk', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);

  const response = await request(app)
    .patch('/api/v1/students/1')
    .set('Authorization', `Bearer ${token}`)
    .send({ attendance: 38 });
  assert.equal(response.status, 200);

  const alerts = await Notification.countDocuments({ type: 'RISK_ALERT', 'data.studentId': 1 });
  assert.equal(alerts, 0);
});

test('student detail, list and update return a score breakdown that sums to the risk score', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const auth = `Bearer ${token}`;
  const detail = await request(app).get('/api/v1/students/1').set('Authorization', auth);
  const list = await request(app).get('/api/v1/students?limit=1').set('Authorization', auth);
  const update = await request(app).patch('/api/v1/students/1').set('Authorization', auth).send({ attendance: 80 });

  assert.equal(detail.status, 200);
  assert.equal(list.status, 200);
  assert.equal(update.status, 200);
  assert.equal(detail.body.data.trend, undefined);
  for (const student of [detail.body.data, list.body.data[0], update.body.data]) {
    assert.equal(student.scoreBreakdown?.reduce((sum, { points }) => sum + points, 0), student.riskScore);
  }
});

test('single-student responses include risk levers and the list does not', async () => {
  const auth = `Bearer ${await login('admin@sdas.com', TEST_ADMIN_PASSWORD)}`;
  const detail = await request(app).get('/api/v1/students/1').set('Authorization', auth).expect(200);
  const list = await request(app).get('/api/v1/students?limit=1').set('Authorization', auth).expect(200);
  const { riskLevers } = detail.body.data;
  assert.ok(Array.isArray(riskLevers.attendance) && Array.isArray(riskLevers.gpa));
  assert.ok(riskLevers.allLevers.riskScore <= detail.body.data.riskScore);
  assert.equal(riskLevers.allLevers.change, riskLevers.allLevers.riskScore - detail.body.data.riskScore);
  assert.equal(list.body.data[0].riskLevers, undefined);

  const updated = await request(app).patch('/api/v1/students/1').set('Authorization', auth).send({ attendance: 90 }).expect(200);
  const refetched = await request(app).get('/api/v1/students/1').set('Authorization', auth).expect(200);
  assert.deepEqual(updated.body.data.riskLevers, refetched.body.data.riskLevers);
  assert.deepEqual(updated.body.data.riskLevers.attendance, []);
});

test('student list trend uses the latest snapshot within each of the last six UTC months', async () => {
  const student = await Student.findOne({ id: 1 }).lean();
  const now = new Date();
  await RiskSnapshot.insertMany([
    [-2, 1, 18],
    [-6, 1, 10],
    [-5, 1, 20],
    [-2, 2, 30],
    [0, 1, 40],
  ].map(([monthOffset, day, riskScore]) => ({
    student: student._id,
    studentId: student.id,
    recordedAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthOffset, day)),
    riskScore,
    riskLevel: riskScore >= 35 ? 'medium' : 'low',
    reason: 'seed',
  })));

  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const response = await request(app).get('/api/v1/students?limit=2').set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data.find(({ id }) => id === 1).trend, {
    points: [20, 30, 40],
    change: student.riskScore - 20,
  });
});

test('student list trend is empty for a student without snapshots', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const response = await request(app).get('/api/v1/students').set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data[0].trend, { points: [], change: null });
});

test('intervention dateFrom is inclusive and combines with type and counselor scope', async () => {
  const counselorToken = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);
  const adminToken = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const older = await createIntervention(counselorToken, 1);
  const boundary = await createIntervention(counselorToken, 2);
  await createIntervention(adminToken, 3);
  await Intervention.create({
    student: (await Student.findOne({ id: 1 }))._id,
    studentId: 1,
    studentName: 'Anika Mishra',
    type: 'parent_meeting',
    note: 'Parents agreed to monitor attendance.',
    date: new Date(boundary.date),
  });
  await Intervention.updateOne({ id: older.id }, { date: new Date(Date.parse(boundary.date) - 1) });

  const response = await request(app)
    .get('/api/v1/interventions')
    .query({ dateFrom: boundary.date, type: 'counselling' })
    .set('Authorization', `Bearer ${counselorToken}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.meta.total, 1);
  assert.deepEqual(response.body.data.map(({ id }) => id), [boundary.id]);
});

test('intervention list rejects an invalid dateFrom value', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const response = await request(app)
    .get('/api/v1/interventions?dateFrom=invalid')
    .set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 400);
  assert.match(JSON.stringify(response.body), /dateFrom must be an ISO 8601 date/);
});

const exportPath = '/api/v1/students/export';
const csvHeader = '\uFEFFID,Name,Grade,Attendance (%),GPA,Area,Gender,Economic status,Parent education,Distance from school (km),Previous failures,Scholarship,Risk score,Risk level,Assigned counselor';

test('student CSV export includes the header, stored risk and all admin rows', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  await Student.collection.updateOne({ id: 1 }, { $set: { riskScore: 19, riskLevel: 'low' } });
  await Student.updateOne({ id: 3 }, { $set: { assignedCounselor: null, assignedCounselorId: null } });
  const response = await request(app).get(exportPath).set('Authorization', `Bearer ${token}`);
  assert.equal(response.status, 200);
  assert.equal(response.headers['content-type'], 'text/csv; charset=utf-8');
  assert.equal(response.headers['content-disposition'], `attachment; filename="students-${new Date().toISOString().slice(0, 10)}.csv"`);
  const [header, first, second, third, end] = response.text.split('\r\n');
  assert.equal(header, csvHeader);
  assert.equal(first, '1,Anika Mishra,11,40,3.5,urban,female,low,primary,4,2,no,19,low,Rahul Sharma');
  assert.match(second, /^2,Pooja Nair,/);
  assert.match(third, /^3,Diya Kapoor,.*?,yes,\d+,\w+,$/);
  assert.equal(end, '');
  assert.equal(response.text.split('\r\n').length, 5);
});

test('student CSV export filters and sorts all matches without paging', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const { _id, ...fixture } = await Student.findOne({ id: 1 }).lean();
  const ids = Array.from({ length: 22 }, (_, index) => index + 4);
  await Student.insertMany(ids.map((id) => ({ ...fixture, id })));
  const response = await request(app).get(exportPath)
    .query({ area: ' urban ', sort: '-id', page: 2, limit: 'ignored' })
    .set('Authorization', `Bearer ${token}`);
  assert.equal(response.status, 200);
  assert.deepEqual(response.text.split('\r\n').slice(1, -1).map((row) => Number(row.split(',')[0])), [...ids.reverse(), 1]);
});

test('student CSV export limits counselors to their own assignments', async () => {
  const token = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);
  const response = await request(app).get(exportPath).set('Authorization', `Bearer ${token}`);
  assert.equal(response.status, 200);
  assert.deepEqual(response.text.split('\r\n').slice(1, -1).map((row) => Number(row.split(',')[0])), [1, 2]);
});

test('student CSV export requires authorization', async () => {
  await request(app).get(exportPath).expect(401);
});

test('student CSV export returns JSON validation errors', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const response = await request(app).get(exportPath).query({ riskLevel: 'invalid' })
    .set('Authorization', `Bearer ${token}`).expect(400).expect('Content-Type', /json/);
  assert.match(response.body.error, /riskLevel/);
});

test('student CSV export quotes and escapes formula-like text', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  await Student.updateOne({ id: 1 }, { $set: { name: '=Doe, "Jane"\r\nJr' } });
  const response = await request(app).get(exportPath).set('Authorization', `Bearer ${token}`).expect(200);
  assert.ok(response.text.includes(`\r\n1,"'=Doe, ""Jane""\r\nJr",11,`));
});

const bulkAssignmentPath = '/api/v1/users/assign/bulk';
const bulkInterventionPath = '/api/v1/interventions/bulk';
const bulkNote = { type: 'mentorship', note: '  Discussed a follow-up plan.  ' };

async function assertNoBulkInterventions() {
  assert.equal(await Intervention.countDocuments(), 0);
  assert.equal(await Notification.countDocuments(), 0);
  assert.equal(await AuditLog.countDocuments({ action: 'INTERVENTION_CREATED' }), 0);
  assert.equal(await Student.countDocuments({ 'interventions.0': { $exists: true } }), 0);
}

async function assertNoBulkAssignments() {
  assert.equal(await Student.countDocuments({ id: { $in: [1, 2] }, assignedCounselorId: 2 }), 2);
  assert.equal(await Notification.countDocuments(), 0);
  assert.equal(await AuditLog.countDocuments({ action: 'STUDENT_ASSIGNMENT_UPDATED' }), 0);
}

test('bulk assignment skips unchanged students and summarizes additions and removals', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const response = await request(app).patch(bulkAssignmentPath).auth(token, { type: 'bearer' })
    .send({ studentIds: [2, 3, 1], counselorId: 3 });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data, { updated: [2, 1], unchanged: [3] });
  const counselor = await User.findOne({ id: 3 });
  assert.equal(await Student.countDocuments({ assignedCounselor: counselor._id, assignedCounselorId: 3 }), 3);
  const notes = await Notification.find({ type: 'ASSIGNMENT' }).lean();
  assert.equal(notes.length, 2);
  assert.deepEqual(notes.find(({ recipient }) => recipient.equals(counselor._id)).data.studentIds, [2, 1]);
  const previous = await User.findOne({ id: 2 });
  assert.deepEqual(notes.find(({ recipient }) => recipient.equals(previous._id)).data.studentIds, [2, 1]);
  assert.equal(await AuditLog.countDocuments({
    action: 'STUDENT_ASSIGNMENT_UPDATED',
    'metadata.previousCounselorId': 2,
    'metadata.nextCounselorId': 3,
  }), 2);

  const unassign = await request(app).patch(bulkAssignmentPath).auth(token, { type: 'bearer' })
    .send({ studentIds: [1, 2], counselorId: null });
  assert.equal(unassign.status, 200);
  assert.equal(await Student.countDocuments({ id: { $in: [1, 2] }, assignedCounselor: null, assignedCounselorId: null }), 2);
});

test('bulk intervention logs one record per student and one summary per other admin', async () => {
  const actor = await User.findOne({ id: 1 });
  const otherAdmin = await User.create({
    id: 4, name: 'Other Admin', email: 'other@example.com', password: 'test-password', role: 'admin',
  });
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const response = await request(app).post(bulkInterventionPath).auth(token, { type: 'bearer' })
    .send({ studentIds: [1, 3], ...bulkNote });
  assert.equal(response.status, 201);
  assert.deepEqual(response.body.data.map(({ studentId }) => studentId), [1, 3]);
  assert.equal(await Intervention.countDocuments({ createdBy: actor._id, note: bulkNote.note.trim() }), 2);
  for (const intervention of await Intervention.find()) {
    assert.equal(await Student.countDocuments({ id: intervention.studentId, interventions: intervention._id }), 1);
  }
  const notes = await Notification.find({ type: 'INTERVENTION' });
  assert.equal(notes.length, 1);
  assert.ok(notes[0].recipient.equals(otherAdmin._id));
  assert.match(notes[0].message, /Admin Counselor logged a mentorship for 2 students/);
  assert.equal(await AuditLog.countDocuments({ action: 'INTERVENTION_CREATED' }), 2);
});

test('bulk assignment denies counselors before writing', async () => {
  const token = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);
  const response = await request(app).patch(bulkAssignmentPath).auth(token, { type: 'bearer' })
    .send({ studentIds: [1, 2], counselorId: 3 });
  assert.equal(response.status, 403);
  await assertNoBulkAssignments();
});

test('bulk intervention rejects a mixed counselor roster before writing', async () => {
  const token = await login('rahul@sdas.com', TEST_COUNSELOR_PASSWORD);
  const send = (studentIds) => request(app).post(bulkInterventionPath).auth(token, { type: 'bearer' })
    .send({ studentIds, ...bulkNote });
  assert.equal((await send([1, 3])).status, 403);
  await assertNoBulkInterventions();
  assert.equal((await send([1, 2])).status, 201);
  assert.equal(await Notification.countDocuments({ type: 'INTERVENTION' }), 1);
});

test('bulk assignment rejects missing students and invalid destinations before writing', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const send = (payload) => request(app).patch(bulkAssignmentPath).auth(token, { type: 'bearer' }).send(payload);
  const missing = await send({ studentIds: [1, 99, 98], counselorId: 3 });
  assert.equal(missing.status, 404);
  assert.match(missing.body.error, /99.*98/);
  for (const counselorId of [1, 99]) {
    assert.equal((await send({ studentIds: [1, 2], counselorId })).status, 404);
  }
  await assertNoBulkAssignments();
});

test('bulk intervention rejects missing students before writing', async () => {
  const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
  const response = await request(app).post(bulkInterventionPath).auth(token, { type: 'bearer' })
    .send({ studentIds: [1, 99], ...bulkNote });
  assert.equal(response.status, 404);
  await assertNoBulkInterventions();
});

for (const [method, path, payload] of [
  ['patch', bulkAssignmentPath, { counselorId: 3 }],
  ['post', bulkInterventionPath, bulkNote],
]) {
  test(`${path} requires authentication`, async () => {
    assert.equal((await request(app)[method](path).send({ studentIds: [1], ...payload })).status, 401);
  });

  test(`${path} validates array size, uniqueness and integer IDs`, async () => {
    const token = await login('admin@sdas.com', TEST_ADMIN_PASSWORD);
    for (const studentIds of [[], Array.from({ length: 101 }, (_, i) => i + 1), [1, 1], [1, 2.5], [1, '2'], [0]]) {
      const response = await request(app)[method](path).auth(token, { type: 'bearer' })
        .send({ studentIds, ...payload });
      assert.equal(response.status, 400, JSON.stringify(studentIds));
    }
    await assertNoBulkAssignments();
    await assertNoBulkInterventions();
  });
}
