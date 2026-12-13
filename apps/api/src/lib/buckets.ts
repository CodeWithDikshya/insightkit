export type Interval = 'hour' | 'day';

export interface Bucket {
  bucket: string; // ISO timestamp (UTC)
  count: number;
}

const STEP_MS: Record<Interval, number> = {
  hour: 60 * 60 * 1000,
  day: 24 * 60 * 60 * 1000,
};

/** Truncates a date to the start of its UTC hour or day. */
export function truncate(date: Date, interval: Interval): Date {
  const d = new Date(date.getTime());
  if (interval === 'hour') {
    d.setUTCMinutes(0, 0, 0);
  } else {
    d.setUTCHours(0, 0, 0, 0);
  }
  return d;
}

/**
 * Produces a continuous series from `from` (inclusive) to `to` (exclusive),
 * filling empty buckets with zero so charts show gaps honestly.
 */
export function fillGaps(
  rows: { bucket: Date; count: number }[],
  from: Date,
  to: Date,
  interval: Interval,
): Bucket[] {
  const counts = new Map<number, number>();
  for (const row of rows) {
    counts.set(truncate(row.bucket, interval).getTime(), row.count);
  }

  const step = STEP_MS[interval];
  const result: Bucket[] = [];
  for (let t = truncate(from, interval).getTime(); t < to.getTime(); t += step) {
    result.push({ bucket: new Date(t).toISOString(), count: counts.get(t) ?? 0 });
  }
  return result;
}
