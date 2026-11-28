import { Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { STATUS_LABELS } from "@/lib/display";
import { Legend } from "./Legend";
import { ResultsTable } from "./ResultsTable";
import type { ReviewSession } from "./useReviewSession";

// The middle zone: a toolbar, notices, and the table. On wide screens the
// table fills the remaining height and scrolls on its own.
export function ResultsSection({ session, fill }: { session: ReviewSession; fill: boolean }) {
  const { emptyDocs } = session;
  return (
    <div className={fill ? "flex h-full min-h-0 flex-col px-5 pt-4 pb-4" : ""}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="results-title" className="font-serif text-xl font-medium">
          Results
        </h2>
        <Button size="sm" onClick={session.exportCsv}>
          <Download className="h-3.5 w-3.5" aria-hidden /> Export CSV
        </Button>
      </div>
      <div className="mt-2">
        <Legend />
      </div>

      {session.mock && (
        <p className="mt-3 rounded-md border border-thrown/40 bg-thrown-soft px-3 py-1.5 text-xs text-thrown-ink">
          Mock mode: answers come from a keyword matcher, not Claude. Use it only to try the interface.
        </p>
      )}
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

      <div className={fill ? "mt-3 min-h-0 flex-1" : "mt-3"}>
        <ResultsTable session={session} fill={fill} />
      </div>
    </div>
  );
}
