import { chartRows, type EvalSummary } from "@/lib/eval-summary";

// Precision, recall and F1 after the quote check vs the model's raw claims, as
// grouped bars on one 0 to 100 axis. Values are written on the bars, and there
// is a table version below, so no value depends on color alone. Colors come
// from the chart palette in globals.css (.viz-root).

const W = 640;
const H = 300;
const M = { top: 16, right: 12, bottom: 44, left: 56 };
const plotW = W - M.left - M.right;
const plotH = H - M.top - M.bottom;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const y = (v: number) => M.top + plotH * (1 - v);

// A bar with a rounded top and a flat bottom, sitting on the baseline.
function barPath(x: number, w: number, v: number) {
  const top = y(v);
  const h = M.top + plotH - top;
  const r = Math.min(4, w / 2, h);
  return `M${x},${M.top + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${M.top + plotH} Z`;
}

export function EvalChart({ summary }: { summary: EvalSummary }) {
  const rows = chartRows(summary);
  const groupW = plotW / rows.length;
  const barW = 40;
  const gap = 2;
  const series = [
    { name: "After the quote check", color: "var(--series-1)", pick: (r: (typeof rows)[number]) => r.verified },
    { name: "Model's claims, before the check", color: "var(--series-2)", pick: (r: (typeof rows)[number]) => r.claimed },
  ];
  return (
    <figure className="viz-root rounded-lg border border-line bg-surface p-4">
      <figcaption className="font-serif text-lg font-medium">Does the answer match the lawyers&apos; labels?</figcaption>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {series.map((s) => (
          <li key={s.name} className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: s.color }} aria-hidden />
            {s.name}
          </li>
        ))}
      </ul>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Grouped bar chart of precision, recall and F1, after the quote check and before it. The same numbers are in the table below." className="mt-3 h-auto w-full">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={t === 0 ? 1.5 : 1} />
            <text x={M.left - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize="13" fill="var(--text-secondary)">
              {pct(t)}
            </text>
          </g>
        ))}
        <text transform={`translate(12 ${M.top + plotH / 2}) rotate(-90)`} textAnchor="middle" fontSize="13" fill="var(--text-secondary)">
          Share of cases
        </text>
        {rows.map((r, i) => {
          const cx = M.left + groupW * i + groupW / 2;
          return (
            <g key={r.key}>
              {series.map((s, j) => {
                const v = s.pick(r);
                const x = cx - barW - gap / 2 + j * (barW + gap);
                return (
                  <g key={s.name}>
                    {v !== null && v > 0 && (
                      <path d={barPath(x, barW, v)} fill={s.color}>
                        <title>{`${r.label}, ${s.name}: ${pct(v)}`}</title>
                      </path>
                    )}
                    <text x={x + barW / 2} y={v === null ? y(0) - 6 : y(v) - 6} textAnchor="middle" fontSize="14" fontWeight="500" fill="var(--text-primary)">
                      {v === null ? "n/a" : pct(v)}
                    </text>
                  </g>
                );
              })}
              <text x={cx} y={H - 18} textAnchor="middle" fontSize="14" fill="var(--text-primary)">
                {r.label}
              </text>
            </g>
          );
        })}
      </svg>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-ink-muted">Show as a table</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead className="text-ink-muted">
            <tr>
              <th className="py-1 font-medium">Measure</th>
              <th className="py-1 text-right font-medium">After the check</th>
              <th className="py-1 text-right font-medium">Before the check</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-line">
                <td className="py-1">{r.label}</td>
                <td className="py-1 text-right">{r.verified === null ? "n/a" : pct(r.verified)}</td>
                <td className="py-1 text-right">{r.claimed === null ? "n/a" : pct(r.claimed)}</td>
              </tr>
            ))}
            <tr className="border-t border-line text-ink-muted">
              <td className="py-1">Counts (TP / FP / FN / TN)</td>
              <td className="py-1 text-right">{`${summary.verified.tp} / ${summary.verified.fp} / ${summary.verified.fn} / ${summary.verified.tn}`}</td>
              <td className="py-1 text-right">{`${summary.claimed.tp} / ${summary.claimed.fp} / ${summary.claimed.fn} / ${summary.claimed.tn}`}</td>
            </tr>
          </tbody>
        </table>
      </details>
    </figure>
  );
}
