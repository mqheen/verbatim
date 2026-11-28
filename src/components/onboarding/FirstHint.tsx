"use client";

import { MousePointerClick, X } from "lucide-react";
import { useEffect, useState } from "react";

// A callout with an arrow pointing at the first verified cell. It is fixed to
// the viewport and follows the cell as the page or table scrolls, so the table
// can keep its own scrolling without clipping the callout.
export function FirstHint({ onClose }: { onClose: () => void }) {
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    let frame = 0;
    function place() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>("[data-hint-anchor]");
        if (!el) return setPos(null);
        const r = el.getBoundingClientRect();
        const visible = r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
        setPos(visible ? { left: Math.min(Math.max(r.left + r.width / 2, 150), window.innerWidth - 150), top: r.bottom + 10 } : null);
      });
    }
    place();
    const ro = new ResizeObserver(place);
    ro.observe(document.body);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    const poll = setInterval(place, 500); // the anchor can appear after results render
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      clearInterval(poll);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, []);

  if (!pos) return null;
  return (
    <div role="note" aria-label="Tip" className="fixed z-40 w-72 -translate-x-1/2 animate-rise-in print:hidden" style={{ left: pos.left, top: pos.top }}>
      <div className="mx-auto h-0 w-0 border-x-8 border-b-8 border-x-transparent border-b-primary" aria-hidden />
      <div className="flex items-start gap-2.5 rounded-lg bg-primary p-3 text-sm text-primary-ink shadow-lg">
        <MousePointerClick className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <p className="flex-1">Click any answer to see it highlighted in the PDF.</p>
        <button type="button" onClick={onClose} aria-label="Close tip" className="-m-1 rounded p-1 hover:bg-white/10">
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
