"use client";

import { ArrowLeft, ChevronLeft, ChevronRight, Copy, StickyNote, X } from "lucide-react";
import { useCallback, useMemo, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { copyText } from "@/lib/clipboard";
import { citation, showExplanation, STATUS_LABELS } from "@/lib/display";
import { answerPosition, stepAnswer } from "@/lib/answer-nav";
import { buildHighlights, highlightsOnPage } from "@/lib/highlights";
import { buildReadout } from "@/lib/readout";
import { isTypingTarget } from "@/lib/shortcuts";
import type { ChecklistItem, DocumentReview } from "@/lib/types";
import PdfViewer from "./PdfViewer";
import { TextPage } from "./TextPage";

// Extracted-text fallback for one answer. Keyed by the answer, so it starts on
// the page of the answer's first quote each time the selection changes.
function TextView({ pages, firstPage, ranges, loose }: { pages: string[]; firstPage: number; ranges: (page: number) => [number, number][]; loose: (page: number) => string[] }) {
  const [page, setPage] = useState(firstPage);
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <label className="flex items-center gap-2 text-xs text-ink-muted">
        <span>Page</span>
        <select className="h-7 rounded border border-line-strong bg-surface px-1 text-ink" value={page} onChange={(e) => setPage(Number(e.target.value))}>
          {pages.map((_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
        <span>of {pages.length}</span>
      </label>
      <div className="min-h-0 flex-1 overflow-auto">
        <TextPage text={pages[page - 1] ?? ""} ranges={ranges(page)} loose={loose(page)} />
      </div>
    </div>
  );
}

export function DetailPanel({
  items,
  review,
  itemId,
  pages,
  file,
  fileName,
  onSelect,
  onClose,
  layout = "pane",
  hoverItemId = null,
  onHoverItem,
  onViewItems,
  notes = false,
  onNotes,
}: {
  items: ChecklistItem[];
  review: DocumentReview;
  itemId: string; // the selected question
  pages: string[];
  file?: File; // the original upload, for rendering; missing if the file list changed
  fileName: string;
  onSelect: (itemId: string) => void;
  onClose: () => void;
  layout?: "pane" | "sheet"; // sheet: full screen on narrow screens, with a Back button
  hoverItemId?: string | null;
  onHoverItem?: (itemId: string | null) => void;
  onViewItems?: (itemIds: string[]) => void;
  notes?: boolean; // side notes in the margin
  onNotes?: (on: boolean) => void;
}) {
  const toast = useToast();
  const answer = review.answers.find((a) => a.itemId === itemId);
  const question = items.find((i) => i.id === itemId);
  const [view, setView] = useState<"pdf" | "text">(file ? "pdf" : "text");
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [skipEmpty, setSkipEmpty] = useState(false);
  const [nonce, setNonce] = useState(0); // bumped to scroll to the answer again

  // Every verified quote in the document, placed on its pages. Display only:
  // the quotes were already accepted by verify.ts.
  const set = useMemo(() => buildHighlights(review, items, pages), [review, items, pages]);
  const labels = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i.question])), [items]);

  const onPdfFail = useCallback((message: string) => {
    setPdfError(message);
    setView("text");
  }, []);
  const canRender = Boolean(file) && pdfError === null;

  if (!answer || !question) return null;

  const prev = stepAnswer(items, review.answers, itemId, -1, skipEmpty);
  const next = stepAnswer(items, review.answers, itemId, 1, skipEmpty);
  const pos = answerPosition(items, review.answers, itemId, skipEmpty);
  const number = items.findIndex((i) => i.id === itemId) + 1;

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
    if ((e.target as HTMLElement).closest('[role="tablist"]')) return;
    const to = e.key === "ArrowLeft" ? prev : e.key === "ArrowRight" ? next : null;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    if (to) onSelect(to);
  }

  const firstPage = answer.quotes[0]?.page ?? 1;
  const unplacedHere = (page: number) => set.unplaced.filter((u) => u.itemId === itemId && u.page === page).map((u) => u.text);

  return (
    <div
      tabIndex={-1}
      onKeyDown={onKeyDown}
      aria-label="Answer viewer. Left and right arrow keys step through answers."
      className={`flex flex-col outline-none ${layout === "sheet" ? "h-dvh" : "h-full"}`}
    >
      <div className="shrink-0 space-y-2 border-b border-rule p-4">
        <div className="flex items-center gap-2">
          <span className="label text-ink" aria-hidden>03</span>
          <span className="label font-semibold text-ink">Document</span>
          <span className="label ml-auto max-w-[55%] truncate normal-case tracking-normal">{fileName}</span>
        </div>
        {layout === "sheet" && (
          <Button variant="secondary" size="sm" onClick={onClose}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to results
          </Button>
        )}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="font-serif text-lg leading-snug font-medium">
              <span className="mr-1.5 font-mono text-sm text-ink-muted tabular-nums">Q{String(number).padStart(2, "0")}</span>
              {question.question}
            </h3>
          </div>
          {layout === "pane" && (
            <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close viewer">
              <X className="h-3.5 w-3.5" aria-hidden /> Close
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => prev && onSelect(prev)} disabled={!prev}>
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden /> Previous
          </Button>
          <Button size="sm" onClick={() => next && onSelect(next)} disabled={!next}>
            Next <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </Button>
          <span className="label tabular-nums" aria-live="polite">
            {pos.index ? `${pos.index} of ${pos.total}` : `${pos.total} answers`}
          </span>
          <label className="label ml-auto flex items-center gap-1.5 normal-case tracking-normal">
            <input type="checkbox" checked={skipEmpty} onChange={(e) => setSkipEmpty(e.target.checked)} />
            Skip &ldquo;{STATUS_LABELS.not_found}&rdquo;
          </label>
        </div>
      </div>

      <div className="max-h-[38%] shrink-0 space-y-2 overflow-y-auto border-b border-line px-4 py-3">
        {answer.status === "found" && showExplanation(answer) && <p className="text-sm">{answer.explanation}</p>}
        {answer.status === "not_found" && (
          <p className="text-sm text-ink-muted">
            {STATUS_LABELS.not_found}: the model did not find an answer in this document.
            {showExplanation(answer) && <span className="mt-1 block">{answer.explanation}</span>}
          </p>
        )}
        {answer.status === "unsupported" && (
          <p className="text-sm text-thrown-ink">The model claimed an answer, but none of its quotes appear in the document, so the answer was thrown out.</p>
        )}
        {answer.quotes.length > 0 && (
          <ul className="space-y-2">
            {answer.quotes.map((q, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => setNonce((n) => n + 1)}
                  className="w-full border-l-[3px] border-verified bg-verified-soft px-3 pt-2 pb-1.5 text-left hover:bg-verified-hl"
                >
                  <span className="block text-sm leading-snug font-medium">&ldquo;{q.text}&rdquo;</span>
                  <span className="mt-1 block font-mono text-[10.5px] leading-relaxed text-ink-muted">{buildReadout(pages, q.text, q.page).text}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyText(citation(fileName, q.page, q.text));
                    toast({ title: ok ? "Citation copied" : "Could not copy", description: ok ? `${fileName}, p. ${q.page}` : "Your browser blocked the clipboard.", tone: ok ? "success" : "error" });
                  }}
                  aria-label={`Copy citation for the quote on page ${q.page}`}
                  className="label flex w-full items-center gap-1.5 border-l-[3px] border-verified/40 bg-surface px-3 py-1 text-left normal-case tracking-normal hover:bg-surface-2 hover:text-ink"
                >
                  <Copy className="h-3 w-3" aria-hidden /> Copy citation
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 p-3 pb-2">
        <div className="flex items-center gap-2">
          <Tabs
            label="Document view"
            size="sm"
            className="self-start"
            value={view}
            onChange={setView}
            items={[
              { value: "pdf", label: "PDF", disabled: !canRender },
              { value: "text", label: "Extracted text" },
            ]}
          />
          {layout === "pane" && view === "pdf" && onNotes && (
            <Button size="sm" variant="secondary" className="ml-auto" aria-pressed={notes} onClick={() => onNotes(!notes)}>
              <StickyNote className="h-3.5 w-3.5" aria-hidden /> Side notes
            </Button>
          )}
        </div>
        {pdfError && <p className="text-xs text-thrown-ink">The PDF could not be rendered ({pdfError}), so the extracted text is shown instead.</p>}
        {!file && <p className="text-xs text-ink-muted">The PDF isn&apos;t available here (it was removed, or it was too large to keep in your saved session). Add it again to see the pages. The extracted text is shown instead.</p>}
        {set.unplaced.some((u) => u.itemId === itemId) && view === "pdf" && (
          <p className="text-xs text-thrown-ink">A verified quote could not be placed on the rendered page. Use the Extracted text tab to see it.</p>
        )}
        <div className="min-h-64 flex-1">
          {view === "pdf" && file && canRender ? (
            <PdfViewer
              key={fileName}
              file={file}
              pages={pages}
              set={set}
              selectedItemId={itemId}
              revealKey={`${itemId}:${nonce}`}
              labels={labels}
              onSelectItem={onSelect}
              onFail={onPdfFail}
              hoverItemId={hoverItemId}
              onHoverItem={onHoverItem}
              onViewItems={onViewItems}
              notes={notes && layout === "pane"}
            />
          ) : (
            <TextView
              key={itemId}
              pages={pages}
              firstPage={firstPage}
              ranges={(page) => highlightsOnPage(set, page, itemId).filter((h) => h.active).map((h) => [h.start, h.end])}
              loose={unplacedHere}
            />
          )}
        </div>
      </div>

      {answer.droppedQuotes.length > 0 && (
        <div className="max-h-[22%] shrink-0 overflow-y-auto border-t border-line px-4 py-3">
          <p className="label text-thrown-ink">Thrown out. Searched the whole document. This text isn&apos;t in it.</p>
          <ul className="mt-1.5 space-y-1">
            {answer.droppedQuotes.map((q, i) => (
              <li key={i} className="hatch border-l-[3px] border-thrown px-3 py-1.5 text-sm text-thrown-ink line-through decoration-thrown/60">
                &ldquo;{q}&rdquo;
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
