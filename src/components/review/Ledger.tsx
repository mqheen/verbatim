"use client";

import { AlertTriangle, CheckCircle2, CircleDashed } from "lucide-react";
import { useMemo, useRef, type KeyboardEvent } from "react";
import { cn } from "@/components/ui/cn";
import { checkReason, oneLine } from "@/lib/display";
import { buildReadout } from "@/lib/readout";
import { isFiltering, matchesFilter, type StatusFilter } from "@/lib/summary";
import type { ChecklistItem, DocumentReview, VerifiedAnswer } from "@/lib/types";
import { DocumentIndex } from "@/lib/verify";

// The ledger: one document, one row per question. Verified rows are full
// strength with the quote as the hero and a readout of what the check did.
// "Not in document" rows are one muted line. Thrown-out rows are hatched, with
// an icon, and never show the model's explanation.

const STATE = {
  found: { label: "Verified", Icon: CheckCircle2, tone: "text-verified-ink" },
  not_found: { label: "Not in document", Icon: CircleDashed, tone: "text-absent" },
  unsupported: { label: "Thrown out", Icon: AlertTriangle, tone: "text-thrown-ink" },
} as const;

export interface LedgerProps {
  review: DocumentReview;
  items: ChecklistItem[];
  pages: string[];
  filter: StatusFilter;
  query: string;
  selectedId: string | null;
  hoverId: string | null;
  inView: ReadonlySet<string>;
  onSelect: (itemId: string) => void;
  onHover: (itemId: string | null) => void;
  anchorId: string | null; // the row the first-time tip points at
  onClearFilter?: () => void; // reset the filter and the search
}

function StateCell({ status, className }: { status: VerifiedAnswer["status"]; className?: string }) {
  const s = STATE[status];
  return (
    <span className={cn("label flex items-center gap-1.5 whitespace-nowrap", s.tone, className)}>
      <s.Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {s.label}
    </span>
  );
}

