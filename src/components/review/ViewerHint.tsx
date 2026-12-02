import { MousePointerClick } from "lucide-react";

// Shown in the document zone on wide screens when no answer is open, so that side of the screen
// is never blank. It says what to do instead.
export function ViewerHint() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center" data-viewer-hint>
      <MousePointerClick className="h-6 w-6 text-ink-faint" aria-hidden />
      <p className="max-w-56 text-sm text-ink-muted">Click an answer to see its quote highlighted in the document.</p>
    </div>
  );
}
