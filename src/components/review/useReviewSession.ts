"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { cloneTemplate, slug } from "@/lib/checklist-edit";
import { insertAt, moveItem as moveIn, setGuidance } from "@/lib/checklist-io";
import { buildCsv, nothingInDocument } from "@/lib/display";
import { isBusy, startable, type JobState } from "@/lib/queue";
import { buildReport, reportToJson } from "@/lib/report";
import { validateFiles } from "@/lib/upload";
import { readReviewStream } from "@/lib/review-client";
import { summarizeRun } from "@/lib/run-status";
import { stageTimings, type StageMark, type StageTimings } from "@/lib/stage-timings";
import type { Stage } from "@/lib/stages";
import { sampleUrl, type Sample } from "@/lib/samples";
import type { Checklist, ChecklistItem, DocumentReview } from "@/lib/types";

export type FileResult =
  | { state: "waiting" }
  | { state: "cancelled" }
  | { state: "running"; stage: Stage; mock: boolean }
  | { state: "done"; review: DocumentReview; pages: string[]; timings: StageTimings }
  | { state: "error"; error: string };

// What /api/inspect said about a file, or that it could not be read.
export type Inspection = { state: "ok"; pageCount: number; hasText: boolean; docType: string | null } | { state: "error"; error: string };

export interface Selected {
  file: string;
  itemId: string;
}

