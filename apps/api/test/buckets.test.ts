import { describe, expect, it } from 'vitest';
import { fillGaps, truncate } from '../src/lib/buckets.js';

describe('truncate', () => {
  it('truncates to the start of the UTC day', () => {
    const d = truncate(new Date('2026-03-04T15:42:10Z'), 'day');
    expect(d.toISOString()).toBe('2026-03-04T00:00:00.000Z');
  });

  it('truncates to the start of the UTC hour', () => {
    const d = truncate(new Date('2026-03-04T15:42:10Z'), 'hour');
    expect(d.toISOString()).toBe('2026-03-04T15:00:00.000Z');
  });
});

describe('fillGaps', () => {
  it('zero-fills buckets that have no events', () => {
    const series = fillGaps(
      [{ bucket: new Date('2026-03-02T00:00:00Z'), count: 7 }],
      new Date('2026-03-01T12:00:00Z'),
      new Date('2026-03-04T00:00:00Z'),
      'day',
    );

    expect(series).toEqual([
      { bucket: '2026-03-01T00:00:00.000Z', count: 0 },
      { bucket: '2026-03-02T00:00:00.000Z', count: 7 },
      { bucket: '2026-03-03T00:00:00.000Z', count: 0 },
    ]);
  });

  it('returns an empty series for an empty range', () => {
    const t = new Date('2026-03-01T00:00:00Z');
    expect(fillGaps([], t, t, 'hour')).toEqual([]);
  });

  it('steps hourly when asked', () => {
    const series = fillGaps(
      [],
      new Date('2026-03-01T00:00:00Z'),
      new Date('2026-03-01T03:00:00Z'),
      'hour',
    );
    expect(series.map((s) => s.bucket)).toEqual([
      '2026-03-01T00:00:00.000Z',
      '2026-03-01T01:00:00.000Z',
      '2026-03-01T02:00:00.000Z',
    ]);
  });
});
