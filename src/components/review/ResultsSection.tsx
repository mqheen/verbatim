"use client";

import { Download, FileJson, FileSpreadsheet, Printer } from "lucide-react";
import { Popover } from "@/components/ui/Popover";
import { useMemo, useState } from "react";
import { STATUS_LABELS } from "@/lib/display";
import { countStatuses, matchCount, type StatusCounts, type StatusFilter } from "@/lib/summary";
import { FilterBar, type ResultsView } from "./FilterBar";
import { buildGridModel } from "./gridModel";
import { Legend } from "./Legend";
import { MatrixView } from "./MatrixView";
import { ResultsList } from "./ResultsList";
import { ResultsTable } from "./ResultsTable";
import type { ReviewSession } from "./useReviewSession";

// The middle zone: toolbar, filters, notices, and the results view. On wide
// screens it fills the remaining height and the view scrolls on its own.
export function ResultsSection({ session, fill }: { session: ReviewSession; fill: boolean }) {
  const { emptyDocs, results, items, selected } = session;
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<ResultsView>("table");

  const model = useMemo(
    () => buildGridModel(results, items, filter, query, selected, session.setSelected, session.files, { cancel: session.cancel, retry: session.retry }),
    [results, items, filter, query, selected, session.setSelected, session.files, session.cancel, session.retry],
  );
  const reviews = useMemo(() => Object.values(results).flatMap((r) => (r.state === "done" ? [r.review] : [])), [results]);
  const counts = useMemo(
    () =>
      reviews.reduce<StatusCounts>(
        (acc, r) => {
          const c = countStatuses(r);
          return { found: acc.found + c.found, not_found: acc.not_found + c.not_found, unsupported: acc.unsupported + c.unsupported };
        },
        { found: 0, not_found: 0, unsupported: 0 },
      ),
    [reviews],
  );

  const body = view === "matrix" ? <MatrixView model={model} /> : fill ? <ResultsTable model={model} fill /> : <ResultsList model={model} />;

  return (
    <div className={fill ? "flex h-full min-h-0 flex-col px-5 pt-4 pb-4" : ""}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="results-title" className="font-serif text-xl font-medium">
          Results
        </h2>
        <Popover
          label={
            <>
              <Download className="h-3.5 w-3.5" aria-hidden /> Export
            </>
          }
          buttonProps={{ size: "sm", "aria-label": "Export results" }}
          panelClassName="w-60"
        >
          {(close) => (
            <ul className="text-sm">
              {[
                { icon: FileSpreadsheet, label: "CSV (spreadsheet)", run: session.exportCsv },
                { icon: FileJson, label: "JSON (full results)", run: session.exportJson },
                { icon: Printer, label: "Printable report", run: session.printReport },
              ].map(({ icon: Icon, label, run }) => (
                <li key={label}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left hover:bg-surface-2"
                    onClick={() => {
                      close();
                      run();
                    }}
                  >
                    <Icon className="h-4 w-4 text-ink-muted" aria-hidden /> {label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Popover>
      </div>

      <div className="mt-3">
        <FilterBar
          filter={filter}
          onFilter={setFilter}
          query={query}
          onQuery={setQuery}
          view={view}
          onView={setView}
          counts={counts}
          matches={matchCount(reviews, filter, query)}
          showViewToggle
        />
      </div>
      <div className="mt-2.5">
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

      <div className={fill ? "mt-3 min-h-0 flex-1" : "mt-3"}>{body}</div>
    </div>
  );
}
