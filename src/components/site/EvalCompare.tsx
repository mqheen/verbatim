import type { ReactNode } from "react";
import { delta, type CompareRow } from "@/lib/eval-summary";
import { formatCost } from "@/lib/run-status";

// A table that sets two real runs side by side. Every number is read from a summary file in
// eval/, and nothing is computed here except the difference between the two.

function show(v: number | null, kind: CompareRow["kind"]): string {
  if (v === null) return "n/a";
  if (kind === "percent") return `${(v * 100).toFixed(1)}%`;
  if (kind === "usd") return formatCost(v);
  if (kind === "seconds") return `${v.toFixed(1)}s`;
  return String(v);
}

function change(r: CompareRow): { text: string; word: "better" | "worse" | null } {
  const d = delta(r);
  if (d === null) return { text: "n/a", word: null };
  const eps = r.kind === "percent" ? 0.0005 : r.kind === "usd" ? 0.00005 : r.kind === "seconds" ? 0.05 : 0.5;
  const same = Math.abs(d) < eps;
  const sign = d > 0 ? "+" : "-";
  const mag = Math.abs(d);
  const text = same ? "no change" : r.kind === "percent" ? `${sign}${(mag * 100).toFixed(1)} pts` : r.kind === "usd" ? `${sign}${formatCost(mag)}` : r.kind === "seconds" ? `${sign}${mag.toFixed(1)}s` : `${sign}${mag}`;
  if (!r.better || same) return { text, word: null };
  return { text, word: d > 0 === (r.better === "higher") ? "better" : "worse" };
}

export function EvalCompare({
  id,
  heading,
  intro,
  rows,
  beforeLabel,
  afterLabel,
  warning,
  footnote,
  tag,
}: {
  id: string;
  heading: string;
  intro: ReactNode;
  rows: CompareRow[];
  beforeLabel: string;
  afterLabel: string;
  warning?: string;
  footnote?: ReactNode;
  tag: "data-eval-compare" | "data-eval-models";
}) {
  const marker = { [tag]: true };
  return (
    <section className="mt-10" aria-labelledby={id} {...marker}>
      <h2 id={id} className="font-serif text-2xl font-medium">
        {heading}
      </h2>
      <div className="mt-2 max-w-2xl text-sm text-ink-muted">{intro}</div>
      {warning && <p className="mt-2 text-sm text-thrown-ink">{warning}</p>}
      <div className="mt-4 overflow-x-auto border border-line bg-surface">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="text-xs text-ink-muted">
            <tr>
              <th className="px-4 py-2 font-medium">Measure</th>
              <th className="px-4 py-2 text-right font-medium">{beforeLabel}</th>
              <th className="px-4 py-2 text-right font-medium">{afterLabel}</th>
              <th className="px-4 py-2 text-right font-medium">Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const c = change(r);
              return (
                <tr key={r.key} className="border-t border-line">
                  <th scope="row" className="px-4 py-2 font-normal">
                    {r.label}
                  </th>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">{show(r.before, r.kind)}</td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">{show(r.after, r.kind)}</td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {c.text}
                    {c.word ? <span className="ml-1.5 font-sans text-xs text-ink-muted">({c.word})</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {footnote && <div className="mt-3 max-w-2xl text-xs text-ink-muted">{footnote}</div>}
    </section>
  );
}
