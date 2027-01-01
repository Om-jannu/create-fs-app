import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { ConflictError, NotFoundError } from '../users/user.repository';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) { res.status(400).json({ message: 'Validation error', errors: err.flatten() }); return; }
  if (err instanceof NotFoundError) { res.status(404).json({ message: err.message }); return; }
  if (err instanceof ConflictError) { res.status(409).json({ message: err.message }); return; }
  // Client errors raised by Express itself, e.g. a malformed JSON body (status 400)
  if (typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number' && err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ message: err instanceof Error ? err.message : 'Bad request' }); return;
  }
  console.error(err);
  res.status(500).json({ message: 'Internal server error' });
}
