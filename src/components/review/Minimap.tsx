"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { cn } from "@/components/ui/cn";
import { nearestMark, scrollTopAfterDrag, scrollTopForCenter, viewWindow, type Mark } from "@/lib/minimap";

// A tall strip beside the document: every page, a tick for each verified quote,
// and a window showing what is on screen. Click to jump, drag the window to
// scrub, or use the arrow keys. Only quotes with a place in the document have a
// tick: "not in document" and thrown-out answers have no position to show.
export function Minimap({
  scrollRef,
  pageCount,
  marks,
  selectedItemId,
  hoverItemId,
  labels,
  numbers,
  onSelectItem,
  onHoverItem,
}: {
  scrollRef: RefObject<HTMLElement | null>;
  pageCount: number;
  marks: Mark[];
  selectedItemId: string;
  hoverItemId: string | null;
  labels: Record<string, string>;
  numbers: Record<string, number>;
  onSelectItem: (id: string) => void;
  onHoverItem: (id: string | null) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startY: number; startTop: number } | null>(null);
  const [win, setWin] = useState({ top: 0, size: 1 });
  const [tip, setTip] = useState<{ id: string; y: number } | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setWin(viewWindow(el.scrollTop, el.clientHeight, el.scrollHeight));
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [scrollRef, pageCount]);

  const fractionAt = (clientY: number) => {
    const r = strip.current?.getBoundingClientRect();
    return r && r.height > 0 ? Math.min(1, Math.max(0, (clientY - r.top) / r.height)) : 0;
  };
  const scrollTo = (top: number) => scrollRef.current?.scrollTo({ top, behavior: "auto" });

  const grouped = useMemo(() => marks, [marks]);

  return (
    <div
      ref={strip}
      role="slider"
      tabIndex={0}
      aria-label="Document minimap. Drag the window or press the arrow keys to scroll the document."
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(win.top * 100)}
      className="relative hidden w-11 shrink-0 cursor-pointer touch-none border-l border-rule bg-surface select-none sm:block"
      onPointerDown={(e) => {
        const el = scrollRef.current;
        if (!el) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const f = fractionAt(e.clientY);
        const insideWindow = f >= win.top && f <= win.top + win.size;
        if (!insideWindow) scrollTo(scrollTopForCenter(f, el.clientHeight, el.scrollHeight));
        drag.current = { startY: e.clientY, startTop: insideWindow ? el.scrollTop : scrollTopForCenter(f, el.clientHeight, el.scrollHeight) };
      }}
      onPointerMove={(e) => {
        const el = scrollRef.current;
        const r = strip.current?.getBoundingClientRect();
        if (el && r && drag.current && e.buttons === 1) {
          scrollTo(scrollTopAfterDrag(drag.current.startTop, (e.clientY - drag.current.startY) / r.height, el.clientHeight, el.scrollHeight));
        } else if (r) {
          const f = fractionAt(e.clientY);
          const m = nearestMark(grouped, f, 8 / r.height);
          setTip(m ? { id: m.itemId, y: m.y } : null);
          onHoverItem(m ? m.itemId : null);
        }
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerLeave={() => {
        setTip(null);
        onHoverItem(null);
      }}
      onClick={(e) => {
        const r = strip.current?.getBoundingClientRect();
        if (!r) return;
        const m = nearestMark(grouped, fractionAt(e.clientY), 8 / r.height);
        if (m) onSelectItem(m.itemId);
      }}
      onKeyDown={(e) => {
        const el = scrollRef.current;
        if (!el) return;
        const step = el.clientHeight * 0.4;
        if (e.key === "ArrowDown" || e.key === "PageDown") el.scrollBy({ top: step });
        else if (e.key === "ArrowUp" || e.key === "PageUp") el.scrollBy({ top: -step });
        else if (e.key === "Home") el.scrollTo({ top: 0 });
        else if (e.key === "End") el.scrollTo({ top: el.scrollHeight });
        else return;
        e.preventDefault();
      }}
    >
      {Array.from({ length: pageCount }, (_, i) => (
        <div key={i} className="absolute inset-x-1.5 border border-line bg-paper" style={{ top: `${(i / pageCount) * 100 + 0.4}%`, height: `${100 / pageCount - 0.8}%` }}>
          <span className="label absolute top-0.5 left-1 text-[9px] text-ink-faint">{i + 1}</span>
        </div>
      ))}
      {grouped.map((m, i) => {
        const on = m.itemId === selectedItemId;
        const hot = m.itemId === hoverItemId;
        return (
          <span
            key={`${m.itemId}-${i}`}
            data-minimap-tick={m.itemId}
            className={cn("pointer-events-none absolute right-1.5 left-1.5", on ? "h-[5px] bg-verified" : hot ? "h-[5px] bg-verified" : "h-[3px] bg-verified/50")}
            style={{ top: `calc(${m.y * 100}% - 1.5px)` }}
          />
        );
      })}
      <div
        className="pointer-events-none absolute inset-x-0 border-y border-ink bg-ink/[0.07]"
        style={{ top: `${win.top * 100}%`, height: `${Math.max(win.size * 100, 1.5)}%` }}
        aria-hidden
      />
      {tip && (
        <div
          role="tooltip"
          className="pointer-events-none absolute right-full z-20 mr-2 w-56 -translate-y-1/2 border border-rule bg-surface px-2 py-1.5 text-xs leading-snug text-ink shadow-md"
          style={{ top: `${tip.y * 100}%` }}
        >
          <span className="label mr-1 text-verified-ink">Q{numbers[tip.id]}</span>
          {labels[tip.id]}
        </div>
      )}
    </div>
  );
}
