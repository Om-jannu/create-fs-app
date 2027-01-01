import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { ZodError } from 'zod';
import { userRoutes } from './routes/users';
import { ConflictError, NotFoundError } from './users/user.repository';
import { rateLimitOptions, trustProxy } from './lib/rate-limit';
import { authPlugin } from './auth';

function errorProp(err: unknown, prop: 'statusCode'): unknown {
  return typeof err === 'object' && err !== null && prop in err
    ? (err as Record<string, unknown>)[prop]
    : undefined;
}

export function buildApp() {
  const app = Fastify({ logger: true, trustProxy: trustProxy() });

  app.register(cors, { origin: process.env.FRONTEND_URL || 'http://localhost:3000' });
  app.register(rateLimit, rateLimitOptions());

  // Container health checks must never get 429
  app.get('/health', { config: { rateLimit: false } }, async () => ({ status: 'ok' }));
  app.register(userRoutes, { prefix: '/users' });
  app.register(authPlugin);

  app.setErrorHandler((err: unknown, request, reply) => {
    if (err instanceof ZodError) {
      return reply.status(400).send({ message: 'Validation error', errors: err.flatten() });
    }
    if (err instanceof NotFoundError) return reply.status(404).send({ message: err.message });
    if (err instanceof ConflictError) return reply.status(409).send({ message: err.message });
    // Fastify's own client errors (invalid JSON body, unsupported content type, ...)
    const statusCode = errorProp(err, 'statusCode');
    if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
      return reply.status(statusCode).send({ message: err instanceof Error ? err.message : 'Bad request' });
    }
    request.log.error(err);
    return reply.status(500).send({ message: 'Internal server error' });
  });

  return app;
}
