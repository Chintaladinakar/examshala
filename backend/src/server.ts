import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import logger from './lib/logger';
import { requestLogger } from './middleware/requestLogger.middleware';
import authRoutes from './routes/auth.routes';
import adminRoutes from './routes/admin.routes';
import studentRoutes from './routes/student.routes';
import schoolRoutes from './routes/school.routes';
import assignmentRoutes from './routes/assignments.routes';
import materialRoutes from './routes/materials.routes';
import uploadRoutes from './routes/uploads.routes';
import questionRoutes from './routes/questions.routes';
import examRoutes from './routes/exams.routes';
import leaveRoutes from './routes/leave.routes';
import messageRoutes from './routes/messages.routes';
import notificationRoutes from './routes/notifications.routes';
import superadminRoutes from './routes/superadmin.routes';

// A crash that reaches here has already escaped every request-scoped try/catch — an 'error'
// event with no listener, or a promise nobody awaited. Node's default is to print to stderr and
// exit, which on a serverless host produces an invocation with no status and no explanation.
// Log it as structured JSON first so the next one is diagnosable, then keep Node's behaviour:
// the process state is unknown after an uncaught exception, so the platform should replace it.
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled promise rejection');
});

process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception — exiting');
  process.exit(1);
});

const app = express();
const PORT = process.env.PORT || 5000;

// Vercel routes public traffic to this service through a top-level rewrite (see vercel.json)
// and hands the function the ORIGINAL url, mount prefix included: a browser request for
// /_/backend/api/auth/login arrives here as /_/backend/api/auth/login, not /api/auth/login.
// Express matches on the url it is given, so every route below would 404 behind the rewrite.
// Strip the prefix before anything else runs. Running directly (npm run dev, or any host that
// serves this app at the root) sees no prefix and this is a no-op; SERVICE_PATH_PREFIX='' turns
// it off entirely.
const SERVICE_PATH_PREFIX = (process.env.SERVICE_PATH_PREFIX ?? '/_/backend').replace(/\/+$/, '');

if (SERVICE_PATH_PREFIX) {
  app.use((req, _res, next) => {
    if (req.url === SERVICE_PATH_PREFIX) {
      req.url = '/';
    } else if (req.url.startsWith(`${SERVICE_PATH_PREFIX}/`)) {
      req.url = req.url.slice(SERVICE_PATH_PREFIX.length);
    } else if (req.url.startsWith(`${SERVICE_PATH_PREFIX}?`)) {
      req.url = `/${req.url.slice(SERVICE_PATH_PREFIX.length)}`;
    }
    next();
  });
}

// Middleware
// Restrict CORS to the configured frontend origin only.
// Set FRONTEND_URL in .env to the domain that hosts the client (e.g. https://examshala.com).
const ALLOWED_ORIGIN = process.env.FRONTEND_URL || 'http://localhost:3000';
app.use(
  cors({
    origin: ALLOWED_ORIGIN,
    credentials: true,
  })
);
// The default 100 kB cap is too small for the profile-photo endpoint, which
// takes a resized image as a data URL. The photo itself is validated and size
// limited in studentProfile.service.ts; this only sets the outer ceiling.
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use(requestLogger);

// Routes
// Mounted under both the unversioned legacy path (kept for existing frontend clients)
// and /api/v1 (the path new/external integrations should target going forward).
const routeMounts: Array<[string, express.Router]> = [
  ['/auth', authRoutes],
  ['/admin', adminRoutes],
  ['/student', studentRoutes],
  ['/school', schoolRoutes],
  ['/assignments', assignmentRoutes],
  ['/materials', materialRoutes],
  ['/uploads', uploadRoutes],
  ['/questions', questionRoutes],
  ['/exams', examRoutes],
  ['/leave', leaveRoutes],
  ['/messages', messageRoutes],
  ['/notifications', notificationRoutes],
  ['/superadmin', superadminRoutes],
];

for (const [path, router] of routeMounts) {
  app.use(`/api${path}`, router);
  app.use(`/api/v1${path}`, router);
}

import prisma from './lib/prisma';
import { redis } from './lib/redis';
import { startLockingScheduler, startLowAttendanceAlertScheduler } from './services/scheduler.service';
import { startNotificationWorker } from './workers/notification.worker';

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

// Liveness: is the process up and able to handle HTTP at all? Must never touch the DB/Redis —
// a load balancer / k8s liveness probe uses this to decide whether to kill+restart the pod, and
// a slow dependency shouldn't trigger a restart loop.
app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok', message: 'EDUsphere API is running' });
});

// Readiness: can this instance actually serve traffic? Checks the dependencies every request
// needs (DB, and Redis when configured) with short timeouts and fails closed, so a readiness
// probe can drain an instance with a dead DB connection or exhausted pool instead of routing
// live traffic into 500s.
app.get('/api/health/ready', async (_req, res) => {
  const checks: Record<string, 'ok' | 'error'> = {};
  let ready = true;

  try {
    await withTimeout(prisma.$queryRawUnsafe('SELECT 1'), 2000);
    checks.database = 'ok';
  } catch {
    checks.database = 'error';
    ready = false;
  }

  if (redis) {
    try {
      await withTimeout(redis.ping(), 1000);
      checks.redis = 'ok';
    } catch {
      checks.redis = 'error';
      ready = false;
    }
  }

  res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not_ready', checks });
});

// Express's built-in handler replies to an unhandled route error with an HTML page. Every
// caller here speaks JSON — frontend/src/lib/school/backend-proxy.ts parses the body and reads
// `code`/`message` off it — so answer in the shape the rest of the API uses. Registered after
// all routes, and it takes four arguments: that is how Express recognises an error handler.
app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error({ err, method: req.method, url: req.originalUrl }, 'Unhandled route error');
  if (res.headersSent) return;
  res.status(500).json({
    success: false,
    code: 'SERVER_ERROR',
    message: 'Internal server error',
  });
});

// Start server
const startServer = async () => {
  try {
    // Verify DB connection by running a real query
    await prisma.$queryRawUnsafe('SELECT 1');
    logger.info('Database connected successfully');

    startLockingScheduler();
    startLowAttendanceAlertScheduler();
    // No-op unless REDIS_URL is set; see src/lib/queue.ts
    startNotificationWorker();

    app.listen(PORT, () => {
      logger.info({ port: PORT }, 'Server running');
    });
  } catch (error) {
    logger.error({ err: error }, 'Database connection failed');
    process.exit(1);
  }
};

// Vercel invokes the exported Express app. A local process owns its listener and
// performs the startup dependency check; a Vercel function exposes readiness via
// /api/health/ready without terminating during module initialization.
if (!process.env.VERCEL) startServer();

export default app;
