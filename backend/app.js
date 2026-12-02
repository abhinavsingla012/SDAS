import './config/env.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import authRoutes, { legacyAuthRoutes } from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import studentRoutes from './routes/studentRoutes.js';
import interventionRoutes from './routes/interventionRoutes.js';
import auditLogRoutes from './routes/auditLogRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import { AppError, errorHandler } from './middleware/errorMiddleware.js';
import { notFoundHandler } from './middleware/notFoundMiddleware.js';
import { appConfig } from './config/appConfig.js';

function buildCorsOptions() {
  if (!appConfig.frontendOrigin || appConfig.frontendOrigin === '*') {
    return {};
  }

  const allowedOrigins = new Set(
    appConfig.frontendOrigin
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
  );

  for (const origin of Array.from(allowedOrigins)) {
    try {
      const parsed = new URL(origin);
      if (parsed.hostname === 'localhost') {
        allowedOrigins.add(`${parsed.protocol}//127.0.0.1${parsed.port ? `:${parsed.port}` : ''}`);
      }
      if (parsed.hostname === '127.0.0.1') {
        allowedOrigins.add(`${parsed.protocol}//localhost${parsed.port ? `:${parsed.port}` : ''}`);
      }
    } catch {
      // Ignore malformed development origins and keep the configured value only.
    }
  }

  return {
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(new AppError('Origin not allowed by CORS', 403));
    },
    credentials: true,
  };
}

// Express 5 turned req.query into a getter that re-parses the URL on every read,
// so express-validator sanitizers such as trim() and toInt() were silently lost.
function makeQueryWritable(req, _res, next) {
  Object.defineProperty(req, 'query', { value: { ...req.query }, writable: true, enumerable: true, configurable: true });
  next();
}

function setApiMode(mode) {
  return (req, _res, next) => {
    req.apiMode = mode;
    next();
  };
}

export function createApp() {
  const app = express();
  if (appConfig.trustProxy) {
    app.set('trust proxy', appConfig.trustProxy);
  }

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(cors(buildCorsOptions()));
  app.use(express.json({ limit: appConfig.jsonLimit }));
  app.use(makeQueryWritable);

  app.use('/api/v1/auth', setApiMode('versioned'), authRoutes);
  app.use('/api/auth', setApiMode('legacy'), legacyAuthRoutes);

  app.use('/api/v1/users', setApiMode('versioned'), userRoutes);
  app.use('/api/users', setApiMode('legacy'), userRoutes);

  app.use('/api/v1/students', setApiMode('versioned'), studentRoutes);
  app.use('/api/students', setApiMode('legacy'), studentRoutes);

  app.use('/api/v1/interventions', setApiMode('versioned'), interventionRoutes);
  app.use('/api/interventions', setApiMode('legacy'), interventionRoutes);

  app.use('/api/v1/audit-logs', setApiMode('versioned'), auditLogRoutes);
  app.use('/api/audit-logs', setApiMode('legacy'), auditLogRoutes);

  app.use('/api/v1/notifications', setApiMode('versioned'), notificationRoutes);
  app.use('/api/notifications', setApiMode('legacy'), notificationRoutes);

  app.use('/api/v1/analytics', setApiMode('versioned'), analyticsRoutes);

  if (appConfig.debugClientIp) {
    app.get('/api/v1/debug/client-ip', (req, res) => {
      res.json({
        ip: req.ip,
        ips: req.ips,
        socket: req.socket.remoteAddress,
        forwardedFor: req.get('x-forwarded-for') ?? null,
        cfConnectingIp: req.get('cf-connecting-ip') ?? null,
        trueClientIp: req.get('true-client-ip') ?? null,
        realIp: req.get('x-real-ip') ?? null,
        instance: process.env.RENDER_INSTANCE_ID ?? null,
      });
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
