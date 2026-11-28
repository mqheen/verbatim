import type { Checklist, DocumentReview } from "./types";

// A saved review as the history page hands it to the workspace. Plain data, so it can cross
// from a server component to a client component.
export interface SavedDocument {
  id: string;
  fileName: string;
  pageCount: number;
  pages: string[];
  review: DocumentReview | null; // null for a document that failed
  error: string | null;
  pdfUrl: string | null; // a short-lived signed link, null once the file is gone
  createdAt: string;
  expiresAt: string;
}

export interface SavedWorkspace {
  reviewId: string;
  title: string;
  checklist: Checklist;
  documents: SavedDocument[];
}
