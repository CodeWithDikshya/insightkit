import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { HttpError } from '../lib/errors.js';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  // Postgres unique violation, e.g. two registrations racing for the same email.
  if (isUniqueViolation(err)) {
    const message =
      err.constraint === 'users_email_key' ? 'Email is already registered' : 'Resource already exists';
    res.status(409).json({ error: message });
    return;
  }
  // Never leak internals to clients; log them server-side instead.
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
}

function isUniqueViolation(err: unknown): err is { code: string; constraint?: string } {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === '23505';
}
