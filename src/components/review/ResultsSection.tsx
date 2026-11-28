import { Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { STATUS_LABELS } from "@/lib/display";
import { Legend } from "./Legend";
import { ResultsTable } from "./ResultsTable";
import type { ReviewSession } from "./useReviewSession";

export function ResultsSection({ session }: { session: ReviewSession }) {
  const { totals, emptyDocs } = session;
  return (
    <section className="mt-8" aria-labelledby="results-title">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="results-title" className="font-serif text-xl font-medium">
          Results
        </h2>
        <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted tabular-nums">
          <span>{totals.found} verified answers</span>
          <span>{totals.unsupported} thrown out (quote not in document)</span>
          <span>{totals.tokens.toLocaleString()} tokens</span>
          <span>{totals.priced ? `$${totals.cost.toFixed(4)}` : "cost n/a"}</span>
          <span>{(totals.ms / 1000).toFixed(1)}s model time</span>
          <Button size="sm" onClick={session.exportCsv}>
            <Download className="h-3.5 w-3.5" aria-hidden /> Export CSV
          </Button>
        </div>
      </div>

      <Legend />
      <div className="mt-3">
        <ResultsTable session={session} />
      </div>

      {emptyDocs.length > 0 && (
        <div className="mt-3 rounded-md border border-thrown/40 bg-thrown-soft px-3 py-2 text-sm text-thrown-ink">
          Every answer for{" "}
          {emptyDocs.map((n, i) => (
            <span key={n}>
              {i > 0 && ", "}
              <span className="font-medium">{n}</span>
            </span>
          ))}{" "}
          was &ldquo;{STATUS_LABELS.not_found}&rdquo;. The checklist may not fit {emptyDocs.length === 1 ? "this document" : "these documents"}. Try a different
          template or write your own questions.
        </div>
      )}
      {session.checklistChanged && <p className="mt-2 text-xs text-ink-muted">You edited the checklist after running. Run again to fill in new questions.</p>}
    </section>
  );
}
