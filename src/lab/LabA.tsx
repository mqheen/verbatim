"use client";
import { useEffect, useRef, useState } from "react";
import { LabViewer } from "./LabViewer";
import { STATUS_WORD, useLab } from "./useLab";

// Direction A: evidence board. Near-black and bone, one signal orange, a
// grotesk plus a monospace for data. Signature: a string runs from the
// selected row to its highlight in the exhibit, and a stamp lands on each
// verified row.

const mono = "font-[family-name:var(--lab-mono)]";

function Stamp({ status, i }: { status: string; i: number }) {
  const base = `lab-stamp ${mono} pointer-events-none inline-block border-2 px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.14em] uppercase`;
  const style = { animationDelay: `${150 + i * 90}ms` };
  if (status === "found") return <span className={`${base} border-verified text-verified`} style={style}>Verified</span>;
  if (status === "unsupported") return <span className={`${base} border-dashed border-ink text-ink`} style={style}>Thrown out</span>;
  return <span className={`${base} border-ink-faint text-ink-faint`} style={style}>No record</span>;
}

export function LabA() {
  const lab = useLab(true);
  const { items, answerOf, selected, select } = lab;
  const wrapRef = useRef<HTMLDivElement>(null);
  const [path, setPath] = useState<string | null>(null);
  const [len, setLen] = useState(600);

  // Recompute the string on every frame while something is selected, but only
  // touch React state when the geometry actually changed.
  useEffect(() => {
    let raf = 0;
    let last = "";
    const tick = () => {
      const wrap = wrapRef.current;
      let d: string | null = null;
      if (wrap && window.matchMedia("(min-width: 1024px)").matches) {
        const row = wrap.querySelector<HTMLElement>(`[data-row="${CSS.escape(selected)}"]`);
        const hl = wrap.querySelector<HTMLElement>(`[data-hl-item="${CSS.escape(selected)}"]`);
        const table = wrap.querySelector<HTMLElement>("[data-table-scroll]");
        const view = wrap.querySelector<HTMLElement>("[data-pdf-scroll]");
        if (row && hl && table && view) {
          const r = row.getBoundingClientRect();
          const h = hl.getBoundingClientRect();
          const t = table.getBoundingClientRect();
          const v = view.getBoundingClientRect();
          const rowVisible = r.bottom > t.top && r.top < t.bottom;
          const hlVisible = h.bottom > v.top + 4 && h.top < v.bottom - 4;
          if (rowVisible && hlVisible) {
            const x1 = Math.min(r.right, t.right);
            const y1 = r.top + r.height / 2;
            const x2 = h.left;
            const y2 = h.top + h.height / 2;
            const dx = Math.max(40, (x2 - x1) / 2);
            d = `M${x1.toFixed(1)} ${y1.toFixed(1)} C${(x1 + dx).toFixed(1)} ${y1.toFixed(1)} ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
          }
        }
      }
      if (d !== last) {
        last = d ?? "";
        setPath(d);
        if (d) setLen(Math.round(Math.hypot(1200, 400)));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [selected]);

  return (
    <div className="lab-a flex min-h-dvh flex-col" data-lt={lab.dark ? "dark" : "light"} ref={wrapRef}>
      <header className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-line-strong px-4 py-3">
        <span className="text-lg font-semibold tracking-tight">verbatim<span className="text-verified">/</span>evidence</span>
        <span className={`${mono} text-[11px] text-ink-muted`}>CASE 0417 &nbsp;·&nbsp; {lab.fileName}</span>
        <span className={`${mono} ml-auto flex gap-4 text-[11px]`}>
          <span><b className="text-verified">{lab.counts.found}</b> verified</span>
          <span><b>{lab.counts.not_found}</b> no record</span>
          <span><b>{lab.counts.unsupported}</b> thrown out</span>
        </span>
        <button type="button" onClick={() => lab.setDark(!lab.dark)} className={`${mono} border border-line-strong px-2 py-1 text-[11px] uppercase hover:bg-surface-2`} aria-label="Toggle theme">
          {lab.dark ? "Dark" : "Bone"}
        </button>
      </header>

      <div className="grid min-h-0 flex-1 grid-rows-[auto_70dvh] lg:flex-none lg:h-[calc(100dvh-3.25rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <section className="flex min-h-0 flex-col border-b border-line-strong lg:border-r lg:border-b-0" aria-label="Findings">
          <h2 className={`${mono} border-b border-line px-4 py-2 text-[11px] tracking-[0.16em] text-ink-muted uppercase`}>Findings · {items.length} questions</h2>
          <div data-table-scroll className="min-h-0 flex-1 overflow-y-auto">
            <ol>
              {items.map((it, i) => {
                const a = answerOf(it.id);
                if (!a) return null;
                const on = it.id === selected;
                return (
                  <li key={it.id} data-row={it.id} className={`border-b border-line ${on ? "bg-surface-2" : ""}`}>
                    <button type="button" onClick={() => select(it.id)} aria-pressed={on} className="grid w-full grid-cols-[2.25rem_minmax(0,1fr)_auto] items-start gap-3 px-4 py-3 text-left hover:bg-surface">
                      <span className={`${mono} pt-0.5 text-xs ${on ? "text-verified" : "text-ink-faint"}`}>{String(i + 1).padStart(2, "0")}</span>
                      <span className="min-w-0">
                        <span className="block text-[15px] leading-snug font-medium">{it.question}</span>
                        {a.status === "found" && (
                          <span className={`${mono} mt-1.5 block border-l-2 border-verified pl-2 text-[11px] leading-relaxed text-ink-muted`}>
                            &ldquo;{a.quotes[0].text}&rdquo; <span className="text-verified-ink">p.{a.quotes[0].page}</span>
                          </span>
                        )}
                        {a.status === "unsupported" && <span className={`${mono} mt-1.5 block text-[11px] text-ink-muted line-through`}>claimed answer, quote not in document</span>}
                        <span className="sr-only">{STATUS_WORD[a.status]}</span>
                      </span>
                      <span className="w-24 pt-0.5 text-right">
                        <Stamp status={a.status} i={i} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <section className="flex min-h-0 flex-col" aria-label="Exhibit">
          <h2 className={`${mono} flex justify-between border-b border-line px-4 py-2 text-[11px] tracking-[0.16em] text-ink-muted uppercase`}>
            <span>Exhibit A</span>
            <span>{lab.pages.length} pp.</span>
          </h2>
          <div className="min-h-0 flex-1 overflow-hidden">
            <LabViewer lab={lab} />
          </div>
        </section>
      </div>

      <svg className="pointer-events-none fixed inset-0 z-40 hidden h-full w-full lg:block" aria-hidden>
        {path && (
          <g key={selected}>
            <path d={path} fill="none" stroke="var(--verified)" strokeWidth="1.5" className="lab-draw" style={{ ["--len" as string]: len }} />
            <circle cx={path.split(" ")[0].slice(1)} cy={path.split(" ")[1]} r="3.5" fill="var(--verified)" />
          </g>
        )}
      </svg>
    </div>
  );
}
