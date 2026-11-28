"use client";

import { LayoutGrid, Search, Table2, X } from "lucide-react";
import { useRef } from "react";
import { Kbd } from "@/components/ui/Kbd";
import { Tabs } from "@/components/ui/Tabs";
import { useHotkey } from "@/components/onboarding/useHotkey";
import type { StatusCounts, StatusFilter } from "@/lib/summary";

export type ResultsView = "table" | "matrix";

export function FilterBar({
  filter,
  onFilter,
  query,
  onQuery,
  view,
  onView,
  counts,
  matches,
  showViewToggle,
}: {
  filter: StatusFilter;
  onFilter: (f: StatusFilter) => void;
  query: string;
  onQuery: (q: string) => void;
  view: ResultsView;
  onView: (v: ResultsView) => void;
  counts: StatusCounts;
  matches: number;
  showViewToggle: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  useHotkey("/", (e) => {
    e.preventDefault();
    input.current?.focus();
  });

  const total = counts.found + counts.not_found + counts.unsupported;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Tabs
        label="Filter answers"
        size="sm"
        value={filter}
        onChange={onFilter}
        items={[
          { value: "all", label: <Count label="All" n={total} /> },
          { value: "found", label: <Count label="Found" n={counts.found} /> },
          { value: "not_found", label: <Count label="Not in document" n={counts.not_found} /> },
          { value: "unsupported", label: <Count label="Thrown out" n={counts.unsupported} /> },
        ]}
      />
      <div className="relative min-w-48 flex-1 sm:max-w-72">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" aria-hidden />
        <input
          ref={input}
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && (onQuery(""), input.current?.blur())}
          placeholder="Search quotes and explanations"
          aria-label="Search quotes and explanations"
          className="h-8 w-full rounded-md border border-line bg-surface pr-14 pl-8 text-sm text-ink placeholder:text-ink-faint [&::-webkit-search-cancel-button]:hidden"
        />
        <span className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
          {query ? (
            <button type="button" onClick={() => onQuery("")} aria-label="Clear search" className="rounded p-0.5 text-ink-muted hover:text-ink">
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : (
            <Kbd>/</Kbd>
          )}
        </span>
      </div>
      {(filter !== "all" || query.trim()) && (
        <span className="text-xs text-ink-muted tabular-nums" aria-live="polite">
          {matches} matching answer{matches === 1 ? "" : "s"}
        </span>
      )}
      {showViewToggle && (
        <Tabs
          label="Results view"
          size="sm"
          className="ml-auto"
          value={view}
          onChange={onView}
          items={[
            { value: "table", label: <><Table2 className="h-3.5 w-3.5" aria-hidden /> Table</> },
            { value: "matrix", label: <><LayoutGrid className="h-3.5 w-3.5" aria-hidden /> Matrix</> },
          ]}
        />
      )}
    </div>
  );
}

function Count({ label, n }: { label: string; n: number }) {
  return (
    <>
      {label} <span className="text-ink-muted tabular-nums">{n}</span>
    </>
  );
}
