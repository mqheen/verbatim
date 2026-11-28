import { normalize } from "./verify";
import type { CellStatus } from "./types";

// Comparing the same question across documents. Honest by construction: it only
// reports whether the extracted quote text differs, and which words are not in
// the other documents' quotes. It never says one answer is better or right.

export interface CompareCell {
  status: CellStatus | null; // null: the document has no answer for this question
  text: string | null; // the first verified quote, as one line
  page: number | null;
}

export type RowKind =
  | "same" // every document has a verified quote and the text is the same
  | "different" // every document has a verified quote and the text differs
  | "partial" // some documents have a verified quote and some do not
  | "none"; // no document has a verified quote

export interface Word {
  text: string;
  differs: boolean; // this word is not in at least one other document's quote
}

export interface CompareRow {
  kind: RowKind;
  words: (Word[] | null)[]; // per cell, null when the cell has no verified quote
}

// Compare words without their surrounding punctuation, so "days." and "days" are the same word.
const key = (w: string) => normalize(w).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const tokens = (t: string) => t.split(/\s+/).filter(Boolean);

export function compareRow(cells: CompareCell[]): CompareRow {
  const quoted = cells.map((c) => (c.status === "found" && c.text ? tokens(c.text) : null));
  const sets = quoted.map((t) => (t ? new Set(t.map(key)) : null));
  const found = quoted.filter((t) => t !== null).length;
  const words = quoted.map((t, i) =>
    t
      ? t.map((w) => ({
          text: w,
          // present in this quote but missing from some other verified quote
          differs: found > 1 && sets.some((s, j) => j !== i && s !== null && !s.has(key(w))),
        }))
      : null,
  );
  if (found === 0) return { kind: "none", words };
  if (found < cells.length) return { kind: "partial", words };
  const normalized = quoted.map((t) => (t ? t.map(key).join(" ") : ""));
  return { kind: normalized.every((n) => n === normalized[0]) ? "same" : "different", words };
}

export const ROW_LABEL: Record<RowKind, string> = {
  same: "Same text",
  different: "Text differs",
  partial: "Found in some",
  none: "None found",
};
