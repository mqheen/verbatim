// Shared types for the whole app.

export interface ChecklistItem {
  id: string; // short stable key, e.g. "auto_renewal"
  question: string; // what the user wants to know
  guidance?: string; // optional hint about what counts as an answer
  cuadCategory?: string; // only for the contracts template: the matching CUAD label
}

export interface Checklist {
  id: string;
  name: string;
  description: string;
  items: ChecklistItem[];
}

// A document after text extraction. pages[0] is page 1.
export interface DocumentText {
  name: string;
  pages: string[];
}

// What the model claims, before any checking.
export interface ModelAnswer {
  item_id: string;
  status: "found" | "not_found";
  quotes: string[];
  explanation: string;
}

export interface VerifiedQuote {
  text: string; // the quote as the model wrote it
  page: number; // 1-based page where code found it
}

// Final status after the code checks the quotes:
//   found       - at least one quote was located in the document
//   not_found   - the model said it isn't there
//   unsupported - the model said found, but none of its quotes exist in the document
export type CellStatus = "found" | "not_found" | "unsupported";

export interface VerifiedAnswer {
  itemId: string;
  status: CellStatus;
  quotes: VerifiedQuote[];
  droppedQuotes: string[]; // quotes the model gave that are not in the document
  explanation: string;
}

export interface Usage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null; // null when the model's price isn't in pricing.ts
  latencyMs: number;
}

export interface DocumentReview {
  documentName: string;
  pageCount: number;
  answers: VerifiedAnswer[];
  usage: Usage;
}
