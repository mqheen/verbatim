import { AlertTriangle, ArrowRight, CheckCircle2, Search } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { QuoteMark } from "@/components/ui/QuoteMark";

// A small illustration of the quote check, using wording from the sample
// contract. It is labeled as an example; it shows the rule, not live data.
export function HowCheckWorks() {
  return (
    <section aria-labelledby="how-title" className="mt-12">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="how-title" className="font-serif text-2xl font-medium">
          How the quote check works
        </h2>
        <Link href="/how-it-works" className="inline-flex items-center gap-1 text-sm font-medium text-verified-ink underline-offset-4 hover:underline">
          The full explanation <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>
      <p className="mt-1 text-sm text-ink-muted">An example with text from the sample contract.</p>

      <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-stretch">
        <Card className="p-4">
          <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">1. The model answers</p>
          <p className="mt-2 text-sm font-medium">How much notice is needed to stop the contract from renewing?</p>
          <div className="mt-3 space-y-2 text-sm">
            <p className="flex gap-2 rounded-md bg-surface-2 p-2">
              <QuoteMark className="mt-1 h-2.5 w-auto text-ink-muted" />
              <span>written notice of non-renewal at least ninety (90) days before the end</span>
            </p>
            <p className="flex gap-2 rounded-md bg-surface-2 p-2">
              <QuoteMark className="mt-1 h-2.5 w-auto text-ink-muted" />
              <span>notice of non-renewal at least sixty (60) days before renewal</span>
            </p>
          </div>
        </Card>

        <Arrow />

        <Card className="p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-ink-muted uppercase">
            <Search className="h-3.5 w-3.5" aria-hidden /> 2. The code searches the document
          </p>
          <div className="mt-2 rounded-md border border-line bg-sheet p-3 font-serif text-[13px] leading-relaxed text-sheet-ink lining-nums">
            Thereafter, this Agreement shall automatically renew for successive one (1) year periods unless either party gives{" "}
            <mark className="rounded-sm bg-verified-hl-strong px-0.5 text-inherit">written notice of non-renewal at least ninety (90) days before the end</mark> of the
            then-current term.
          </div>
          <p className="mt-2 text-xs text-ink-muted">Formatting is ignored (curly quotes, line breaks, spacing). Words and numbers must match exactly.</p>
        </Card>

        <Arrow />

        <Card className="p-4">
          <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">3. Kept or thrown out</p>
          <ul className="mt-2 space-y-2 text-sm">
            <li className="flex gap-2 rounded-md border-l-4 border-verified bg-verified-soft p-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-verified" aria-hidden />
              <span>
                <span className="font-medium">&ldquo;ninety (90) days&rdquo;</span> is on page 1. Kept, with its page.
              </span>
            </li>
            <li className="flex gap-2 rounded-md border-l-4 border-thrown bg-thrown-soft p-2 text-thrown-ink">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>
                <span className="font-medium line-through decoration-thrown/60">&ldquo;sixty (60) days&rdquo;</span> isn&apos;t in the document. Dropped.
              </span>
            </li>
          </ul>
          <p className="mt-2 text-xs text-ink-muted">An answer with no quote left is shown as &ldquo;Thrown out&rdquo;, never as fact.</p>
        </Card>
      </div>
    </section>
  );
}

function Arrow() {
  return (
    <div className="flex items-center justify-center text-line-strong" aria-hidden>
      <ArrowRight className="h-5 w-5 rotate-90 md:rotate-0" />
    </div>
  );
}
