"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

// Ask one more question after a run. It runs only that question, on every
// finished document, and the answers are merged into the table. Nothing is
// asked again.
export function AskBar({ onAsk, asking, onCancel, pendingCount }: { onAsk: (question?: string) => Promise<boolean>; asking: boolean; onCancel: () => void; pendingCount: number }) {
  const [q, setQ] = useState("");
  async function submit() {
    if (q.trim().length < 3 || asking) return;
    const ok = await onAsk(q);
    if (ok) setQ("");
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label htmlFor="ask-more" className="label">
        Ask another
      </label>
      <input
        id="ask-more"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        disabled={asking}
        placeholder="A new question, asked of every document"
        className="h-8 min-w-48 flex-1 border border-line-strong bg-surface px-2.5 text-sm text-ink placeholder:text-ink-faint disabled:opacity-60"
      />
      {asking ? (
        <Button size="sm" onClick={onCancel}>
          Cancel
        </Button>
      ) : (
        <Button size="sm" variant="primary" type="submit" disabled={q.trim().length < 3}>
          <Plus className="h-3.5 w-3.5" aria-hidden /> Ask
        </Button>
      )}
      {asking && (
        <span className="label normal-case tracking-normal" role="status">
          Asking only the new question...
        </span>
      )}
      {!asking && pendingCount > 0 && (
        <button type="button" onClick={() => void onAsk()} className="label border border-line-strong px-2 py-1 normal-case tracking-normal hover:bg-surface-2 hover:text-ink">
          {pendingCount} question{pendingCount === 1 ? " is" : "s are"} in the checklist but not answered yet. Ask {pendingCount === 1 ? "it" : "them"}
        </button>
      )}
    </form>
  );
}
