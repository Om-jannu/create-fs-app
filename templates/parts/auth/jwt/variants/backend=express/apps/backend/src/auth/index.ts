import type { Express } from 'express';
import { getJwtSecret } from './credentials';
import { authRouter } from './routes';

/** Mounts POST /auth/login and GET /auth/me. Called by src/app.ts before the error handler. */
export function mountAuth(app: Express): void {
  app.use('/auth', authRouter);
}

/** Called at startup: the backend does not start without JWT_SECRET. */
export function assertAuthConfig(): void {
  getJwtSecret();
}
