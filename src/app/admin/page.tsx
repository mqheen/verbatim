import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageShell } from "@/components/site/PageShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { parseAdminStats, usd, type DayPoint } from "@/lib/admin-stats";
import { authConfigured } from "@/lib/supabase/config";
import { currentUser, serverSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Owner dashboard", robots: { index: false, follow: false } };

// The owner's real totals. Anyone who is not an admin (signed out, signed in, or not) sees the
// same "That page doesn't exist" page as for any address that does not exist. The check is made
// twice: here, and inside the database function admin_stats(), which refuses non-admins by itself.
export default function AdminPage() {
  return (
    <PageShell>
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <Dashboard />
      </Suspense>
    </PageShell>
  );
}

async function Dashboard() {
  if (!authConfigured()) notFound();
  const supabase = await serverSupabase();
  if (!(await currentUser(supabase))) notFound();
  // Called as the signed-in user, not with the secret key: the database decides who is an admin.
  const { data, error } = await supabase.rpc("admin_stats");
  if (error) notFound();
  const stats = parseAdminStats(data, new Date().toISOString().slice(0, 10));
  if (!stats) notFound();

  const tiles: { label: string; value: string; note?: string }[] = [
    { label: "Users", value: String(stats.users) },
    { label: "Reviews", value: String(stats.reviews) },
    { label: "Documents", value: String(stats.documents) },
    { label: "Model calls", value: String(stats.modelCalls), note: "finished or failed, not mock" },
    { label: "Total cost", value: usd(stats.totalCostUsd) },
    { label: "Cost per document", value: stats.costPerDocumentUsd === null ? "none yet" : usd(stats.costPerDocumentUsd), note: "total cost over documents that were billed" },
  ];

  return (
    <>
      <h1 className="font-serif text-3xl font-medium sm:text-4xl">Owner dashboard</h1>
      <p className="mt-2 text-ink-muted">Totals straight from the database. Counts and sums only, never document content. Mock runs are not counted.</p>

      <dl className="mt-8 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3" data-admin-totals>
        {tiles.map((t) => (
          <div key={t.label} className="bg-surface p-4">
            <dt className="text-xs text-ink-muted">{t.label}</dt>
            <dd className="mt-1 font-mono text-2xl font-medium tabular-nums">{t.value}</dd>
            {t.note ? <p className="mt-1 text-xs text-ink-faint">{t.note}</p> : null}
          </div>
        ))}
      </dl>

      <section className="mt-8 border border-line bg-surface p-5" aria-labelledby="series">
        <h2 id="series" className="text-sm font-semibold">
          Model calls per day, last 30 days (UTC)
        </h2>
        <Bars points={stats.series} />
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-ink-muted">Show as a table</summary>
          <table className="mt-2 w-full text-left text-sm">
            <thead className="text-xs text-ink-muted">
              <tr>
                <th className="pb-1 font-medium">Day</th>
                <th className="pb-1 text-right font-medium">Calls</th>
                <th className="pb-1 text-right font-medium">Cost</th>
              </tr>
            </thead>
            <tbody>
              {[...stats.series].reverse().map((p) => (
                <tr key={p.day} className="border-t border-line">
                  <td className="py-1 font-mono tabular-nums">{p.day}</td>
                  <td className="py-1 text-right font-mono tabular-nums">{p.calls}</td>
                  <td className="py-1 text-right font-mono tabular-nums">{usd(p.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>
    </>
  );
}

// A plain bar chart in SVG, drawn on the server. The same numbers are in the table below it.
function Bars({ points }: { points: DayPoint[] }) {
  const w = 600;
  const h = 140;
  const gap = 3;
  const bw = (w - gap * (points.length - 1)) / points.length;
  const max = Math.max(1, ...points.map((p) => p.calls));
  const total = points.reduce((n, p) => n + p.calls, 0);
  return (
    <svg viewBox={`0 0 ${w} ${h + 18}`} className="mt-3 w-full" role="img" aria-label={`Model calls per day over the last ${points.length} days: ${total} in total, at most ${max} in one day.`}>
      <line x1="0" y1={h} x2={w} y2={h} className="stroke-line-strong" strokeWidth="1" />
      {points.map((p, i) => {
        const bh = (p.calls / max) * (h - 4);
        return (
          <rect key={p.day} x={i * (bw + gap)} y={h - bh} width={bw} height={bh} className="fill-primary">
            <title>{`${p.day}: ${p.calls} calls, ${usd(p.costUsd)}`}</title>
          </rect>
        );
      })}
      <text x="0" y={h + 14} className="fill-ink-muted text-[10px]">
        {points[0]?.day}
      </text>
      <text x={w} y={h + 14} textAnchor="end" className="fill-ink-muted text-[10px]">
        {points[points.length - 1]?.day}
      </text>
    </svg>
  );
}
