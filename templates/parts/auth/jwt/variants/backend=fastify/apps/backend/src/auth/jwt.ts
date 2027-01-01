import jwt from 'jsonwebtoken';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { getJwtSecret } from './credentials';
import type { AuthTokenPayload } from './credentials';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by requireAuth. */
    user?: AuthTokenPayload;
  }
}

export function signToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '7d', algorithm: 'HS256' });
}

/** Throws when the token is invalid, expired, or has an unexpected payload. */
export function verifyToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
  if (typeof decoded === 'string' || typeof decoded.sub !== 'string' || typeof decoded.email !== 'string') {
    throw new Error('Invalid token payload');
  }
  return { sub: decoded.sub, email: decoded.email };
}

/** preHandler: requires "Authorization: Bearer <token>"; sets request.user. */
export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const header = request.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    return reply.status(401).send({ message: 'Missing Authorization header' });
  }
  try {
    request.user = verifyToken(token);
  } catch {
    return reply.status(401).send({ message: 'Invalid or expired token' });
  }
}
