"use client";

import { ArrowRight, BadgeCheck, ListChecks, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { SAMPLES } from "@/lib/samples";
import type { ReviewSession } from "@/components/review/useReviewSession";

const STEPS = [
  { icon: Upload, title: "Upload", body: "Add PDFs, or use a sample." },
  { icon: ListChecks, title: "Ask", body: "Pick a checklist or write your own questions." },
  { icon: BadgeCheck, title: "Get verified quotes", body: "Each answer links to its quote in the PDF." },
];

export function Hero({ session }: { session: ReviewSession }) {
  const busy = session.running || session.loadingSample !== null;
  return (
    <section aria-labelledby="hero-title" className="grid gap-8 py-8 sm:py-12 lg:grid-cols-[1.15fr_1fr] lg:items-center">
      <div>
        <h1 id="hero-title" className="font-serif text-3xl leading-[1.15] font-medium text-ink sm:text-[2.5rem]" style={{ fontVariationSettings: '"opsz" 72, "SOFT" 30' }}>
          Ask questions about a PDF. Every answer comes with a quote you can check.
        </h1>
        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-ink-muted">
          Verbatim answers a checklist of questions about your documents. The app then searches the document for every quote it was given. If a quote
          isn&apos;t there, the answer is thrown out instead of shown.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {SAMPLES.map((s, i) => (
            <Button key={s.file} variant={i === 0 ? "primary" : "secondary"} size="lg" disabled={busy} onClick={() => session.loadSample(s, { run: true })}>
              {session.loadingSample === s.file ? "Loading..." : s.label}
              {i === 0 && <ArrowRight className="h-4 w-4" aria-hidden />}
            </Button>
          ))}
        </div>
        <p className="mt-2.5 text-xs text-ink-muted">Runs a review of a fictional sample document. Nothing to upload.</p>
        {session.sampleError && <p className="mt-2 text-sm text-danger">{session.sampleError}</p>}
      </div>

      <ol className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex items-start gap-3 rounded-lg border border-line bg-surface p-3.5 shadow-sm">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-verified-soft text-verified-ink">
              <step.icon className="h-[18px] w-[18px]" aria-hidden />
            </span>
            <span>
              <span className="block text-sm font-medium text-ink">
                <span className="text-ink-muted tabular-nums">{i + 1}.</span> {step.title}
              </span>
              <span className="block text-sm text-ink-muted">{step.body}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
