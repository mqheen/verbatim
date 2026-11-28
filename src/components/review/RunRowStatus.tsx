import { AlertCircle, Clock, Loader2 } from "lucide-react";
import type { FileResult } from "./useReviewSession";

// What a document row shows while it isn't finished.
export function RunRowStatus({ result }: { result: FileResult }) {
  if (result.state === "error") {
    return (
      <p className="flex items-start gap-1.5 text-sm text-danger">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {result.error}
      </p>
    );
  }
  if (result.state === "running") {
    return (
      <p className="flex items-center gap-1.5 text-sm text-ink-muted">
        <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden /> Reviewing...
      </p>
    );
  }
  if (result.state === "waiting") {
    return (
      <p className="flex items-center gap-1.5 text-sm text-ink-muted">
        <Clock className="h-4 w-4" aria-hidden /> Waiting
      </p>
    );
  }
  return null;
}
