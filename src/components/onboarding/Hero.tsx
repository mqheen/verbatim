"use client";

import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import crop from "@/lib/home-crop.json";
import { findSample, SAMPLES } from "@/lib/samples";
import type { ReviewSession } from "@/components/review/useReviewSession";
import { HeroPage } from "./HeroPage";

// The first screen says one thing and offers three ways in: the headline, a short line under it, and
// the three samples. The note under the buttons says what the samples are, because they are not all
// the same kind of document: one is a real, openly licensed paper, and two are fictional.
export function Hero({ session }: { session: ReviewSession }) {
  const busy = session.running || session.loadingSample !== null;
  const real = SAMPLES.find((s) => s.credit)?.credit;
  return (
    <section aria-labelledby="hero-title" className="grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-14 lg:py-24">
      <div>
      <h1 id="hero-title" className="font-serif max-w-3xl text-[2.35rem] leading-[1.04] font-semibold text-ink sm:text-[3.1rem] xl:text-[3.5rem]">
        Every answer carries a quote. The code checks the quote.
      </h1>
      <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-muted sm:text-[17px]">
        Ask a checklist of questions about research papers, contracts, privacy policies or leases. If the quote behind an answer isn&apos;t in the document, the answer is thrown out.
      </p>
      <div className="mt-7 flex flex-wrap items-center gap-2.5">
        {SAMPLES.map((s, i) => (
          <Button key={s.file} variant={i === 0 ? "primary" : "secondary"} size="lg" disabled={busy} onClick={() => session.loadSample(s, { run: true })}>
            {session.loadingSample === s.file ? "Loading..." : s.label}
            {i === 0 && <ArrowRight className="h-4 w-4" aria-hidden />}
          </Button>
        ))}
      </div>
      <p className="label mt-3 max-w-xl leading-relaxed normal-case tracking-normal" data-sample-note>
        Nothing to upload.{" "}
        {real && (
          <>
            The research paper is real ({real.byline},{" "}
            <a href={real.url} className="underline underline-offset-2 hover:text-ink">
              {real.source}
            </a>
            ,{" "}
            <a href={real.licenseUrl} className="underline underline-offset-2 hover:text-ink">
              {real.license}
            </a>
            ). The contract and the privacy policy are fictional.
          </>
        )}
      </p>
      {session.sampleError && <p className="mt-2 text-sm text-danger">{session.sampleError}</p>}
      </div>
      {/* Beside the text from 1024px, below the buttons from 640px, and left out on a phone, where it
          would crowd the first screen and repeat the page shown a little further down. */}
      <div className="hidden max-w-md pb-3 sm:block lg:max-w-none">
        <HeroPage
          disabled={busy}
          onOpen={() => {
            const sample = findSample(crop.file);
            if (sample) void session.loadSample(sample, { run: true });
          }}
        />
      </div>
    </section>
  );
}
