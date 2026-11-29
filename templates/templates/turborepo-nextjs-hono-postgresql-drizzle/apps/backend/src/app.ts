import type { HttpBindings } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { ZodError } from 'zod';
import { userRoutes } from './routes/users';
import { apiLimiter } from './lib/rate-limit';

/** Postgres error code, also when the driver error is wrapped (Drizzle sets `cause`). */
function pgErrorCode(err: unknown): string | undefined {
  let current: unknown = err;
  for (let depth = 0; depth < 5 && typeof current === 'object' && current !== null; depth++) {
    if ('code' in current && typeof current.code === 'string') return current.code;
    current = 'cause' in current ? current.cause : undefined;
  }
  return undefined;
}

// HttpBindings: c.env.incoming is the Node request, used for the client IP in lib/rate-limit.ts
export const app = new Hono<{ Bindings: HttpBindings }>();

app.use('*', cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000' }));

app.get('/health', (c) => c.json({ status: 'ok' }));
// Registered after /health, so container health checks are never rate limited
app.use('*', apiLimiter);
app.route('/users', userRoutes);

app.notFound((c) => c.json({ message: 'Not found' }, 404));

app.onError((err, c) => {
  if (err instanceof ZodError) {
    return c.json({ message: 'Validation error', errors: err.flatten() }, 400);
  }
  if (err instanceof SyntaxError) {
    return c.json({ message: 'Invalid JSON body' }, 400);
  }
  if (err instanceof HTTPException) {
    return c.json({ message: err.message }, err.status);
  }
  if (pgErrorCode(err) === '23505') {
    return c.json({ message: 'Record already exists' }, 409);
  }
  console.error(err);
  return c.json({ message: 'Internal server error' }, 500);
});
