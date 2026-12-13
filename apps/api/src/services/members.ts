import bcrypt from 'bcryptjs';
import type { Db } from '../db.js';
import { badRequest, conflict, notFound, unauthorized } from '../lib/errors.js';

const BCRYPT_ROUNDS = 12;

export type Role = 'admin' | 'member';

export interface Member {
  id: string;
  email: string;
  role: Role;
  createdAt: string;
}

function toMember(row: Record<string, unknown>): Member {
  return {
    id: String(row.id),
    email: String(row.email),
    role: row.role === 'admin' ? 'admin' : 'member',
    createdAt: new Date(row.created_at as string | Date).toISOString(),
  };
}

export async function listMembers(db: Db, orgId: string): Promise<Member[]> {
  const { rows } = await db.query(
    `SELECT id, email, role, created_at FROM users WHERE org_id = $1 ORDER BY created_at ASC`,
    [orgId],
  );
  return rows.map(toMember);
}

/** Adds a user to the caller's organization with an initial password the admin shares with them. */
export async function addMember(
  db: Db,
  orgId: string,
  input: { email: string; password: string; role: Role },
): Promise<Member> {
  const existing = await db.query('SELECT 1 FROM users WHERE email = $1', [input.email]);
  if (existing.rowCount) throw conflict('Email is already registered');

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const { rows } = await db.query(
    `INSERT INTO users (org_id, email, password_hash, role) VALUES ($1, $2, $3, $4)
     RETURNING id, email, role, created_at`,
    [orgId, input.email, passwordHash, input.role],
  );
  return toMember(rows[0]);
}

async function adminCount(db: Db, orgId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM users WHERE org_id = $1 AND role = 'admin'`,
    [orgId],
  );
  return rows[0]?.n ?? 0;
}

async function findMember(db: Db, orgId: string, userId: string): Promise<Member> {
  const { rows } = await db.query(
    `SELECT id, email, role, created_at FROM users WHERE id = $1 AND org_id = $2`,
    [userId, orgId],
  );
  // 404 (not 403) for users in other orgs, matching project isolation.
  if (!rows[0]) throw notFound('Member not found');
  return toMember(rows[0]);
}

/** Changes a member's role. An organization always keeps at least one admin. */
export async function updateMemberRole(db: Db, orgId: string, userId: string, role: Role): Promise<Member> {
  const member = await findMember(db, orgId, userId);
  if (member.role === 'admin' && role !== 'admin' && (await adminCount(db, orgId)) <= 1) {
    throw badRequest('An organization needs at least one admin');
  }
  const { rows } = await db.query(
    `UPDATE users SET role = $3 WHERE id = $1 AND org_id = $2 RETURNING id, email, role, created_at`,
    [userId, orgId, role],
  );
  return toMember(rows[0]);
}

export async function removeMember(db: Db, orgId: string, actingUserId: string, userId: string): Promise<void> {
  if (userId === actingUserId) throw badRequest('You cannot remove yourself');
  const member = await findMember(db, orgId, userId);
  if (member.role === 'admin' && (await adminCount(db, orgId)) <= 1) {
    throw badRequest('An organization needs at least one admin');
  }
  await db.query('DELETE FROM users WHERE id = $1 AND org_id = $2', [userId, orgId]);
}

/** Lets any signed-in user change their own password. */
export async function changePassword(
  db: Db,
  userId: string,
  input: { currentPassword: string; newPassword: string },
): Promise<void> {
  const { rows } = await db.query<{ password_hash: string }>(
    'SELECT password_hash FROM users WHERE id = $1',
    [userId],
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(input.currentPassword, user.password_hash))) {
    throw unauthorized('Current password is incorrect');
  }
  const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
  await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, passwordHash]);
}
