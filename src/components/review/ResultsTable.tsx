"use client";

import { useRef } from "react";
import { ScrollHint } from "@/components/workspace/ScrollHint";
import { AnswerCell } from "./AnswerCell";
import { DocHeader } from "./DocHeader";
import type { GridModel } from "./gridModel";
import { RunRowStatus } from "./RunRowStatus";
import { useRovingGrid } from "./useRovingGrid";

// Documents as rows, questions as columns. Arrow keys move between cells and
// Enter opens one. Filtered-out cells are shown faintly and skipped.
export function ResultsTable({ model, fill = false }: { model: GridModel; fill?: boolean }) {
  const { docs, cols } = model;
  const container = useRef<HTMLDivElement>(null);
  const grid = useRovingGrid(container, docs.length, cols.length, model.matchAt);

  return (
    <ScrollHint
      label="Results table"
      className={fill ? "h-full max-h-full overflow-hidden rounded-lg border border-line bg-surface" : "max-h-[75vh] overflow-hidden rounded-lg border border-line bg-surface"}
    >
      <div ref={container} onKeyDown={grid.onKeyDown}>
        <table className="w-full border-separate border-spacing-0 text-sm">
          <caption className="sr-only">Answers for each document. Use the arrow keys to move between answers and Enter to open one.</caption>
          <thead className="sticky top-0 z-20">
            <tr>
              <th scope="col" className="sticky left-0 z-10 w-36 min-w-36 border-b border-line bg-surface-2 px-3 py-2 text-left align-bottom font-medium text-ink sm:w-52 sm:min-w-52">
                Document
              </th>
              {cols.map((it, c) => (
                <th key={it.id} scope="col" className="w-56 min-w-52 border-b border-line bg-surface-2 px-2.5 py-2 text-left align-bottom text-xs leading-snug font-medium text-ink-muted">
                  <span className="mr-1 text-ink-faint tabular-nums">{model.numberOf(c)}.</span>
                  {it.question}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {docs.map(([name, r], row) => (
              <tr key={name}>
                <th scope="row" className="sticky left-0 z-10 border-b border-line bg-surface px-3 py-2.5 text-left align-top text-ink">
                  <DocHeader name={name} result={r} items={model.items} />
                </th>
                {r.state === "done" ? (
                  cols.map((it, col) => {
                    const a = model.answerAt(row, col);
                    return (
                      <td key={it.id} className="border-b border-line p-1.5 align-top" onFocus={() => grid.onFocusCell(row, col)}>
                        {a ? (
                          <AnswerCell
                            answer={a}
                            dimmed={!model.matchAt(row, col)}
                            selected={model.isSelected(row, col)}
                            onOpen={() => model.open(row, col)}
                            tabIndex={grid.tabIndexFor(row, col)}
                            hintAnchor={model.anchor?.row === row && model.anchor.col === col}
                            pos={{ row, col }}
                          />
                        ) : (
                          <div className="px-2 py-1.5 text-xs text-ink-muted">Not asked</div>
                        )}
                      </td>
                    );
                  })
                ) : (
                  <td colSpan={Math.max(cols.length, 1)} className="border-b border-line px-3 py-3 align-top">
                    <RunRowStatus result={r} file={model.fileFor(name)} onCancel={() => model.actions.cancel(name)} onRetry={() => model.actions.retry(name)} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {cols.length === 0 && <p className="px-4 py-8 text-center text-sm text-ink-muted">No answers match. Clear the filter or search to see everything.</p>}
      </div>
    </ScrollHint>
  );
}