// All state for one review session: the checklist, the chosen files, and the
// results. Components only read this and call its actions.
export function useReviewSession() {
  const [checklist, setChecklist] = useState<Checklist>(() => cloneTemplate("contracts"));
  const [files, setFilesRaw] = useState<File[]>([]);
  const [inspections, setInspections] = useState<Record<string, Inspection>>({});
  const [results, setResults] = useState<Record<string, FileResult>>({});
  const [running, setRunning] = useState(false);
  const [selected, setSelected] = useState<Selected | null>(null);
  const toast = useToast();
  // Runtime settings from /api/config (see that route for why they are fetched).
  const [demo, setDemo] = useState(false);
  const demoRef = useRef(false);
  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then((c) => {
        demoRef.current = Boolean(c.demo);
        setDemo(Boolean(c.demo));
        if (c.mock) setMock(true);
      })
      .catch(() => {});
  }, []);
  const [mock, setMock] = useState(false);
  const [loadingSample, setLoadingSample] = useState<string | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);

  const items = checklist.items;

  // Free server-side look at each PDF: page count and a document type guess.
  // It is only a convenience, so a failure is shown but never blocks a review.
  async function inspectFiles(list: File[]) {
    if (demoRef.current) return; // uploads are off in demo mode, so there is nothing to inspect
    for (const f of list) {
      try {
        const body = new FormData();
        body.append("file", f);
        const res = await fetch("/api/inspect", { method: "POST", body });
        if (res.status === 403) return; // demo mode: not an error worth showing
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
        setInspections((m) => ({ ...m, [f.name]: { state: "ok", pageCount: data.pageCount, hasText: data.hasText, docType: data.docType } }));
      } catch (err) {
        setInspections((m) => ({ ...m, [f.name]: { state: "error", error: err instanceof Error ? err.message : String(err) } }));
      }
    }
  }
  function replaceChecklist(c: Checklist) {
    setChecklist(c);
  }
  function moveItem(from: number, to: number) {
    setChecklist((c) => ({ ...c, items: moveIn(c.items, from, to) }));
  }
  function updateGuidance(idx: number, guidance: string) {
    setChecklist((c) => ({ ...c, items: setGuidance(c.items, idx, guidance) }));
  }
  function insertItem(idx: number, item: ChecklistItem) {
    setChecklist((c) => ({ ...c, items: insertAt(c.items, idx, item) }));
  }

  function chooseTemplate(id: string) {
    setChecklist(cloneTemplate(id));
  }
  function updateItem(idx: number, question: string) {
    setChecklist((c) => ({ ...c, items: c.items.map((it, i) => (i === idx ? { ...it, question } : it)) }));
  }
  function removeItem(idx: number) {
    setChecklist((c) => ({ ...c, items: c.items.filter((_, i) => i !== idx) }));
  }
  function addItem(question: string): boolean {
    const q = question.trim();
    if (q.length < 3) return false;
    setChecklist((c) => {
      const id = slug(q, new Set(c.items.map((i) => i.id)));
      return { ...c, id: "custom", items: [...c.items, { id, question: q }] };
    });
    return true;
  }

  // Load one sample PDF and switch to the checklist that fits it. Clears old
  // results, since they were for a different document and checklist.
  async function loadSample(sample: Sample, opts: { run?: boolean } = {}) {
    setLoadingSample(sample.file);
    setSampleError(null);
    try {
      const res = await fetch(sampleUrl(sample));
      if (!res.ok) throw new Error(`Could not load ${sample.file} (${res.status}).`);
      const file = new File([await res.blob()], sample.file, { type: "application/pdf" });
      const next = cloneTemplate(sample.template);
      setChecklist(next);
      setFilesRaw([file]);
      void inspectFiles([file]);
      setResults({});
      setSelected(null);
      if (opts.run) void runWith([file], next);
    } catch (err) {
      setSampleError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingSample(null);
    }
  }

  function run() {
    return runWith(files, checklist);
  }

  // Reviews run at most two at a time (src/lib/queue.ts). The job table lives
  // in a ref because the scheduler runs outside of rendering: each finished,
  // failed or cancelled review frees a slot and starts the next waiting one.
  const jobs = useRef({
    status: new Map<string, JobState>(),
    files: new Map<string, File>(),
    controllers: new Map<string, AbortController>(),
    checklist: null as Checklist | null,
  });

  function pump() {
    const j = jobs.current;
    const names = [...j.status.keys()];
    for (const i of startable(names.map((n) => j.status.get(n)!))) void startJob(names[i]);
    setRunning(isBusy([...j.status.values()]));
  }

  async function startJob(name: string) {
    const j = jobs.current;
    const file = j.files.get(name);
    const list = j.checklist;
    if (!file || !list) return;
    j.status.set(name, "running");
    const ctl = new AbortController();
    j.controllers.set(name, ctl);
    setResults((r) => ({ ...r, [name]: { state: "running", stage: "extracting", mock: false } }));
    // Real elapsed time per stage, measured here as each stage event arrives.
    const startedAt = performance.now();
    const marks: StageMark[] = [];
    try {
      const body = new FormData();
      // In demo mode the server only accepts the name of a sample document.
      if (demoRef.current) body.append("sample", name);
      else body.append("file", file);
      body.append("checklist", JSON.stringify(list));
      const res = await fetch("/api/review", { method: "POST", body, signal: ctl.signal });
      const data = await readReviewStream(res, (stage, isMock) => {
        marks.push({ stage, t: performance.now() });
        setMock(isMock);
        setResults((r) => ({ ...r, [name]: { state: "running", stage, mock: isMock } }));
      });
      setMock(data.mock);
      j.status.set(name, "done");
      marks.push({ stage: "done", t: performance.now() });
      const timings = stageTimings(startedAt, marks);
      setResults((r) => ({ ...r, [name]: { state: "done", review: data.review, pages: data.pages, timings } }));
      // On a wide screen the viewer opens by itself on the first verified answer, so the
      // result and its quote are side by side. On a phone the viewer is a full screen sheet,
      // so it waits for a tap.
      const first = data.review.answers.find((a) => a.status === "found");
      if (first && window.matchMedia("(min-width: 1024px)").matches) setSelected((cur) => cur ?? { file: name, itemId: first.itemId });
    } catch (err) {
      if (ctl.signal.aborted) {
        j.status.set(name, "cancelled");
        setResults((r) => ({ ...r, [name]: { state: "cancelled" } }));
      } else {
        const message = err instanceof Error ? err.message : String(err);
        j.status.set(name, "error");
        setResults((r) => ({ ...r, [name]: { state: "error", error: message } }));
        toast({ title: `Could not review ${name}`, description: message, tone: "error", action: { label: "Retry", onClick: () => retry(name) } });
      }
    } finally {
      j.controllers.delete(name);
      pump();
      const states = [...j.status.values()];
      if (!isBusy(states)) {
        const n = (s: JobState) => states.filter((x) => x === s).length;
        const parts = [`${n("done")} reviewed`];
        if (n("error")) parts.push(`${n("error")} failed`);
        if (n("cancelled")) parts.push(`${n("cancelled")} cancelled`);
        toast({ title: "Run finished", description: parts.join(", "), tone: n("error") ? "info" : "success" });
      }
    }
  }

  async function runWith(list: File[], checklist: Checklist) {
    if (list.length === 0 || checklist.items.length === 0 || isBusy([...jobs.current.status.values()])) return;
    const j = jobs.current;
    j.status.clear();
    j.files.clear();
    j.checklist = checklist;
    const fresh: Record<string, FileResult> = {};
    for (const f of list) {
      j.status.set(f.name, "waiting");
      j.files.set(f.name, f);
      fresh[f.name] = { state: "waiting" };
    }
    setSelected(null);
    setResults(fresh);
    pump();
  }

  // Stop one document. A running review is aborted, which also stops the
  // request to the model. A waiting one simply never starts.
  function cancel(name: string) {
    const j = jobs.current;
    const st = j.status.get(name);
    if (st === "running") j.controllers.get(name)?.abort();
    else if (st === "waiting") {
      j.status.set(name, "cancelled");
      setResults((r) => ({ ...r, [name]: { state: "cancelled" } }));
      pump();
    }
  }

  function cancelAll() {
    for (const name of [...jobs.current.status.keys()]) cancel(name);
  }

  // Run a failed or cancelled document again. The others are not touched.
  function retry(name: string) {
    const j = jobs.current;
    const st = j.status.get(name);
    if (st !== "error" && st !== "cancelled") return;
    j.status.set(name, "waiting");
    setResults((r) => ({ ...r, [name]: { state: "waiting" } }));
    pump();
  }

  // Add chosen or dropped files. Anything refused is explained in a toast.
  function addFiles(incoming: File[]) {
    const { accepted, rejected } = validateFiles(files, incoming);
    if (rejected.length > 0) {
      toast({
        title: rejected.length === 1 ? `Could not add ${rejected[0].name}` : `Could not add ${rejected.length} files`,
        description: rejected.length === 1 ? rejected[0].reason : rejected.map((r) => `${r.name}: ${r.reason}`).join(" "),
        tone: "error",
        durationMs: 9000,
      });
    }
    if (accepted.length > 0) {
      setFilesRaw((f) => [...f, ...accepted]);
      void inspectFiles(accepted);
    }
  }
  function removeFile(name: string) {
    setFilesRaw((f) => f.filter((x) => x.name !== name));
  }

  const totals = useMemo(() => {
    let cost = 0;
    let priced = true;
    let tokens = 0;
    let ms = 0;
    let found = 0;
    let unsupported = 0;
    for (const r of Object.values(results)) {
      if (r.state !== "done") continue;
      const u = r.review.usage;
      tokens += u.inputTokens + u.outputTokens;
      ms += u.latencyMs;
      if (u.costUsd === null) priced = false;
      else cost += u.costUsd;
      for (const a of r.review.answers) {
        if (a.status === "found") found++;
        if (a.status === "unsupported") unsupported++;
      }
    }
    return { cost, priced, tokens, ms, found, unsupported };
  }, [results]);

  function download(name: string, text: string, type: string) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  const doneReviews = () => Object.entries(results).map(([name, r]): [string, DocumentReview | null] => [name, r.state === "done" ? r.review : null]);

  function exportCsv() {
    download("verbatim-results.csv", buildCsv(items, doneReviews()), "text/csv");
    toast({ title: "CSV downloaded", tone: "success" });
  }
  function exportJson() {
    const now = new Date();
    download("verbatim-results.json", reportToJson(buildReport(checklist.name, items, doneReviews(), now), now), "application/json");
    toast({ title: "JSON downloaded", tone: "success" });
  }
  const report = useMemo(
    () => buildReport(checklist.name, items, Object.entries(results).map(([name, r]): [string, DocumentReview | null] => [name, r.state === "done" ? r.review : null])),
    [checklist.name, items, results],
  );
  function printReport() {
    window.print();
  }

  const runSummary = useMemo(() => summarizeRun(Object.values(results)), [results]);

  const emptyDocs = Object.entries(results)
    .filter(([, r]) => r.state === "done" && nothingInDocument(r.review))
    .map(([name]) => name);

  // True when the checklist has questions that no finished document answered,
  // which means it was edited after the run.
  const checklistChanged =
    Object.values(results).some((r) => r.state === "done") &&
    items.some((it) => !Object.values(results).some((r) => r.state === "done" && r.review.answers.some((a) => a.itemId === it.id)));

  return {
    checklist,
    items,
    files,
    demo,
    addFiles,
    removeFile,
    cancel,
    cancelAll,
    retry,
    report,
    exportJson,
    printReport,
    inspections,
    replaceChecklist,
    moveItem,
    updateGuidance,
    insertItem,
    results,
    running,
    selected,
    setSelected: (s: Selected | null) => setSelected(s),
    mock,
    loadingSample,
    sampleError,
    totals,
    runSummary,
    emptyDocs,
    checklistChanged,
    chooseTemplate,
    updateItem,
    removeItem,
    addItem,
    loadSample,
    run,
    exportCsv,
  };
}

export type ReviewSession = ReturnType<typeof useReviewSession>;
