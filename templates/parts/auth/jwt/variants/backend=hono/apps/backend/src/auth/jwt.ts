import type { MiddlewareHandler } from 'hono';
import { sign, verify } from 'hono/jwt';
import { getJwtSecret } from './credentials';
import type { AuthTokenPayload } from './credentials';

const SEVEN_DAYS = 7 * 24 * 60 * 60;

export function signToken(payload: AuthTokenPayload): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SEVEN_DAYS;
  return sign({ ...payload, exp }, getJwtSecret(), 'HS256');
}

/** Throws when the token is invalid, expired, or has an unexpected payload. */
export async function verifyToken(token: string): Promise<AuthTokenPayload> {
  const decoded = await verify(token, getJwtSecret(), 'HS256');
  if (typeof decoded.sub !== 'string' || typeof decoded.email !== 'string') {
    throw new Error('Invalid token payload');
  }
  return { sub: decoded.sub, email: decoded.email };
}

/** Requires "Authorization: Bearer <token>"; sets c.get('user'). */
export const requireAuth: MiddlewareHandler<{ Variables: { user: AuthTokenPayload } }> = async (c, next) => {
  const header = c.req.header('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    return c.json({ message: 'Missing Authorization header' }, 401);
  }
  try {
    c.set('user', await verifyToken(token));
  } catch {
    return c.json({ message: 'Invalid or expired token' }, 401);
  }
  await next();
};
