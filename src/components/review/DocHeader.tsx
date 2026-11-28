import { FileText } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { countStatuses, countsText } from "@/lib/summary";
import type { ChecklistItem } from "@/lib/types";
import { ReplayButton } from "./ReplayPanel";
import { STATUS_ICON } from "./status";
import type { FileResult } from "./useReviewSession";

// The row header for one document: name, pages, and a count of each state.
export function DocHeader({ name, result, compact = false, items }: { name: string; result: FileResult; compact?: boolean; items?: ChecklistItem[] }) {
  const counts = result.state === "done" ? countStatuses(result.review) : null;
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <FileText className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden />
        <span className={compact ? "truncate font-medium" : "max-w-28 truncate font-medium sm:max-w-44"} title={name}>
          {name}
        </span>
      </div>
      {result.state === "done" && counts && (
        <>
          <p className="mt-0.5 text-xs font-normal text-ink-muted">
            {result.review.pageCount} page{result.review.pageCount === 1 ? "" : "s"}
          </p>
          <p className="sr-only">{countsText(counts)}</p>
          <div className="mt-1.5 flex flex-wrap gap-1" aria-hidden>
            <Chip tone="verified" status="found" n={counts.found} label="found" />
            <Chip tone="absent" status="not_found" n={counts.not_found} label="not in doc" />
            <Chip tone="thrown" status="unsupported" n={counts.unsupported} label="thrown out" />
          </div>
          {items && <ReplayButton name={name} review={result.review} pages={result.pages} items={items} />}
        </>
      )}
    </div>
  );
}

function Chip({ tone, status, n, label }: { tone: "verified" | "absent" | "thrown"; status: keyof typeof STATUS_ICON; n: number; label: string }) {
  const Icon = STATUS_ICON[status];
  return (
    <Badge tone={tone} icon={<Icon className="h-3 w-3" aria-hidden />} className="font-normal">
      {n} {label}
    </Badge>
  );
}
