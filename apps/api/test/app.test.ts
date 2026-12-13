import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { Db } from '../src/db.js';
import { signToken } from '../src/lib/tokens.js';

const SECRET = 'test-secret-that-is-long-enough-1234567890';

/** Users the fake database knows about for session checks: userId -> current role. */
const USERS: Record<string, 'admin' | 'member'> = { u1: 'admin', u2: 'member' };

/**
 * A fake Db whose responses are controlled per test. The session lookup done by requireAuth is
 * answered from USERS (in org o1) so each test only handles the queries it cares about.
 */
function fakeDb(handler: (sql: string, params?: unknown[]) => { rows: unknown[]; rowCount: number }) {
  const query = vi.fn(async (sql: string, params?: unknown[]) => {
    if (sql.startsWith('SELECT role FROM users WHERE id = $1 AND org_id = $2')) {
      const role = params?.[1] === 'o1' ? USERS[String(params?.[0])] : undefined;
      return role ? { rows: [{ role }], rowCount: 1 } : { rows: [], rowCount: 0 };
    }
    return handler(sql, params);
  });
  return { query } as unknown as Db & { query: typeof query };
}

function makeApp(db: Db) {
  return createApp({
    db,
    jwtSecret: SECRET,
    jwtExpiresIn: '1h',
    corsOrigin: 'http://localhost:3000',
  });
}

const adminToken = signToken(
  { userId: 'u1', orgId: 'o1', role: 'admin', email: 'a@example.com' },
  SECRET,
  '1h',
);

