import { CheckCircle2, CircleDashed, FileText, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageShell } from "@/components/site/PageShell";
import { Skeleton } from "@/components/ui/Skeleton";
import { oneLine } from "@/lib/display";
import { formatSavedDate } from "@/lib/saved-results";
import { loadShared } from "@/lib/shared-data";

// A shared review: read-only, on the server, with no sign-in. The address is the only key.
export const metadata: Metadata = {
  title: "Shared review",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <PageShell>
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <Shared params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Shared({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const review = await loadShared(token);
  // A wrong, revoked or expired link all look the same: there is nothing here.
  if (!review) notFound();

  return (
    <article data-shared-review>
      <p className="label text-ink">Shared review</p>
      <h1 className="mt-2 font-serif text-3xl leading-tight font-medium sm:text-4xl">{review.title}</h1>
      <p className="mt-2 text-sm text-ink-muted">
        {review.owner ? `Shared by ${review.owner} · ` : ""}
        {formatSavedDate(review.created_at)} · read only
      </p>
      <p className="mt-4 border border-line bg-surface px-4 py-3 text-sm text-ink-muted">
        Every answer here has a quote that Verbatim found word for word in the document, with its page number. An answer with no verified quote is shown as thrown out, never as fact. This is not legal advice: read the quoted passage yourself.
      </p>

      {review.documents.map((d) => (
        <section key={d.id} className="mt-10" aria-labelledby={`doc-${d.id}`}>
          <div className="flex flex-wrap items-baseline gap-x-3 border-b border-rule pb-2">
            <FileText className="h-4 w-4 self-center text-ink-muted" aria-hidden />
            <h2 id={`doc-${d.id}`} className="text-lg font-semibold">
              {d.file_name}
            </h2>
            <span className="text-sm text-ink-muted">
              {d.page_count} page{d.page_count === 1 ? "" : "s"}
            </span>
            {d.has_pdf && (
              <a href={`/s/${token}/pdf/${d.id}`} className="ml-auto text-sm font-medium text-verified-ink underline underline-offset-4" target="_blank" rel="noreferrer noopener">
                View the PDF
              </a>
            )}
          </div>
          <ol className="divide-y divide-line">
            {review.checklist.items.map((item, i) => {
              const a = d.answers.find((x) => x.item_id === item.id);
              if (!a) return null;
              return (
                <li key={item.id} className="py-4">
                  <p className="flex items-baseline gap-3 text-[15px] font-medium">
                    <span className="font-mono text-xs text-ink-muted tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                    {item.question}
                  </p>
                  {a.status === "found" && (
                    <>
                      <p className="mt-1.5 flex items-center gap-1.5 pl-8 text-xs font-medium text-verified-ink">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Verified
                      </p>
                      <ul className="mt-1.5 space-y-3 pl-8">
                        {a.quotes.map((q, k) => (
                          <li key={k} className="border-l-[3px] border-verified bg-verified-soft px-3 py-2">
                            <p className="text-[15px] leading-snug">&ldquo;{oneLine(q.text)}&rdquo;</p>
                            <p className="mt-1 text-xs text-ink-muted">Page {q.page}</p>
                            {a.readout?.[k]?.text && <p className="mt-1 font-mono text-[10.5px] leading-relaxed text-ink-muted">{a.readout[k].text}</p>}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {a.status === "not_found" && (
                    <p className="mt-1.5 flex items-center gap-1.5 pl-8 text-sm text-ink-muted">
                      <CircleDashed className="h-3.5 w-3.5" aria-hidden /> Not in the document
                    </p>
                  )}
                  {a.status === "unsupported" && (
                    <p className="hatch mt-1.5 flex items-center gap-1.5 border-l-[3px] border-thrown py-1.5 pl-3 text-sm text-thrown-ink">
                      <TriangleAlert className="h-3.5 w-3.5" aria-hidden /> Thrown out: the model claimed an answer, but its quote is not in the document.
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </article>
  );
}
