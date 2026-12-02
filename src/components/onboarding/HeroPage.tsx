"use client";

import { CheckCircle2 } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useReducedMotion } from "@/components/ui/useReducedMotion";
import crop from "@/lib/home-crop.json";

// A crop of a real page, beside the hero text. The image is the sample research paper's page, drawn
// from the actual PDF and saved as a picture, so the home page does not load pdf.js. The highlight
// sits where the app's own viewer put it for the saved, verified quote, and the page number is that
// answer's page. Both come from home-crop.json, which scripts/crop/make-home-crop.spec.ts writes from
// the saved review. Nothing is drawn by hand. The highlight sweeps across the quote once, then the mark
// appears. Clicking it opens the sample.

const LINE_DELAY = 300; // between one line of the sweep and the next
const FIRST = 250; // before the sweep starts
// A 1 pixel picture for the <img> to show where the real one is not used (see below).
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const pct = (n: number) => `${(n * 100).toFixed(3)}%`;
const at = (ms: number): CSSProperties => ({ "--d": `${ms}ms` }) as CSSProperties;

export function HeroPage({ onOpen, disabled = false }: { onOpen: () => void; disabled?: boolean }) {
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  // Waits until the picture is on screen, so the sweep is seen, and plays once. For reduced motion the
  // stylesheet shows the finished state straight away.
  const state = reduced ? "done" : seen ? "play" : "idle";

  useEffect(() => {
    if (reduced) return;
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      const t = requestAnimationFrame(() => setSeen(true));
      return () => cancelAnimationFrame(t);
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);

  const markAt = FIRST + crop.rects.length * LINE_DELAY - 150; // as the last line lands
  return (
    <div ref={root} className="hp relative" data-state={state} data-hero-page>
      <button
        type="button"
        onClick={onOpen}
        disabled={disabled}
        aria-label={`Open the sample research paper review. The highlighted quote is verified on page ${crop.page}.`}
        className="relative block w-full cursor-pointer border border-line bg-sheet outline-offset-4 focus-visible:outline-2 focus-visible:outline-focus disabled:cursor-wait"
      >
        {/* The top and bottom edges fade, so a line cut by the crop does not look like a mistake. */}
        <span className="relative block [mask-image:linear-gradient(to_bottom,transparent,#000_9%,#000_91%,transparent)]">
          {/* Width and height are the image's own, so the page does not jump while it loads. It is already a
              small WebP at the size it needs, so it is used as it is. The picture is hidden on a phone, and
              a <picture> keeps a phone from downloading it at all (a hidden <img> would still be fetched):
              below 640px the <img> shows the 1 pixel placeholder, and from 640px the real file. The file
              is fetched early on larger screens, because it is in view. */}
          <picture>
            <source media="(min-width: 640px)" srcSet={crop.image} />
            <img
              src={BLANK}
              width={crop.width}
              height={crop.height}
              alt={`A crop of page ${crop.page} of the sample research paper. The sentence "${crop.quote}" is highlighted.`}
              fetchPriority="high"
              decoding="async"
              className="block h-auto w-full"
            />
          </picture>
          {crop.rects.map((r, i) => (
            <span
              key={i}
              aria-hidden
              data-hp-rect
              className="hp-sweep pointer-events-none absolute mix-blend-multiply"
              style={{ left: pct(r.x), top: pct(r.y), width: pct(r.w), height: pct(r.h), background: "var(--hl-tint-strong)", ...at(FIRST + i * LINE_DELAY) }}
            />
          ))}
        </span>
      </button>
      <span
        className="hp-mark label pointer-events-none absolute right-3 -bottom-3 inline-flex items-center gap-1.5 border border-verified/50 bg-paper px-2 py-1 text-[12px] text-verified-ink"
        style={at(markAt)}
        data-hp-mark
      >
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Verified · p.{crop.page}
      </span>
    </div>
  );
}
