"use client";

import { Check, FastForward, Pause, Play, RotateCcw, SkipBack, SkipForward, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { Dialog } from "@/components/ui/Dialog";
import { Spider } from "@/components/ui/Spider";
import { useReducedMotion } from "@/components/ui/useReducedMotion";
import { oneLine } from "@/lib/display";
import { buildReplay, rejectText, replayFrames, replaySummary, type ReplayFrame, type ReplayStep } from "@/lib/replay";
import { stepFrame, timelineMarks } from "@/lib/replay-timeline";
import type { ChecklistItem, DocumentReview } from "@/lib/types";

const FRAME_MS: Record<ReplayFrame["kind"], number> = { quote: 1500, page: 420, verdict: 1700 };

function short(text: string, n = 90) {
  const t = oneLine(text);
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
}

function Verdict({ step }: { step: ReplayStep }) {
  return step.outcome.kind === "kept" ? (
    <span className="flex items-center gap-1 text-verified-ink">
      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden /> Verified on page {step.outcome.page}
    </span>
  ) : (
    <span className="flex items-center gap-1 text-thrown-ink">
      <X className="h-3.5 w-3.5 shrink-0" aria-hidden /> {rejectText(step.outcome.reason)}
    </span>
  );
}

// The replay of one document's quote check. Every step is a quote the model
// gave, with the outcome the code actually reached (see src/lib/replay.ts).
function Replay({ review, items, pages, name }: { review: DocumentReview; items: ChecklistItem[]; pages: string[]; name: string }) {
  const reduced = useReducedMotion();
  const steps = useMemo(() => buildReplay(review, items, pages), [review, items, pages]);
  const frames = useMemo(() => replayFrames(steps, pages.length), [steps, pages.length]);
  const summary = replaySummary(steps);
  const marks = useMemo(() => timelineMarks(steps, frames), [steps, frames]);
  const [idx, setIdx] = useState(-1); // -1: not started
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const cardRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<(HTMLDivElement | null)[]>([]);

  const finished = idx >= frames.length - 1 && idx >= 0;
  const frame = idx >= 0 ? frames[idx] : null;

  const running = playing && !finished;
  useEffect(() => {
    if (!running || reduced) return;
    const t = setTimeout(() => setIdx((i) => i + 1), (idx < 0 ? 300 : FRAME_MS[frames[idx].kind]) / speed);
    return () => clearTimeout(t);
  }, [running, idx, speed, frames, reduced]);

  // Where the crawler is: the page of the current frame, or the last page it was on.
  let page = 1;
  for (let i = 0; i <= idx; i++) {
    const f = frames[i];
    if (f.kind === "page") page = f.page;
    else if (f.kind === "verdict" && steps[f.step].outcome.kind === "kept") page = (steps[f.step].outcome as { page: number }).page;
  }
  const step = frame ? steps[frame.step] : null;
  const arrived = frame?.kind === "verdict" && step?.outcome.kind === "kept";
  const target = arrived && step?.outcome.kind === "kept" ? step.outcome : null;
  const lines = (pages[page - 1] ?? "").split("\n");
  const [spiderTop, setSpiderTop] = useState(0);

  // Line heights depend on wrapping, so the spider's position is measured from
  // the rendered line after each step.
  useEffect(() => {
    const card = cardRef.current;
    const el = target ? lineRefs.current[target.line] : null;
    setSpiderTop(el ? el.offsetTop : 0);
    if (card && el) card.scrollTo({ top: Math.max(0, el.offsetTop - card.clientHeight / 3), behavior: reduced ? "auto" : "smooth" });
  }, [target, reduced]);

  const done = steps.length === 0 ? [] : frames.slice(0, idx + 1).filter((f) => f.kind === "verdict").map((f) => steps[f.step]);

  const ledger = (list: ReplayStep[]) => (
    <ol className="space-y-1.5 text-sm">
      {list.map((s, i) => (
        <li key={i} className="rounded-md border border-line bg-surface-2 px-3 py-2">
          <p className="text-xs text-ink-muted">
            <span className="tabular-nums">{s.number}.</span> {s.question}
          </p>
          <p className={cn("mt-0.5", s.outcome.kind === "thrown" && "line-through decoration-thrown/60")}>&ldquo;{short(s.quote, 140)}&rdquo;</p>
          <p className="mt-0.5 text-xs">
            <Verdict step={s} />
          </p>
        </li>
      ))}
    </ol>
  );

  if (steps.length === 0) {
    return <p className="text-sm text-ink-muted">The model gave no quotes for {name}, so there was nothing to check.</p>;
  }

  // Reduced motion: no player, just the real results as a list.
  if (reduced) {
    return (
      <div className="space-y-3">
        <p className="text-sm">
          Every quote the model gave for this document: {summary.kept} verified, {summary.thrown} thrown out.
        </p>
        {ledger(steps)}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" onClick={() => (finished ? (setIdx(-1), setPlaying(true)) : setPlaying((p) => !p))}>
          {finished ? <RotateCcw className="h-3.5 w-3.5" aria-hidden /> : playing ? <Pause className="h-3.5 w-3.5" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}
          {finished ? "Replay again" : playing ? "Pause" : idx < 0 ? "Play" : "Resume"}
        </Button>
        <Button size="sm" onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))} aria-label={`Speed ${speed}x. Change speed.`}>
          <FastForward className="h-3.5 w-3.5" aria-hidden /> {speed}x
        </Button>
        <Button size="sm" onClick={() => (setPlaying(false), setIdx(stepFrame(frames, idx, -1)))} disabled={idx < 0} aria-label="Step back to the previous quote">
          <SkipBack className="h-3.5 w-3.5" aria-hidden />
        </Button>
        <Button size="sm" onClick={() => (setPlaying(false), setIdx(stepFrame(frames, idx, 1)))} disabled={finished} aria-label="Step forward to the next quote">
          <SkipForward className="h-3.5 w-3.5" aria-hidden />
        </Button>
        {!finished && (
          <Button size="sm" variant="ghost" onClick={() => (setPlaying(false), setIdx(frames.length - 1))}>
            Skip to summary
          </Button>
        )}
        <p className="ml-auto text-xs text-ink-muted">Replaying this review&apos;s real quote check. Page {page} of {pages.length}.</p>
      </div>

      <div className="relative h-7 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--focus)]">
        <div className="absolute inset-x-0 top-1/2 h-px bg-line-strong" aria-hidden />
        <div className="absolute top-1/2 left-0 h-[3px] -translate-y-1/2 bg-ink" style={{ width: `${((idx + 1) / frames.length) * 100}%` }} aria-hidden />
        {marks.map((m) => (
          <span
            key={m.frame}
            aria-hidden
            data-timeline-mark={m.kept ? "kept" : "thrown"}
            className={cn("absolute top-1/2 h-3.5 w-[3px] -translate-x-1/2 -translate-y-1/2", m.kept ? "bg-verified" : "bg-thrown")}
            style={{ left: `${((m.frame + 1) / frames.length) * 100}%` }}
          />
        ))}
        <span aria-hidden className="absolute top-1/2 h-4 w-2 -translate-x-1/2 -translate-y-1/2 border border-paper bg-ink" style={{ left: `${((idx + 1) / frames.length) * 100}%` }} />
        <input
          type="range"
          min={-1}
          max={frames.length - 1}
          step={1}
          value={idx}
          onChange={(e) => (setPlaying(false), setIdx(Math.min(frames.length - 1, Math.max(-1, Number(e.target.value)))))}
          aria-label="Replay position"
          aria-valuetext={idx < 0 ? "Not started" : `Quote ${steps[frames[idx].step] ? frames[idx].step + 1 : 1} of ${steps.length}`}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
      <p className="label -mt-1 flex justify-between normal-case tracking-normal">
        <span>Drag to scrub. Blue marks are quotes that were found, orange marks were thrown out.</span>
        <span className="tabular-nums">{idx < 0 ? "start" : `quote ${frames[idx].step + 1} of ${steps.length}`}</span>
      </p>

      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div ref={cardRef} className="relative h-64 overflow-auto rounded-md border border-line bg-sheet p-3 font-mono text-[11px] leading-5 text-sheet-ink" aria-hidden>
          <div className="relative pl-8">
            <div className="pointer-events-none absolute left-0 z-10 text-sheet-ink transition-transform ease-in-out" style={{ transform: `translateY(${spiderTop}px)`, transitionDuration: `${500 / speed}ms` }}>
              <Spider walking={running} />
            </div>
            {lines.map((line, i) => {
              const hit = target && target.line === i;
              return (
                <div key={i} ref={(el) => { lineRefs.current[i] = el; }} className="min-h-5 break-words whitespace-pre-wrap">
                  {hit ? (
                    <>
                      {line.slice(0, target.start)}
                      <mark className="rounded-sm bg-verified-hl-strong px-0.5 text-sheet-ink ring-2 ring-verified">{line.slice(target.start, target.end)}</mark>
                      {line.slice(target.end)}
                    </>
                  ) : (
                    line
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="min-h-32 rounded-md border border-line bg-surface-2 p-3 text-sm" aria-live="polite">
          {!step ? (
            <p className="text-ink-muted">
              Press Play to watch each quote the model gave get looked up in the document. {steps.length} quote{steps.length === 1 ? "" : "s"} to check.
            </p>
          ) : (
            <>
              <p className="text-xs text-ink-muted">
                <span className="tabular-nums">{step.number}.</span> {step.question}
              </p>
              <p className="mt-1">&ldquo;{short(step.quote, 200)}&rdquo;</p>
              <p className="mt-2 text-xs">
                {frame?.kind === "quote" && <span className="text-ink-muted">The model gave this quote. Checking it against the document text.</span>}
                {frame?.kind === "page" && (
                  <span className="text-ink-muted">{frame.purpose === "search" ? `Searching page ${frame.page}` : `Going to page ${frame.page}`}</span>
                )}
                {frame?.kind === "verdict" && <Verdict step={step} />}
              </p>
              {frame?.kind === "verdict" && step.outcome.kind === "thrown" && step.outcome.reason === "not_in_document" && (
                <p className="mt-1 text-xs text-ink-muted">Searched the whole document. This text isn&apos;t in it.</p>
              )}
            </>
          )}
        </div>
      </div>

      {(finished || done.length > 0) && (
        <div>
          <p className="mb-1.5 text-sm font-medium">
            {finished ? `Summary: ${summary.kept} verified, ${summary.thrown} thrown out.` : `So far (${done.length} of ${steps.length})`}
          </p>
          <div className="max-h-48 overflow-auto">{ledger(finished ? steps : done)}</div>
        </div>
      )}
    </div>
  );
}

// A button that opens the replay for one finished document.
export function ReplayButton({ name, review, pages, items, hideTrigger = false }: { name: string; review: DocumentReview; pages: string[]; items: ChecklistItem[]; hideTrigger?: boolean }) {
  const [open, setOpen] = useState(false);
  // The command palette opens the replay of the document on screen with this event.
  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent<string>).detail === name) setOpen(true);
    };
    window.addEventListener("verbatim:replay", on);
    return () => window.removeEventListener("verbatim:replay", on);
  }, [name]);
  return (
    <>
      {!hideTrigger && (
        <Button size="sm" variant="ghost" className="mt-1 h-7 px-1.5 text-xs" onClick={() => setOpen(true)}>
          <Spider className="h-4 w-4" /> Replay the quote check
        </Button>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title="Replay the quote check" description={name} className="w-[min(94vw,56rem)]">
        <Replay review={review} items={items} pages={pages} name={name} />
      </Dialog>
    </>
  );
}
