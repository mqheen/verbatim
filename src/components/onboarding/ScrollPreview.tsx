"use client";

import { ArrowRight, CheckCircle2 } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useReducedMotion } from "@/components/ui/useReducedMotion";
import type { HomePreview } from "@/lib/home-preview";

// One real answer, shown as it is checked: the question, the model's answer and quote, the quote
// found and highlighted on its page, then the Verified mark. Everything shown comes from a saved
// review of a real run (see lib/home-preview.ts). It plays once, when the section scrolls into view,
// and does not touch the page's scrolling. Clicking it opens the whole review.

const step = (ms: number): CSSProperties => ({ "--d": `${ms}ms` }) as CSSProperties;

// The page text, drawn twice in the same box. The top copy is what you read. The copy underneath is
// invisible text with the quote marked, so the highlight can fade in by opacity alone.
function Page({ text, ranges }: { text: string; ranges: [number, number][] }) {
  const parts: ReactNode[] = [];
  let pos = 0;
  ranges.forEach(([s, e], i) => {
    if (s < pos) return;
    parts.push(text.slice(pos, s), <mark key={i} className="bg-verified-hl text-transparent shadow-[inset_0_-2px_0_var(--verified)]">{text.slice(s, e)}</mark>);
    pos = e;
  });
  parts.push(text.slice(pos));
  const box = "font-sans text-[13px] leading-relaxed whitespace-pre-wrap break-words";
  return (
    <div className="relative">
      <p aria-hidden className={`pv-fade pointer-events-none absolute inset-0 text-transparent ${box}`} style={step(1700)} data-pv-highlight>
        {parts}
      </p>
      <p className={`relative text-ink ${box}`} data-pv-page-text>
        {text}
      </p>
    </div>
  );
}

export function ScrollPreview({ preview, onOpen, disabled = false }: { preview: HomePreview; onOpen: () => void; disabled?: boolean }) {
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  // "idle" until the section has been seen, so the steps are not visible before they play. Reduced
  // motion shows the finished state (the stylesheet also shows every step, even before this runs).
  const [seen, setSeen] = useState(false);
  const state: "idle" | "play" | "done" = reduced ? "done" : seen ? "play" : "idle";

  useEffect(() => {
    if (reduced) return;
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      const t = requestAnimationFrame(() => setSeen(true)); // no observer to wait for: just play
      return () => cancelAnimationFrame(t);
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect(); // once
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);

  const c = preview.credit;
  return (
    <section aria-labelledby="preview-title" className="mt-14 sm:mt-20" data-preview>
      <h2 id="preview-title" className="font-serif text-2xl font-medium text-ink sm:text-3xl">
        See how one answer is checked
      </h2>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-muted">
        A real answer from a saved review. The question, the model&apos;s quote, the page and the highlight are all from that review. Nothing here is written for this page.
      </p>

      <div ref={root} className="pv reg relative mt-6 bg-surface" data-state={state} data-pv-state={state}>
        <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="p-5 sm:p-6">
            <p className="label">
              Question {preview.number} of {preview.total}
            </p>
            <p className="pv-step mt-1.5 font-serif text-xl leading-snug text-ink" style={step(0)} data-pv-question>
              {preview.question}
            </p>

            <div className="pv-step mt-5 border border-line bg-paper p-3.5" style={step(600)} data-pv-answer>
              <p className="label">The model&apos;s answer: found</p>
              <blockquote className="mt-1.5 text-[15px] leading-relaxed text-ink">&ldquo;{preview.quote}&rdquo;</blockquote>
            </div>

            <div className="mt-5 min-h-16">
              <span className="pv-pop label inline-flex items-center gap-1.5 border border-verified/50 bg-verified-soft px-2.5 py-1.5 text-[13px] text-verified-ink" style={step(2250)} data-pv-verified>
                <CheckCircle2 className="h-4 w-4" aria-hidden /> Verified
              </span>
              <p className="pv-fade mt-2 font-mono text-[11px] leading-relaxed text-ink-muted" style={step(2350)} data-pv-readout>
                {preview.readout}
              </p>
            </div>
          </div>

          <div className="border-t border-line p-5 sm:p-6 lg:border-t-0 lg:border-l">
            <p className="label pv-step" style={step(1200)}>
              Page {preview.page} of the document, where the code found the quote
            </p>
            <div className="pv-step mt-2 border border-line bg-paper px-4 py-3 [mask-image:linear-gradient(to_bottom,transparent,#000_14%,#000_86%,transparent)]" style={step(1200)}>
              <Page text={preview.excerpt} ranges={preview.ranges} />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line px-5 py-3 text-xs text-ink-muted sm:px-6">
          <span>
            Saved from a real run on {preview.savedDate} with {preview.model}.
          </span>
          <span className="flex items-center gap-1.5 font-medium text-ink">
            Open the full review <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </span>
        </div>

        {/* Covers the card, so clicking anywhere on it opens the whole review. */}
        <button
          type="button"
          onClick={onOpen}
          disabled={disabled}
          aria-label="Open the full review of the sample research paper"
          className="absolute inset-0 z-10 cursor-pointer outline-offset-4 focus-visible:outline-2 focus-visible:outline-focus disabled:cursor-wait"
          data-pv-open
        />
      </div>

      {c && (
        <p className="mt-3 max-w-2xl text-xs leading-relaxed text-ink-muted" data-credit>
          The paper is &ldquo;{c.title}&rdquo; by {c.authors} (
          <a href={c.url} className="underline underline-offset-2 hover:text-ink">
            {c.source}
          </a>
          ), used under{" "}
          <a href={c.licenseUrl} className="underline underline-offset-2 hover:text-ink">
            {c.license}
          </a>
          .
        </p>
      )}
    </section>
  );
}
