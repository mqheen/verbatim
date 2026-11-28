"use client";

import { ChevronDown, ChevronUp, Download, GripVertical, LayoutGrid, Link2, MessageSquarePlus, Plus, Save, Upload, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { cn } from "@/components/ui/cn";
import { useToast } from "@/components/ui/Toast";
import { exportChecklist, encodeShare, LIMIT_MESSAGE, parseChecklistJson, removeSaved, upsertSaved } from "@/lib/checklist-io";
import { MAX_ITEMS, slug } from "@/lib/checklist-edit";
import { loadSaved, storeSaved } from "@/lib/saved-checklists";
import type { Checklist } from "@/lib/types";
import { TemplateGallery } from "./TemplateGallery";
import type { ReviewSession } from "./useReviewSession";

const input = "min-w-0 flex-1 rounded-md border border-line bg-paper px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-faint disabled:opacity-60";

// Saved checklists, read from this browser after hydration.
const EMPTY: Checklist[] = [];
let savedCache: Checklist[] | null = null;
const listeners = new Set<() => void>();
function getSaved() {
  return (savedCache ??= loadSaved());
}
function setSaved(next: Checklist[]) {
  savedCache = next;
  storeSaved(next);
  listeners.forEach((l) => l());
}
function useSaved() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getSaved,
    () => EMPTY,
  );
}

