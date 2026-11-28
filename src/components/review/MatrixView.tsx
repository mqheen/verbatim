"use client";

import { useRef } from "react";
import { Tooltip } from "@/components/ui/Tooltip";
import { cn } from "@/components/ui/cn";
import { STATUS_LABELS } from "@/lib/display";
import { ScrollHint } from "@/components/workspace/ScrollHint";
import type { CellStatus } from "@/lib/types";
import type { GridModel } from "./gridModel";
import { RunRowStatus } from "./RunRowStatus";
import { STATUS_ICON } from "./status";
import { useRovingGrid } from "./useRovingGrid";

const SQUARE: Record<CellStatus, string> = {
  found: "bg-verified text-paper",
  not_found: "border border-dashed border-line-strong bg-surface text-absent",
  unsupported: "bg-thrown text-paper",
};

// A compact grid of squares (documents by questions) for comparing many
// documents at a glance. Each square carries an icon too, not just a color.
export function MatrixView({ model }: { model: GridModel }) {
  const { docs, cols } = model;
  const container = useRef<HTMLDivElement>(null);
  const grid = useRovingGrid(container, docs.length, cols.length, model.matchAt);

  return (
    <ScrollHint label="Results matrix" className="max-h-full overflow-hidden rounded-lg border border-line bg-surface">
      <div ref={container} onKeyDown={grid.onKeyDown} className="w-max min-w-full p-3">
        <table className="border-separate border-spacing-1">
          <caption className="sr-only">Answer state for each document and question. Use the arrow keys to move and Enter to open.</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-surface pr-3 text-left text-xs font-medium text-ink-muted">
                Document
              </th>
              {cols.map((it, c) => (
                <th key={it.id} scope="col" className="w-8 text-center text-[11px] font-medium text-ink-muted tabular-nums">
                  <Tooltip content={it.question} side="bottom">
                    <span tabIndex={-1} className="cursor-default">
                      Q{model.numberOf(c)}
                    </span>
                  </Tooltip>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {docs.map(([name, r], row) => (
              <tr key={name}>
                <th scope="row" className="sticky left-0 z-10 max-w-52 truncate bg-surface pr-3 text-left text-xs font-medium text-ink" title={name}>
                  {name}
                </th>
                {r.state === "done" ? (
                  cols.map((it, col) => {
                    const a = model.answerAt(row, col);
                    if (!a) return <td key={it.id} />;
                    const Icon = STATUS_ICON[a.status];
                    const match = model.matchAt(row, col);
                    const page = a.status === "found" ? `, page ${a.quotes[0].page}` : "";
                    const tip = `Q${model.numberOf(col)}: ${it.question} ${STATUS_LABELS[a.status]}${page}.`;
                    return (
                      <td key={it.id} onFocus={() => grid.onFocusCell(row, col)}>
                        <Tooltip content={tip}>
                          <button
                            type="button"
                            data-row={row}
                            data-col={col}
                            data-cell-status={a.status}
                            tabIndex={match ? grid.tabIndexFor(row, col) : -1}
                            disabled={!match}
                            aria-label={tip}
                            aria-pressed={model.isSelected(row, col)}
                            onClick={() => model.open(row, col)}
                            className={cn(
                              "flex h-8 w-8 items-center justify-center rounded-md transition-transform duration-150 hover:scale-110 disabled:opacity-20 motion-reduce:hover:scale-100",
                              SQUARE[a.status],
                              model.isSelected(row, col) && "ring-2 ring-ink ring-offset-2 ring-offset-surface",
                            )}
                          >
                            <Icon className="h-4 w-4" aria-hidden />
                          </button>
                        </Tooltip>
                      </td>
                    );
                  })
                ) : (
                  <td colSpan={Math.max(cols.length, 1)} className="pl-1">
                    <RunRowStatus result={r} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ScrollHint>
  );
}
