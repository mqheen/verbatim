"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

// A horizontal scroller that shows a fade and an arrow on any side that has
// more content, so wide tables don't hide columns silently. The arrows scroll
// by most of a screen when clicked.
export function ScrollHint({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    function update() {
      if (!el) return;
      setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    }
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  function scroll(dir: 1 | -1) {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  }

  return (
    <div className={cn("relative", className)}>
      <div ref={ref} className="h-full max-h-[inherit] overflow-auto" role="region" aria-label={label} tabIndex={-1}>
        {children}
      </div>
      {edges.left && (
        <button
          type="button"
          onClick={() => scroll(-1)}
          aria-label="Scroll left to see more columns"
          className="absolute inset-y-0 left-[7rem] z-20 sm:left-[10rem] flex w-12 items-center justify-start bg-gradient-to-r from-surface to-transparent pl-1 text-ink-muted hover:text-ink"
        >
          <ChevronLeft className="h-5 w-5 rounded-full bg-surface shadow-md" aria-hidden />
        </button>
      )}
      {edges.right && (
        <button
          type="button"
          onClick={() => scroll(1)}
          aria-label="Scroll right to see more columns"
          className="absolute inset-y-0 right-0 z-20 flex w-14 items-center justify-end bg-gradient-to-l from-surface to-transparent pr-1.5 text-ink-muted hover:text-ink"
        >
          <ChevronRight className="h-6 w-6 rounded-full bg-surface p-0.5 shadow-md motion-safe:animate-[pulse_2s_ease-in-out_2]" aria-hidden />
        </button>
      )}
    </div>
  );
}
