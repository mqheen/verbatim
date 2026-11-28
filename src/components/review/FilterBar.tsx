"use client";

import { AlignJustify, Columns2, LayoutGrid, List, Rows3, Search, Table2, X } from "lucide-react";
import { useRef } from "react";
import { Kbd } from "@/components/ui/Kbd";
import { Tabs } from "@/components/ui/Tabs";

export type ResultsView = "ledger" | "table" | "matrix" | "compare";
export type Density = "comfortable" | "compact";

// Search, the view switch and the density switch. The state filter is the count
// bar above, so there are no filter tabs here.
export function FilterBar({
  query,
  onQuery,
  view,
  onView,
  density,
  onDensity,
  matches,
  filtering,
  canCompare,
  searchOpen,
  showViews,
  showDensity = false,
}: {
  query: string;
  onQuery: (q: string) => void;
  view: ResultsView;
  onView: (v: ResultsView) => void;
  density: Density;
  onDensity: (d: Density) => void;
  matches: number;
  filtering: boolean;
  canCompare: boolean;
  searchOpen: boolean; // search is hidden until asked for (More menu, or the / key)
  showViews: boolean; // Table, Matrix and Compare only matter with two or more documents
  showDensity?: boolean; // off by default; the palette still switches it
}) {
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {searchOpen && <div className="relative min-w-44 flex-1 sm:max-w-72">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" aria-hidden />
        <input
          ref={input}
          id="search-answers"
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && (onQuery(""), input.current?.blur())}
          placeholder="Search quotes and explanations"
          aria-label="Search quotes and explanations"
          autoFocus
          className="h-8 w-full border border-line-strong bg-surface pr-14 pl-8 text-sm text-ink placeholder:text-ink-faint [&::-webkit-search-cancel-button]:hidden"
        />
        <span className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
          {query ? (
            <button type="button" onClick={() => onQuery("")} aria-label="Clear search" className="p-0.5 text-ink-muted hover:text-ink">
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : (
            <Kbd>/</Kbd>
          )}
        </span>
      </div>}
      {(filtering || query.trim()) && (
        <span className="label tabular-nums" aria-live="polite">
          {matches} match{matches === 1 ? "" : "es"}
        </span>
      )}
      {showViews && <Tabs
        label="Results view"
        size="sm"
        className="ml-auto"
        value={view}
        onChange={onView}
        items={[
          { value: "ledger", label: <><List className="h-3.5 w-3.5" aria-hidden /> Ledger</> },
          { value: "table", label: <><Table2 className="h-3.5 w-3.5" aria-hidden /> Table</> },
          { value: "matrix", label: <><LayoutGrid className="h-3.5 w-3.5" aria-hidden /> Matrix</> },
          { value: "compare", label: <><Columns2 className="h-3.5 w-3.5" aria-hidden /> Compare</>, disabled: !canCompare },
        ]}
      />}
      {showDensity && view === "ledger" && (
        <Tabs
          label="Row density"
          size="sm"
          value={density}
          onChange={onDensity}
          items={[
            { value: "comfortable", label: <><Rows3 className="h-3.5 w-3.5" aria-hidden /><span className="sr-only">Comfortable rows</span></> },
            { value: "compact", label: <><AlignJustify className="h-3.5 w-3.5" aria-hidden /><span className="sr-only">Compact rows</span></> },
          ]}
        />
      )}
    </div>
  );
}
