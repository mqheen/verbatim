"use client";
import rough from "roughjs";
import { useEffect, useMemo, useRef, useState } from "react";
import { placeNotes } from "@/lib/margin-notes";
import { LabViewer } from "./LabViewer";
import { STATUS_WORD, useLab } from "./useLab";

// Direction C: margin notes. The document is the page; each verified answer
// is a note beside the line it comes from. Hovering a note draws a hand-drawn
// arrow to the passage. The table is still there as "Grid".

const hand = "font-[family-name:var(--lab-hand)]";
const NOTE_H = 104;
const gen = rough.generator();

function arrowPaths(x1: number, y1: number, x2: number, y2: number): string[] {
  const mx = (x1 + x2) / 2;
  const my = Math.min(y1, y2) - 18 - Math.abs(x1 - x2) * 0.04;
  const opts = { roughness: 1.4, bowing: 1.2, seed: 7, strokeWidth: 1.8 };
  const draw = [
    gen.curve([[x1, y1], [mx, my + (y1 + y2) / 2 - Math.min(y1, y2)], [x2, y2]], opts),
    gen.line(x2, y2, x2 + 11, y2 - 8, { ...opts, seed: 9 }),
    gen.line(x2, y2, x2 + 12, y2 + 7, { ...opts, seed: 11 }),
  ];
  return draw.flatMap((d) => gen.toPaths(d).map((p) => p.d));
}

interface Placed {
  id: string;
  top: number;
  hlRight: number;
  hlY: number;
}

