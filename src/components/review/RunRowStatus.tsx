import { AlertCircle, Clock } from "lucide-react";
import { ReadingPanel } from "./ReadingPanel";
import type { FileResult } from "./useReviewSession";

// What a document row shows while it isn't finished.
export function RunRowStatus({ result, file }: { result: FileResult; file?: File }) {
  if (result.state === "error") {
    return (
      <p className="flex items-start gap-1.5 text-sm text-danger">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {result.error}
      </p>
    );
  }
  if (result.state === "running") return <ReadingPanel file={file} stage={result.stage} mock={result.mock} />;
  if (result.state === "waiting") {
    return (
      <p className="flex items-center gap-1.5 text-sm text-ink-muted">
        <Clock className="h-4 w-4" aria-hidden /> Waiting
      </p>
    );
  }
  return null;
}
