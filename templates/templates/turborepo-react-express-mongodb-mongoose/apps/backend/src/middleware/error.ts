import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { MongoServerError } from 'mongodb';
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) { res.status(400).json({ message: 'Validation error', errors: err.flatten() }); return; }
  if (err instanceof MongoServerError && err.code === 11000) { res.status(409).json({ message: 'Record already exists' }); return; }
  console.error(err);
  res.status(500).json({ message: 'Internal server error' });
}
