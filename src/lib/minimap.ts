import type { HighlightSet } from "./highlights";

// Math for the document minimap: where each verified quote sits along the
// document, and how the visible window maps to scroll positions. Pure.

export interface Mark {
  itemId: string;
  y: number; // 0 (top of the document) to 1 (bottom)
  page: number;
}

// Position of each placed highlight along the whole document, as a fraction.
// Within a page the position is the quote's share of the page text, which is
// an estimate (text is not evenly spread down a page), good enough to show
// where the marks cluster. `heights` are the page heights if they differ.
export function markPositions(set: HighlightSet, pages: string[], heights?: number[]): Mark[] {
  const h = pages.map((_, i) => heights?.[i] ?? 1);
  const total = h.reduce((a, b) => a + b, 0) || 1;
  const before = h.map((_, i) => h.slice(0, i).reduce((a, b) => a + b, 0));
  const out: Mark[] = [];
  for (const hl of set.placed) {
    for (const r of hl.ranges) {
      const i = r.page - 1;
      if (i < 0 || i >= pages.length) continue;
      const within = pages[i].length > 0 ? Math.min(1, r.start / pages[i].length) : 0;
      out.push({ itemId: hl.itemId, page: r.page, y: Math.min(1, (before[i] + within * h[i]) / total) });
    }
  }
  return out.sort((a, b) => a.y - b.y);
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// The visible window as fractions of the document.
export function viewWindow(scrollTop: number, clientHeight: number, scrollHeight: number): { top: number; size: number } {
  if (scrollHeight <= 0) return { top: 0, size: 1 };
  const size = clamp(clientHeight / scrollHeight, 0, 1);
  return { top: clamp(scrollTop / scrollHeight, 0, 1 - size), size };
}

// The scrollTop that centres the window on a point of the strip (0 to 1).
export function scrollTopForCenter(fraction: number, clientHeight: number, scrollHeight: number): number {
  return clamp(fraction * scrollHeight - clientHeight / 2, 0, Math.max(0, scrollHeight - clientHeight));
}

// The scrollTop after dragging the window by `dy` of the strip's height.
export function scrollTopAfterDrag(startScrollTop: number, dyFraction: number, clientHeight: number, scrollHeight: number): number {
  return clamp(startScrollTop + dyFraction * scrollHeight, 0, Math.max(0, scrollHeight - clientHeight));
}

// The tick closest to a point of the strip, if one is within `tolerance`.
export function nearestMark(marks: Mark[], y: number, tolerance: number): Mark | null {
  let best: Mark | null = null;
  let d = tolerance;
  for (const m of marks) {
    const dist = Math.abs(m.y - y);
    if (dist <= d) {
      best = m;
      d = dist;
    }
  }
  return best;
}

// Margin markers that would overlap are nudged down so each stays readable.
// Input: tops sorted ascending. Output: tops at least `gap` apart, never moved up.
export function spreadMarkers(tops: number[], gap: number): number[] {
  const out: number[] = [];
  for (const t of tops) out.push(out.length === 0 ? t : Math.max(t, out[out.length - 1] + gap));
  return out;
}
