import { formatCount } from '../lib/format';

interface KpiCardProps {
  label: string;
  value: number;
  hint?: string;
}

export function KpiCard({ label, value, hint }: KpiCardProps) {
  return (
    <section className="kpi" aria-label={label}>
      <p className="kpi__label">{label}</p>
      <p className="kpi__value">{formatCount(value)}</p>
      {hint ? <p className="kpi__hint">{hint}</p> : null}
    </section>
  );
}
