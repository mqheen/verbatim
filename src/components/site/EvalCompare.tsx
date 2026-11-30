import { compareSummaries, delta, sameSample, type CompareRow, type EvalSummary } from "@/lib/eval-summary";
import { formatCost } from "@/lib/run-status";

// "Before and after the prompt change": two real runs on the same contracts, side by side. Every
// number is read from eval/summary-baseline.json and eval/summary.json, and nothing is computed
// here except the difference between the two.

function show(v: number | null, kind: CompareRow["kind"]): string {
  if (v === null) return "n/a";
  if (kind === "percent") return `${(v * 100).toFixed(1)}%`;
  if (kind === "usd") return formatCost(v);
  if (kind === "seconds") return `${v.toFixed(1)}s`;
  return String(v);
}

function change(r: CompareRow): { text: string; word: "better" | "worse" | "same" | null } {
  const d = delta(r);
  if (d === null) return { text: "n/a", word: null };
  const eps = r.kind === "percent" ? 0.0005 : r.kind === "usd" ? 0.00005 : r.kind === "seconds" ? 0.05 : 0.5;
  const same = Math.abs(d) < eps;
  const sign = d > 0 ? "+" : d < 0 ? "-" : "";
  const mag = Math.abs(d);
  const text = same ? "no change" : r.kind === "percent" ? `${sign}${(mag * 100).toFixed(1)} pts` : r.kind === "usd" ? `${sign}${formatCost(mag)}` : r.kind === "seconds" ? `${sign}${mag.toFixed(1)}s` : `${sign}${mag}`;
  if (!r.better) return { text, word: null };
  if (same) return { text, word: "same" };
  return { text, word: (d > 0) === (r.better === "higher") ? "better" : "worse" };
}

export function EvalCompare({ before, after }: { before: EvalSummary; after: EvalSummary }) {
  const rows = compareSummaries(before, after);
  const fair = sameSample(before, after);
  return (
    <section className="mt-10" aria-labelledby="compare-h" data-eval-compare>
      <h2 id="compare-h" className="font-serif text-2xl font-medium">
        Before and after the prompt change
      </h2>
      <p className="mt-2 max-w-2xl text-sm text-ink-muted">
        The same {after.contracts} contracts and {after.questionsPerContract} questions, run twice with {after.model}. The only difference is one rule added to the prompt: quote the whole sentence or clause, even across line breaks. Both runs were scored the same way, after the quote check.
      </p>
      {!fair && <p className="mt-2 text-sm text-thrown-ink">These two runs did not cover the same contracts, so the difference is not a fair comparison.</p>}
      <div className="mt-4 overflow-x-auto border border-line bg-surface">
        <table className="w-full min-w-[30rem] text-left text-sm">
          <thead className="text-xs text-ink-muted">
            <tr>
              <th className="px-4 py-2 font-medium">Measure</th>
              <th className="px-4 py-2 text-right font-medium">Before ({before.date.slice(0, 10)})</th>
              <th className="px-4 py-2 text-right font-medium">After ({after.date.slice(0, 10)})</th>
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
                    {c.word && c.word !== "same" ? <span className="ml-1.5 font-sans text-xs text-ink-muted">({c.word})</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-2xl text-xs text-ink-muted">
        {after.contracts} contracts is a small sample, and the model is not perfectly repeatable, so small differences between two runs can be noise. The numbers above are exactly what the two runs measured. Seconds per contract include any network stalls during a run, so compare them with care.
      </p>
    </section>
  );
}