export function LabC() {
  const lab = useLab();
  const { items, answerOf, selected, select } = lab;
  const [view, setView] = useState<"margin" | "grid">("margin");
  const [hover, setHover] = useState<string | null>(null);
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [box, setBox] = useState({ w: 0, h: 0, mx: 0 });
  const rowRef = useRef<HTMLDivElement>(null);
  const marginRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (view !== "margin") return;
    let raf = 0;
    let last = "";
    const tick = () => {
      const row = rowRef.current;
      const margin = marginRef.current;
      const scroller = row?.querySelector<HTMLElement>("[data-pdf-scroll]");
      if (row && margin && scroller && margin.offsetParent) {
        const m = margin.getBoundingClientRect();
        const rr = row.getBoundingClientRect();
        const v = scroller.getBoundingClientRect();
        const seen = new Set<string>();
        const specs: { id: string; y: number; height: number; hlRight: number; hlY: number }[] = [];
        for (const el of row.querySelectorAll<HTMLElement>("[data-hl-item]")) {
          const id = el.dataset.hlItem!;
          if (seen.has(id)) continue;
          const r = el.getBoundingClientRect();
          if (r.bottom < v.top + 6 || r.top > v.bottom - 6) continue;
          seen.add(id);
          specs.push({ id, y: r.top - m.top - 6, height: NOTE_H, hlRight: r.right - rr.left, hlY: r.top + r.height / 2 - rr.top });
        }
        const tops = placeNotes(specs, 4, m.height - NOTE_H - 4, 10);
        const next = specs.map((s) => ({ id: s.id, top: Math.round(tops.get(s.id) ?? s.y), hlRight: Math.round(s.hlRight), hlY: Math.round(s.hlY) }));
        const key = JSON.stringify(next) + m.left + m.height + rr.top;
        if (key !== last) {
          last = key;
          setPlaced(next);
          setBox({ w: rr.width, h: rr.height, mx: m.left - rr.left });
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view, selected, lab.pdf]);

  const active = hover ?? selected;
  const arrow = useMemo(() => {
    const p = placed.find((x) => x.id === active);
    if (!p || !box.w) return null;
    const noteTop = p.top;
    return { key: active + p.top + p.hlY, paths: arrowPaths(box.mx + 2, noteTop + 24 + 0, p.hlRight + 4, p.hlY) };
  }, [placed, active, box]);

  const sel = answerOf(selected);
  const selItem = items.find((i) => i.id === selected);

  return (
    <div className="lab-c flex min-h-dvh flex-col" data-lt={lab.dark ? "dark" : "light"}>
      <header className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <span className="text-lg font-bold tracking-tight">
          Verbatim<span className="text-ink-faint">.</span>
        </span>
        <span className="truncate text-sm text-ink-muted">{lab.fileName}</span>
        <span className="text-sm text-ink-muted">
          {lab.counts.found} noted &middot; {lab.counts.not_found} not in the document &middot; {lab.counts.unsupported} thrown out
        </span>
        <div className="ml-auto flex items-center gap-2">
          <div role="tablist" aria-label="View" className="flex rounded-full border border-line-strong p-0.5 text-sm">
            {(["margin", "grid"] as const).map((v) => (
              <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`rounded-full px-3 py-1 ${view === v ? "bg-primary text-primary-ink" : "hover:bg-surface-2"}`}>
                {v === "margin" ? "Margin" : "Grid"}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => lab.setDark(!lab.dark)} className="rounded-full border border-line-strong px-3 py-1 text-sm hover:bg-surface-2" aria-label="Toggle theme">
            {lab.dark ? "Dark" : "Light"}
          </button>
        </div>
      </header>

      {view === "grid" ? (
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-10 sm:px-6">
          <ul className="divide-y divide-line border-y border-line-strong">
            {items.map((it, i) => {
              const a = answerOf(it.id)!;
              return (
                <li key={it.id} className="grid grid-cols-[2rem_1fr] gap-x-3 py-3 sm:grid-cols-[2rem_1fr_9rem]">
                  <span className={`${hand} text-2xl leading-none text-ink-faint`}>{i + 1}</span>
                  <div>
                    <p className="font-medium">{it.question}</p>
                    {a.status === "found" && (
                      <p className="mt-1 inline bg-verified-hl px-1 text-sm leading-7 box-decoration-clone">&ldquo;{a.quotes[0].text}&rdquo;</p>
                    )}
                    {a.status === "unsupported" && <p className="mt-1 text-sm text-thrown-ink line-through">Claimed, but the quote isn&apos;t in the document.</p>}
                  </div>
                  <span className={`text-sm ${a.status === "found" ? "font-medium" : "text-ink-muted"} sm:text-right`}>
                    {STATUS_WORD[a.status]}
                    {a.status === "found" && <span className="text-ink-muted"> · p. {a.quotes[0].page}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </main>
      ) : (
        <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col px-3 pb-6 sm:px-6">
          <div ref={rowRef} className="relative grid h-[78dvh] min-h-0 grid-cols-1 gap-0 lg:h-[calc(100dvh-5.5rem)] lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-h-0 overflow-hidden rounded-sm border border-line bg-surface-2">
              <LabViewer lab={lab} />
            </div>
            <div ref={marginRef} className="relative hidden lg:block" aria-label="Margin notes">
              {placed.map((p, idx) => {
                const it = items.find((i) => i.id === p.id)!;
                const a = answerOf(p.id)!;
                const on = p.id === active;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onMouseEnter={() => setHover(p.id)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(p.id)}
                    onBlur={() => setHover(null)}
                    onClick={() => select(p.id)}
                    aria-pressed={p.id === selected}
                    className={`absolute right-0 left-5 overflow-hidden border bg-surface p-2.5 text-left transition-[top,box-shadow] duration-200 motion-reduce:transition-none ${on ? "border-ink shadow-md" : "border-line"}`}
                    style={{ top: p.top, height: NOTE_H, transform: `rotate(${(idx % 3 - 1) * 0.5}deg)` }}
                  >
                    <span className={`${hand} block text-[19px] leading-[1.05] font-bold`}>{it.question.length > 52 ? it.question.slice(0, 50) + "..." : it.question}</span>
                    <span className="mt-1 line-clamp-2 text-xs leading-snug text-ink-muted">&ldquo;{a.quotes[0]?.text}&rdquo;</span>
                    <span className="absolute right-2 bottom-1.5 text-[11px] font-medium">p. {a.quotes[0]?.page}</span>
                  </button>
                );
              })}
            </div>
            <svg className="pointer-events-none absolute inset-0 z-30 hidden h-full w-full lg:block" aria-hidden>
              {arrow && (
                <g key={arrow.key} stroke="var(--ink)" fill="none" strokeLinecap="round">
                  {arrow.paths.map((d, i) => (
                    <path key={i} d={d} className="lab-draw" style={{ ["--len" as string]: 700 }} />
                  ))}
                </g>
              )}
            </svg>
          </div>
          <div className="mt-3 border border-line bg-surface p-3 lg:hidden">
            {selItem && sel && (
              <>
                <p className={`${hand} text-xl leading-tight font-bold`}>{selItem.question}</p>
                <p className="mt-1 text-sm text-ink-muted">{sel.status === "found" ? <>&ldquo;{sel.quotes[0].text}&rdquo; (p. {sel.quotes[0].page})</> : STATUS_WORD[sel.status]}</p>
              </>
            )}
          </div>
        </main>
      )}
    </div>
  );
}
