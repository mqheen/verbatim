"use client";

import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ToastProvider } from "@/components/ui/Toast";
import { Wordmark } from "@/components/ui/Wordmark";
import { ChecklistPanel } from "./review/ChecklistPanel";
import { DetailPanel } from "./review/DetailPanel";
import { ResultsSection } from "./review/ResultsSection";
import { UploadPanel } from "./review/UploadPanel";
import { useReviewSession } from "./review/useReviewSession";

// The page shell: it owns the session and lays out the panels.
export default function ReviewApp() {
  const session = useReviewSession();
  const { selected, results, items, files, mock } = session;

  const sel = selected ? results[selected.file] : undefined;
  const selAnswer = sel?.state === "done" ? sel.review.answers.find((a) => a.itemId === selected!.itemId) : undefined;
  const selItem = selected ? items.find((i) => i.id === selected.itemId) : undefined;

  return (
    <ToastProvider>
      <div className="mx-auto w-full max-w-6xl px-4 py-8">
        <header className="mb-8 flex items-start justify-between gap-4">
          <div>
            <Wordmark />
            <p className="mt-2 max-w-2xl text-sm text-ink-muted">
              Upload documents and a checklist. Every answer comes with a quote, and the app checks that the quote really appears in the document. If it
              doesn&apos;t, the answer is thrown out.
            </p>
          </div>
          <ThemeToggle />
        </header>

        {mock && (
          <div className="mb-6 rounded-md border border-thrown/40 bg-thrown-soft px-3 py-2 text-sm text-thrown-ink">
            Mock mode: answers come from a keyword matcher, not Claude. Use it only to try the interface.
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <ChecklistPanel session={session} />
          <UploadPanel session={session} />
        </div>

        {Object.keys(results).length > 0 && <ResultsSection session={session} />}

        {selected && sel?.state === "done" && selAnswer && selItem && (
          <DetailPanel
            key={`${selected.file}:${selected.itemId}`}
            question={selItem}
            answer={selAnswer}
            pages={sel.pages}
            file={files.find((f) => f.name === selected.file)}
            fileName={selected.file}
            onClose={() => session.setSelected(null)}
          />
        )}
      </div>
    </ToastProvider>
  );
}
