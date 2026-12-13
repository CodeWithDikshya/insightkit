import { Pool } from 'pg';

export type Db = Pick<Pool, 'query'>;

export function createPool(connectionString: string): Pool {
  const pool = new Pool({ connectionString, max: 10, idleTimeoutMillis: 30_000 });
  pool.on('error', (err) => {
    // An idle client errored (e.g. the server restarted). The pool discards it.
    console.error('Unexpected Postgres pool error', err);
  });
  return pool;
}
