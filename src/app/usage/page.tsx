import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInPrompt } from "@/components/account/SignInPrompt";
import { PageShell } from "@/components/site/PageShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { allowance, limitsFromEnv, resetClock, untilText } from "@/lib/limits";
import { retentionDays, retentionText } from "@/lib/retention";
import { authConfigured } from "@/lib/supabase/config";
import { currentUser, serverSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Usage" };

export default function UsagePage() {
  return (
    <PageShell>
      <h1 className="font-serif text-3xl font-medium sm:text-4xl">Usage</h1>
      <p className="mt-2 text-ink-muted">What you can review today, and what you have used recently.</p>
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-40 w-full" />}>
          <Allowance />
        </Suspense>
      </div>
    </PageShell>
  );
}

async function Allowance() {
  if (!authConfigured()) return <SignInPrompt next="/usage" what="your usage" />;
  const supabase = await serverSupabase();
  if (!(await currentUser(supabase))) return <SignInPrompt next="/usage" what="your usage" />;

  const limits = limitsFromEnv(process.env);
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const since = new Date(now.getTime() - 13 * 86_400_000).toISOString().slice(0, 10);
  // Own rows only: the usage table's policy lets a user read nothing else.
  const { data } = await supabase.from("usage").select("day, state").gte("day", since).in("state", ["reserved", "done", "failed"]);
  const perDay = new Map<string, number>();
  for (const r of data ?? []) perDay.set(r.day as string, (perDay.get(r.day as string) ?? 0) + 1);
  const a = allowance(perDay.get(today) ?? 0, limits.docsPerDay);
  const resets = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const days = [...perDay.entries()].sort((x, y) => y[0].localeCompare(x[0]));

  return (
    <div className="space-y-8">
      <section aria-labelledby="today" className="border border-line bg-surface p-5">
        <h2 id="today" className="text-sm font-semibold">
          Today
        </h2>
        <p className="mt-3 font-mono text-4xl font-medium tabular-nums" data-usage-today>
          {a.used} <span className="text-2xl text-ink-muted">of {a.limit}</span>
        </p>
        <p className="mt-1 text-sm text-ink-muted">
          documents reviewed. {a.exhausted ? "You have used all of today's allowance." : `${a.left} left.`} The count starts again at {resetClock(resets)} ({untilText(resets, now)}).
        </p>
        <p className="mt-3 text-xs text-ink-muted">
          Asking a new question of a saved document counts as one. Reviews that fail before the model is reached do not count.
        </p>
      </section>

      <section aria-labelledby="limits" className="border border-line bg-surface p-5">
        <h2 id="limits" className="text-sm font-semibold">
          Limits
        </h2>
        <dl className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Documents per day</dt>
            <dd className="font-mono tabular-nums">{limits.docsPerDay}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Pages per document</dt>
            <dd className="font-mono tabular-nums">{limits.maxPages}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">File size</dt>
            <dd className="font-mono tabular-nums">{Math.round(limits.maxFileBytes / 1024 / 1024)} MB</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">PDFs and results are kept</dt>
            <dd className="font-mono tabular-nums">{retentionText(retentionDays(process.env))}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-ink-muted">These exist to keep the running cost of Verbatim under control. There is also a daily limit across everyone, and if it is reached the page says so and when it resets.</p>
      </section>

      <section aria-labelledby="recent" className="border border-line bg-surface p-5">
        <h2 id="recent" className="text-sm font-semibold">
          Last 14 days
        </h2>
        {days.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">Nothing yet.</p>
        ) : (
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-xs text-ink-muted">
              <tr>
                <th className="pb-1 font-medium">Day (UTC)</th>
                <th className="pb-1 text-right font-medium">Documents</th>
              </tr>
            </thead>
            <tbody>
              {days.map(([d, n]) => (
                <tr key={d} className="border-t border-line">
                  <td className="py-1 font-mono tabular-nums">{d}</td>
                  <td className="py-1 text-right font-mono tabular-nums">{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
