import { Check, ChevronRight, Circle, Loader2 } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { stageSteps, type Stage } from "@/lib/stages";

// The real stages of a review. A step is checked only when the server said that
// stage finished, so this never shows progress that did not happen.
export function StageTrack({ stage, mock }: { stage: Stage | "done"; mock: boolean }) {
  const steps = stageSteps(stage, mock);
  return (
    <ol className="flex flex-wrap items-center gap-x-1 gap-y-1 text-xs" aria-label="Review stages">
      {steps.map((s, i) => (
        <li key={s.stage} className="flex items-center gap-1" aria-current={s.status === "active" ? "step" : undefined}>
          {i > 0 && <ChevronRight className="h-3 w-3 text-ink-faint" aria-hidden />}
          {s.status === "complete" ? (
            <Check className="h-3.5 w-3.5 text-verified" aria-hidden />
          ) : s.status === "active" ? (
            <Loader2 className="h-3.5 w-3.5 text-ink motion-safe:animate-spin" aria-hidden />
          ) : (
            <Circle className="h-3 w-3 text-ink-faint" aria-hidden />
          )}
          <span className={cn(s.status === "active" ? "font-medium text-ink" : s.status === "complete" ? "text-ink-muted" : "text-ink-faint")}>{s.label}</span>
          <span className="sr-only">{s.status === "complete" ? " (finished)" : s.status === "active" ? " (now)" : " (not started)"}</span>
        </li>
      ))}
    </ol>
  );
}
