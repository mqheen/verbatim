import { showExplanation, STATUS_LABELS } from "./display";
import type { CellStatus, ChecklistItem, DocumentReview, Usage } from "./types";

// What the JSON export and the printable report say. One rule runs through
// both: an answer that was thrown out is reported as thrown out, with its
// rejected quotes labeled as rejected, and the model's explanation for it is
// never included, because it was an unverified claim.

export interface ReportAnswer {
  number: number;
  itemId: string;
  question: string;
  status: CellStatus;
  label: string;
  quotes: { text: string; page: number }[];
  rejectedQuotes: string[];
  explanation: string | null;
}

export interface ReportDoc {
  name: string;
  pageCount: number;
  usage: Usage;
  answers: ReportAnswer[];
}

export interface Report {
  date: string; // local date, YYYY-MM-DD
  checklistName: string;
  documents: ReportDoc[];
}

export function localDate(now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function buildReport(checklistName: string, items: ChecklistItem[], results: [name: string, review: DocumentReview | null][], now?: Date): Report {
  const documents: ReportDoc[] = results.flatMap(([name, review]) => {
    if (!review) return [];
    const answers = items.flatMap((item, i): ReportAnswer[] => {
      const a = review.answers.find((x) => x.itemId === item.id);
      if (!a) return [];
      return [
        {
          number: i + 1,
          itemId: item.id,
          question: item.question,
          status: a.status,
          label: STATUS_LABELS[a.status],
          quotes: a.status === "found" ? a.quotes.map((q) => ({ text: q.text, page: q.page })) : [],
          rejectedQuotes: a.droppedQuotes,
          explanation: showExplanation(a) ? a.explanation : null,
        },
      ];
    });
    return [{ name, pageCount: review.pageCount, usage: review.usage, answers }];
  });
  // `now` is optional so a report can be built while rendering, where reading
  // the clock is not allowed. The date is then filled in when it is used.
  return { date: now ? localDate(now) : "", checklistName, documents };
}

// The full results as JSON, for anyone who wants to process them.
export function reportToJson(report: Report, now: Date): string {
  return (
    JSON.stringify(
      {
        exportedAt: now.toISOString(),
        checklist: report.checklistName,
        documents: report.documents.map((d) => ({
          name: d.name,
          pageCount: d.pageCount,
          usage: d.usage,
          answers: d.answers.map((a) => ({
            number: a.number,
            id: a.itemId,
            question: a.question,
            status: a.status,
            verifiedQuotes: a.quotes,
            rejectedQuotes: a.rejectedQuotes,
            explanation: a.explanation,
          })),
        })),
      },
      null,
      2,
    ) + "\n"
  );
}
