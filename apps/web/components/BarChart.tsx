import { formatCount } from '../lib/format';

interface BarChartProps {
  data: { label: string; value: number }[];
  height?: number;
}

/** Dependency-free SVG bar chart. Accessible via a table fallback in the DOM. */
export function BarChart({ data, height = 220 }: BarChartProps) {
  const width = 800;
  const pad = { top: 16, right: 8, bottom: 28, left: 40 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...data.map((d) => d.value));
  const barW = data.length ? innerW / data.length : 0;

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Events over time">
        <line x1={pad.left} x2={width - pad.right} y1={pad.top + innerH} y2={pad.top + innerH} className="chart__axis" />
        <text x={pad.left - 6} y={pad.top + 4} textAnchor="end" className="chart__tick">
          {formatCount(max)}
        </text>
        {data.map((d, i) => {
          const h = (d.value / max) * innerH;
          const x = pad.left + i * barW + barW * 0.15;
          const y = pad.top + innerH - h;
          return (
            <g key={d.label}>
              <rect x={x} y={y} width={barW * 0.7} height={h} rx={2} className="chart__bar">
                <title>{`${d.label}: ${formatCount(d.value)}`}</title>
              </rect>
            </g>
          );
        })}
        {data.length > 0 ? (
          <>
            <text x={pad.left} y={height - 8} className="chart__tick">
              {data[0]?.label}
            </text>
            <text x={width - pad.right} y={height - 8} textAnchor="end" className="chart__tick">
              {data[data.length - 1]?.label}
            </text>
          </>
        ) : null}
      </svg>
      <details>
        <summary>View as table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Period</th>
              <th scope="col">Events</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.label}>
                <td>{d.label}</td>
                <td>{d.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
