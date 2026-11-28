"use client";

import { FileText, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { checklistMismatch } from "@/lib/doc-type";
import { SAMPLES } from "@/lib/samples";
import type { ReviewSession } from "./useReviewSession";

export function UploadPanel({ session }: { session: ReviewSession }) {
  const { files, running, loadingSample, items, inspections, checklist } = session;
  const hints = files.flatMap((f) => {
    const i = inspections[f.name];
    const m = i?.state === "ok" ? checklistMismatch(checklist.id, i.docType, f.name) : null;
    return m ? [m] : [];
  });
  return (
    <Card className="p-4">
      <CardHeader eyebrow="Step 2" title="Documents" />
      <label className="mt-3 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-strong bg-paper px-4 py-8 text-center text-sm text-ink-muted transition-colors hover:bg-surface-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus">
        <Upload className="h-5 w-5" aria-hidden />
        <span>Choose PDFs (text-based, up to 20 MB each)</span>
        <input type="file" accept="application/pdf" multiple className="sr-only" disabled={running} onChange={(e) => session.setFiles(Array.from(e.target.files ?? []))} />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        {SAMPLES.map((s) => (
          <Button key={s.file} size="sm" onClick={() => session.loadSample(s)} disabled={running || loadingSample !== null}>
            {loadingSample === s.file ? "Loading..." : s.label}
          </Button>
        ))}
      </div>
      {session.sampleError && <p className="mt-2 text-xs text-danger">{session.sampleError}</p>}
      {files.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {files.map((f) => {
            const i = inspections[f.name];
            return (
              <li key={f.name} className="flex items-center gap-2 text-ink">
                <FileText className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden />
                <span className="truncate">{f.name}</span>
                <span className="ml-auto shrink-0 text-xs text-ink-muted tabular-nums">
                  {!i ? "Reading..." : i.state === "ok" ? (i.hasText ? `${i.pageCount} page${i.pageCount === 1 ? "" : "s"}` : `${i.pageCount} pages, no text`) : "Can't read"}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {files.some((f) => inspections[f.name]?.state === "error") && (
        <p className="mt-2 text-xs text-danger">One file could not be read as a PDF. Reviewing it will fail, but the others will still run.</p>
      )}
      {files.some((f) => { const i = inspections[f.name]; return i?.state === "ok" && !i.hasText; }) && (
        <p className="mt-2 text-xs text-thrown-ink">A file has no extractable text. It may be a scan, which this tool can&apos;t read.</p>
      )}
      {hints.map((m) => (
        <p key={m.message} className="mt-2 rounded-md border border-line bg-surface-2 px-3 py-2 text-xs text-ink-muted" role="note">
          {m.message}{" "}
          <button type="button" className="font-medium text-verified underline underline-offset-2" onClick={() => session.chooseTemplate(m.guess)} disabled={running}>
            Switch checklist
          </button>
        </p>
      ))}
      <Button variant="primary" size="lg" className="mt-4 w-full justify-center" onClick={session.run} disabled={running || files.length === 0 || items.length === 0}>
        {running ? "Reviewing..." : `Review ${files.length || ""} document${files.length === 1 ? "" : "s"}`}
      </Button>
      <p className="mt-2 text-xs text-ink-muted">Not legal advice. Always read the quoted passage yourself.</p>
    </Card>
  );
}
