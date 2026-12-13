import { describe, expect, it } from 'vitest';
import { dateInputToIso, formatCount, toDateInput } from './format';

describe('formatCount', () => {
  it('leaves small numbers as integers', () => {
    expect(formatCount(42)).toBe('42');
    expect(formatCount(0)).toBe('0');
  });

  it('abbreviates thousands and millions', () => {
    expect(formatCount(1234)).toBe('1.2K');
    expect(formatCount(1000)).toBe('1K');
    expect(formatCount(2_500_000)).toBe('2.5M');
  });

  it('handles non-finite input', () => {
    expect(formatCount(Number.NaN)).toBe('—');
  });
});

describe('date helpers', () => {
  it('round-trips a UTC date through the input format', () => {
    const iso = dateInputToIso('2026-03-04');
    expect(iso).toBe('2026-03-04T00:00:00.000Z');
    expect(toDateInput(new Date(iso))).toBe('2026-03-04');
  });
});
