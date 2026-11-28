import { matchesFilter, visibleItems, type StatusFilter } from "@/lib/summary";
import type { ChecklistItem, VerifiedAnswer } from "@/lib/types";
import type { FileResult, Selected } from "./useReviewSession";

// What every results view (table, matrix, list) needs: rows are documents,
// columns are the visible questions.
export interface GridModel {
  items: ChecklistItem[]; // the whole checklist
  docs: [string, FileResult][];
  cols: ChecklistItem[];
  numberOf: (col: number) => number; // the question's number in the full checklist (1-based)
  answerAt: (row: number, col: number) => VerifiedAnswer | undefined;
  matchAt: (row: number, col: number) => boolean;
  isSelected: (row: number, col: number) => boolean;
  open: (row: number, col: number) => void;
  anchor: { row: number; col: number } | null; // first verified cell, for the tip
  fileFor: (name: string) => File | undefined; // the uploaded file, for the reading state
  actions: RunActions;
}

export interface RunActions {
  cancel: (name: string) => void;
  retry: (name: string) => void;
}

export function buildGridModel(
  results: Record<string, FileResult>,
  items: ChecklistItem[],
  filter: StatusFilter,
  query: string,
  selected: Selected | null,
  onSelect: (s: Selected) => void,
  files: File[] = [],
  actions: RunActions = { cancel: () => {}, retry: () => {} },
): GridModel {
  const docs = Object.entries(results);
  const reviews = docs.flatMap(([, r]) => (r.state === "done" ? [r.review] : []));
  const cols = visibleItems(items, reviews, filter, query);

  const answerAt = (row: number, col: number) => {
    const r = docs[row]?.[1];
    const it = cols[col];
    return r?.state === "done" && it ? r.review.answers.find((a) => a.itemId === it.id) : undefined;
  };
  const matchAt = (row: number, col: number) => matchesFilter(answerAt(row, col), filter, query);

  let anchor: GridModel["anchor"] = null;
  outer: for (let row = 0; row < docs.length; row++)
    for (let col = 0; col < cols.length; col++)
      if (answerAt(row, col)?.status === "found") {
        anchor = { row, col };
        break outer;
      }

  return {
    items,
    docs,
    cols,
    numberOf: (col) => items.findIndex((it) => it.id === cols[col]?.id) + 1,
    answerAt,
    matchAt,
    isSelected: (row, col) => selected?.file === docs[row]?.[0] && selected.itemId === cols[col]?.id,
    open: (row, col) => onSelect({ file: docs[row][0], itemId: cols[col].id }),
    anchor,
    fileFor: (name) => files.find((f) => f.name === name),
    actions,
  };
}
