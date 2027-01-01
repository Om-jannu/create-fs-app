import type { ThrottlerModuleOptions } from '@nestjs/throttler';

/**
 * Default limit for every route (ThrottlerGuard is global, see app.module.ts):
 * RATE_LIMIT_MAX requests per RATE_LIMIT_WINDOW_MS for each client IP, counted per route.
 * Opt a route out with @SkipThrottle(), or tighten it with @Throttle().
 */
export function rateLimitOptions(): ThrottlerModuleOptions {
  return {
    throttlers: [
      {
        ttl: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000,
        limit: Number(process.env.RATE_LIMIT_MAX) || 100,
      },
    ],
  };
}

/**
 * Express "trust proxy" setting from TRUST_PROXY. The throttler keys on req.ip,
 * which comes from X-Forwarded-For only for the proxies trusted here.
 * - unset, empty or "false": no proxy, req.ip is the address of the connecting socket
 * - comma-separated proxy addresses or subnets (e.g. "uniquelocal" or "10.0.0.0/8")
 * - a number: trust that many hops whatever their address (e.g. 1); only when the backend
 *   cannot be reached except through the proxy
 */
export function trustProxy(): false | number | string {
  const value = process.env.TRUST_PROXY?.trim() ?? '';
  if (value === '' || value === 'false') return false;
  if (value === 'true') {
    throw new Error(
      'TRUST_PROXY=true would let any client set its own IP with X-Forwarded-For. ' +
        'Set the addresses or subnets of the proxies in front of the backend ' +
        '(e.g. uniquelocal), or their number (e.g. 1).',
    );
  }
  return /^\d+$/.test(value) ? Number(value) : value;
}
