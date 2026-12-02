"use client";

import { Download, FileJson, FileSpreadsheet, Plus, Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/components/ui/cn";
import { Popover } from "@/components/ui/Popover";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { STATUS_LABELS } from "@/lib/display";
import { pendingItems } from "@/lib/ask-more";
import { countStatuses, isFiltering, matchCount, type StatusCounts } from "@/lib/summary";
import { AskBar } from "./AskBar";
import { CompareView } from "./CompareView";
import { CountBar } from "./CountBar";
import { FilterBar } from "./FilterBar";
import type { ResultsPrefs } from "./useResultsPrefs";
import { buildGridModel } from "./gridModel";
import { Ledger } from "./Ledger";
import { MatrixView } from "./MatrixView";
import { ResultsList } from "./ResultsList";
import { ResultsTable } from "./ResultsTable";
import { ReplayButton } from "./ReplayPanel";
import { MoreMenu } from "./MoreMenu";
import { ShareDialog } from "./ShareDialog";
import { Button } from "@/components/ui/Button";
import { formatSavedDate } from "@/lib/saved-date";
import { creditFor } from "@/lib/samples";
import { SampleCreditLine } from "./SampleCreditLine";
import type { ViewOptions } from "./useViewOptions";
import { formatMs } from "@/lib/stage-timings";
import { formatCost } from "@/lib/run-status";
import { RunRowStatus } from "./RunRowStatus";
import { StageReadout } from "./StageReadout";
import type { DocumentReview } from "@/lib/types";
import type { ReviewSession } from "./useReviewSession";
import { FileText } from "lucide-react";

const countsLine = (review: DocumentReview) => {
  const c = countStatuses(review);
  return `${c.found} verified · ${c.not_found} not in doc · ${c.unsupported} thrown out`;
};

// The middle zone: counts, filters, notices, and the results view. On wide
// screens it fills the remaining height and the view scrolls on its own.
export function ResultsSection({
  session,
  fill,
  hoverId,
  onHover,
  inView,
  prefs,
  options,
  onCopyCitation,
  canCite,
  onNewReview,
}: {
  session: ReviewSession;
  fill: boolean;
  hoverId: string | null;
  onHover: (id: string | null) => void;
  inView: ReadonlySet<string>;
  prefs: ResultsPrefs;
  options: ViewOptions;
  onCopyCitation: () => void;
  canCite: boolean;
  onNewReview?: () => void; // on a phone the header has no room for it, so it sits beside Export and More
}) {
  const { emptyDocs, results, selected } = session;
  // What the answers on screen are read against: the questions they were made for. The checklist
  // in the setup panel can be edited or swapped afterwards without touching these.
  const items = session.resultItems;
  const editingItems = session.items;
  const { filter, setFilter, query, setQuery, setView, density, setDensity: pickDensity } = prefs;
  const [docChoice, setDocChoice] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const model = useMemo(
    () => buildGridModel(results, items, filter, query, selected, session.setSelected, session.files, { cancel: session.cancel, retry: session.retry }),
    [results, items, filter, query, selected, session.setSelected, session.files, session.cancel, session.retry],
  );
  const doneDocs = useMemo(() => Object.entries(results).flatMap(([name, r]) => (r.state === "done" ? [[name, r] as const] : [])), [results]);
  // Table, Matrix and Compare are for comparing documents, so they only exist with two or more.
  const view = doneDocs.length >= 2 ? prefs.view : "ledger";
  const pending = Object.entries(results).filter(([, r]) => r.state !== "done");
  const activeName = (selected && results[selected.file]?.state === "done" ? selected.file : null) ?? (docChoice && results[docChoice]?.state === "done" ? docChoice : null) ?? doneDocs[0]?.[0] ?? null;
  const active = activeName ? results[activeName] : undefined;
  const activeDone = active?.state === "done" ? active : null;

  const scoped = useMemo(() => (view === "ledger" ? doneDocs.filter(([n]) => n === activeName) : doneDocs), [view, doneDocs, activeName]);
  const counts = useMemo(
    () =>
      scoped.reduce<StatusCounts>(
        (acc, [, r]) => {
          const c = countStatuses(r.review);
          return { found: acc.found + c.found, not_found: acc.not_found + c.not_found, unsupported: acc.unsupported + c.unsupported };
        },
        { found: 0, not_found: 0, unsupported: 0 },
      ),
    [scoped],
  );
  const reviews = scoped.map(([, r]) => r.review);
  const firstFoundId = activeDone?.review.answers.find((a) => a.status === "found")?.itemId ?? null;

  const body =
    view === "ledger" ? (
      activeDone && activeName ? (
        <Ledger
          review={activeDone.review}
          items={items}
          pages={activeDone.pages}
          filter={filter}
          query={query}
          selectedId={selected?.file === activeName ? selected.itemId : null}
          hoverId={hoverId}
          inView={inView}
          onSelect={(itemId) => session.setSelected({ file: activeName, itemId })}
          onHover={onHover}
          anchorId={firstFoundId}
          onClearFilter={() => { setFilter("all"); setQuery(""); }}
        />
      ) : null
    ) : view === "compare" ? (
      <CompareView results={results} items={items} selected={selected} onSelect={(file, itemId) => session.setSelected({ file, itemId })} />
    ) : view === "matrix" ? (
      <MatrixView model={model} />
    ) : fill ? (
      <ResultsTable model={model} fill />
    ) : (
      <ResultsList model={model} />
    );

  return (
    <div data-density={density} className={fill ? "flex h-full min-h-0 flex-col px-5 pt-4 pb-4" : ""}>
      <SectionLabel
        index="02"
        id="results-title"
        right={
          <>
            {onNewReview && (
              <span className="sm:hidden">
                <Button size="sm" onClick={onNewReview} data-new-review>
                  <Plus className="h-3.5 w-3.5" aria-hidden /> New review
                </Button>
              </span>
            )}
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
                        className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-surface-2"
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
            <MoreMenu
              options={options}
              hasViewer={selected !== null}
              canReplay={activeDone !== null}
              onReplay={() => activeName && window.dispatchEvent(new CustomEvent("verbatim:replay", { detail: activeName }))}
              canCite={canCite}
              onCopyCitation={onCopyCitation}
              canClear={session.savedAt !== null}
              onClearSession={() => void session.clearSession()}
              onShare={session.reviewId ? () => setShareOpen(true) : undefined}
            />
          </>
        }
      >
        Results
      </SectionLabel>

      {session.reviewId && <ShareDialog open={shareOpen} onClose={() => setShareOpen(false)} reviewId={session.reviewId} />}

      {doneDocs.length > 0 && (
        <div className="mt-3">
          <CountBar counts={counts} filter={filter} onFilter={setFilter} />
          {isFiltering(filter, query) && (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border border-line bg-surface-2 px-3 py-1.5 text-xs text-ink" data-filter-status role="status">
              <span>
                Showing {matchCount(reviews, filter, query)} of {counts.found + counts.not_found + counts.unsupported} answers
                {filter !== "all" && <> · {STATUS_LABELS[filter]} only</>}
                {query.trim() !== "" && <> · search &ldquo;{query.trim()}&rdquo;</>}
              </span>
              <button type="button" className="font-medium text-verified-ink underline underline-offset-2" onClick={() => { setFilter("all"); setQuery(""); }}>
                Show all
              </button>
            </p>
          )}
        </div>
      )}

      {view === "ledger" && activeDone && (
        <div className="mt-2">
          {activeDone.stored ? (
            <p className="text-xs text-ink-muted" data-quiet-line data-stored>
              Saved in your history · kept until {formatSavedDate(activeDone.stored.expiresAt)}
            </p>
          ) : activeDone.saved ? (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted" data-quiet-line data-saved>
              <span>
                Saved from a real Claude run on {formatSavedDate(activeDone.saved.date)} · {formatCost(activeDone.review.usage.costUsd)}
              </span>
              {session.liveLocked ? (
                <span data-sign-in-to-run>Sign in to run it live.</span>
              ) : (
                <Button size="sm" className="h-7" onClick={() => session.runLive(activeName as string)} disabled={session.running}>
                  Run it live
                </Button>
              )}
            </p>
          ) : (
            <p className="text-xs text-ink-muted" data-quiet-line>
              {session.mock ? "Mock run" : "Run"} · {formatMs(activeDone.timings.totalMs)} · {session.mock ? "no cost" : formatCost(activeDone.review.usage.costUsd)}
            </p>
          )}
          {activeName && creditFor(activeName) && <SampleCreditLine credit={creditFor(activeName)!} className="mt-1.5" />}
          {options.showTimings && (
            <div className="mt-2">
              <StageReadout timings={activeDone.timings} usage={activeDone.review.usage} mock={session.mock} />
            </div>
          )}
          {activeName && <ReplayButton name={activeName} review={activeDone.review} pages={activeDone.pages} items={items} hideTrigger />}
        </div>
      )}

      {doneDocs.length > 0 && (
        <div className="mt-3">
          <AskBar locked={session.liveLocked} onAsk={session.ask} asking={session.asking} onCancel={session.cancelAsk} pendingCount={doneDocs.reduce((n, [, r]) => n + pendingItems(editingItems, r.review).length, 0) > 0 ? Math.max(...doneDocs.map(([, r]) => pendingItems(editingItems, r.review).length)) : 0} />
        </div>
      )}

      {(options.searchOpen || query.trim() !== "" || doneDocs.length >= 2) && (
        <div className="mt-3">
          <FilterBar
            query={query}
            onQuery={setQuery}
            view={view}
            onView={setView}
            density={density}
            onDensity={pickDensity}
            matches={matchCount(reviews, filter, query)}
            filtering={isFiltering(filter, query)}
            canCompare={doneDocs.length >= 2}
            searchOpen={options.searchOpen || query.trim() !== ""}
            showViews={doneDocs.length >= 2}
          />
        </div>
      )}
      {emptyDocs.length > 0 && (
        <div className="mt-3 border border-thrown/40 bg-thrown-soft px-3 py-2 text-sm text-thrown-ink">
          Every answer for{" "}
          {emptyDocs.map((n, i) => (
            <span key={n}>
              {i > 0 && ", "}
              <span className="font-medium">{n}</span>
            </span>
          ))}{" "}
          was &ldquo;{STATUS_LABELS.not_found}&rdquo;. The checklist may not fit {emptyDocs.length === 1 ? "this document" : "these documents"}. Try a different template or write your own questions.
        </div>
      )}
      {session.checklistChanged && (
        <p className="mt-2 text-xs text-ink-muted" data-checklist-changed>
          The checklist in the setup panel is not the one these answers were made with. The answers above are still for the questions that were asked. Run again to use the new checklist.
        </p>
      )}

      {view === "ledger" && (doneDocs.length > 1 || pending.length > 0) && (
        <div className="mt-3 border border-line bg-surface" aria-label="Documents">
          <ul className="divide-y divide-line">
            {Object.entries(results).map(([name, r]) => (
              <li key={name} className={cn("flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-2", name === activeName && "bg-verified-soft")}>
                {r.state === "done" ? (
                  <button type="button" onClick={() => setDocChoice(name)} aria-pressed={name === activeName} className="flex min-w-0 items-center gap-2 text-left text-sm font-medium">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden />
                    <span className="truncate">{name}</span>
                    <span className="label shrink-0 tabular-nums normal-case tracking-normal">{countsLine(r.review)}</span>
                  </button>
                ) : (
                  <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden />
                    <span className="truncate">{name}</span>
                  </span>
                )}
                {r.state !== "done" && <RunRowStatus result={r} file={model.fileFor(name)} onCancel={() => session.cancel(name)} onRetry={() => session.retry(name)} />}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={cn("mt-4 border", view === "ledger" ? "reg border-line bg-surface" : "border-transparent", fill && "flex min-h-0 flex-1 flex-col")}>
        <div className={cn(fill && "min-h-0 flex-1", fill && view === "ledger" && "overflow-y-auto")}>{body}</div>
      </div>
      <p className="mt-3 text-xs text-ink-muted">Not legal advice. Read the quoted passage yourself.</p>
    </div>
  );
}