describe('health', () => {
  it('returns ok', async () => {
    const res = await request(makeApp(fakeDb(() => ({ rows: [], rowCount: 0 })))).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('auth', () => {
  it('rejects protected routes without a token', async () => {
    const res = await request(makeApp(fakeDb(() => ({ rows: [], rowCount: 0 })))).get(
      '/api/v1/projects',
    );
    expect(res.status).toBe(401);
  });

  it('rejects a tampered token', async () => {
    const res = await request(makeApp(fakeDb(() => ({ rows: [], rowCount: 0 }))))
      .get('/api/v1/projects')
      .set('Authorization', `Bearer ${adminToken}x`);
    expect(res.status).toBe(401);
  });

  it('returns 401 for unknown email or wrong password without revealing which', async () => {
    const db = fakeDb(() => ({ rows: [], rowCount: 0 }));
    const res = await request(makeApp(db))
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'Whatever123' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  it('validates registration input', async () => {
    const res = await request(makeApp(fakeDb(() => ({ rows: [], rowCount: 0 }))))
      .post('/api/v1/auth/register')
      .send({ orgName: 'A', email: 'not-an-email', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.details.length).toBeGreaterThan(0);
  });
});

describe('ingestion', () => {
  it('rejects an unknown API key', async () => {
    const res = await request(makeApp(fakeDb(() => ({ rows: [], rowCount: 0 }))))
      .post('/api/v1/ingest/events')
      .set('X-Api-Key', 'ik_bogus')
      .send({ events: [{ name: 'signup' }] });
    expect(res.status).toBe(401);
  });

  it('accepts a valid batch for a known key', async () => {
    const db = fakeDb((sql) => {
      if (sql.includes('FROM projects')) return { rows: [{ id: 'p1' }], rowCount: 1 };
      return { rows: [], rowCount: 2 };
    });
    const res = await request(makeApp(db))
      .post('/api/v1/ingest/events')
      .set('X-Api-Key', 'ik_good')
      .send({ events: [{ name: 'signup', userRef: 'u-1' }, { name: 'login' }] });
    expect(res.status).toBe(202);
    expect(res.body.accepted).toBe(2);
  });

  it('rejects oversized batches', async () => {
    const events = Array.from({ length: 501 }, () => ({ name: 'x' }));
    const res = await request(makeApp(fakeDb(() => ({ rows: [{ id: 'p1' }], rowCount: 1 }))))
      .post('/api/v1/ingest/events')
      .set('X-Api-Key', 'ik_good')
      .send({ events });
    expect(res.status).toBe(400);
  });
});

describe('analytics', () => {
  it('404s when the project belongs to another org', async () => {
    const db = fakeDb(() => ({ rows: [], rowCount: 0 }));
    const res = await request(makeApp(db))
      .get('/api/v1/analytics/summary')
      .query({ projectId: '11111111-1111-4111-8111-111111111111' })
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
  });

  it('rejects ranges longer than 366 days', async () => {
    const res = await request(makeApp(fakeDb(() => ({ rows: [], rowCount: 0 }))))
      .get('/api/v1/analytics/timeseries')
      .query({
        projectId: '11111111-1111-4111-8111-111111111111',
        from: '2024-01-01',
        to: '2026-01-01',
      })
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(400);
  });
});

describe('admin-only routes', () => {
  it('forbids project creation for members', async () => {
    const memberToken = signToken(
      { userId: 'u2', orgId: 'o1', role: 'member', email: 'm@example.com' },
      SECRET,
      '1h',
    );
    const res = await request(makeApp(fakeDb(() => ({ rows: [], rowCount: 0 }))))
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ name: 'Web' });
    expect(res.status).toBe(403);
  });
});

describe('database conflicts', () => {
  it('maps a unique violation on email to 409 instead of 500', async () => {
    const db = fakeDb((sql) => {
      if (sql.startsWith('SELECT 1 FROM users')) return { rows: [], rowCount: 0 };
      // A concurrent registration won the race between the check and the insert.
      throw Object.assign(new Error('duplicate key'), { code: '23505', constraint: 'users_email_key' });
    });
    const res = await request(makeApp(db))
      .post('/api/v1/auth/register')
      .send({ orgName: 'Acme', email: 'race@example.com', password: 'GoodPassword123' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Email is already registered');
  });
});

describe('sessions follow the database, not the token', () => {
  it('rejects a token for a user who was removed', async () => {
    const goneToken = signToken({ userId: 'u-removed', orgId: 'o1', role: 'admin', email: 'x@example.com' }, SECRET, '1h');
    const res = await request(makeApp(fakeDb(() => ({ rows: [], rowCount: 0 }))))
      .get('/api/v1/projects')
      .set('Authorization', `Bearer ${goneToken}`);
    expect(res.status).toBe(401);
  });

  it('uses the current role: a demoted admin token cannot create projects', async () => {
    // u2 is a member in the database, even though this token still says admin.
    const staleToken = signToken({ userId: 'u2', orgId: 'o1', role: 'admin', email: 'm@example.com' }, SECRET, '1h');
    const res = await request(makeApp(fakeDb(() => ({ rows: [], rowCount: 0 }))))
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${staleToken}`)
      .send({ name: 'Web' });
    expect(res.status).toBe(403);
  });
});

describe('members', () => {
  const memberToken = signToken({ userId: 'u2', orgId: 'o1', role: 'member', email: 'm@example.com' }, SECRET, '1h');
  const otherId = '22222222-2222-4222-8222-222222222222';

  it('forbids members from adding teammates', async () => {
    const res = await request(makeApp(fakeDb(() => ({ rows: [], rowCount: 0 }))))
      .post('/api/v1/members')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ email: 'new@example.com', password: 'GoodPassword123' });
    expect(res.status).toBe(403);
  });

  it('lets an admin add a member with a strong initial password', async () => {
    const db = fakeDb((sql) => {
      if (sql.startsWith('SELECT 1 FROM users')) return { rows: [], rowCount: 0 };
      if (sql.startsWith('INSERT INTO users')) {
        return {
          rows: [{ id: otherId, email: 'new@example.com', role: 'member', created_at: new Date() }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    });
    const weak = await request(makeApp(db))
      .post('/api/v1/members')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'new@example.com', password: 'short' });
    expect(weak.status).toBe(400);

    const res = await request(makeApp(db))
      .post('/api/v1/members')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'New@Example.com', password: 'GoodPassword123' });
    expect(res.status).toBe(201);
    expect(res.body.member).toMatchObject({ email: 'new@example.com', role: 'member' });
    expect(JSON.stringify(res.body)).not.toContain('password');
  });

  it('404s for a member in another organization', async () => {
    const res = await request(makeApp(fakeDb(() => ({ rows: [], rowCount: 0 }))))
      .patch(`/api/v1/members/${otherId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'admin' });
    expect(res.status).toBe(404);
  });

  it('keeps at least one admin', async () => {
    const db = fakeDb((sql) => {
      if (sql.includes('FROM users WHERE id = $1 AND org_id = $2')) {
        return { rows: [{ id: otherId, email: 'a2@example.com', role: 'admin', created_at: new Date() }], rowCount: 1 };
      }
      if (sql.includes('COUNT(*)')) return { rows: [{ n: 1 }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    });
    const res = await request(makeApp(db))
      .patch(`/api/v1/members/${otherId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'member' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('An organization needs at least one admin');
  });

  it('does not let an admin remove themselves', async () => {
    const selfToken = signToken(
      { userId: '33333333-3333-4333-8333-333333333333', orgId: 'o1', role: 'admin', email: 'a@example.com' },
      SECRET,
      '1h',
    );
    USERS['33333333-3333-4333-8333-333333333333'] = 'admin';
    const res = await request(makeApp(fakeDb(() => ({ rows: [], rowCount: 0 }))))
      .delete('/api/v1/members/33333333-3333-4333-8333-333333333333')
      .set('Authorization', `Bearer ${selfToken}`);
    expect(res.status).toBe(400);
  });
});

describe('change password', () => {
  it('requires the current password', async () => {
    const db = fakeDb((sql) => {
      if (sql.startsWith('SELECT password_hash')) {
        // bcrypt hash of a different password
        return { rows: [{ password_hash: '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
    const res = await request(makeApp(db))
      .post('/api/v1/auth/password')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ currentPassword: 'WrongPassword1', newPassword: 'BrandNewPass123' });
    expect(res.status).toBe(401);
  });
});
