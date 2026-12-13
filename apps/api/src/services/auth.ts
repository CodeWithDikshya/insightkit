import bcrypt from 'bcryptjs';
import type { Db } from '../db.js';
import { conflict, unauthorized } from '../lib/errors.js';
import type { AuthContext } from '../lib/tokens.js';

const BCRYPT_ROUNDS = 12;

export async function registerOrganization(
  db: Db,
  input: { orgName: string; email: string; password: string },
): Promise<AuthContext> {
  const existing = await db.query('SELECT 1 FROM users WHERE email = $1', [input.email]);
  if (existing.rowCount) throw conflict('Email is already registered');

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  // Create the org and its first admin atomically in one statement.
  const { rows } = await db.query<{ user_id: string; org_id: string }>(
    `WITH org AS (
       INSERT INTO organizations (name) VALUES ($1) RETURNING id
     ), usr AS (
       INSERT INTO users (org_id, email, password_hash, role)
       SELECT id, $2, $3, 'admin' FROM org
       RETURNING id, org_id
     )
     SELECT usr.id AS user_id, usr.org_id AS org_id FROM usr`,
    [input.orgName, input.email, passwordHash],
  );
  const row = rows[0];
  if (!row) throw new Error('Registration failed');

  return { userId: row.user_id, orgId: row.org_id, role: 'admin', email: input.email };
}

export async function authenticate(
  db: Db,
  input: { email: string; password: string },
): Promise<AuthContext> {
  const { rows } = await db.query<{
    id: string;
    org_id: string;
    role: 'admin' | 'member';
    password_hash: string;
  }>('SELECT id, org_id, role, password_hash FROM users WHERE email = $1', [input.email]);

  const user = rows[0];
  // Always run bcrypt so response timing does not reveal whether the email exists.
  const hash = user?.password_hash ?? '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv';
  const valid = await bcrypt.compare(input.password, hash);
  if (!user || !valid) throw unauthorized('Invalid email or password');

  return { userId: user.id, orgId: user.org_id, role: user.role, email: input.email };
}
