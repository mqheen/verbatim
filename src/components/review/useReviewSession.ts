"use client";

import { useMemo, useState } from "react";
import { cloneTemplate, slug } from "@/lib/checklist-edit";
import { insertAt, moveItem as moveIn, setGuidance } from "@/lib/checklist-io";
import { buildCsv, nothingInDocument } from "@/lib/display";
import { readReviewStream } from "@/lib/review-client";
import { summarizeRun } from "@/lib/run-status";
import type { Stage } from "@/lib/stages";
import { sampleUrl, type Sample } from "@/lib/samples";
import type { Checklist, ChecklistItem, DocumentReview } from "@/lib/types";

export type FileResult =
  | { state: "waiting" }
  | { state: "running"; stage: Stage; mock: boolean }
  | { state: "done"; review: DocumentReview; pages: string[] }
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
  const [mock, setMock] = useState(false);
  const [loadingSample, setLoadingSample] = useState<string | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);

  const items = checklist.items;

  // Free server-side look at each PDF: page count and a document type guess.
  // It is only a convenience, so a failure is shown but never blocks a review.
  async function inspectFiles(list: File[]) {
    for (const f of list) {
      try {
        const body = new FormData();
        body.append("file", f);
        const res = await fetch("/api/inspect", { method: "POST", body });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
        setInspections((m) => ({ ...m, [f.name]: { state: "ok", pageCount: data.pageCount, hasText: data.hasText, docType: data.docType } }));
      } catch (err) {
        setInspections((m) => ({ ...m, [f.name]: { state: "error", error: err instanceof Error ? err.message : String(err) } }));
      }
    }
  }
  function setFiles(list: File[]) {
    setFilesRaw(list);
    setInspections({});
    void inspectFiles(list);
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

  async function runWith(files: File[], checklist: Checklist) {
    if (files.length === 0 || checklist.items.length === 0) return;
    setRunning(true);
    setSelected(null);
    const fresh: Record<string, FileResult> = {};
    for (const f of files) fresh[f.name] = { state: "waiting" };
    setResults(fresh);

    // One file at a time, so results fill in as they finish.
    for (const f of files) {
      setResults((r) => ({ ...r, [f.name]: { state: "running", stage: "extracting", mock: false } }));
      try {
        const body = new FormData();
        body.append("file", f);
        body.append("checklist", JSON.stringify(checklist));
        const res = await fetch("/api/review", { method: "POST", body });
        const data = await readReviewStream(res, (stage, isMock) => {
          setMock(isMock);
          setResults((r) => ({ ...r, [f.name]: { state: "running", stage, mock: isMock } }));
        });
        setMock(data.mock);
        setResults((r) => ({ ...r, [f.name]: { state: "done", review: data.review, pages: data.pages } }));
      } catch (err) {
        setResults((r) => ({ ...r, [f.name]: { state: "error", error: err instanceof Error ? err.message : String(err) } }));
      }
    }
    setRunning(false);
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

  function exportCsv() {
    const csv = buildCsv(
      items,
      Object.entries(results).map(([name, r]) => [name, r.state === "done" ? r.review : null]),
    );
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "verbatim-results.csv";
    a.click();
    URL.revokeObjectURL(url);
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
    setFiles,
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
