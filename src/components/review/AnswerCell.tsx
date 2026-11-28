import { oneLine, showExplanation, STATUS_LABELS } from "@/lib/display";
import type { VerifiedAnswer } from "@/lib/types";
import { cn } from "@/components/ui/cn";
import { STATUS_ICON } from "./status";

// The model's explanation, cut to one line. The full text is in the detail view.
function Explanation({ answer, className }: { answer: VerifiedAnswer; className?: string }) {
  if (!showExplanation(answer)) return null;
  const text = oneLine(answer.explanation);
  return (
    <span className={cn("mt-1 block truncate", className)} title={text}>
      {text}
    </span>
  );
}

export function AnswerCell({
  answer,
  selected,
  onClick,
  hintAnchor = false,
}: {
  answer?: VerifiedAnswer;
  selected: boolean;
  onClick: () => void;
  hintAnchor?: boolean; // the first-time tip points at this cell
}) {
  if (!answer) return <div className="px-2 py-1.5 text-xs text-ink-muted">Not asked</div>;
  const ring = selected ? "ring-2 ring-ink" : "";
  const base = "w-full rounded-md border-l-4 px-2 py-1.5 text-left text-xs transition-colors duration-150";
  const Icon = STATUS_ICON[answer.status];
  const data = { "data-cell-status": answer.status, "data-hint-anchor": hintAnchor ? "" : undefined };

  if (answer.status === "found") {
    return (
      <button type="button" {...data} onClick={onClick} className={cn(base, "border-verified bg-verified-soft hover:bg-verified-hl", ring)}>
        <span className="line-clamp-3 text-ink">&ldquo;{oneLine(answer.quotes[0].text)}&rdquo;</span>
        <span className="mt-1 flex items-center gap-1 text-verified-ink">
          <Icon className="h-3 w-3" aria-hidden />
          p. {answer.quotes[0].page}
          {answer.quotes.length > 1 ? ` +${answer.quotes.length - 1} more` : ""}
        </span>
        <Explanation answer={answer} className="text-ink-muted" />
      </button>
    );
  }
  if (answer.status === "unsupported") {
    return (
      <button type="button" {...data} onClick={onClick} className={cn(base, "border-thrown bg-thrown-soft text-thrown-ink hover:bg-thrown/20", ring)}>
        <span className="flex items-center gap-1 font-medium">
          <Icon className="h-3 w-3" aria-hidden />
          {STATUS_LABELS.unsupported}
        </span>
        <span className="mt-1 block">quote not in document</span>
      </button>
    );
  }
  return (
    <button type="button" {...data} onClick={onClick} className={cn(base, "border-line-strong text-absent hover:bg-surface-2", ring)}>
      <span className="flex items-center gap-1">
        <Icon className="h-3 w-3" aria-hidden />
        {STATUS_LABELS.not_found}
      </span>
      <Explanation answer={answer} />
    </button>
  );
}
