import { AnswerCell } from "./AnswerCell";
import type { ReviewSession } from "./useReviewSession";

export function ResultsTable({ session }: { session: ReviewSession }) {
  const { items, results, selected } = session;
  // The first verified cell, for the first-time tip.
  let anchor: string | null = null;
  for (const [name, r] of Object.entries(results)) {
    if (r.state !== "done") continue;
    const a = items.map((it) => r.review.answers.find((x) => x.itemId === it.id)).find((x) => x?.status === "found");
    if (a) {
      anchor = `${name}:${a.itemId}`;
      break;
    }
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-surface-2">
            <th className="sticky left-0 z-10 min-w-40 bg-surface-2 px-3 py-2 text-left font-medium text-ink">Document</th>
            {items.map((it) => (
              <th key={it.id} className="min-w-44 px-3 py-2 text-left align-bottom text-xs font-medium text-ink-muted">
                {it.question}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.entries(results).map(([name, r]) => (
            <tr key={name} className="border-t border-line">
              <td className="sticky left-0 z-10 bg-surface px-3 py-2 align-top font-medium text-ink">
                <div className="max-w-40 truncate" title={name}>
                  {name}
                </div>
                {r.state === "done" && (
                  <div className="text-xs font-normal text-ink-muted">
                    {r.review.pageCount} page{r.review.pageCount === 1 ? "" : "s"}
                  </div>
                )}
              </td>
              {r.state === "done" ? (
                items.map((it) => {
                  const a = r.review.answers.find((x) => x.itemId === it.id);
                  const isSel = selected?.file === name && selected.itemId === it.id;
                  return (
                    <td key={it.id} className="p-1 align-top">
                      <AnswerCell
                        answer={a}
                        selected={isSel}
                        hintAnchor={anchor === `${name}:${it.id}`}
                        onClick={() => session.setSelected({ file: name, itemId: it.id })}
                      />
                    </td>
                  );
                })
              ) : (
                <td colSpan={items.length} className="px-3 py-2 text-sm text-ink-muted">
                  {r.state === "error" ? <span className="text-danger">{r.error}</span> : r.state === "running" ? "Reviewing..." : "Waiting"}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
