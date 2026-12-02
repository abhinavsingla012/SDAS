if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}

export const appConfig = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sdas',
  jwtSecret: process.env.JWT_SECRET || 'dev_only_super_secret_change_me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL || '15m',
  refreshTokenTtlMs: (Number(process.env.REFRESH_TOKEN_TTL_DAYS) || 7) * 24 * 60 * 60 * 1000,
  cookieSameSite: process.env.COOKIE_SAMESITE || 'lax',
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  authRateLimitWindowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  authRateLimitMax: Number(process.env.AUTH_RATE_LIMIT_MAX) || 10,
  jsonLimit: process.env.JSON_LIMIT || '1mb',
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
  clientIpHeader: process.env.CLIENT_IP_HEADER || '',
  debugClientIp: process.env.DEBUG_CLIENT_IP === '1',
};