export function Ledger({ review, items, pages, filter, query, selectedId, hoverId, inView, onSelect, onHover, anchorId, onClearFilter }: LedgerProps) {
  const list = useRef<HTMLOListElement>(null);
  const index = useMemo(() => new DocumentIndex(pages), [pages]);

  const rows = items
    .map((it, i) => ({ it, n: i + 1, a: review.answers.find((x) => x.itemId === it.id) }))
    .filter((r): r is { it: ChecklistItem; n: number; a: VerifiedAnswer } => Boolean(r.a) && matchesFilter(r.a, filter, query));

  function onKey(e: KeyboardEvent<HTMLOListElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
    const btns = [...(list.current?.querySelectorAll<HTMLButtonElement>("button[data-ledger-row]") ?? [])];
    const at = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (at === -1) return;
    e.preventDefault();
    const to = e.key === "Home" ? 0 : e.key === "End" ? btns.length - 1 : Math.min(btns.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)));
    btns[to]?.focus();
  }

  if (rows.length === 0) {
    const filtering = isFiltering(filter, query);
    return (
      <div className="px-4 py-10 text-center text-sm text-ink-muted" data-no-match>
        <p>{filtering ? "No answers match the filter or the search." : "There are no answers to show for this document."}</p>
        {filtering && onClearFilter && (
          <button type="button" className="mt-2 font-medium text-verified-ink underline underline-offset-2" onClick={onClearFilter}>
            Show all answers
          </button>
        )}
      </div>
    );
  }

  return (
    <ol ref={list} onKeyDown={onKey} aria-label={`Answers for ${review.documentName}. Arrow keys move between rows, Enter opens one.`} className="divide-y divide-line">
      {rows.map(({ it, n, a }) => {
        const selected = it.id === selectedId;
        const hot = it.id === hoverId && !selected;
        const visible = inView.has(it.id);
        const q = a.quotes[0];
        const shell = cn(
          "ledger-row relative grid w-full cursor-pointer grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-x-3 px-3 text-left sm:grid-cols-[2.5rem_minmax(0,1fr)_8rem_2.25rem] sm:px-4",
          selected ? "bg-verified-soft" : hot ? "bg-surface-2" : "hover:bg-surface-2",
          a.status === "unsupported" && "hatch",
        );
        const bar = (
          <span
            aria-hidden
            className={cn("absolute inset-y-0 left-0 w-[3px]", selected ? (a.status === "unsupported" ? "bg-thrown" : "bg-verified") : a.status === "unsupported" ? "bg-thrown/60" : "bg-transparent")}
          />
        );
        const num = (
          <span className="flex items-center gap-1.5 pt-0.5 font-mono text-xs tabular-nums text-ink-muted">
            <span aria-hidden className={cn("h-1.5 w-1.5 shrink-0", visible ? "bg-verified" : "bg-transparent")} />
            {visible && <span className="sr-only">Quote in view. </span>}
            {String(n).padStart(2, "0")}
          </span>
        );
        const common = {
          type: "button" as const,
          "data-ledger-row": "",
          "data-cell-status": a.status,
          "data-item": it.id,
          "data-hint-anchor": anchorId === it.id ? "" : undefined,
          "aria-pressed": selected,
          onClick: () => onSelect(it.id),
          onMouseEnter: () => onHover(it.id),
          onMouseLeave: () => onHover(null),
          onFocus: () => onHover(it.id),
          onBlur: () => onHover(null),
        };

        if (a.status === "found" && q) {
          const readout = selected ? buildReadout(pages, q.text, q.page) : null;
          return (
            <li key={it.id}>
              <button {...common} className={cn(shell, "py-[var(--row-py)]")}>
                {bar}
                {num}
                <span className="min-w-0">
                  <span className="block text-xs leading-snug font-medium text-ink-muted">{it.question}</span>
                  <span className="mt-1 block text-[15px] leading-snug font-medium text-ink">&ldquo;{oneLine(q.text)}&rdquo;</span>
                  {readout && <span className="mt-1.5 block font-mono text-[10.5px] leading-relaxed text-ink-muted">{readout.text}</span>}
                  {a.quotes.length > 1 && <span className="mt-1 block font-mono text-[10.5px] text-ink-muted">+{a.quotes.length - 1} more verified {a.quotes.length === 2 ? "quote" : "quotes"}</span>}
                  <StateCell status="found" className="mt-1.5 sm:hidden" />
                </span>
                <StateCell status="found" className="hidden pt-0.5 sm:flex" />
                <span className="hidden pt-0.5 text-right font-mono text-xs tabular-nums sm:block">{q.page}</span>
              </button>
            </li>
          );
        }

        if (a.status === "unsupported") {
          const dropped = a.droppedQuotes[0];
          const verdict = dropped ? index.check(dropped) : null;
          const why = checkReason(verdict && !verdict.ok ? verdict.reason : "not_in_document");
          return (
            <li key={it.id}>
              <button {...common} className={cn(shell, "py-[var(--row-py)]")}>
                {bar}
                {num}
                <span className="min-w-0">
                  <span className="block text-[13px] leading-snug font-medium text-ink">{it.question}</span>
                  <span className="mt-1 block text-[13px] text-thrown-ink">The model claimed an answer, but its quote is not in the document.</span>
                  <span className="mt-1 block font-mono text-[10.5px] leading-relaxed text-ink-muted">{why}</span>
                  <StateCell status="unsupported" className="mt-1.5 sm:hidden" />
                </span>
                <StateCell status="unsupported" className="hidden pt-0.5 sm:flex" />
                <span className="hidden pt-0.5 text-right font-mono text-xs text-ink-faint sm:block">-</span>
              </button>
            </li>
          );
        }

        return (
          <li key={it.id}>
            <button {...common} className={cn(shell, "items-center py-[calc(var(--row-py)*0.5)]")}>
              {bar}
              <span className="flex items-center gap-1.5 font-mono text-xs tabular-nums text-ink-faint">
                <span aria-hidden className="h-1.5 w-1.5 shrink-0" />
                {String(n).padStart(2, "0")}
              </span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-[13px] text-ink-muted">{it.question}</span>
                <StateCell status="not_found" className="shrink-0 sm:hidden" />
              </span>
              <StateCell status="not_found" className="hidden sm:flex" />
              <span className="hidden text-right font-mono text-xs text-ink-faint sm:block">-</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
