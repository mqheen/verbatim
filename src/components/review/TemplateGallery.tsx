"use client";

import { FileText, Home, Lock, Microscope, Trash2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { Dialog } from "@/components/ui/Dialog";
import { TEMPLATES } from "@/lib/templates";
import type { Checklist } from "@/lib/types";

const ICONS: Record<string, LucideIcon> = { contracts: FileText, privacy: Lock, ml_papers: Microscope, leases: Home };

// Template cards, plus the user's saved checklists. Picking one replaces the
// current checklist.
export function TemplateGallery({
  open,
  onClose,
  currentId,
  saved,
  onPickTemplate,
  onPickSaved,
  onDeleteSaved,
  where = "this browser",
}: {
  open: boolean;
  onClose: () => void;
  currentId: string;
  saved: Checklist[];
  onPickTemplate: (id: string) => void;
  onPickSaved: (c: Checklist) => void;
  onDeleteSaved: (name: string) => void;
  where?: string;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Choose a checklist" description="Start from a template, then edit it however you like." className="w-[min(94vw,44rem)]">
      <ul className="grid gap-3 sm:grid-cols-2">
        {TEMPLATES.map((t) => {
          const Icon = ICONS[t.id] ?? FileText;
          const current = t.id === currentId;
          return (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => {
                  onPickTemplate(t.id);
                  onClose();
                }}
                aria-pressed={current}
                className={cn(
                  "flex h-full w-full flex-col items-start gap-1.5 rounded-lg border p-4 text-left transition-[background-color,border-color] hover:bg-surface-2",
                  current ? "border-verified bg-verified-soft" : "border-line bg-surface",
                )}
              >
                <Icon className="h-5 w-5 text-verified" aria-hidden />
                <span className="font-serif text-base font-medium">{t.name}</span>
                <span className="text-sm text-ink-muted">{t.description}</span>
                <span className="mt-auto pt-1 text-xs text-ink-muted tabular-nums">
                  {t.items.length} questions{current && " · selected"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <h3 className="mt-5 text-sm font-medium">Your saved checklists</h3>
      {saved.length === 0 ? (
        <p className="mt-1 text-sm text-ink-muted">Nothing saved yet. Edit a checklist and use Save to keep it in {where}.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line rounded-md border border-line">
          {saved.map((c) => (
            <li key={c.name} className="flex items-center gap-2 px-3 py-2">
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => {
                  onPickSaved(c);
                  onClose();
                }}
              >
                <span className="block truncate text-sm font-medium">{c.name}</span>
                <span className="text-xs text-ink-muted tabular-nums">{c.items.length} questions</span>
              </button>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onDeleteSaved(c.name)} aria-label={`Delete saved checklist ${c.name}`}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
