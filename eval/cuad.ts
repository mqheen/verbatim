// Loading CUAD and scoring Verbatim's answers against its expert labels.
//
// CUAD (https://github.com/TheAtticusProject/cuad, CC BY 4.0) has
// 510 contracts with lawyer-reviewed labels for 41 clause types. CUAD_v1.json
// uses the SQuAD 2.0 layout: each contract is one "context", and each clause
// type is a question whose answers are the labeled spans (none if the contract
// lacks that clause). The test split (test.json in data.zip) uses the same layout.

import { normalize } from "../src/lib/verify";
import type { CellStatus, VerifiedQuote } from "../src/lib/types";

export interface CuadContract {
  title: string;
  text: string;
  // category name (lowercased) -> labeled spans, empty if the clause is absent
  labels: Map<string, string[]>;
  categoryNames: Map<string, string>; // lowercased -> original spelling
}

interface SquadFile {
  data: {
    title: string;
    paragraphs: {
      context: string;
      qas: { id: string; question: string; answers: { text: string }[] }[];
    }[];
  }[];
}

// The category is the part of the question id after "__", e.g.
// "SOMECORP_2005-EX-10.1__Governing Law". The question text is a fallback.
export function categoryOf(qa: { id: string; question: string }): string | null {
  const fromId = qa.id.includes("__") ? qa.id.split("__").pop() : null;
  if (fromId) return fromId.trim();
  const m = qa.question.match(/related to "([^"]+)"/);
  return m ? m[1].trim() : null;
}

export function parseCuad(json: unknown): CuadContract[] {
  const file = json as SquadFile;
  if (!file?.data || !Array.isArray(file.data)) {
    throw new Error("This does not look like a CUAD file (no top-level 'data' list).");
  }
  const out: CuadContract[] = [];
  for (const entry of file.data) {
    for (const para of entry.paragraphs) {
      const labels = new Map<string, string[]>();
      const categoryNames = new Map<string, string>();
      for (const qa of para.qas) {
        const cat = categoryOf(qa);
        if (!cat) continue;
        const key = cat.toLowerCase();
        categoryNames.set(key, cat);
        const spans = labels.get(key) ?? [];
        for (const a of qa.answers ?? []) if (a.text?.trim()) spans.push(a.text);
        labels.set(key, spans);
      }
      out.push({ title: entry.title, text: para.context, labels, categoryNames });
    }
  }
  return out;
}

// --- scoring -----------------------------------------------------------------

export interface CellResult {
  contract: string;
  itemId: string;
  category: string;
  goldPresent: boolean;
  status: CellStatus;
  quotes: VerifiedQuote[];
  droppedQuotes: string[];
  quoteMatchesGold: boolean | null; // null unless gold present and status found
}

export interface Counts {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
}

export interface Metrics extends Counts {
  precision: number | null;
  recall: number | null;
  f1: number | null;
  accuracy: number | null;
}

function tokens(s: string): string[] {
  return normalize(s).match(/[\p{L}\p{N}]+/gu) ?? [];
}

// A verified quote "matches" the labels if at least half of its words are in
// one of the labeled spans. This checks the model quoted the right clause, not
// just any real sentence.
export function quoteMatchesGold(quotes: string[], gold: string[], threshold = 0.5): boolean {
  const goldSets = gold.map((g) => new Set(tokens(g)));
  return quotes.some((q) => {
    const qt = tokens(q);
    if (qt.length === 0) return false;
    return goldSets.some((g) => qt.filter((t) => g.has(t)).length / qt.length >= threshold);
  });
}

export function metrics(c: Counts): Metrics {
  const div = (a: number, b: number) => (b === 0 ? null : a / b);
  const precision = div(c.tp, c.tp + c.fp);
  const recall = div(c.tp, c.tp + c.fn);
  const f1 = precision !== null && recall !== null && precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : null;
  return { ...c, precision, recall, f1, accuracy: div(c.tp + c.tn, c.tp + c.fp + c.fn + c.tn) };
}

// "verified" counts only answers whose quotes passed the check.
// "claimed" counts what the model said before checking, as a baseline.
export function score(cells: CellResult[]) {
  const verified: Counts = { tp: 0, fp: 0, fn: 0, tn: 0 };
  const claimed: Counts = { tp: 0, fp: 0, fn: 0, tn: 0 };
  let matched = 0;
  let matchable = 0;
  let quotesKept = 0;
  let quotesDropped = 0;

  for (const c of cells) {
    const v = c.status === "found";
    const cl = c.status === "found" || c.status === "unsupported";
    bump(verified, c.goldPresent, v);
    bump(claimed, c.goldPresent, cl);
    quotesKept += c.quotes.length;
    quotesDropped += c.droppedQuotes.length;
    if (c.quoteMatchesGold !== null) {
      matchable++;
      if (c.quoteMatchesGold) matched++;
    }
  }

  return {
    verified: metrics(verified),
    claimed: metrics(claimed),
    quoteMatchRate: matchable === 0 ? null : matched / matchable,
    quotesKept,
    quotesDropped,
    unsupportedAnswers: cells.filter((c) => c.status === "unsupported").length,
  };
}

function bump(c: Counts, gold: boolean, pred: boolean) {
  if (gold && pred) c.tp++;
  else if (!gold && pred) c.fp++;
  else if (gold && !pred) c.fn++;
  else c.tn++;
}