export function ChecklistPanel({ session }: { session: ReviewSession }) {
  const { checklist, items, running } = session;
  const toast = useToast();
  const saved = useSaved();
  const [newQuestion, setNewQuestion] = useState("");
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [saving, setSaving] = useState<string | null>(null); // the name being typed, or null
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [guidanceOpen, setGuidanceOpen] = useState<Set<number>>(new Set());
  const handles = useRef<(HTMLButtonElement | null)[]>([]);
  const refocus = useRef<number | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const full = items.length >= MAX_ITEMS;

  // After a keyboard move the list re-renders, so put focus back on the handle.
  useEffect(() => {
    if (refocus.current !== null) {
      handles.current[refocus.current]?.focus();
      refocus.current = null;
    }
  });

  function add() {
    if (full) return toast({ title: LIMIT_MESSAGE, tone: "info" });
    if (session.addItem(newQuestion)) setNewQuestion("");
  }

  function remove(idx: number) {
    const item = items[idx];
    session.removeItem(idx);
    toast({
      title: "Question removed",
      description: item.question,
      action: { label: "Undo", onClick: () => session.insertItem(idx, item) },
      durationMs: 7000,
    });
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= items.length) return;
    session.moveItem(from, to);
    refocus.current = to;
  }

  function save() {
    const name = (saving ?? "").trim();
    if (!name) return;
    setSaved(upsertSaved(getSaved(), { ...checklist, name }));
    setSaving(null);
    toast({ title: "Checklist saved", description: `"${name}" is saved in this browser.`, tone: "success" });
  }

  function exportJson() {
    const url = URL.createObjectURL(new Blob([exportChecklist(checklist)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug(checklist.name, new Set())}-checklist.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importJson(file: File | undefined) {
    if (!file) return;
    if (file.size > 200_000) return toast({ title: "That file is too big to be a checklist", tone: "error" });
    const r = parseChecklistJson(await file.text());
    if (!r.ok) return toast({ title: "Could not import that checklist", description: r.error, tone: "error" });
    session.replaceChecklist(r.checklist);
    toast({ title: "Checklist imported", description: `${r.checklist.items.length} questions from "${r.checklist.name}".`, tone: "success" });
  }

  async function share() {
    const url = location.origin + location.pathname + encodeShare(checklist);
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: "Link copied", description: "Anyone with it gets this checklist. It contains the questions, not your documents.", tone: "success" });
    } catch {
      window.prompt("Copy this link", url);
    }
  }

  return (
    <Card className="group/list p-4">
      <CardHeader
        eyebrow="Step 1"
        title={checklist.name}
        actions={
          <Button size="sm" onClick={() => setGalleryOpen(true)} disabled={running}>
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden /> Templates
          </Button>
        }
      />
      <p className="mt-1 text-xs text-ink-muted tabular-nums">
        {items.length} of {MAX_ITEMS} questions.
        {/* The reorder hint shows when the pointer is over the checklist or focus is inside it. */}
        <span className="opacity-0 transition-opacity duration-150 group-focus-within/list:opacity-100 group-hover/list:opacity-100"> Drag the grip, or focus it and use the arrow keys, to reorder.</span>
      </p>
      <ol className="mt-3 space-y-1.5">
        {items.map((it, idx) => {
          const showGuidance = guidanceOpen.has(idx) || Boolean(it.guidance);
          return (
            <li
              key={it.id}
              onDragOver={(e) => {
                if (dragFrom === null) return;
                e.preventDefault();
                setOverIdx(idx);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragFrom !== null) move(dragFrom, idx);
                setDragFrom(null);
                setOverIdx(null);
              }}
              className={cn("rounded-md", overIdx === idx && dragFrom !== null && dragFrom !== idx && "outline-2 outline-dashed outline-verified", dragFrom === idx && "opacity-50")}
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  ref={(el) => {
                    handles.current[idx] = el;
                  }}
                  draggable={!running}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(idx));
                    setDragFrom(idx);
                  }}
                  onDragEnd={() => {
                    setDragFrom(null);
                    setOverIdx(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                      e.preventDefault();
                      move(idx, idx + (e.key === "ArrowUp" ? -1 : 1));
                    }
                  }}
                  disabled={running}
                  aria-label={`Move question ${idx + 1}. Use the up and down arrow keys.`}
                  className="flex h-8 w-6 shrink-0 cursor-grab items-center justify-center rounded text-ink-faint hover:bg-surface-2 hover:text-ink active:cursor-grabbing disabled:opacity-40"
                >
                  <GripVertical className="h-4 w-4" aria-hidden />
                </button>
                <span className="w-5 shrink-0 text-right text-xs text-ink-muted tabular-nums">{idx + 1}</span>
                <input className={input} value={it.question} onChange={(e) => session.updateItem(idx, e.target.value)} disabled={running} aria-label={`Question ${idx + 1}`} />
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn("h-8 w-8", it.guidance && "text-verified")}
                  onClick={() =>
                    setGuidanceOpen((s) => {
                      const n = new Set(s);
                      if (n.has(idx)) n.delete(idx);
                      else n.add(idx);
                      return n;
                    })
                  }
                  aria-expanded={showGuidance}
                  aria-label={`${showGuidance ? "Hide" : "Add"} guidance for question ${idx + 1}`}
                  title="Add a hint about what counts as an answer"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => remove(idx)} disabled={running} aria-label={`Remove question ${idx + 1}`}>
                  <X className="h-3.5 w-3.5" aria-hidden />
                </Button>
              </div>
              {showGuidance && (
                <div className="mt-1 ml-[3.25rem] flex items-start gap-1">
                  <textarea
                    className={cn(input, "h-16 resize-y text-xs")}
                    placeholder="Optional guidance for the model, such as what counts as an answer"
                    value={it.guidance ?? ""}
                    maxLength={300}
                    onChange={(e) => session.updateGuidance(idx, e.target.value)}
                    disabled={running}
                    aria-label={`Guidance for question ${idx + 1}`}
                  />
                  <div className="flex flex-col">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => move(idx, idx - 1)} disabled={running || idx === 0} aria-label={`Move question ${idx + 1} up`}>
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => move(idx, idx + 1)} disabled={running || idx === items.length - 1} aria-label={`Move question ${idx + 1} down`}>
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <div className="mt-3 flex gap-2">
        <input
          className={`${input} border-dashed`}
          placeholder={full ? "Question limit reached" : "Add your own question"}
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
      {full && <p className="mt-1.5 text-xs text-ink-muted">{LIMIT_MESSAGE}</p>}

      <div className="mt-4 border-t border-line pt-3">
        {saving !== null ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <input autoFocus className={input} placeholder="Name this checklist" value={saving} maxLength={100} onChange={(e) => setSaving(e.target.value)} aria-label="Checklist name" />
            <Button type="submit" variant="primary" size="sm" disabled={!saving.trim()}>
              Save
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSaving(null)}>
              Cancel
            </Button>
          </form>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" onClick={() => setSaving(checklist.id === "custom" ? checklist.name : `${checklist.name} (mine)`)} disabled={running}>
              <Save className="h-3.5 w-3.5" aria-hidden /> Save
            </Button>
            <Button size="sm" onClick={() => importRef.current?.click()} disabled={running}>
              <Upload className="h-3.5 w-3.5" aria-hidden /> Import
            </Button>
            <Button size="sm" onClick={exportJson} aria-label="Export checklist as JSON">
              <Download className="h-3.5 w-3.5" aria-hidden /> Export
            </Button>
            <Button size="sm" onClick={share} aria-label="Copy a share link for this checklist">
              <Link2 className="h-3.5 w-3.5" aria-hidden /> Share link
            </Button>
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              tabIndex={-1}
              aria-label="Import a checklist JSON file"
              onChange={(e) => {
                void importJson(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
        )}
      </div>

      <TemplateGallery
        open={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        currentId={checklist.id}
        saved={saved}
        onPickTemplate={session.chooseTemplate}
        onPickSaved={session.replaceChecklist}
        onDeleteSaved={(name) => setSaved(removeSaved(getSaved(), name))}
      />
    </Card>
  );
}
