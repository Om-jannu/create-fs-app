import type { IncomingMessage } from 'node:http';
import { isIPv6 } from 'node:net';
import type { HttpBindings } from '@hono/node-server';
import { rateLimiter } from 'hono-rate-limiter';
import proxyaddr from 'proxy-addr';

/**
 * Which proxies may set X-Forwarded-For, from TRUST_PROXY (the same values as Express "trust proxy"):
 * - unset, empty or "false": no proxy, the client IP is the address of the connecting socket
 * - comma-separated proxy addresses or subnets (e.g. "uniquelocal" or "10.0.0.0/8")
 * - a number: trust that many hops whatever their address (e.g. 1); only when the backend
 *   cannot be reached except through the proxy
 */
function trustProxy(): (address: string, hop: number) => boolean {
  const value = process.env.TRUST_PROXY?.trim() ?? '';
  if (value === '' || value === 'false') return () => false;
  if (value === 'true') {
    throw new Error('TRUST_PROXY=true would let any client set its own IP with X-Forwarded-For. Set the addresses or subnets of the proxies in front of the backend (e.g. uniquelocal), or their number (e.g. 1).');
  }
  if (/^\d+$/.test(value)) {
    const hops = Number(value);
    return (_address, hop) => hop < hops;
  }
  return proxyaddr.compile(value.split(',').map((entry) => entry.trim()));
}

const trust = trustProxy();

/**
 * Rate-limit key: the client IP, resolved through the trusted proxies only. IPv6 addresses
 * are cut to their /64 network (one client usually owns a whole /64), as @fastify/rate-limit does.
 */
export function clientKey(incoming: IncomingMessage): string {
  const ip = proxyaddr(incoming, trust);
  if (ip.startsWith('::ffff:') && ip.includes('.')) return ip.slice('::ffff:'.length);
  if (!isIPv6(ip)) return ip;
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right];
  return `${groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':')}::/64`;
}

/** RATE_LIMIT_MAX requests per RATE_LIMIT_WINDOW_MS for each client IP, on every route registered after it. */
export const apiLimiter = rateLimiter<{ Bindings: HttpBindings }>({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000,
  limit: Number(process.env.RATE_LIMIT_MAX) || 100,
  standardHeaders: 'draft-6',
  keyGenerator: (c) => clientKey(c.env.incoming),
  message: { message: 'Too many requests, please try again later.' },
});
