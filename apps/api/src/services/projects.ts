import { randomBytes } from 'node:crypto';
import type { Db } from '../db.js';
import { notFound } from '../lib/errors.js';

export interface Project {
  id: string;
  name: string;
  apiKey: string;
  createdAt: string;
}

export function generateApiKey(): string {
  return `ik_${randomBytes(24).toString('hex')}`;
}

export async function listProjects(db: Db, orgId: string): Promise<Project[]> {
  const { rows } = await db.query(
    `SELECT id, name, api_key, created_at FROM projects
     WHERE org_id = $1 ORDER BY created_at DESC`,
    [orgId],
  );
  return rows.map(toProject);
}

export async function createProject(db: Db, orgId: string, name: string): Promise<Project> {
  const { rows } = await db.query(
    `INSERT INTO projects (org_id, name, api_key) VALUES ($1, $2, $3)
     RETURNING id, name, api_key, created_at`,
    [orgId, name, generateApiKey()],
  );
  return toProject(rows[0]);
}

/** Throws 404 (not 403) when the project is missing or belongs to another org. */
export async function assertProjectInOrg(db: Db, orgId: string, projectId: string): Promise<void> {
  const { rowCount } = await db.query('SELECT 1 FROM projects WHERE id = $1 AND org_id = $2', [
    projectId,
    orgId,
  ]);
  if (!rowCount) throw notFound('Project not found');
}

/** Resolves an ingestion API key to its project id, or null if unknown. */
export async function projectIdForApiKey(db: Db, apiKey: string): Promise<string | null> {
  const { rows } = await db.query('SELECT id FROM projects WHERE api_key = $1', [apiKey]);
  return rows[0]?.id ?? null;
}

function toProject(row: Record<string, unknown>): Project {
  return {
    id: String(row.id),
    name: String(row.name),
    apiKey: String(row.api_key),
    createdAt: new Date(row.created_at as string | Date).toISOString(),
  };
}
