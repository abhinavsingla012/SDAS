import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { io as createClient } from 'socket.io-client';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/sdas_test_socket';
process.env.JWT_SECRET = 'test_secret_key';
process.env.FRONTEND_ORIGIN = '*';

const { createApp } = await import('../app.js');
const { createSocketServer } = await import('../socket.js');
const { connectDB, disconnectDB } = await import('../utils/db.js');
const { User } = await import('../models/User.js');
const { Student } = await import('../models/Student.js');
const { AuditLog } = await import('../models/AuditLog.js');
const { Notification } = await import('../models/Notification.js');
const { RefreshToken } = await import('../models/RefreshToken.js');

const app = createApp();
const server = createServer(app);
const io = createSocketServer(server);
app.set('io', io);

const password = 'password123';
const admin = { id: 1, name: 'Alex Patel', email: 'admin@sdas.com', role: 'admin' };
const counselor = { id: 2, name: 'Rahul Sharma', email: 'rahul@sdas.com', role: 'counselor' };
const otherCounselor = { id: 3, name: 'Priya Singh', email: 'priya@sdas.com', role: 'counselor' };
const student = {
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
};

let connectedToDatabase = false;

async function clearCollections() {
  await Promise.all([User, Student, AuditLog, Notification, RefreshToken].map((model) => model.deleteMany({})));
}

before(async () => {
  await connectDB();
  connectedToDatabase = true;
  await clearCollections();
  await User.create([admin, counselor, otherCounselor].map((user) => ({ ...user, password })));
  await Student.create(student);

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
});

after(async () => {
  try {
    await io.close();
    if (connectedToDatabase) await clearCollections();
  } finally {
    await disconnectDB();
  }
});

async function login(user) {
  const response = await request(server)
    .post('/api/v1/auth/login')
    .send({ email: user.email, password })
    .timeout(4000)
    .expect(200);

  return response.body.data.accessToken;
}

async function connectSocket(t, auth) {
  const socket = createClient(`http://127.0.0.1:${server.address().port}`, {
    auth,
    autoConnect: false,
    reconnection: false,
    timeout: 4000,
    forceNew: true,
  });
  t.after(() => socket.disconnect());

  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
    socket.connect();
  });

  return socket;
}

test('Socket.IO accepts a valid access token from API login', { timeout: 5000 }, async (t) => {
  const socket = await connectSocket(t, { token: await login(counselor) });

  assert.equal(socket.connected, true);
});

test('Socket.IO rejects a missing access token', { timeout: 5000 }, async (t) => {
  await assert.rejects(connectSocket(t), { message: 'Authentication token missing.' });
});

test('Socket.IO rejects an invalid access token', { timeout: 5000 }, async (t) => {
  await assert.rejects(connectSocket(t, { token: 'invalid-token' }), {
    message: 'Socket authentication failed.',
  });
});

test('student assignment reaches only the assigned counselor socket', { timeout: 5000 }, async (t) => {
  const adminToken = await login(admin);
  const assignedSocket = await connectSocket(t, { token: await login(counselor) });
  const otherSocket = await connectSocket(t, { token: await login(otherCounselor) });
  const assignments = [];
  assignedSocket.on('student_assigned', (event) => assignments.push(event));
  const otherAssignments = [];
  otherSocket.on('student_assigned', (event) => otherAssignments.push(event));

  await request(server)
    .patch('/api/v1/users/assign')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ studentId: student.id, counselorId: counselor.id })
    .timeout(4000)
    .expect(200);

  // Socket.IO preserves order per connection. These markers follow any packets
  // emitted by the assignment, so both clients can be checked without a sleep.
  for (const socket of [assignedSocket, otherSocket]) {
    const marker = once(socket, 'test:assignment_complete', { signal: t.signal });
    io.to(socket.id).emit('test:assignment_complete');
    await marker;
  }

  assert.equal(assignments.length, 1);
  const [assignment] = assignments;
  assert.equal(assignment.studentId, student.id);
  assert.equal(assignment.counselorId, counselor.id);
  assert.equal(assignment.assignedBy, admin.id);
  assert.deepEqual(otherAssignments, []);
});
