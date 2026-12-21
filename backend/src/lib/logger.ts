import pino from 'pino';

// Structured JSON logs (so a log aggregator can index/query them) with a request-scoped child
// logger available as `req.log` (see middleware/requestLogger.middleware.ts) carrying the
// correlation ID through — the piece raw console.log calls have no way to provide.
//
// `pino-pretty` is a devDependency and runs in a worker thread, so it exists only on a
// development machine: a production install (and a serverless bundle built from one) does not
// contain it, and asking pino to load it there throws at module initialization. Requiring an
// explicit development environment — rather than merely "not production" — keeps any host that
// leaves NODE_ENV unset on the plain JSON path, which is what a log collector wants anyway.
const prettyLogs = process.env.NODE_ENV === 'development' && !process.env.VERCEL;

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  ...(prettyLogs
    ? { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:standard' } } }
    : {}),
});

export default logger;
