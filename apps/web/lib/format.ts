/** Formats large counts compactly: 1234 -> "1.2K", 2500000 -> "2.5M". */
export function formatCount(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${trimZero(value / 1_000_000)}M`;
  if (abs >= 1_000) return `${trimZero(value / 1_000)}K`;
  return String(Math.round(value));
}

function trimZero(n: number): string {
  return n.toFixed(1).replace(/\.0$/, '');
}

/** Returns a YYYY-MM-DD string for an input[type=date], in UTC. */
export function toDateInput(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Converts a YYYY-MM-DD input value to an ISO timestamp at the start of that UTC day. */
export function dateInputToIso(value: string): string {
  return new Date(`${value}T00:00:00Z`).toISOString();
}
