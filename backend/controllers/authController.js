import { endSession, loginUser, refreshSession, startSession } from '../services/authService.js';
import { sendSuccess } from '../utils/response.js';
import { appConfig } from '../config/appConfig.js';

const REFRESH_COOKIE = 'sdas_refresh';

const refreshCookieOptions = () => ({
  httpOnly: true,
  secure: true,
  sameSite: appConfig.cookieSameSite,
  path: '/api/v1/auth',
});

function readRefreshCookie(req) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === REFRESH_COOKIE) {
      return value;
    }
  }
  return null;
}

function sendSession(req, res, { refreshToken, ...session }, message) {
  if (refreshToken) {
    res.cookie(REFRESH_COOKIE, refreshToken, {
      ...refreshCookieOptions(),
      maxAge: appConfig.refreshTokenTtlMs,
    });
  }
  return sendSuccess(req, res, { data: session, message });
}

export async function login(req, res, next) {
  try {
    sendSession(req, res, await startSession(req.body), 'login successful');
  } catch (error) {
    next(error);
  }
}

export async function refresh(req, res, next) {
  try {
    sendSession(req, res, await refreshSession(readRefreshCookie(req)), 'session refreshed');
  } catch (error) {
    next(error);
  }
}

export async function logout(req, res, next) {
  try {
    await endSession(readRefreshCookie(req));
    res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
    sendSuccess(req, res, { data: null, message: 'logged out' });
  } catch (error) {
    next(error);
  }
}

export async function legacyLogin(req, res, next) {
  try {
    const { token, user } = await loginUser(req.body);
    res.status(200).json({ status: 'success', token, user });
  } catch (error) {
    next(error);
  }
}
