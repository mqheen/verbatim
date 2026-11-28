"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readReviewStream } from "@/lib/review-client";
import { stageSteps, type Stage } from "@/lib/stages";
import { getTemplate } from "@/lib/templates";
import { LabViewer } from "./LabViewer";
import { STATUS_WORD, useLab } from "./useLab";

// Direction B: instrument. A strict grid with hairlines, big tabular numbers,
// monospace labels, one sharp blue. Signatures: a document minimap, a command
// palette (Cmd+K), and a scanner bar that follows the real review stages.

const mono = "font-[family-name:var(--lab-mono)]";
type Filter = "all" | "found" | "not_found" | "unsupported";

function fuzzy(q: string, s: string): number {
  // Subsequence match; lower score is better. -1 means no match.
  if (!q) return 0;
  const a = q.toLowerCase();
  const b = s.toLowerCase();
  let i = 0;
  let score = 0;
  let prev = -1;
  for (let j = 0; j < b.length && i < a.length; j++) {
    if (b[j] === a[i]) {
      score += prev === j - 1 ? 0 : j - prev;
      prev = j;
      i++;
    }
  }
  return i === a.length ? score : -1;
}

function useScrollEl(rootRef: React.RefObject<HTMLElement | null>) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const t = setInterval(() => {
      const found = rootRef.current?.querySelector<HTMLElement>("[data-pdf-scroll]") ?? null;
      if (found) {
        setEl(found);
        clearInterval(t);
      }
    }, 150);
    return () => clearInterval(t);
  }, [rootRef]);
  return el;
}

function Minimap({ scrollEl, marks, selectedY, pageCount }: { scrollEl: HTMLElement | null; marks: { y: number; id: string }[]; selectedY: string; pageCount: number }) {
  const [view, setView] = useState({ top: 0, size: 0.2 });
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!scrollEl) return;
    const on = () => setView({ top: scrollEl.scrollTop / scrollEl.scrollHeight, size: scrollEl.clientHeight / scrollEl.scrollHeight });
    on();
    scrollEl.addEventListener("scroll", on, { passive: true });
    const ro = new ResizeObserver(on);
    ro.observe(scrollEl);
    return () => {
      scrollEl.removeEventListener("scroll", on);
      ro.disconnect();
    };
  }, [scrollEl]);
  const jump = (clientY: number) => {
    const strip = stripRef.current;
    if (!strip || !scrollEl) return;
    const r = strip.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientY - r.top) / r.height));
    scrollEl.scrollTo({ top: f * scrollEl.scrollHeight - scrollEl.clientHeight / 2 });
  };
  return (
    <div
      ref={stripRef}
      role="slider"
      aria-label="Document minimap. Drag or use arrow keys to scroll."
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(view.top * 100)}
      tabIndex={0}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        jump(e.clientY);
      }}
      onPointerMove={(e) => e.buttons === 1 && jump(e.clientY)}
      onKeyDown={(e) => {
        if (!scrollEl) return;
        if (e.key === "ArrowDown") scrollEl.scrollBy({ top: 80 });
        if (e.key === "ArrowUp") scrollEl.scrollBy({ top: -80 });
      }}
      className="relative hidden w-9 shrink-0 cursor-ns-resize touch-none border-l border-line-strong bg-surface sm:block"
    >
      {Array.from({ length: pageCount }, (_, i) => (
        <div key={i} className="absolute inset-x-1.5 border border-line bg-surface-2" style={{ top: `${(i / pageCount) * 100 + 0.6}%`, height: `${100 / pageCount - 1.2}%` }}>
          <span className={`${mono} absolute top-0.5 left-0.5 text-[8px] text-ink-faint`}>{i + 1}</span>
        </div>
      ))}
      {marks.map((m) => (
        <span key={m.id + m.y} className={`absolute inset-x-1 h-[3px] ${m.id === selectedY ? "bg-verified" : "bg-verified/45"}`} style={{ top: `${m.y * 100}%` }} />
      ))}
      <div className="pointer-events-none absolute inset-x-0 border-y border-ink bg-ink/10" style={{ top: `${view.top * 100}%`, height: `${view.size * 100}%` }} />
    </div>
  );
}

