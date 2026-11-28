"use client";

import { AlertTriangle, CircleDashed, Copy } from "lucide-react";
import { useState } from "react";
import { cn } from "@/components/ui/cn";
import { useToast } from "@/components/ui/Toast";
import { copyText } from "@/lib/clipboard";
import { compareRow, ROW_LABEL, type CompareCell } from "@/lib/compare";
import { citation, oneLine } from "@/lib/display";
import type { ChecklistItem } from "@/lib/types";
import type { FileResult } from "./useReviewSession";

const MAX_DOCS = 4;

// The same questions across two to four documents, side by side, with the
// verified quotes lined up. Words that are not in the other documents' quotes are
// underlined. It only says whether the text differs: it never says which is right.
export function CompareView({ results, items, selected, onSelect }: { results: Record<string, FileResult>; items: ChecklistItem[]; selected: { file: string; itemId: string } | null; onSelect: (file: string, itemId: string) => void }) {
  const toast = useToast();
  const done = Object.entries(results).flatMap(([name, r]) => (r.state === "done" ? [[name, r] as const] : []));
  const [picked, setPicked] = useState<string[] | null>(null);
  const names = (picked ?? done.map(([n]) => n)).filter((n) => done.some(([d]) => d === n)).slice(0, MAX_DOCS);
  const docs = done.filter(([n]) => names.includes(n));

  function toggle(name: string) {
    const cur = names;
    if (cur.includes(name)) setPicked(cur.filter((n) => n !== name));
    else if (cur.length < MAX_DOCS) setPicked([...cur, name]);
  }

  async function copy(file: string, page: number, text: string) {
    const ok = await copyText(citation(file, page, text));
    toast({ title: ok ? "Citation copied" : "Could not copy", description: ok ? `${file}, p. ${page}` : "Your browser blocked the clipboard.", tone: ok ? "success" : "error" });
  }

  if (done.length < 2) return <p className="px-4 py-10 text-center text-sm text-ink-muted">Compare needs at least two reviewed documents.</p>;

  return (
    <div>
      <fieldset className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border border-line bg-surface px-3 py-2">
        <legend className="label px-1">Compare (2 to {MAX_DOCS} documents)</legend>
        {done.map(([name]) => {
          const on = names.includes(name);
          return (
            <label key={name} className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={on} disabled={(!on && names.length >= MAX_DOCS) || (on && names.length <= 2)} onChange={() => toggle(name)} />
              <span className="max-w-48 truncate" title={name}>
                {name}
              </span>
            </label>
          );
        })}
      </fieldset>

      <div className="overflow-x-auto border border-line bg-surface">
        <table className="w-full table-fixed border-collapse text-left" style={{ minWidth: `${12 + docs.length * 14}rem` }}>
          <caption className="sr-only">The same questions for {docs.length} documents. Words underlined are not in the other documents&apos; quotes.</caption>
          <thead>
            <tr className="border-b border-rule">
              <th scope="col" className="label w-44 px-3 py-2 font-normal">
                Question
              </th>
              {docs.map(([name]) => (
                <th key={name} scope="col" className="label px-3 py-2 font-normal normal-case tracking-normal text-ink" title={name}>
                  <span className="block truncate font-medium">{name}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => {
              const cells: CompareCell[] = docs.map(([, r]) => {
                const a = r.state === "done" ? r.review.answers.find((x) => x.itemId === it.id) : undefined;
                const q = a?.status === "found" ? a.quotes[0] : undefined;
                return { status: a?.status ?? null, text: q ? oneLine(q.text) : null, page: q?.page ?? null };
              });
              const row = compareRow(cells);
              return (
                <tr key={it.id} className="border-b border-line align-top last:border-b-0">
                  <th scope="row" className="px-3 py-2.5 text-left font-normal">
                    <span className="font-mono text-xs text-ink-muted tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                    <span className="mt-0.5 block text-[13px] leading-snug font-medium">{it.question}</span>
                    <span className={cn("label mt-1 block text-[10px]", row.kind === "different" || row.kind === "partial" ? "text-ink" : "text-ink-faint")}>{ROW_LABEL[row.kind]}</span>
                  </th>
                  {docs.map(([name], c) => {
                    const cell = cells[c];
                    const words = row.words[c];
                    const on = selected?.file === name && selected.itemId === it.id;
                    return (
                      <td key={name} className={cn("px-3 py-2.5", on && "bg-verified-soft", cell.status === "unsupported" && "hatch")}>
                        {words && cell.text ? (
                          <>
                            <button type="button" onClick={() => onSelect(name, it.id)} className="block w-full text-left text-[13px] leading-snug">
                              &ldquo;
                              {words.map((w, k) => (
                                <span key={k}>
                                  {k > 0 && " "}
                                  <span className={w.differs ? "bg-surface-3 font-semibold underline decoration-ink decoration-2 underline-offset-2" : ""}>{w.text}</span>
                                </span>
                              ))}
                              &rdquo;
                            </button>
                            <span className="mt-1 flex items-center gap-2 font-mono text-[10.5px] text-ink-muted">
                              p.{cell.page}
                              <button type="button" onClick={() => void copy(name, cell.page ?? 1, cell.text ?? "")} aria-label={`Copy citation for ${name}, question ${i + 1}`} className="inline-flex items-center gap-1 border border-line-strong px-1 py-0.5 hover:bg-surface-2 hover:text-ink">
                                <Copy className="h-3 w-3" aria-hidden /> Cite
                              </button>
                            </span>
                          </>
                        ) : cell.status === "unsupported" ? (
                          <button type="button" onClick={() => onSelect(name, it.id)} className="flex items-center gap-1.5 text-left text-[13px] text-thrown-ink">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden /> Thrown out
                          </button>
                        ) : (
                          <span className="flex items-center gap-1.5 text-[13px] text-ink-muted">
                            <CircleDashed className="h-3.5 w-3.5 shrink-0" aria-hidden /> {cell.status === null ? "Not asked" : "Not in document"}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
