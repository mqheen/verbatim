import { ArrowRight } from "lucide-react";
import { forwardRef } from "react";
import { cn } from "@/components/ui/cn";
import { oneLine, showExplanation, STATUS_LABELS } from "@/lib/display";
import type { VerifiedAnswer } from "@/lib/types";
import { STATUS_ICON } from "./status";

// One answer in the results table. The three states differ in color AND in
// shape: a solid border and a check for verified, a dashed border and an empty
// circle for not in document, a triangle and a warning stripe for thrown out.
// A thrown-out cell never shows the model's explanation.

export interface AnswerCellProps {
  answer: VerifiedAnswer;
  selected: boolean;
  onOpen: () => void;
  tabIndex?: number;
  hintAnchor?: boolean; // the first-time tip points at this cell
  dimmed?: boolean; // filtered out: shown faintly, not interactive
  pos?: { row: number; col: number }; // for keyboard navigation
  compact?: boolean; // narrow list layout: no fixed height
}

const SHELL =
  "group relative flex w-full flex-col rounded-md border text-left text-xs transition-[transform,box-shadow,background-color] duration-150 ease-out " +
  "cursor-pointer hover:-translate-y-px hover:shadow-md focus-visible:-translate-y-px focus-visible:shadow-md motion-reduce:hover:translate-y-0";

export const AnswerCell = forwardRef<HTMLButtonElement, AnswerCellProps>(function AnswerCell(
  { answer, selected, onOpen, tabIndex, hintAnchor = false, dimmed = false, pos, compact = false },
  ref,
) {
  const Icon = STATUS_ICON[answer.status];
  const size = compact ? "min-h-0 px-3 py-2.5" : "h-[7.25rem] px-2.5 py-2";

  if (dimmed) {
    return (
      <div aria-hidden className={cn("rounded-md border border-dashed border-line opacity-40", compact ? "h-10" : "h-[7.25rem]")} />
    );
  }

  const common = {
    ref,
    type: "button" as const,
    onClick: onOpen,
    tabIndex,
    "aria-pressed": selected,
    "data-cell-status": answer.status,
    "data-hint-anchor": hintAnchor ? "" : undefined,
    "data-row": pos?.row,
    "data-col": pos?.col,
  };
  const selectedRing = selected && "ring-2 ring-ink ring-offset-2 ring-offset-surface";

  if (answer.status === "found") {
    const q = answer.quotes[0];
    return (
      <button {...common} aria-label={`Verified answer, page ${q.page}. Open in the PDF.`} className={cn(SHELL, size, "border-verified/35 border-l-4 border-l-verified bg-verified-soft", selectedRing)}>
        <span className="flex items-center gap-1 font-medium text-verified-ink">
          <Icon className="h-3.5 w-3.5" aria-hidden />
          Verified · p. {q.page}
          {answer.quotes.length > 1 && <span className="font-normal text-ink-muted">+{answer.quotes.length - 1}</span>}
        </span>
        <span className="mt-1 line-clamp-2 font-serif text-[13px] leading-snug text-ink">&ldquo;{oneLine(q.text)}&rdquo;</span>
        {showExplanation(answer) && <span className="mt-auto truncate pt-1 text-ink-muted">{oneLine(answer.explanation)}</span>}
        <OpenLabel text="View in PDF" />
      </button>
    );
  }

  if (answer.status === "unsupported") {
    return (
      <button
        {...common}
        aria-label="Thrown out: the quote was not found in the document. Open details."
        className={cn(
          SHELL,
          size,
          "border-thrown/40 border-l-4 border-l-thrown bg-thrown-soft bg-[repeating-linear-gradient(135deg,transparent_0_8px,var(--thrown-stripe)_8px_16px)] text-thrown-ink",
          selectedRing,
        )}
      >
        <span className="flex items-center gap-1 font-medium">
          <Icon className="h-3.5 w-3.5" aria-hidden />
          {STATUS_LABELS.unsupported}
        </span>
        <span className="mt-1">Quote not found in document</span>
        <OpenLabel text="See details" />
      </button>
    );
  }

  return (
    <button {...common} aria-label="Not in document. Open details." className={cn(SHELL, size, "border-dashed border-line-strong bg-surface text-absent", selectedRing)}>
      <span className="flex items-center gap-1 font-medium">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {STATUS_LABELS.not_found}
      </span>
      {showExplanation(answer) && <span className="mt-1 line-clamp-2 text-ink-muted">{oneLine(answer.explanation)}</span>}
      <OpenLabel text="See details" />
    </button>
  );
});

// Appears on hover or keyboard focus, so the cell reads as clickable.
function OpenLabel({ text }: { text: string }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute right-1.5 bottom-1.5 flex items-center gap-0.5 rounded bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {text} <ArrowRight className="h-3 w-3" />
    </span>
  );
}
