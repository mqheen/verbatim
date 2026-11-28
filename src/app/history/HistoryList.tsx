"use client";

import { Check, Pencil, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import type { ReviewListItem } from "@/lib/history-data";
import { formatSavedDate } from "@/lib/saved-results";

// The list of saved reviews, with rename and delete. Deleting removes the review, its answers
// and its stored PDFs for good, and says so first.
export function HistoryList({ initial }: { initial: ReviewListItem[] }) {
  const router = useRouter();
  const toast = useToast();
  const [items, setItems] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function rename(id: string) {
    const title = draft.trim();
    if (!title) return;
    setBusy(id);
    const res = await fetch(`/api/reviews/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ title }) });
    setBusy(null);
    if (!res.ok) return toast({ title: "Could not rename", description: (await res.json().catch(() => null))?.error, tone: "error" });
    setItems((l) => l.map((r) => (r.id === id ? { ...r, title } : r)));
    setEditing(null);
  }

  async function remove(id: string) {
    setBusy(id);
    const res = await fetch(`/api/reviews/${id}`, { method: "DELETE" });
    setBusy(null);
    if (!res.ok) return toast({ title: "Could not delete", description: (await res.json().catch(() => null))?.error, tone: "error" });
    setItems((l) => l.filter((r) => r.id !== id));
    setConfirming(null);
    toast({ title: "Review deleted", description: "Its answers and stored PDFs were removed.", tone: "success" });
    router.refresh();
  }

  if (items.length === 0) {
    return (
      <EmptyState kicker="Nothing yet" title="No saved reviews">
        Reviews of your own PDFs show up here. Go back to the home page, add a PDF and press Review.
      </EmptyState>
    );
  }

  return (
    <ul className="divide-y divide-line border border-line bg-surface">
      {items.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div className="min-w-0 flex-1 basis-64">
            {editing === r.id ? (
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void rename(r.id);
                }}
              >
                <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={200} aria-label="Review title" className="h-8 min-w-0 flex-1 border border-line-strong bg-paper px-2 text-sm" />
                <Button size="sm" type="submit" disabled={busy === r.id} aria-label="Save the new title">
                  <Check className="h-3.5 w-3.5" aria-hidden />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(null)} aria-label="Cancel renaming">
                  <X className="h-3.5 w-3.5" aria-hidden />
                </Button>
              </form>
            ) : (
              <Link href={`/history/${r.id}`} className="block truncate font-medium text-ink underline-offset-4 hover:underline">
                {r.title}
              </Link>
            )}
            <p className="mt-0.5 text-xs text-ink-muted">
              {formatSavedDate(r.createdAt)} · {r.documents} document{r.documents === 1 ? "" : "s"}
              {r.status === "running" && " · not finished"}
              {r.status === "partial" && " · one or more failed"}
              {r.status === "error" && " · failed"}
            </p>
          </div>
          <p className="text-xs text-ink-muted tabular-nums">
            {r.found} verified · {r.notFound} not in document · {r.unsupported} thrown out
          </p>
          <div className="flex items-center gap-1">
            {confirming === r.id ? (
              <>
                <span className="text-xs text-ink">Delete this review and its PDFs for good?</span>
                <Button size="sm" variant="danger" onClick={() => void remove(r.id)} disabled={busy === r.id}>
                  Delete
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
                  Keep
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="ghost" onClick={() => (setEditing(r.id), setDraft(r.title))} aria-label={`Rename ${r.title}`}>
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirming(r.id)} aria-label={`Delete ${r.title}`}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </Button>
              </>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
