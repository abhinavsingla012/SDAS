import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { generateToken } from '../middleware/authMiddleware.js';
import { logAuditEvent } from './auditLogService.js';
import { appConfig } from '../config/appConfig.js';

const ROTATION_GRACE_MS = 30 * 1000;

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const invalidSession = () => new AppError('Session expired. Please log in again.', 401);

const publicUser = (user) => ({ id: user.id, name: user.name, email: user.email, role: user.role });

async function authenticate({ email, password }) {
  const user = await User.findOne({ email }).lean();

  if (!user || !(await bcrypt.compare(password, user.password))) {
    await logAuditEvent({
      actor: null,
      action: 'AUTH_LOGIN_FAILED',
      entityType: 'auth',
      entityId: email,
      status: 'failure',
      metadata: { email },
    });
    throw new AppError('Incorrect email or password', 401);
  }

  await logAuditEvent({
    actor: user,
    action: 'AUTH_LOGIN_SUCCEEDED',
    entityType: 'user',
    entityId: user.id,
    metadata: { email: user.email },
  });

  return user;
}

async function issueRefreshToken(userId, familyId = crypto.randomUUID()) {
  const token = crypto.randomBytes(32).toString('base64url');
  await RefreshToken.create({
    tokenHash: hashToken(token),
    userId,
    familyId,
    expiresAt: new Date(Date.now() + appConfig.refreshTokenTtlMs),
  });
  return token;
}

function buildSession(user, refreshToken) {
  return {
    accessToken: generateToken(user.id, appConfig.accessTokenTtl),
    refreshToken,
    user: publicUser(user),
  };
}

async function findSessionUser(userId) {
  const user = await User.findOne({ id: userId }).lean();
  if (!user) {
    throw invalidSession();
  }
  return user;
}

async function revokeFamily(familyId, now) {
  await RefreshToken.updateMany({ familyId, revokedAt: null }, { revokedAt: now });
}

export async function startSession(credentials) {
  const user = await authenticate(credentials);
  return buildSession(user, await issueRefreshToken(user.id));
}

export async function changePassword(user, { currentPassword, newPassword }) {
  if (!(await bcrypt.compare(currentPassword, user.password))) {
    throw new AppError('Current password is incorrect', 400);
  }

  user.password = newPassword;
  await user.save();
  await RefreshToken.updateMany({ userId: user.id, revokedAt: null }, { revokedAt: new Date() });
  await logAuditEvent({ actor: user, action: 'PASSWORD_CHANGED', entityType: 'user', entityId: user.id });
  return buildSession(user, await issueRefreshToken(user.id));
}

export async function refreshSession(rawToken) {
  if (!rawToken) {
    throw invalidSession();
  }

  const now = new Date();
  const tokenHash = hashToken(rawToken);

  const current = await RefreshToken.findOneAndUpdate(
    { tokenHash, rotatedAt: null, revokedAt: null, expiresAt: { $gt: now } },
    { rotatedAt: now }
  ).lean();

  if (current) {
    const user = await findSessionUser(current.userId);
    return buildSession(user, await issueRefreshToken(user.id, current.familyId));
  }

  const used = await RefreshToken.findOne({ tokenHash }).lean();
  if (!used || used.revokedAt || used.expiresAt <= now || !used.rotatedAt) {
    throw invalidSession();
  }

  if (now - used.rotatedAt <= ROTATION_GRACE_MS) {
    return buildSession(await findSessionUser(used.userId), null);
  }

  await revokeFamily(used.familyId, now);
  const owner = await User.findOne({ id: used.userId }).lean();
  await logAuditEvent({
    actor: owner,
    action: 'AUTH_REFRESH_REUSE_DETECTED',
    entityType: 'user',
    entityId: used.userId,
    status: 'failure',
    metadata: { familyId: used.familyId },
  });
  throw invalidSession();
}

export async function endSession(rawToken) {
  if (!rawToken) {
    return;
  }

  const token = await RefreshToken.findOne({ tokenHash: hashToken(rawToken) }).lean();
  if (!token) {
    return;
  }

  await revokeFamily(token.familyId, new Date());
  const user = await User.findOne({ id: token.userId }).lean();
  await logAuditEvent({
    actor: user,
    action: 'AUTH_LOGOUT',
    entityType: 'user',
    entityId: token.userId,
  });
}
