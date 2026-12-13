import type { NextFunction, Request, Response } from 'express';
import type { Db } from '../db.js';
import { unauthorized, forbidden } from '../lib/errors.js';
import { verifyToken, type AuthContext } from '../lib/tokens.js';

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}

/**
 * Requires a valid `Authorization: Bearer <jwt>` header, then confirms the user still belongs
 * to the organization and reads their current role. Tokens live for hours, so trusting the role
 * in the token would let a removed or demoted user keep access until it expires.
 */
export function requireAuth(jwtSecret: string, db: Db) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) return next(unauthorized('Missing bearer token'));
    try {
      const claims = verifyToken(token, jwtSecret);
      const { rows } = await db.query<{ role: string }>(
        'SELECT role FROM users WHERE id = $1 AND org_id = $2',
        [claims.userId, claims.orgId],
      );
      const user = rows[0];
      if (!user) return next(unauthorized('Your account no longer has access. Sign in again.'));
      req.auth = { ...claims, role: user.role === 'admin' ? 'admin' : 'member' };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.auth?.role !== 'admin') return next(forbidden('Admin role required'));
  next();
}
