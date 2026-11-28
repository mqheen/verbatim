"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { TextPage } from "@/components/review/TextPage";
import { cn } from "@/components/ui/cn";
import { SectionLabel } from "@/components/ui/SectionLabel";
import demo from "@/lib/demo-pages.json";
import { checkReason } from "@/lib/display";
import { locateQuote } from "@/lib/locate";
import { buildReadout } from "@/lib/readout";
import { DocumentIndex } from "@/lib/verify";

// A working copy of the quote check, on the sample contract's real text. Type any
// quote and the same code the app uses decides whether it is in the document.
// Nothing here is staged: the verdict, the readout and the highlight all come
// from DocumentIndex, locateQuote and buildReadout, in your browser.

const PAGES: string[] = demo.pages;

const PRESETS: { label: string; quote: string }[] = [
  { label: "A real quote", quote: "written notice of non-renewal at least ninety (90) days before the end of the then-current term" },
  { label: "One number changed", quote: "written notice of non-renewal at least sixty (60) days before the end of the then-current term" },
  { label: "Different capitals", quote: "NEITHER PARTY may assign this Agreement without the prior written consent of the other party" },
  { label: "Too short", quote: "the Customer" },
];

export function LiveCheck() {
  const [quote, setQuote] = useState(PRESETS[0].quote);
  const index = useMemo(() => new DocumentIndex(PAGES), []);
  const inputId = useId();

  const result = useMemo(() => {
    if (!quote.trim()) return null;
    const verdict = index.check(quote);
    if (!verdict.ok) return { ok: false as const, reason: verdict.reason };
    const ranges = locateQuote(PAGES, quote) ?? [];
    return { ok: true as const, page: verdict.page, readout: buildReadout(PAGES, quote, verdict.page), ranges };
  }, [quote, index]);

  const shownPage = result?.ok ? result.page : 1;
  const pageRanges = result?.ok ? result.ranges.filter((r) => r.page === shownPage) : [];
  // Show a short stretch of the page around the match, so the match is always in view.
  const full = PAGES[shownPage - 1] ?? "";
  const from = pageRanges.length ? full.lastIndexOf("\n", Math.max(0, pageRanges[0].start - 150)) + 1 : 0;
  const to = pageRanges.length ? Math.min(full.length, pageRanges[pageRanges.length - 1].end + 150) : Math.min(full.length, 420);
  const excerpt = full.slice(from, to);
  const ranges = pageRanges.map((r) => [r.start - from, r.end - from] as [number, number]);

  return (
    <section aria-labelledby="live-title" className="reg bg-surface p-4 sm:p-5">
      <SectionLabel index="01" id="live-title" right={<span className="label hidden sm:inline">runs in your browser</span>}>
        Try the quote check
      </SectionLabel>
      <p className="mt-3 text-sm text-ink-muted">
        This is the sample contract&apos;s real text. Type a quote, or pick one. The same code the app uses checks it, and the verdict is not staged.
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Example quotes">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => setQuote(p.quote)}
            aria-pressed={quote === p.quote}
            className={cn("label border px-2 py-1", quote === p.quote ? "border-ink bg-ink text-paper" : "border-line-strong hover:bg-surface-2")}
          >
            {p.label}
          </button>
        ))}
      </div>

      <label htmlFor={inputId} className="label mt-3 block">
        Quote to check
      </label>
      <textarea
        id={inputId}
        value={quote}
        onChange={(e) => setQuote(e.target.value)}
        rows={3}
        spellCheck={false}
        className="mt-1 block w-full resize-none border border-line-strong bg-paper px-3 py-2 font-mono text-[13px] leading-relaxed text-ink"
      />

      <div
        aria-live="polite"
        className={cn("mt-3 border px-3 py-2.5", result?.ok ? "border-verified/50 bg-verified-soft" : result ? "hatch border-thrown/50" : "border-line")}
        data-live-verdict={result ? (result.ok ? "verified" : "thrown_out") : "empty"}
      >
        {!result && <p className="text-sm text-ink-muted">Type something to check.</p>}
        {result?.ok && (
          <>
            <p className="label flex items-center gap-1.5 text-verified-ink">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Verified
            </p>
            <p className="mt-1 font-mono text-[11px] leading-relaxed text-ink-muted">{result.readout.text}</p>
          </>
        )}
        {result && !result.ok && (
          <>
            <p className="label flex items-center gap-1.5 text-thrown-ink">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Thrown out
            </p>
            <p className="mt-1 font-mono text-[11px] leading-relaxed text-ink-muted">{checkReason(result.reason)}</p>
          </>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <span className="label">Page {shownPage}{result?.ok ? " (where it was found)" : " (nothing found)"}</span>
      </div>
      <div className="mt-1 max-h-56 overflow-auto">
        <TextPage text={(from > 0 ? "..." : "") + excerpt + (to < full.length ? "..." : "")} ranges={ranges.map(([a, b]) => [a + (from > 0 ? 3 : 0), b + (from > 0 ? 3 : 0)] as [number, number])} loose={[]} />
      </div>
    </section>
  );
}
