import type { ReactNode } from "react";
import { collapseForDisplay } from "@/lib/excerpt";

// Build a loose pattern from a quote so it can be highlighted in the page text
// even when line breaks or quote marks differ.
export function quotePattern(quote: string): RegExp | null {
  const words = quote.match(/[\p{L}\p{N}]+/gu);
  if (!words || words.length === 0) return null;
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(escaped.join("[^\\p{L}\\p{N}]+"), "iu");
}

// Text view of a page. `ranges` are raw offsets from locateQuote. `loose` are
// quotes that locateQuote could not place, highlighted with the looser word
// pattern as a last resort.
export function TextPage({ text: rawText, ranges: rawRanges, loose }: { text: string; ranges: [number, number][]; loose: string[] }) {
  // Line breaks and runs of spaces from the PDF are collapsed for display only; the
  // highlights move with the words (see lib/excerpt.ts).
  const { text, ranges: located } = collapseForDisplay(rawText, rawRanges);
  const ranges: [number, number][] = [...located];
  for (const q of loose) {
    const re = quotePattern(q);
    const m = re ? re.exec(text) : null;
    if (m) ranges.push([m.index, m.index + m[0].length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const parts: ReactNode[] = [];
  let pos = 0;
  ranges.forEach(([s, e], i) => {
    if (s < pos) return;
    parts.push(text.slice(pos, s));
    parts.push(
      <mark key={i} className="bg-verified-hl px-0.5 text-ink shadow-[inset_0_-2px_0_var(--verified)]">
        {text.slice(s, e)}
      </mark>,
    );
    pos = e;
  });
  parts.push(text.slice(pos));
  return (
    <pre className="max-h-[70vh] overflow-auto border border-line bg-paper p-4 font-sans text-sm leading-relaxed whitespace-pre-wrap text-ink">
      {parts}
    </pre>
  );
}