interface Cmd {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

function Palette({ cmds, onClose }: { cmds: Cmd[]; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const shown = useMemo(
    () =>
      cmds
        .map((c) => ({ c, s: fuzzy(q, c.label) }))
        .filter((x) => x.s >= 0)
        .sort((a, b) => a.s - b.s)
        .map((x) => x.c)
        .slice(0, 9),
    [cmds, q],
  );
  const safe = Math.min(idx, Math.max(0, shown.length - 1));
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink/40 px-4 pt-[14vh]" onMouseDown={onClose}>
      <div role="dialog" aria-modal aria-label="Command palette" className="w-full max-w-lg border border-ink bg-surface" onMouseDown={(e) => e.stopPropagation()}>
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setIdx(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            else if (e.key === "ArrowDown") {
              e.preventDefault();
              setIdx(Math.min(shown.length - 1, safe + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setIdx(Math.max(0, safe - 1));
            } else if (e.key === "Enter" && shown[safe]) {
              shown[safe].run();
              onClose();
            }
          }}
          role="combobox"
          aria-expanded
          aria-controls="cmd-list"
          aria-activedescendant={shown[safe] ? `cmd-${shown[safe].id}` : undefined}
          placeholder="Type a command or a question number"
          className={`${mono} w-full border-b border-ink bg-transparent px-3 py-3 text-sm outline-none`}
        />
        <ul id="cmd-list" role="listbox" className="max-h-72 overflow-y-auto py-1">
          {shown.map((c, i) => (
            <li
              key={c.id}
              id={`cmd-${c.id}`}
              role="option"
              aria-selected={i === safe}
              onMouseEnter={() => setIdx(i)}
              onClick={() => {
                c.run();
                onClose();
              }}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-1.5 text-sm ${i === safe ? "bg-ink text-paper" : ""}`}
            >
              <span className="truncate">{c.label}</span>
              {c.hint && <span className={`${mono} text-[10px] opacity-70`}>{c.hint}</span>}
            </li>
          ))}
          {shown.length === 0 && <li className="px-3 py-2 text-sm text-ink-muted">Nothing matches.</li>}
        </ul>
      </div>
    </div>
  );
}

export function LabB() {
  const lab = useLab();
  const { items, answerOf, selected, select } = lab;
  const [filter, setFilter] = useState<Filter>("all");
  const [palette, setPalette] = useState(false);
  const [stage, setStage] = useState<Stage | "done" | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const scrollEl = useScrollEl(viewRef);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const { setReview, setPages, pdf, fileName } = lab;
  const run = useCallback(async () => {
    if (!pdf) return;
    setRunError(null);
    setStage("extracting");
    try {
      const form = new FormData();
      form.set("file", pdf);
      form.set("checklist", JSON.stringify(getTemplate("contracts")));
      const res = await fetch("/api/review", { method: "POST", body: form });
      const out = await readReviewStream(res, (s) => setStage(s));
      setReview(out.review);
      setPages(out.pages);
      setStage("done");
    } catch (e) {
      setRunError(e instanceof Error ? e.message : String(e));
      setStage(null);
    }
  }, [pdf, setReview, setPages]);

  const marks = useMemo(
    () =>
      lab.set.placed.flatMap((h) =>
        h.ranges.map((r) => ({ id: h.itemId, y: (r.page - 1 + r.start / Math.max(1, lab.pages[r.page - 1]?.length ?? 1)) / lab.pages.length })),
      ),
    [lab.set, lab.pages],
  );

  const cmds: Cmd[] = useMemo(
    () => [
      ...items.map((it, i) => ({ id: "q" + i, label: `Go to ${i + 1}. ${it.question}`, hint: STATUS_WORD[answerOf(it.id)?.status ?? "not_found"], run: () => select(it.id) })),
      { id: "f-all", label: "Filter: all answers", run: () => setFilter("all") },
      { id: "f-found", label: "Filter: verified only", run: () => setFilter("found") },
      { id: "f-nf", label: "Filter: not in document", run: () => setFilter("not_found") },
      { id: "f-un", label: "Filter: thrown out", run: () => setFilter("unsupported") },
      { id: "theme", label: "Toggle dark mode", run: () => lab.setDark(!lab.dark) },
      { id: "run", label: "Run the mock review again", hint: "streams real stages", run: () => void run() },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, answerOf, select, run, lab.dark],
  );

  const rows = items.map((it, i) => ({ it, i, a: answerOf(it.id) })).filter((r) => r.a && (filter === "all" || r.a.status === filter));
  const steps = stage ? stageSteps(stage, true) : null;

  return (
    <div className="lab-b flex min-h-dvh flex-col" data-lt={lab.dark ? "dark" : "light"}>
      <header className="grid grid-cols-2 border-b border-line-strong sm:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
        <div className="col-span-2 flex items-center gap-3 border-b border-line px-4 py-3 sm:col-span-1 sm:border-r sm:border-b-0">
          <span className="text-xl font-semibold tracking-tight">Verbatim</span>
          <span className={`${mono} truncate text-[11px] text-ink-muted`}>{lab.fileName}</span>
        </div>
        {(
          [
            ["Verified", lab.counts.found, "text-verified"],
            ["Not in doc", lab.counts.not_found, ""],
            ["Thrown out", lab.counts.unsupported, "text-thrown"],
          ] as const
        ).map(([label, n, c]) => (
          <div key={label} className="border-r border-line px-4 py-2 last:border-r-0 sm:py-2.5">
            <div className={`${mono} text-[10px] tracking-widest text-ink-muted uppercase`}>{label}</div>
            <div className={`${mono} text-3xl leading-none font-medium tabular-nums ${c}`}>{String(n).padStart(2, "0")}</div>
          </div>
        ))}
        <div className="col-span-2 flex items-center justify-end gap-2 border-t border-line px-3 py-2 sm:col-span-1 sm:border-t-0 sm:border-l">
          <button type="button" onClick={() => setPalette(true)} className={`${mono} border border-line-strong px-2 py-1 text-[11px] hover:bg-surface-2`}>
            Commands <kbd className="ml-1 text-ink-muted">⌘K</kbd>
          </button>
          <button type="button" onClick={() => lab.setDark(!lab.dark)} className={`${mono} border border-line-strong px-2 py-1 text-[11px] hover:bg-surface-2`} aria-label="Toggle theme">
            {lab.dark ? "DARK" : "LIGHT"}
          </button>
        </div>
      </header>

      <div className="flex items-center gap-3 border-b border-line-strong px-4 py-2" aria-live="polite">
        <button type="button" onClick={() => void run()} disabled={!pdf || (stage !== null && stage !== "done")} className={`${mono} bg-ink px-2.5 py-1 text-[11px] text-paper uppercase disabled:opacity-40`}>
          Run review
        </button>
        <div className="flex min-w-0 flex-1 gap-1" aria-label="Review stages">
          {(steps ?? stageSteps("done", true)).map((s) => (
            <div key={s.stage} className="min-w-0 flex-1">
              <div className="relative h-1.5 overflow-hidden bg-surface-3">
                {steps && s.status === "complete" && <div className="absolute inset-0 bg-verified" />}
                {steps && s.status === "active" && <div className="lab-scan absolute inset-y-0 w-1/4 bg-verified" />}
              </div>
              <div className={`${mono} mt-1 hidden truncate text-[10px] sm:block ${steps && s.status === "active" ? "text-verified" : "text-ink-muted"}`}>{s.label}</div>
            </div>
          ))}
        </div>
        <span className={`${mono} text-[10px] text-ink-muted`}>{runError ?? (stage === "done" ? "done" : stage ?? "idle")}</span>
      </div>

      <div className="grid min-h-0 flex-1 grid-rows-[auto_70dvh] lg:flex-none lg:h-[calc(100dvh-8.2rem)] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <section className="flex min-h-0 flex-col border-b border-line-strong lg:border-r lg:border-b-0" aria-label="Answers">
          <div className="flex border-b border-line" role="tablist" aria-label="Filter">
            {(
              [
                ["all", "All"],
                ["found", "Verified"],
                ["not_found", "Not in doc"],
                ["unsupported", "Thrown out"],
              ] as const
            ).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={`${mono} border-r border-line px-3 py-1.5 text-[11px] uppercase ${filter === k ? "bg-ink text-paper" : "hover:bg-surface-2"}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <table className="w-full border-collapse text-left">
              <thead className={`${mono} sticky top-0 bg-paper text-[10px] tracking-widest text-ink-muted uppercase`}>
                <tr className="border-b border-line-strong">
                  <th className="w-10 px-3 py-1.5 font-normal">No</th>
                  <th className="py-1.5 font-normal">Question and verified quote</th>
                  <th className="w-24 px-3 py-1.5 font-normal">State</th>
                  <th className="w-10 px-3 py-1.5 text-right font-normal">Pg</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ it, i, a }) => {
                  const on = it.id === selected;
                  return (
                    <tr key={it.id} onClick={() => select(it.id)} className={`cursor-pointer border-b border-line align-top ${on ? "bg-verified-soft shadow-[inset_3px_0_0_var(--verified)]" : "hover:bg-surface-2"}`}>
                      <td className={`${mono} px-3 py-2.5 text-xs tabular-nums ${on ? "text-verified" : "text-ink-muted"}`}>{String(i + 1).padStart(2, "0")}</td>
                      <td className="py-2.5 pr-3">
                        <button type="button" onClick={() => select(it.id)} aria-pressed={on} className="text-left text-sm leading-snug font-medium">
                          {it.question}
                        </button>
                        {a!.status === "found" && <p className={`${mono} mt-1 text-[11px] leading-relaxed text-ink-muted`}>&ldquo;{a!.quotes[0].text}&rdquo;</p>}
                      </td>
                      <td className={`${mono} px-3 py-2.5 text-[10px] tracking-wider uppercase ${a!.status === "found" ? "text-verified" : a!.status === "unsupported" ? "text-thrown" : "text-ink-faint"}`}>
                        {STATUS_WORD[a!.status]}
                      </td>
                      <td className={`${mono} px-3 py-2.5 text-right text-xs tabular-nums`}>{a!.status === "found" ? a!.quotes[0].page : "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.length === 0 && <p className="p-4 text-sm text-ink-muted">No answers in this filter.</p>}
          </div>
        </section>

        <section className="flex min-h-0 flex-col" aria-label="Document">
          <div className={`${mono} flex justify-between border-b border-line px-3 py-1.5 text-[10px] tracking-widest text-ink-muted uppercase`}>
            <span>{fileName}</span>
            <span>{lab.pages.length} pages · {marks.length} marks</span>
          </div>
          <div className="flex min-h-0 flex-1" ref={viewRef}>
            <div className="min-h-0 min-w-0 flex-1">
              <LabViewer lab={lab} />
            </div>
            <Minimap scrollEl={scrollEl} marks={marks} selectedY={selected} pageCount={lab.pages.length} />
          </div>
        </section>
      </div>
      {palette && <Palette cmds={cmds} onClose={() => setPalette(false)} />}
    </div>
  );
}
