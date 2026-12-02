"use client";

import { FileText, Upload, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { cn } from "@/components/ui/cn";
import { useAuth } from "@/components/account/AuthProvider";
import { useToast } from "@/components/ui/Toast";
import { checklistMismatch } from "@/lib/doc-type";
import { retentionText } from "@/lib/retention";
import { SAMPLES } from "@/lib/samples";
import { SampleCreditLine } from "./SampleCreditLine";
import type { ReviewSession } from "./useReviewSession";

export function UploadPanel({ session }: { session: ReviewSession }) {
  const { files, running, loadingSample, items, inspections, checklist, demo } = session;
  const [dragging, setDragging] = useState(false);
  const auth = useAuth();
  const toast = useToast();
  // With accounts set up, only signed-in people can review their own documents.
  const needsSignIn = auth.configured && !auth.user && !demo;
  const canUpload = !demo && !needsSignIn && !(auth.configured && auth.loading);
  const hints = files.flatMap((f) => {
    const i = inspections[f.name];
    const m = i?.state === "ok" ? checklistMismatch(checklist.id, i.docType, f.name) : null;
    return m ? [m] : [];
  });
  return (
    <Card
      className={cn("relative p-4 transition-colors", dragging && "border-verified bg-verified-soft")}
      onDragOver={(e) => {
        if (running || !canUpload || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (!running && canUpload) session.addFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <CardHeader eyebrow="Step 2" title="Documents" />
      {demo ? (
        <div className="mt-3 rounded-md border border-dashed border-line-strong bg-paper px-4 py-5 text-center text-sm text-ink-muted" role="note">
          <p className="font-medium text-ink">Uploads are turned off in this demo</p>
          <p className="mt-1">Try one of the sample documents below. To review your own PDFs, run Verbatim yourself (see the README).</p>
        </div>
      ) : needsSignIn ? (
        <div className="mt-3 border border-dashed border-line-strong bg-paper px-4 py-5 text-center text-sm text-ink-muted" role="note">
          <p className="font-medium text-ink">Sign in with Google to review your own documents.</p>
          <p className="mt-1">The samples below work without an account.</p>
          <Button
            size="sm"
            variant="primary"
            className="mt-3"
            onClick={async () => {
              const r = await auth.signIn();
              if (!r.ok) toast({ title: "Could not sign in", description: r.message, tone: "error" });
            }}
          >
            Sign in with Google
          </Button>
        </div>
      ) : auth.configured && auth.loading ? (
        <div className="mt-3 h-28 border border-dashed border-line bg-paper" aria-hidden />
      ) : (
      <label className="mt-3 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-strong bg-paper px-4 py-8 text-center text-sm text-ink-muted transition-colors hover:bg-surface-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus">
        <Upload className="h-5 w-5" aria-hidden />
        <span>{dragging ? "Drop to add" : "Drop PDFs here, or choose files"}</span>
        <span className="text-xs">Text-based PDFs, up to {session.limits.maxFileMb} MB and {session.limits.maxPages} pages each</span>
        {auth.configured && <span className="text-xs">Kept for {retentionText(session.retentionDays)}, then deleted. Your documents are visible only to you.</span>}
        <input
          type="file"
          accept="application/pdf"
          multiple
          className="sr-only"
          disabled={running}
          onChange={(e) => {
            session.addFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </label>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {SAMPLES.map((s) => (
          <Button key={s.file} size="sm" onClick={() => session.loadSample(s, { run: session.liveLocked })} disabled={running || loadingSample !== null}>
            {loadingSample === s.file ? "Loading..." : s.label}
          </Button>
        ))}
      </div>
      {SAMPLES.filter((s) => s.credit).map((s) => (
        <SampleCreditLine key={s.file} credit={s.credit!} className="mt-2" />
      ))}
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
                <button type="button" onClick={() => session.removeFile(f.name)} disabled={running} aria-label={`Remove ${f.name}`} className="shrink-0 rounded p-0.5 text-ink-muted hover:bg-surface-2 hover:text-ink disabled:opacity-40">
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {files.flatMap((f) => {
        const i = inspections[f.name];
        return i?.state === "ok" && i.pageCount > session.limits.maxPages ? [`${f.name} has ${i.pageCount} pages. The limit is ${session.limits.maxPages}, so it will be refused.`] : [];
      }).map((m) => (
        <p key={m} className="mt-2 text-xs text-danger">
          {m}
        </p>
      ))}
      {files.some((f) => inspections[f.name]?.state === "error") && (
        <p className="mt-2 text-xs text-danger">One file could not be read as a PDF. Reviewing it will fail, but the others will still run.</p>
      )}
      {files.some((f) => { const i = inspections[f.name]; return i?.state === "ok" && !i.hasText; }) && (
        <p className="mt-2 text-xs text-thrown-ink">A file has no text Verbatim can read. It looks like a scan (a picture of pages), and scans are not supported yet. A PDF saved from a word processor will work.</p>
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
