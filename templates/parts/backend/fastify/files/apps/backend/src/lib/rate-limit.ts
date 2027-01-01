import type { RateLimitPluginOptions } from '@fastify/rate-limit';

/**
 * Fastify trustProxy setting from TRUST_PROXY. The rate limiter keys on request.ip,
 * which comes from X-Forwarded-For only for the proxies trusted here.
 * - unset, empty or "false": no proxy, request.ip is the address of the connecting socket
 * - otherwise: comma-separated proxy addresses or subnets (e.g. "uniquelocal" or "10.0.0.0/8")
 * Fastify 5 has no hop-count trust (it cannot check who connects), so a number is refused.
 */
export function trustProxy(): false | string {
  const value = process.env.TRUST_PROXY?.trim() ?? '';
  if (value === '' || value === 'false') return false;
  if (value === 'true' || /^\d+$/.test(value)) {
    throw new Error(`TRUST_PROXY=${value} would let any client set its own IP with X-Forwarded-For. Set the addresses or subnets of the proxies in front of the backend (e.g. uniquelocal or 10.0.0.0/8).`);
  }
  return value;
}

/** RATE_LIMIT_MAX requests per RATE_LIMIT_WINDOW_MS for each client IP, on every route (opt out with config.rateLimit = false). */
export function rateLimitOptions(): RateLimitPluginOptions {
  return {
    max: Number(process.env.RATE_LIMIT_MAX) || 100,
    timeWindow: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000,
    // IETF draft headers (RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset), like the other templates
    enableDraftSpec: true,
  };
}
