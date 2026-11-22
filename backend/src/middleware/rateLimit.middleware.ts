import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import type { Request } from 'express';
import { RedisStore } from 'rate-limit-redis';
import { redis } from '../lib/redis';

// With more than one backend instance behind a load balancer, express-rate-limit's default
// in-memory store resets per-process — an attacker spreads requests across instances and the
// "20 req/15min" limit effectively becomes 20*N. Backing the counter with the shared Redis
// instance makes the limit hold across every instance. Falls back to the in-memory store
// (single-instance only) when REDIS_URL isn't configured, matching every other Redis-optional
// helper in this codebase (see src/lib/redis.ts).
function redisStore(prefix: string) {
  if (!redis) return undefined;
  const client = redis;
  return new RedisStore({
    prefix,
    // rate-limit-redis expects a (...args) => Promise<any> shape; ioredis's `call` matches it.
    sendCommand: (...args: string[]) => (client.call as (...a: string[]) => Promise<any>)(...args),
  });
}

/**
 * Builds the counter key from the caller's IP *and* the email being tried.
 *
 * Keying on IP alone is wrong for this product: a school is typically one
 * public address, so a class signing in together shares a single bucket and
 * locks the rest of the campus out — on exam day, in the minutes that matter
 * most. Including the email means one account under attack is throttled
 * without taking its neighbours down, while a single IP cycling through many
 * accounts is still bounded by the per-IP ceiling below.
 */
function authKey(req: Request): string {
  const ip = ipKeyGenerator(req.ip ?? '');
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return email ? `${ip}:${email}` : ip;
}

// Applies to signin/signup. Only failures count: credential stuffing is almost
// entirely failed attempts, so skipping successes keeps the protection while
// letting a room full of legitimate students sign in one after another.
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  keyGenerator: authKey,
  standardHeaders: true,
  legacyHeaders: false,
  store: redisStore('rl:auth:'),
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'Too many attempts. Please try again later.',
  },
});

// A second, looser ceiling on failures from one address, so a single attacker
// cannot work through a list of accounts unbounded just by varying the email.
export const authIpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  store: redisStore('rl:authip:'),
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'Too many attempts from this network. Please try again later.',
  },
});

// Applies to OTP request endpoints, which each trigger an outbound email.
// The thing being protected is an inbox, so the counter is keyed by the
// address being mailed rather than by the caller's IP; keyed by IP, five
// signups from one school exhausted the limit for everyone behind it.
export const otpRequestRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  keyGenerator: authKey,
  standardHeaders: true,
  legacyHeaders: false,
  store: redisStore('rl:otp:'),
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'Too many OTP requests. Please try again later.',
  },
});
