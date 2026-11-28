"use client";

import { ArrowLeft, X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/Tabs";
import { showExplanation, STATUS_LABELS } from "@/lib/display";
import { locateQuote } from "@/lib/locate";
import type { ChecklistItem, VerifiedAnswer } from "@/lib/types";
import PdfPage from "./PdfPage";
import { TextPage } from "./TextPage";

export function DetailPanel({
  question,
  answer,
  pages,
  file,
  fileName,
  onClose,
  layout = "pane",
}: {
  question: ChecklistItem;
  answer: VerifiedAnswer;
  pages: string[];
  file?: File; // the original upload, for rendering; missing if the file list changed
  fileName: string;
  onClose: () => void;
  layout?: "pane" | "sheet"; // sheet: full screen on narrow screens, with a Back button
}) {
  const firstPage = answer.quotes[0]?.page;
  const [page, setPage] = useState<number>(firstPage ?? 1);
  const [view, setView] = useState<"pdf" | "text">(file ? "pdf" : "text");
  const [pdfError, setPdfError] = useState<string | null>(null);

  // Where each verified quote sits in the raw page text (null if it can't be
  // placed). Display only: the quotes were already accepted by verify.ts.
  const located = useMemo(() => answer.quotes.map((q) => locateQuote(pages, q.text)), [answer.quotes, pages]);
  const rangesOnPage = useMemo(
    () => located.flatMap((rs) => (rs ?? []).filter((r) => r.page === page).map((r) => ({ start: r.start, end: r.end }))),
    [located, page],
  );
  const unplacedOnPage = answer.quotes.filter((q, i) => q.page === page && !located[i]).map((q) => q.text);

  const onPdfFail = useCallback((message: string) => {
    setPdfError(message);
    setView("text");
  }, []);
  const canRender = Boolean(file) && pdfError === null;

  return (
    <div className="p-4 sm:p-5">
      {layout === "sheet" && (
        <Button variant="secondary" size="sm" className="mb-3" onClick={onClose}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to results
        </Button>
      )}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-xs text-ink-muted">{fileName}</p>
          <h3 className="mt-0.5 font-serif text-lg leading-snug font-medium">{question.question}</h3>
        </div>
        {layout === "pane" && (
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close viewer">
            <X className="h-3.5 w-3.5" aria-hidden /> Close
          </Button>
        )}
      </div>

      {answer.status === "found" && showExplanation(answer) && <p className="mt-3 text-sm">{answer.explanation}</p>}
      {answer.status === "not_found" && (
        <p className="mt-3 text-sm text-ink-muted">
          {STATUS_LABELS.not_found}: the model did not find an answer in this document.
          {showExplanation(answer) && <span className="mt-1 block">{answer.explanation}</span>}
        </p>
      )}
      {answer.status === "unsupported" && (
        <p className="mt-3 text-sm text-thrown-ink">The model claimed an answer, but none of its quotes appear in the document, so the answer was thrown out.</p>
      )}

      {answer.quotes.length > 0 && (
        <ul className="mt-3 space-y-2">
          {answer.quotes.map((q, i) => (
            <li key={i}>
              <button type="button" onClick={() => setPage(q.page)} className="w-full rounded-md border-l-4 border-verified bg-verified-soft px-3 py-2 text-left text-sm hover:bg-verified-hl">
                &ldquo;{q.text}&rdquo; <span className="text-xs text-ink-muted">(page {q.page})</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {answer.droppedQuotes.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-medium text-thrown-ink">Quotes removed because they are not in the document:</p>
          <ul className="mt-1 space-y-1">
            {answer.droppedQuotes.map((q, i) => (
              <li key={i} className="rounded-md bg-thrown-soft px-3 py-1.5 text-sm text-thrown-ink line-through decoration-thrown/60">
                &ldquo;{q}&rdquo;
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          <Tabs
            label="Page view"
            size="sm"
            className="mr-2"
            value={view}
            onChange={setView}
            items={[
              { value: "pdf", label: "PDF page", disabled: !canRender },
              { value: "text", label: "Extracted text" },
            ]}
          />
          <label className="flex items-center gap-2">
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
        </div>
        {pdfError && <p className="mt-2 text-xs text-thrown-ink">The PDF page could not be rendered ({pdfError}), so the extracted text is shown instead.</p>}
        {!file && <p className="mt-2 text-xs text-ink-muted">The original PDF is no longer selected, so only the extracted text is shown.</p>}
        <div className="mt-2">
          {view === "pdf" && file && canRender ? (
            <PdfPage key={page} file={file} pageNumber={page} pageText={pages[page - 1] ?? ""} ranges={rangesOnPage} onFail={onPdfFail} />
          ) : (
            <TextPage text={pages[page - 1] ?? ""} ranges={rangesOnPage.map((r) => [r.start, r.end])} loose={unplacedOnPage} />
          )}
        </div>
      </div>
    </div>
  );
}
