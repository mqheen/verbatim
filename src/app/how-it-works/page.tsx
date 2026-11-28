import { ArrowRight, Check, CircleDashed, FileText, MessageSquareQuote, SearchCheck, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageShell } from "@/components/site/PageShell";
import { Card } from "@/components/ui/Card";
import { buttonClasses } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "How it works",
  description: "A model reads the document. Plain code checks its work. Here is how Verbatim keeps every answer tied to a real quote.",
};

const steps = [
  {
    icon: FileText,
    title: "PDF to text",
    body: "The server pulls the text out of each page of the PDF. Scanned pages with no text layer can't be read, and the app says so.",
  },
  {
    icon: MessageSquareQuote,
    title: "Ask Claude",
    body: "Claude gets the text and your checklist, and must reply in a fixed JSON shape: for each question, found or not, plus the exact passages that support it.",
  },
  {
    icon: SearchCheck,
    title: "Check every quote",
    body: "Plain code looks for each quote in the document text. It ignores formatting, never wording. The page number comes from where the code found the quote.",
  },
  {
    icon: Check,
    title: "Show the result",
    body: "Each answer ends in one of three states. Click a verified answer to see its quote highlighted in the original PDF.",
  },
];

const faq: { q: string; a: ReactNode }[] = [
  {
    q: "What if the model makes up a quote?",
    a: "The code can't find it in the document, so the quote is dropped. If that leaves an answer with no verified quote, the answer is thrown out and shown that way. The tests include a case where a number is changed in an otherwise real quote.",
  },
  {
    q: "Why not allow close matches?",
    a: "Close matching lets a changed number or a swapped word through, which is exactly the mistake that matters in a contract. The check forgives formatting (curly quotes, line breaks, hyphenation, spacing, case) and nothing else.",
  },
  {
    q: "Why is a correct answer sometimes thrown out?",
    a: "If the model paraphrases instead of copying, or its quote crosses a table cell in a way the PDF text scrambles, the check can't find it. That is a safe failure: you lose an answer, not your trust in the others.",
  },
  {
    q: "Does a verified quote mean the answer is right?",
    a: "No. It means the words really are in the document. Whether they answer your question is for you to judge, which is why the quote is shown next to the answer and highlighted in the PDF. This is not legal advice.",
  },
  {
    q: "Is my document saved?",
    a: "Verbatim has no database and doesn't save documents. The text is sent to the Claude API to produce the answers, so don't upload anything you aren't allowed to send there.",
  },
  {
    q: "How do you know it works?",
    a: (
      <>
        The <Link href="/eval" className="text-verified-ink underline underline-offset-2">Accuracy page</Link> shows results against a public set of lawyer-labeled contracts, when a run has been committed. If none has, it says so.
      </>
    ),
  },
];

