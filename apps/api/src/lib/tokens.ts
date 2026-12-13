import jwt from 'jsonwebtoken';
import { unauthorized } from './errors.js';

export interface AuthContext {
  userId: string;
  orgId: string;
  role: 'admin' | 'member';
  email: string;
}

export function signToken(ctx: AuthContext, secret: string, expiresIn: string): string {
  return jwt.sign(
    { sub: ctx.userId, org: ctx.orgId, role: ctx.role, email: ctx.email },
    secret,
    { expiresIn: expiresIn as jwt.SignOptions['expiresIn'], algorithm: 'HS256' },
  );
}

export function verifyToken(token: string, secret: string): AuthContext {
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    if (typeof payload.sub !== 'string' || typeof payload.org !== 'string') {
      throw unauthorized('Malformed token');
    }
    return {
      userId: payload.sub,
      orgId: payload.org,
      role: payload.role === 'admin' ? 'admin' : 'member',
      email: String(payload.email ?? ''),
    };
  } catch {
    throw unauthorized('Invalid or expired token');
  }
}
