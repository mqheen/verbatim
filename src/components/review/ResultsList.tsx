"use client";

import { Card } from "@/components/ui/Card";
import { AnswerCell } from "./AnswerCell";
import { DocHeader } from "./DocHeader";
import type { GridModel } from "./gridModel";
import { RunRowStatus } from "./RunRowStatus";

// The narrow-screen layout: one card per document, questions listed down the
// card. Same cells and the same filter as the table.
export function ResultsList({ model }: { model: GridModel }) {
  const { docs, cols } = model;
  return (
    <div className="space-y-4">
      {docs.map(([name, r], row) => (
        <Card key={name} className="p-3">
          <DocHeader name={name} result={r} compact items={model.items} />
          {r.state === "done" ? (
            <ol className="mt-3 space-y-3">
              {cols.map((it, col) => {
                const a = model.answerAt(row, col);
                if (!a || !model.matchAt(row, col)) return null;
                return (
                  <li key={it.id}>
                    <p className="mb-1 text-xs font-medium text-ink-muted">
                      <span className="tabular-nums">{model.numberOf(col)}.</span> {it.question}
                    </p>
                    <AnswerCell
                      answer={a}
                      compact
                      selected={model.isSelected(row, col)}
                      onOpen={() => model.open(row, col)}
                      hintAnchor={model.anchor?.row === row && model.anchor.col === col}
                    />
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="mt-2">
              <RunRowStatus result={r} file={model.fileFor(name)} onCancel={() => model.actions.cancel(name)} onRetry={() => model.actions.retry(name)} />
            </div>
          )}
        </Card>
      ))}
      {cols.length === 0 && <p className="py-6 text-center text-sm text-ink-muted">No answers match. Clear the filter or search to see everything.</p>}
    </div>
  );
}