export default function HowItWorksPage() {
  return (
    <PageShell>
      <p className="label text-ink">How it works</p>
      <h1 className="mt-2 font-serif text-4xl leading-tight font-medium sm:text-5xl">A model reads. The code checks.</h1>
      <p className="mt-4 max-w-2xl text-lg text-ink-muted">
        Language models are good at finding the relevant passage and bad at admitting when they made one up. Verbatim lets the model do the reading, then refuses to show any answer whose quote it can&apos;t find word for word in the document.
      </p>

      <section aria-labelledby="pipeline" className="mt-12">
        <div className="flex items-baseline gap-3 border-b border-rule pb-2">
          <span className="label text-ink" aria-hidden>01</span>
          <h2 id="pipeline" className="font-serif text-2xl font-medium">
            The pipeline
          </h2>
        </div>
        <ol className="mt-5 grid gap-3 md:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="relative">
              <Card className="h-full p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center bg-verified-soft text-verified-ink">
                    <s.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="label tabular-nums">Step {i + 1}</span>
                </div>
                <h3 className="mt-3 font-serif text-lg font-medium">{s.title}</h3>
                <p className="mt-1 text-sm text-ink-muted">{s.body}</p>
              </Card>
              {i < steps.length - 1 && <ArrowRight className="absolute top-1/2 -right-3.5 z-10 hidden h-4 w-4 -translate-y-1/2 text-ink-faint md:block" aria-hidden />}
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="states" className="mt-14">
        <div className="flex items-baseline gap-3 border-b border-rule pb-2">
          <span className="label text-ink" aria-hidden>02</span>
          <h2 id="states" className="font-serif text-2xl font-medium">
            Three possible answers
          </h2>
        </div>
        <p className="mt-1 text-ink-muted">No verified quote, no answer. Every cell is one of these, and each has its own icon and style so you never rely on color alone.</p>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <Card className="border-verified/40 bg-verified-soft p-4">
            <p className="flex items-center gap-2 font-medium text-verified-ink">
              <Check className="h-4 w-4" aria-hidden /> Found
            </p>
            <p className="mt-2 text-sm">At least one quote from the model was located in the document. You see the quote and the page it was found on.</p>
          </Card>
          <Card className="border-dashed p-4">
            <p className="flex items-center gap-2 font-medium text-ink-muted">
              <CircleDashed className="h-4 w-4" aria-hidden /> Not in document
            </p>
            <p className="mt-2 text-sm text-ink-muted">The model said the document doesn&apos;t answer the question. Nothing to check, and nothing claimed.</p>
          </Card>
          <Card className="hatch border-thrown/50 p-4">
            <p className="flex items-center gap-2 font-medium text-thrown-ink">
              <TriangleAlert className="h-4 w-4" aria-hidden /> Thrown out
            </p>
            <p className="mt-2 text-sm text-thrown-ink">The model claimed an answer, but none of its quotes exist in the document. The claim, including its explanation, is never shown as fact.</p>
          </Card>
        </div>
      </section>

      <section aria-labelledby="check" className="mt-14">
        <div className="flex items-baseline gap-3 border-b border-rule pb-2">
          <span className="label text-ink" aria-hidden>03</span>
          <h2 id="check" className="font-serif text-2xl font-medium">
            What the check does, exactly
          </h2>
        </div>
        <ul className="mt-4 max-w-2xl list-disc space-y-2 pl-5 text-ink-muted marker:text-ink-faint">
          <li>Both the document and the quote are normalized the same way: curly quotes, dashes, line-break hyphens, whitespace and case are flattened. Words and numbers are untouched.</li>
          <li>A quote must be at least four words, so a phrase like &ldquo;the Company&rdquo; can&apos;t match by accident.</li>
          <li>A quote can&apos;t contain &ldquo;...&rdquo;, because a gap could stitch together words from different places.</li>
          <li>The quote must appear as one exact run of text in the whole document, including across a page break.</li>
          <li>The page number and the highlight in the PDF come from where the code found the quote, never from the model.</li>
        </ul>
      </section>

      <section aria-labelledby="faq" className="mt-14">
        <div className="flex items-baseline gap-3 border-b border-rule pb-2">
          <span className="label text-ink" aria-hidden>04</span>
          <h2 id="faq" className="font-serif text-2xl font-medium">
            Questions
          </h2>
        </div>
        <div className="mt-4 divide-y divide-line border border-line bg-surface">
          {faq.map((f) => (
            <details key={f.q} className="group px-4 py-3">
              <summary className="cursor-pointer list-none font-medium marker:hidden [&::-webkit-details-marker]:hidden">
                <span className="mr-2 inline-block text-ink-muted transition-transform group-open:rotate-90" aria-hidden>
                  ›
                </span>
                {f.q}
              </summary>
              <div className="mt-2 pl-4 text-sm text-ink-muted">{f.a}</div>
            </details>
          ))}
        </div>
      </section>

      <div className="mt-12 flex flex-wrap items-center gap-3">
        <Link href="/" className={buttonClasses("primary", "lg")}>
          Try it on a sample <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
        <Link href="/eval" className={buttonClasses("secondary", "lg")}>
          See the accuracy results
        </Link>
      </div>
    </PageShell>
  );
}
