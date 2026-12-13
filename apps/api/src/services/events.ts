import type { Db } from '../db.js';
import { assertProjectInOrg } from './projects.js';
import { fillGaps, type Bucket, type Interval } from '../lib/buckets.js';

export interface IncomingEvent {
  name: string;
  userRef?: string | undefined;
  properties?: Record<string, unknown> | undefined;
  occurredAt?: Date | undefined;
}

/** Inserts a batch in one round trip. Events are passed as a single JSON array. */
export async function ingestEvents(
  db: Db,
  projectId: string,
  events: IncomingEvent[],
): Promise<number> {
  const payload = JSON.stringify(
    events.map((e) => ({
      name: e.name,
      userRef: e.userRef ?? null,
      properties: e.properties ?? {},
      occurredAt: e.occurredAt?.toISOString() ?? null,
    })),
  );

  const { rowCount } = await db.query(
    `INSERT INTO events (project_id, name, user_ref, properties, occurred_at)
     SELECT $1, e->>'name', e->>'userRef', COALESCE(e->'properties', '{}'::jsonb),
            COALESCE((e->>'occurredAt')::timestamptz, now())
     FROM jsonb_array_elements($2::jsonb) AS e`,
    [projectId, payload],
  );
  return rowCount ?? 0;
}

export interface Range {
  from: Date;
  to: Date;
}

export async function getSummary(db: Db, orgId: string, projectId: string, range: Range) {
  await assertProjectInOrg(db, orgId, projectId);

  const totals = await db.query<{ total_events: number; unique_users: number }>(
    `SELECT COUNT(*)::int AS total_events,
            COUNT(DISTINCT user_ref)::int AS unique_users
     FROM events
     WHERE project_id = $1 AND occurred_at >= $2 AND occurred_at < $3`,
    [projectId, range.from, range.to],
  );

  const top = await db.query<{ name: string; count: number }>(
    `SELECT name, COUNT(*)::int AS count
     FROM events
     WHERE project_id = $1 AND occurred_at >= $2 AND occurred_at < $3
     GROUP BY name
     ORDER BY count DESC, name ASC
     LIMIT 10`,
    [projectId, range.from, range.to],
  );

  const t = totals.rows[0] ?? { total_events: 0, unique_users: 0 };
  return {
    totalEvents: t.total_events,
    uniqueUsers: t.unique_users,
    topEvents: top.rows,
  };
}

export async function getTimeseries(
  db: Db,
  orgId: string,
  projectId: string,
  range: Range,
  interval: Interval,
): Promise<Bucket[]> {
  await assertProjectInOrg(db, orgId, projectId);

  // `interval` is validated against an enum upstream, so passing it as a bound parameter is safe.
  // Truncate in UTC explicitly: the default uses the server's TimeZone setting, which on a local
  // install is often not UTC and would shift buckets away from the UTC days the API reports.
  const { rows } = await db.query<{ bucket: Date; count: number }>(
    `SELECT date_trunc($4, occurred_at, 'UTC') AS bucket, COUNT(*)::int AS count
     FROM events
     WHERE project_id = $1 AND occurred_at >= $2 AND occurred_at < $3
     GROUP BY bucket
     ORDER BY bucket`,
    [projectId, range.from, range.to, interval],
  );

  return fillGaps(rows, range.from, range.to, interval);
}
