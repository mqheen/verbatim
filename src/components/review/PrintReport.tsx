"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { localDate, type Report } from "@/lib/report";

// The printable report. It is always in the page but hidden on screen, and the
// print stylesheet (globals.css) shows it and hides the app. Uses the same
// report data as the JSON export, so a thrown-out answer appears as thrown
// out, with no explanation.
export function PrintReport({ report }: { report: Report }) {
  // The date is read when printing starts, never during render.
  const [date, setDate] = useState("");
  useEffect(() => {
    const stamp = () => flushSync(() => setDate(localDate(new Date())));
    window.addEventListener("beforeprint", stamp);
    return () => window.removeEventListener("beforeprint", stamp);
  }, []);
  if (report.documents.length === 0) return null;
  return (
    <section className="print-report" aria-hidden>
      <h1>Verbatim review</h1>
      <p className="meta">
        Checklist: {report.checklistName}
        {date && ` · ${date}`}
      </p>
      <p className="note">Not legal advice. Every quote below was found in the document by the app. Read the quoted passage yourself before relying on it.</p>
      {report.documents.map((d) => (
        <div key={d.name} className="doc">
          <h2>{d.name}</h2>
          <p className="meta">
            {d.pageCount} page{d.pageCount === 1 ? "" : "s"}
          </p>
          <ol>
            {d.answers.map((a) => (
              <li key={a.itemId} className="answer">
                <p className="q">
                  {a.number}. {a.question}
                </p>
                <p className="status">{a.status === "unsupported" ? "Thrown out: the model's quote was not found in the document." : a.label}</p>
                {a.quotes.map((q, i) => (
                  <blockquote key={i}>
                    &ldquo;{q.text.replace(/\s+/g, " ").trim()}&rdquo; <span className="page">(page {q.page})</span>
                  </blockquote>
                ))}
                {a.explanation && <p className="expl">{a.explanation}</p>}
                {a.rejectedQuotes.length > 0 && (
                  <p className="rejected">
                    Rejected quotes (not in the document): {a.rejectedQuotes.map((q) => `"${q.replace(/\s+/g, " ").trim()}"`).join("; ")}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
}
