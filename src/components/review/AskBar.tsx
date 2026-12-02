"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

// Ask one more question after a run. It runs only that question, on every
// finished document, and the answers are merged into the table. Nothing is
// asked again.
export function AskBar({ onAsk, asking, onCancel, pendingCount, locked = false }: { onAsk: (question?: string) => Promise<boolean>; asking: boolean; onCancel: () => void; pendingCount: number; locked?: boolean }) {
  const [q, setQ] = useState("");
  async function submit() {
    if (q.trim().length < 3 || asking) return;
    const ok = await onAsk(q);
    if (ok) setQ("");
  }
  // A new question is a model call, and signed out there are no model calls.
  if (locked) {
    return (
      <p className="label" data-ask-locked>
        Sign in to ask a new question about this document.
      </p>
    );
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label htmlFor="ask-more" className="sr-only">
        Ask a new question
      </label>
      <input
        id="ask-more"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        disabled={asking}
        placeholder="Ask a new question about this document"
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
        <span className="label" role="status">
          Asking only the new question...
        </span>
      )}
      {!asking && pendingCount > 0 && (
        <button
          type="button"
          onClick={() => void onAsk()}
          data-ask-pending
          className="label w-full min-w-0 whitespace-normal border border-line-strong px-2 py-1.5 text-left leading-snug break-words hover:bg-surface-2 hover:text-ink"
        >
          {pendingCount} question{pendingCount === 1 ? " in the checklist has" : "s in the checklist have"} no answer yet. Ask {pendingCount === 1 ? "it" : "them"} now.
        </button>
      )}
    </form>
  );
}
