import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

/** SQLite error code, also when the driver error is wrapped (Drizzle sets `cause`). */
function sqliteErrorCode(err: unknown): string | undefined {
  let current: unknown = err;
  for (let depth = 0; depth < 5 && typeof current === 'object' && current !== null; depth++) {
    if ('code' in current && typeof current.code === 'string' && current.code.startsWith('SQLITE_')) {
      return current.code;
    }
    current = 'cause' in current ? current.cause : undefined;
  }
  return undefined;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) { res.status(400).json({ message: 'Validation error', errors: err.flatten() }); return; }
  if (sqliteErrorCode(err)?.startsWith('SQLITE_CONSTRAINT')) { res.status(409).json({ message: 'Record already exists' }); return; }
  // Client errors raised by Express itself, e.g. a malformed JSON body (status 400)
  if (typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number' && err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ message: err instanceof Error ? err.message : 'Bad request' }); return;
  }
  console.error(err);
  res.status(500).json({ message: 'Internal server error' });
}
