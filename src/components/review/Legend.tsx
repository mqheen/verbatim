import { STATUS_ICON, STATUS_TEXT } from "./status";
import type { CellStatus } from "@/lib/types";

const COLOR: Record<CellStatus, string> = { found: "text-verified", not_found: "text-absent", unsupported: "text-thrown" };

export function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-ink-muted" aria-label="What the answer states mean">
      {(["found", "not_found", "unsupported"] as const).map((s) => {
        const Icon = STATUS_ICON[s];
        return (
          <li key={s} className="flex items-center gap-1.5">
            <Icon className={`h-3.5 w-3.5 ${COLOR[s]}`} aria-hidden />
            {STATUS_TEXT[s]}
          </li>
        );
      })}
    </ul>
  );
}
