import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { getJwtSecret, verifyCredentials } from './credentials';
import { requireAuth, signToken } from './jwt';

const LoginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

/** POST /auth/login and GET /auth/me. Registered by src/app.ts. */
export const authPlugin: FastifyPluginAsync = async (app) => {
  app.post(
    '/auth/login',
    {
      // Stricter than the app-wide limit: every attempt costs one scrypt hash
      config: {
        rateLimit: {
          max: Number(process.env.AUTH_RATE_LIMIT_MAX) || 5,
          timeWindow: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60_000,
        },
      },
    },
    async (request, reply) => {
      // A ZodError goes to the error handler in src/app.ts (400)
      const { email, password } = LoginSchema.parse(request.body);
      const user = await verifyCredentials(email, password);
      if (!user) {
        return reply.status(401).send({ message: 'Invalid email or password' });
      }
      return { access_token: signToken({ sub: user.id, email: user.email }) };
    },
  );

  app.get('/auth/me', { preHandler: requireAuth }, async (request) => ({ user: request.user }));
};

/** Called at startup: the backend does not start without JWT_SECRET. */
export function assertAuthConfig(): void {
  getJwtSecret();
}
