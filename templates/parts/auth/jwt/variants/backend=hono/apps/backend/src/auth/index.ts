import type { HttpBindings } from '@hono/node-server';
import { Hono } from 'hono';
import { rateLimiter } from 'hono-rate-limiter';
import { z } from 'zod';
import { clientKey } from '../lib/rate-limit';
import { getJwtSecret, verifyCredentials } from './credentials';
import type { AuthTokenPayload } from './credentials';
import { requireAuth, signToken } from './jwt';

const LoginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

// Stricter than the app-wide limit: every attempt costs one scrypt hash
const loginLimiter = rateLimiter<{ Bindings: HttpBindings }>({
  windowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60_000,
  limit: Number(process.env.AUTH_RATE_LIMIT_MAX) || 5,
  standardHeaders: 'draft-6',
  keyGenerator: (c) => clientKey(c.env.incoming),
  message: { message: 'Too many login attempts, please try again later.' },
});

/** POST /auth/login and GET /auth/me. Mounted by src/app.ts. */
export const authRoutes = new Hono<{ Bindings: HttpBindings; Variables: { user: AuthTokenPayload } }>();

// Errors (a ZodError, invalid JSON) go to app.onError in src/app.ts
authRoutes.post('/login', loginLimiter, async (c) => {
  const { email, password } = LoginSchema.parse(await c.req.json());
  const user = await verifyCredentials(email, password);
  if (!user) {
    return c.json({ message: 'Invalid email or password' }, 401);
  }
  return c.json({ access_token: await signToken({ sub: user.id, email: user.email }) });
});

authRoutes.get('/me', requireAuth, (c) => c.json({ user: c.get('user') }));

/** Called at startup: the backend does not start without JWT_SECRET. */
export function assertAuthConfig(): void {
  getJwtSecret();
}
