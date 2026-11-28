"use client";

import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { SAMPLES } from "@/lib/samples";
import type { ReviewSession } from "@/components/review/useReviewSession";
import { LiveCheck } from "./LiveCheck";

const STEPS = [
  ["01", "Add PDFs", "or use a sample"],
  ["02", "Ask", "pick a checklist or write questions"],
  ["03", "Read the quotes", "each one is checked against the text"],
];

// The first screen explains the product with the product: a statement on the
// left, and a working copy of the quote check on the right.
export function Hero({ session }: { session: ReviewSession }) {
  const busy = session.running || session.loadingSample !== null;
  return (
    <section aria-labelledby="hero-title" className="grid gap-10 py-8 sm:py-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14">
      <div>
        <p className="label text-ink">Document review, with receipts</p>
        <h1 id="hero-title" className="font-serif mt-3 text-[2.35rem] leading-[1.04] font-semibold text-ink sm:text-[3.1rem]">
          Every answer carries a quote. The code checks the quote.
        </h1>
        <p className="mt-5 max-w-md text-[15px] leading-relaxed text-ink-muted">
          Ask a checklist of questions about your PDFs. The app searches each document for every quote the model gives. If a quote isn&apos;t there, the answer is thrown out instead of shown.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          {SAMPLES.map((s, i) => (
            <Button key={s.file} variant={i === 0 ? "primary" : "secondary"} size="lg" disabled={busy} onClick={() => session.loadSample(s, { run: true })}>
              {session.loadingSample === s.file ? "Loading..." : s.label}
              {i === 0 && <ArrowRight className="h-4 w-4" aria-hidden />}
            </Button>
          ))}
        </div>
        <p className="label mt-3 normal-case tracking-normal">Reviews a fictional sample document. Nothing to upload.</p>
        {session.sampleError && <p className="mt-2 text-sm text-danger">{session.sampleError}</p>}

        <ol className="mt-9 grid max-w-md gap-0 border-t border-rule">
          {STEPS.map(([n, title, body]) => (
            <li key={n} className="grid grid-cols-[2.25rem_1fr] items-baseline gap-2 border-b border-line py-2.5">
              <span className="label text-ink">{n}</span>
              <span className="text-sm">
                <span className="font-medium text-ink">{title}</span> <span className="text-ink-muted">{body}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <LiveCheck />
    </section>
  );
}
