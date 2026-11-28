import { AlertCircle, Ban, Clock, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ReadingPanel } from "./ReadingPanel";
import type { FileResult } from "./useReviewSession";

// What a document row shows while it isn't finished.
export function RunRowStatus({ result, file, onCancel, onRetry }: { result: FileResult; file?: File; onCancel?: () => void; onRetry?: () => void }) {
  if (result.state === "error") {
    return (
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
        <p className="flex min-w-0 flex-1 items-start gap-1.5 text-sm text-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {result.error}
        </p>
        {onRetry && (
          <Button size="sm" onClick={onRetry}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Retry
          </Button>
        )}
      </div>
    );
  }
  if (result.state === "cancelled") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex items-center gap-1.5 text-sm text-ink-muted">
          <Ban className="h-4 w-4" aria-hidden /> Cancelled
        </p>
        {onRetry && (
          <Button size="sm" onClick={onRetry}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Run again
          </Button>
        )}
      </div>
    );
  }
  const cancel = onCancel && (
    <Button size="sm" variant="secondary" onClick={onCancel}>
      <X className="h-3.5 w-3.5" aria-hidden /> Cancel
    </Button>
  );
  if (result.state === "running") {
    return (
      <div className="flex flex-wrap items-start justify-between gap-3">
        <ReadingPanel file={file} stage={result.stage} mock={result.mock} />
        {cancel}
      </div>
    );
  }
  if (result.state === "waiting") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-sm text-ink-muted">
          <Clock className="h-4 w-4" aria-hidden /> Waiting for a free slot
        </p>
        {cancel}
      </div>
    );
  }
  return null;
}
