import { BarChart3 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EvalChart } from "@/components/site/EvalChart";
import { EvalCompare } from "@/components/site/EvalCompare";
import { compareModels, compareSummaries, sameContracts, sameSample } from "@/lib/eval-summary";
import { PageShell } from "@/components/site/PageShell";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { loadEvalSummary, loadExperimentSummary, loadHaikuSummary } from "@/lib/eval-summary-file";
import { formatCost } from "@/lib/run-status";

export const metadata: Metadata = {
  title: "Accuracy",
  description: "How the quote check changes results, measured against lawyer-labeled contracts.",
};

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-ink-muted">{label}</p>
      <p className="mt-1 font-serif text-2xl font-medium tabular-nums">{value}</p>
      {note && <p className="mt-0.5 text-xs text-ink-muted">{note}</p>}
    </Card>
  );
}

export default function EvalPage() {
  const summary = loadEvalSummary();
  const experiment = loadExperimentSummary();
  const haiku = loadHaikuSummary();
  return (
    <PageShell>
      <p className="label text-ink">Accuracy</p>
      <h1 className="mt-2 font-serif text-4xl leading-tight font-medium sm:text-5xl">Does the quote check help?</h1>
      <p className="mt-4 max-w-2xl text-lg text-ink-muted">
        Verbatim is run over contracts that lawyers labeled in the public CUAD dataset, and scored twice: on what the model claimed, and on what is left after the quote check. Comparing the two shows what the check does.
      </p>

      {!summary ? (
        <div className="mt-10">
          <EmptyState kicker="No data yet" title="No evaluation has been committed yet" icon={<BarChart3 className="h-7 w-7" aria-hidden />}>
            <p>This page shows real results from a file, and never placeholder numbers. To make one:</p>
            <ol className="mt-3 max-w-md list-decimal space-y-1.5 pl-5">
              <li>
                Run <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-xs">npm run eval -- --limit 10</code>. This calls the Claude API and costs money, and the script prints the cost at the end.
              </li>
              <li>
                It writes <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-xs">eval/summary.json</code>, a small file that is safe to commit.
              </li>
              <li>Commit it and rebuild. This page picks it up.</li>
            </ol>
            <p className="mt-3">A dry run with <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-xs">--mock</code> is free, but never writes a summary, because its numbers mean nothing.</p>
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Contracts evaluated" value={String(summary.contracts)} note={summary.failedContracts ? `${summary.failedContracts} failed and are not counted` : `${summary.questionsPerContract} questions each`} />
            <Stat label="Cost per contract" value={summary.costPerContractUsd === null ? "n/a" : formatCost(summary.costPerContractUsd)} note={summary.costPerContractUsd === null ? "No price for this model" : `${(summary.avgLatencyMs / 1000).toFixed(1)}s on average`} />
            <Stat label="Quotes thrown out" value={String(summary.quotesDropped)} note={`${summary.quotesKept} kept. ${summary.unsupportedAnswers} ${summary.unsupportedAnswers === 1 ? "answer" : "answers"} had no real quote.`} />
            <Stat label="Run" value={summary.model} note={new Date(summary.date).toISOString().slice(0, 10)} />
          </div>
          <div className="mt-6">
            <EvalChart summary={summary} />
          </div>
          {experiment && (
            <EvalCompare
              tag="data-eval-compare"
              id="experiment-h"
              heading="Tried and reverted: quoting whole sentences"
              intro={
                <p>
                  An experiment on the same {summary.contracts} contracts and {summary.questionsPerContract} questions with {summary.model}. One rule was added to the prompt: quote the whole sentence or clause, even across line breaks. It did not help, so the prompt was put back. The results above are the current prompt. Both runs are scored after the quote check.
                </p>
              }
              rows={compareSummaries(summary, experiment)}
              beforeLabel={`Current prompt (${summary.date.slice(0, 10)})`}
              afterLabel={`With the extra rule (${experiment.date.slice(0, 10)})`}
              warning={sameSample(summary, experiment) ? undefined : "These two runs did not cover the same contracts, so the difference is not a fair comparison."}
              footnote={<p>{summary.contracts} contracts is a small sample, and the model is not perfectly repeatable, so small differences can be noise. Seconds per contract include any network stalls during a run, so compare them with care.</p>}
            />
          )}
          {haiku && (
            <EvalCompare
              tag="data-eval-models"
              id="models-h"
              heading={`${haiku.model} against ${summary.model}`}
              intro={
                <p>
                  The same {summary.contracts} contracts and the same prompt, reviewed by two models. Each metric is shown two ways: after the quote check, which is what a person would see, and from the model&apos;s raw claims before the check. Answers and quotes can only be thrown out by the check, so those rows have no raw version.
                </p>
              }
              rows={compareModels(summary, haiku)}
              beforeLabel={summary.model}
              afterLabel={haiku.model}
              warning={sameContracts(summary, haiku) ? undefined : "These two runs did not cover the same number of contracts, so the difference is not a fair comparison."}
              footnote={<p>Prices per million tokens are in <code className="font-mono">src/lib/pricing.ts</code>, taken from the Anthropic docs. Seconds per contract include any network stalls during a run.</p>}
            />
          )}
          <p className="mt-4 max-w-2xl text-sm text-ink-muted" data-eval-scope>
            These numbers are for the contracts checklist only. Research papers, privacy policies and leases have not been measured.
          </p>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">
            {summary.contracts} contracts × {summary.questionsPerContract} questions is a small sample, so treat the percentages as rough. A case counts as a match when the answer says the clause is present and the lawyers labeled it present.
            {summary.quoteMatchRate !== null && ` Of the correct "found" answers, ${Math.round(summary.quoteMatchRate * 100)}% quoted the labeled clause.`} See <Link href="/how-it-works" className="text-verified-ink underline underline-offset-2">how it works</Link> for the full method.
          </p>
        </>
      )}
    </PageShell>
  );
}
