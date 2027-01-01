import { scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';

// Async scrypt: hashing does not block the event loop on every login attempt
const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthTokenPayload {
  sub: string;
  email: string;
}

/** Read JWT_SECRET; the backend must not start without it. */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not set. Add it to apps/backend/.env (e.g. openssl rand -hex 32).');
  }
  return secret;
}

/**
 * Check an email/password pair against AUTH_USER_EMAIL and
 * AUTH_USER_PASSWORD_HASH ("scrypt:<saltHex>:<hashHex>", created with
 * `npm run auth:hash-password -- <password>`). Resolves to null when they do not match.
 *
 * Replace this with a lookup in your users table when you add real accounts.
 */
export async function verifyCredentials(email: string, password: string): Promise<AuthUser | null> {
  const userEmail = process.env.AUTH_USER_EMAIL?.trim().toLowerCase();
  const stored = process.env.AUTH_USER_PASSWORD_HASH?.trim();
  if (!userEmail || !stored) return null;

  const [scheme, saltHex, hashHex] = stored.split(':');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return null;

  const expected = Buffer.from(hashHex, 'hex');
  if (expected.length === 0) return null;
  const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length);
  const passwordOk = timingSafeEqual(actual, expected);

  if (!passwordOk || email.trim().toLowerCase() !== userEmail) return null;
  return { id: userEmail, email: userEmail };
}
