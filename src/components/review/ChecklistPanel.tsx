"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { MAX_ITEMS } from "@/lib/checklist-edit";
import { TEMPLATES } from "@/lib/templates";
import type { ReviewSession } from "./useReviewSession";

const input = "min-w-0 flex-1 rounded-md border border-line bg-paper px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-faint disabled:opacity-60";

export function ChecklistPanel({ session }: { session: ReviewSession }) {
  const { checklist, items, running } = session;
  const [newQuestion, setNewQuestion] = useState("");
  const isTemplate = TEMPLATES.some((t) => t.id === checklist.id);
  const full = items.length >= MAX_ITEMS;

  function add() {
    if (session.addItem(newQuestion)) setNewQuestion("");
  }

  return (
    <Card className="p-4">
      <CardHeader
        eyebrow="Step 1"
        title="Checklist"
        actions={
          <select
            className="h-8 rounded-md border border-line-strong bg-surface px-2 text-sm text-ink"
            value={isTemplate ? checklist.id : ""}
            onChange={(e) => e.target.value && session.chooseTemplate(e.target.value)}
            disabled={running}
            aria-label="Checklist template"
          >
            {!isTemplate && <option value="">Custom</option>}
            {TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        }
      />
      <ol className="mt-3 space-y-1.5">
        {items.map((it, idx) => (
          <li key={it.id} className="flex items-center gap-2">
            <span className="w-5 shrink-0 text-right text-xs text-ink-muted tabular-nums">{idx + 1}</span>
            <input className={input} value={it.question} onChange={(e) => session.updateItem(idx, e.target.value)} disabled={running} aria-label={`Question ${idx + 1}`} />
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => session.removeItem(idx)} disabled={running} aria-label={`Remove question ${idx + 1}`}>
              <X className="h-3.5 w-3.5" aria-hidden />
            </Button>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex gap-2">
        <input
          className={`${input} border-dashed`}
          placeholder="Add your own question"
          value={newQuestion}
          onChange={(e) => setNewQuestion(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          disabled={running || full}
          aria-label="New question"
        />
        <Button onClick={add} disabled={running || full}>
          <Plus className="h-4 w-4" aria-hidden /> Add
        </Button>
      </div>
    </Card>
  );
}
