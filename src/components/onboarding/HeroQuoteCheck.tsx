"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { checkQuote, type QuoteCheckSetup, type QuoteVerdict } from "@/lib/quote-check";
import { DocumentIndex } from "@/lib/verify";

// A working quote check, in the hero. Type a quote, or pick one, and the same code the app uses on every
// answer decides whether it is in the sample research paper. The verdict is DocumentIndex.check, the match
// details and the highlight come from the app's own readout and locate code, and the preset quotes are taken
// from the paper's saved review (see lib/quote-check.ts). Nothing here is staged.
//
// The first verdict is worked out on the server, so the box is complete the moment the page appears. The
// paper's full text (about 60 KB) is loaded after the page is idle, or at once if you touch the box, so it
// does not slow the home page down.

const idle = (fn: () => void) => {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(fn, { timeout: 4000 });
    return () => cancelIdleCallback(id);
  }
  const t = setTimeout(fn, 2000);
  return () => clearTimeout(t);
};

function Marked({ text, ranges }: { text: string; ranges: [number, number][] }) {
  const parts: ReactNode[] = [];
  let pos = 0;
  [...ranges]
    .sort((a, b) => a[0] - b[0])
    .forEach(([s, e], i) => {
      if (s < pos) return;
      parts.push(text.slice(pos, s), <mark key={i} className="bg-[var(--hl-tint-strong)] text-sheet-ink shadow-[inset_0_-2px_0_var(--verified)]">{text.slice(s, e)}</mark>);
      pos = e;
    });
  parts.push(text.slice(pos));
  return <>{parts}</>;
}

export function HeroQuoteCheck({ setup }: { setup: QuoteCheckSetup }) {
  const [quote, setQuote] = useState(setup.presets[0].quote);
  const [pages, setPages] = useState<string[] | null>(null);
  const inputId = useId();
  // Nothing can be typed or picked until the page's scripts have taken over. When they do, React sets the box
  // back to its starting text, which would wipe out anything typed a moment earlier and leave the verdict
  // about something else. So the box is read-only (it looks the same) and the examples are disabled until
  // then, which is a fraction of a second. Anything that waits for an editable box, such as a screen reader
  // or a test, simply waits.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(t);
  }, []);

  const load = useCallback(async () => {
    const { SAVED } = await import("@/lib/saved-results");
    setPages(SAVED.entries[setup.file].pages);
  }, [setup.file]);
  useEffect(() => idle(() => void load()), [load]);
  const index = useMemo(() => (pages ? new DocumentIndex(pages) : null), [pages]);

  // "loading" only if someone asks for something other than the first example before the text is here.
  const verdict: QuoteVerdict | null | "loading" = useMemo(() => {
    if (!quote.trim()) return null;
    if (pages && index) return checkQuote(pages, index, quote);
    return quote === setup.presets[0].quote ? setup.initial : "loading";
  }, [quote, pages, index, setup]);

  const state = verdict === null ? "empty" : verdict === "loading" ? "loading" : verdict.ok ? "verified" : "thrown_out";
  const ok = verdict && verdict !== "loading" && verdict.ok ? verdict : null;

  return (
    <section aria-labelledby="qc-title" className="reg bg-surface p-4 sm:p-5" data-hero-quote-check>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="qc-title" className="text-sm font-semibold text-ink">
          Try the quote check
        </h2>
        <span className="label hidden sm:inline">runs in your browser</span>
      </div>
      <p className="mt-1.5 text-sm text-ink-muted">Pick a quote from the paper, or type one. The same code the app uses checks it.</p>

      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Example quotes">
        {setup.presets.map((p) => (
          <button
            key={p.label}
            type="button"
            disabled={!ready}
            onClick={() => {
              void load();
              setQuote(p.quote);
            }}
            aria-pressed={quote === p.quote}
            className={cn("label border px-2 py-1", quote === p.quote ? "border-ink bg-ink text-paper" : "border-line-strong hover:bg-surface-2")}
          >
            {p.label}
          </button>
        ))}
      </div>

      <label htmlFor={inputId} className="sr-only">
        Quote to check
      </label>
      <textarea
        id={inputId}
        value={quote}
        readOnly={!ready}
        onChange={(e) => setQuote(e.target.value)}
        onFocus={() => void load()}
        rows={3}
        spellCheck={false}
        className="mt-3 block w-full resize-none border border-line-strong bg-paper px-3 py-2 font-mono text-[12.5px] leading-relaxed text-ink"
      />

      <div
        aria-live="polite"
        className={cn("mt-3 min-h-[5.6rem] border px-3 py-2", state === "verified" ? "border-verified/50 bg-verified-soft" : state === "thrown_out" ? "hatch border-thrown/50" : "border-line")}
        data-live-verdict={state}
      >
        {state === "empty" && <p className="text-sm text-ink-muted">Type something to check.</p>}
        {state === "loading" && <p className="text-sm text-ink-muted">Checking against the paper&apos;s text.</p>}
        {ok && (
          <>
            <p className="label flex items-center gap-1.5 text-verified-ink">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Verified · p.{ok.page}
            </p>
            <p className="mt-1 font-mono text-[11px] leading-relaxed text-ink-muted" data-qc-readout>
              {ok.readout}
            </p>
          </>
        )}
        {verdict && verdict !== "loading" && !verdict.ok && (
          <>
            <p className="label flex items-center gap-1.5 text-thrown-ink">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Thrown out
            </p>
            <p className="mt-1 font-mono text-[11px] leading-relaxed text-ink-muted">{verdict.reason}</p>
          </>
        )}
      </div>

      {/* Two or three lines of the page around the match, with the quote marked. */}
      <div className="mt-3 min-h-[6.4rem]" data-qc-page>
        {ok?.excerpt && ok.excerpt.text ? (
          <>
            <p className="label">Page {ok.page}, where it was found</p>
            <p className="mt-1 border border-line bg-sheet px-3 py-2 font-sans text-[12.5px] leading-relaxed whitespace-pre-wrap text-sheet-ink" data-qc-excerpt>
              <Marked text={ok.excerpt.text} ranges={ok.excerpt.ranges} />
            </p>
          </>
        ) : (
          <p className="label">{state === "verified" ? "" : "No match, so there is no page to show."}</p>
        )}
      </div>
    </section>
  );
}
