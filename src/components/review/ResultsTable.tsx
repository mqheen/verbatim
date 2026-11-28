import { ScrollHint } from "@/components/workspace/ScrollHint";
import { AnswerCell } from "./AnswerCell";
import type { ReviewSession } from "./useReviewSession";

export function ResultsTable({ session, fill = false }: { session: ReviewSession; fill?: boolean }) {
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
    <ScrollHint label="Results table" className={fill ? "h-full max-h-full overflow-hidden rounded-lg border border-line bg-surface" : "max-h-[75vh] overflow-hidden rounded-lg border border-line bg-surface"}>
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead className="sticky top-0 z-20">
          <tr>
            <th scope="col" className="sticky left-0 z-10 w-28 min-w-28 border-b sm:w-40 sm:min-w-40 border-line bg-surface-2 px-3 py-2 text-left align-bottom font-medium text-ink">
              Document
            </th>
            {items.map((it) => (
              <th key={it.id} scope="col" className="w-52 min-w-48 border-b border-line bg-surface-2 px-3 py-2 text-left align-bottom text-xs leading-snug font-medium text-ink-muted">
                {it.question}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.entries(results).map(([name, r]) => (
            <tr key={name}>
              <th scope="row" className="sticky left-0 z-10 border-b border-line bg-surface px-3 py-2 text-left align-top font-medium text-ink">
                <div className="max-w-24 truncate sm:max-w-40" title={name}>
                  {name}
                </div>
                {r.state === "done" && (
                  <div className="text-xs font-normal text-ink-muted">
                    {r.review.pageCount} page{r.review.pageCount === 1 ? "" : "s"}
                  </div>
                )}
              </th>
              {r.state === "done" ? (
                items.map((it) => {
                  const a = r.review.answers.find((x) => x.itemId === it.id);
                  const isSel = selected?.file === name && selected.itemId === it.id;
                  return (
                    <td key={it.id} className="border-b border-line p-1 align-top">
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
                <td colSpan={items.length} className="border-b border-line px-3 py-2 text-sm text-ink-muted">
                  {r.state === "error" ? <span className="text-danger">{r.error}</span> : r.state === "running" ? "Reviewing..." : "Waiting"}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollHint>
  );
}
