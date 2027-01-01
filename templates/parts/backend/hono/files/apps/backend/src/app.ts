import type { HttpBindings } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { ZodError } from 'zod';
import { userRoutes } from './routes/users';
import { apiLimiter } from './lib/rate-limit';
import { authRoutes } from './auth';
import { ConflictError, NotFoundError } from './users/user.repository';

// HttpBindings: c.env.incoming is the Node request, used for the client IP in lib/rate-limit.ts
export const app = new Hono<{ Bindings: HttpBindings }>();

app.use('*', cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000' }));

app.get('/health', (c) => c.json({ status: 'ok' }));
// Registered after /health, so container health checks are never rate limited
app.use('*', apiLimiter);
app.route('/users', userRoutes);
app.route('/auth', authRoutes);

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
  if (err instanceof NotFoundError) return c.json({ message: err.message }, 404);
  if (err instanceof ConflictError) return c.json({ message: err.message }, 409);
  console.error(err);
  return c.json({ message: 'Internal server error' }, 500);
});
