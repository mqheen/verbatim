"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { cn } from "@/components/ui/cn";
import { placeNotes } from "@/lib/margin-notes";

const NOTE_H = 88;
const GAP = 8;

interface Placed {
  id: string;
  top: number;
}

// Side notes: each verified answer in the margin beside its quote, linked to it
// by the same numbered marker the page margin uses, and by hover emphasis.
// Notes follow the scroll, never overlap (see lib/margin-notes.ts), and only
// answers whose quote is on screen get a note.
export function SideNotes({
  scrollRef,
  labels,
  numbers,
  pageOf,
  selectedItemId,
  hoverItemId,
  onSelectItem,
  onHoverItem,
}: {
  scrollRef: RefObject<HTMLElement | null>;
  labels: Record<string, string>;
  numbers: Record<string, number>;
  pageOf: Record<string, number>;
  selectedItemId: string;
  hoverItemId: string | null;
  onSelectItem: (id: string) => void;
  onHoverItem: (id: string | null) => void;
}) {
  const [placed, setPlaced] = useState<Placed[]>([]);
  const wrap = useRef<HTMLDivElement>(null);
  const last = useRef("");

  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const box = wrap.current;
      if (!box) return;
      const r = root.getBoundingClientRect();
      const seen = new Set<string>();
      const specs: { id: string; y: number; height: number }[] = [];
      for (const el of root.querySelectorAll<HTMLElement>("[data-hl-item]")) {
        const id = el.dataset.hlItem!;
        if (seen.has(id)) continue;
        const b = el.getBoundingClientRect();
        if (b.bottom < r.top + 4 || b.top > r.bottom - 4) continue;
        seen.add(id);
        specs.push({ id, y: b.top - r.top - 6, height: NOTE_H });
      }
      const tops = placeNotes(specs, 4, Math.max(4, box.clientHeight - NOTE_H - 4), GAP);
      const next = specs.map((s) => ({ id: s.id, top: Math.round(tops.get(s.id) ?? s.y) }));
      const key = JSON.stringify(next);
      if (key !== last.current) {
        last.current = key;
        setPlaced(next);
      }
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    schedule();
    root.addEventListener("scroll", schedule, { passive: true });
    const ro = new ResizeObserver(schedule);
    ro.observe(root);
    // Highlight boxes appear as pages finish drawing.
    const mo = new MutationObserver(schedule);
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(raf);
      root.removeEventListener("scroll", schedule);
      ro.disconnect();
      mo.disconnect();
    };
  }, [scrollRef]);

  return (
    <div ref={wrap} className="relative w-44 shrink-0 overflow-hidden border-l border-line bg-surface" aria-label="Side notes">
      {placed.length === 0 && <p className="label p-3 normal-case tracking-normal">No verified quote is on screen. Scroll to find one.</p>}
      {placed.map((p) => {
        const on = p.id === selectedItemId;
        const hot = p.id === hoverItemId;
        return (
          <button
            key={p.id}
            type="button"
            data-note={p.id}
            onClick={() => onSelectItem(p.id)}
            onMouseEnter={() => onHoverItem(p.id)}
            onMouseLeave={() => onHoverItem(null)}
            onFocus={() => onHoverItem(p.id)}
            onBlur={() => onHoverItem(null)}
            aria-pressed={on}
            className={cn(
              "absolute right-2 left-2 overflow-hidden border-l-[3px] px-2 py-1.5 text-left transition-[top,background-color] duration-200 motion-reduce:transition-none",
              on ? "border-verified bg-verified-soft" : hot ? "border-verified/70 bg-surface-2" : "border-line-strong bg-paper hover:bg-surface-2",
            )}
            style={{ top: p.top, height: NOTE_H }}
          >
            <span className="flex items-center gap-1.5">
              <span className={cn("flex h-[18px] min-w-[22px] items-center justify-center border px-1 font-mono text-[10px] leading-none font-medium tabular-nums", on ? "border-verified bg-verified text-paper" : "border-line-strong bg-surface text-ink-muted")}>
                {numbers[p.id]}
              </span>
              <span className="label text-[10px]">p.{pageOf[p.id]} · verified</span>
            </span>
            <span className="mt-1 line-clamp-3 text-[12px] leading-snug text-ink">{labels[p.id]}</span>
          </button>
        );
      })}
    </div>
  );
}
