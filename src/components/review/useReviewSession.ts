"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/account/AuthProvider";
import type { SavedWorkspace } from "@/lib/saved-view";
import { defaultTitle } from "@/lib/saved-review";
import { useToast } from "@/components/ui/Toast";
import { cloneTemplate, slug } from "@/lib/checklist-edit";
import { insertAt, MAX_ITEMS, moveItem as moveIn, setGuidance } from "@/lib/checklist-io";
import { mergeReview, pendingItems } from "@/lib/ask-more";
import { deleteRecord, loadRecord, saveRecord } from "@/lib/idb";
import { KEYS, writeString } from "@/lib/storage";
import { filesToKeep, parseSession, SESSION_VERSION, type SavedSession } from "@/lib/session-store";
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
  | { state: "done"; review: DocumentReview; pages: string[]; timings: StageTimings; saved?: { date: string; model: string }; stored?: { createdAt: string; expiresAt: string } }
  | { state: "error"; error: string };

// What /api/inspect said about a file, or that it could not be read.
export type Inspection = { state: "ok"; pageCount: number; hasText: boolean; docType: string | null } | { state: "error"; error: string };

export interface Selected {
  file: string;
  itemId: string;
}

// The results a saved review opens with. A saved document has no stage timings (those belong to
// the run that made it), and it says when it will be deleted.
function initialResults(initial: SavedWorkspace | undefined): Record<string, FileResult> {
  const out: Record<string, FileResult> = {};
  for (const d of initial?.documents ?? []) {
    out[d.fileName] = d.review
      ? { state: "done", review: d.review, pages: d.pages, timings: { extractMs: null, modelMs: null, checkMs: null, totalMs: null }, stored: { createdAt: d.createdAt, expiresAt: d.expiresAt } }
      : { state: "error", error: d.error ?? "This document could not be reviewed." };
  }
  return out;
}

// All state for one review session: the checklist, the chosen files, and the
// results. Components only read this and call its actions.
export function useReviewSession(initial?: SavedWorkspace) {
  const [checklist, setChecklist] = useState<Checklist>(() => initial?.checklist ?? cloneTemplate("contracts"));
  const [files, setFilesRaw] = useState<File[]>([]);
  const [inspections, setInspections] = useState<Record<string, Inspection>>({});
  const [results, setResults] = useState<Record<string, FileResult>>(() => initialResults(initial));
  const [running, setRunning] = useState(false);
  const [selected, setSelected] = useState<Selected | null>(null);
  // The checklist the results on screen were made with. The answers are tied to these questions,
  // so the results are read against this copy and never against the checklist being edited, which
  // can be changed or swapped for another template after a run without touching the results.
  const [runChecklist, setRunChecklist] = useState<Checklist | null>(() => initial?.checklist ?? null);
  // Counts up whenever the results on screen are replaced or cleared, so the page can reset
  // anything that belonged to the old results (the filter and the search).
  const [runId, setRunId] = useState(0);
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const askCtl = useRef<AbortController | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null); // when the session was last kept in this browser
  const [pdfsKept, setPdfsKept] = useState(true);
  // Runtime settings from /api/config (see that route for why they are fetched).
  const [demo, setDemo] = useState(false);
  const [retentionDays, setRetentionDays] = useState(30);
  const [limits, setLimits] = useState({ docsPerDay: 10, maxPages: 60, maxFileMb: 20 }); // shown to the user; the server enforces them
  const demoRef = useRef(false);
  // Signed out (with accounts set up) works like demo mode: only the samples can be reviewed, by name.
  const auth = useAuth();
  const samplesOnlyRef = useRef(false);
  samplesOnlyRef.current = demoRef.current || (auth.configured && !auth.user);
  // With accounts on, anything that calls the model needs a signed-in user: a review, "Run it live",
  // a retry, and a new question. Signed out, a sample shows its saved results (free) and nothing more.
  // (Demo mode has no accounts, so it keeps its own limits.) The server refuses these requests too.
  const liveLocked = auth.configured && !demo && !auth.loading && !auth.user;
  const liveLockedRef = useRef(false);
  liveLockedRef.current = liveLocked;
  function signInToRun(): boolean {
    if (!liveLockedRef.current) return false;
    toast({ title: "Sign in to run it live", description: "The saved results of the samples are free to look at. Running a review needs an account.", tone: "info" });
    return true;
  }
  const [configLoaded, setConfigLoaded] = useState(false);
  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then((c) => {
        demoRef.current = Boolean(c.demo);
        setDemo(Boolean(c.demo));
        if (typeof c.retentionDays === "number") setRetentionDays(c.retentionDays);
        if (c.limits) setLimits(c.limits);
        if (c.mock) setMock(true);
      })
      .catch(() => {})
      .finally(() => setConfigLoaded(true));
  }, []);

  // The browser's own saved session is for signed-out sample use only. Signed-in people have
  // their history, so it is not used (and not written) for them, nor in a saved review.
  const restored = useRef(false);
  useEffect(() => {
    if (!configLoaded || auth.loading || restored.current) return;
    restored.current = true;
    if (demo || auth.user || initial) {
      delete document.documentElement.dataset.restoring;
      return;
    }
    void restoreSession();
    // restoreSession only reads the saved record, and this runs once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configLoaded, auth.loading, auth.user, demo, initial]);

  // A saved review opens with its PDFs, loaded through the short-lived links the server made.
  useEffect(() => {
    if (!initial) return;
    let off = false;
    (async () => {
      const j = jobs.current;
      const loaded: File[] = [];
      for (const d of initial.documents) {
        if (!d.pdfUrl || !d.review) continue;
        try {
          const blob = await (await fetch(d.pdfUrl)).blob();
          const f = new File([blob], d.fileName, { type: "application/pdf" });
          j.files.set(d.fileName, f);
          loaded.push(f);
        } catch {
          // the viewer falls back to the extracted text
        }
      }
      if (off) return;
      setFilesRaw(loaded);
      const first = initial.documents.flatMap((d) => (d.review ? d.review.answers.filter((a) => a.status === "found").map((a) => ({ file: d.fileName, itemId: a.itemId })) : []))[0];
      if (first && window.matchMedia("(min-width: 1024px)").matches) setSelected(first);
    })();
    return () => {
      off = true;
    };
    // the saved review does not change while it is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [mock, setMock] = useState(false);
  const [loadingSample, setLoadingSample] = useState<string | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);

  const items = checklist.items;
  const resultItems = runChecklist?.items ?? items;
  const resultsName = runChecklist?.name ?? checklist.name;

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
      if (opts.run) {
        // Saved results from a real run are shown instantly. "Run it live" runs the pipeline.
        // The saved results are a large file, so they are loaded now and not with the page.
        const { SAVED, findSaved } = await import("@/lib/saved-results");
        const saved = findSaved(SAVED, sample.file, next.items);
        if (saved) showSaved(file, next, saved, { date: saved.generatedAt ?? SAVED.generatedAt, model: saved.model ?? SAVED.model });
        else void runWith([file], next);
      }
    } catch (err) {
      setSampleError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingSample(null);
    }
  }

  // Show the saved results of a real Claude run on a sample, with the PDF loaded so
  // "Run it live" can run it for real.
  function showSaved(file: File, list: Checklist, saved: { review: DocumentReview; pages: string[] }, meta: { date: string; model: string }) {
    const j = jobs.current;
    if (isBusy([...j.status.values()])) return;
    j.status.clear();
    j.files.clear();
    j.status.set(file.name, "done");
    j.files.set(file.name, file);
    j.checklist = list;
    setRunChecklist(list);
    setRunId((n) => n + 1);
    const ms = saved.review.usage.latencyMs;
    setResults({
      [file.name]: { state: "done", review: saved.review, pages: saved.pages, timings: { extractMs: null, modelMs: ms, checkMs: null, totalMs: ms }, saved: { date: meta.date, model: meta.model } },
    });
    const first = saved.review.answers.find((a) => a.status === "found");
    setSelected(first && window.matchMedia("(min-width: 1024px)").matches ? { file: file.name, itemId: first.itemId } : null);
  }

  // Run a finished document again through the real pipeline (the model the server is
  // set up with, or the mock model in mock mode).
  function runLive(name: string) {
    if (signInToRun()) return;
    const j = jobs.current;
    if (!j.files.get(name) && !samplesOnlyRef.current) return;
    if (isBusy([...j.status.values()])) return;
    j.status.set(name, "waiting");
    setSelected(null); // the answers will be new, so the viewer reopens on the first verified one
    setRunId((n) => n + 1);
    setResults((r) => ({ ...r, [name]: { state: "waiting" } }));
    pump();
  }

  function run() {
    return runWith(files, checklist);
  }

  // Reviews run at most two at a time (src/lib/queue.ts). The job table lives
  // in a ref because the scheduler runs outside of rendering: each finished,
  // failed or cancelled review frees a slot and starts the next waiting one.
  const jobs = useRef({
    status: new Map<string, JobState>(initial ? initial.documents.filter((d) => d.review).map((d) => [d.fileName, "done" as JobState]) : []),
    files: new Map<string, File>(),
    controllers: new Map<string, AbortController>(),
    checklist: (initial?.checklist ?? null) as Checklist | null,
  });
  // The saved copy of each document (by file name), for asking new questions without re-uploading.
  const docIds = useRef(new Map<string, string>(initial ? initial.documents.map((d) => [d.fileName, d.id]) : []));
  const reviewIdRef = useRef<string | null>(initial?.reviewId ?? null);
  const [savedReviewId, setSavedReviewId] = useState<string | null>(initial?.reviewId ?? null); // the saved review on screen, for sharing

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
      if (samplesOnlyRef.current) body.append("sample", name);
      else {
        body.append("file", file);
        if (reviewIdRef.current) body.append("reviewId", reviewIdRef.current);
      }
      body.append("checklist", JSON.stringify(list));
      const res = await fetch("/api/review", { method: "POST", body, signal: ctl.signal });
      const data = await readReviewStream(res, (stage, isMock) => {
        marks.push({ stage, t: performance.now() });
        setMock(isMock);
        setResults((r) => ({ ...r, [name]: { state: "running", stage, mock: isMock } }));
      });
      setMock(data.mock);
      if (data.documentId) docIds.current.set(name, data.documentId);
      if (data.reviewId) setSavedReviewId((cur) => cur ?? data.reviewId ?? null);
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
    if (signInToRun()) return;
    if (list.length === 0 || checklist.items.length === 0 || isBusy([...jobs.current.status.values()])) return;
    const j = jobs.current;
    j.status.clear();
    j.files.clear();
    j.checklist = checklist;
    // Signed in: the review is saved as it goes, so start it now. Each document adds itself to it.
    docIds.current.clear();
    reviewIdRef.current = null;
    setSavedReviewId(null);
    if (!samplesOnlyRef.current && auth.user) {
      const res = await fetch("/api/reviews", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: defaultTitle(list.map((f) => f.name)), checklist }) }).catch(() => null);
      if (!res || !res.ok) {
        const msg = res ? ((await res.json().catch(() => null))?.error as string | undefined) : undefined;
        toast({ title: "Could not start the review", description: msg ?? "Check your connection and try again.", tone: "error" });
        return;
      }
      reviewIdRef.current = (await res.json()).id as string;
      setSavedReviewId(reviewIdRef.current);
    }
    const fresh: Record<string, FileResult> = {};
    for (const f of list) {
      j.status.set(f.name, "waiting");
      j.files.set(f.name, f);
      fresh[f.name] = { state: "waiting" };
    }
    setSelected(null);
    setRunChecklist(checklist);
    setRunId((n) => n + 1);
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
    if (signInToRun()) return;
    const j = jobs.current;
    const st = j.status.get(name);
    if (st !== "error" && st !== "cancelled") return;
    j.status.set(name, "waiting");
    setResults((r) => ({ ...r, [name]: { state: "waiting" } }));
    pump();
  }

  // Add chosen or dropped files. Anything refused is explained in a toast.
  function addFiles(incoming: File[]) {
    const { accepted, rejected } = validateFiles(files, incoming, limits.maxFileMb * 1024 * 1024);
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

  // --- ask one more question -------------------------------------------------
  // Runs only the questions a document has no answer for, on every finished document,
  // and merges the answers into the results already on screen. The request is the same
  // /api/review call as a full review, with a shorter checklist, so the quote check and
  // the model prompt are unchanged.
  async function ask(question?: string): Promise<boolean> {
    if (signInToRun()) return false;
    if (asking || isBusy([...jobs.current.status.values()])) return false;
    let list = items;
    let added: ChecklistItem | null = null;
    if (question !== undefined) {
      const q = question.trim();
      if (q.length < 3) return false;
      if (list.length >= MAX_ITEMS) {
        toast({ title: "Too many questions", description: `A review can take up to ${MAX_ITEMS} questions. Remove one to add another.`, tone: "error" });
        return false;
      }
      added = { id: slug(q, new Set(list.map((i) => i.id))), question: q };
      list = [...list, added];
      const a = added;
      setChecklist((c) => ({ ...c, id: "custom", items: [...c.items, a] }));
    }
    const docs = Object.entries(results).flatMap(([name, r]) => (r.state === "done" ? [{ name, review: r.review }] : []));
    const todo = docs.map((d) => ({ ...d, missing: pendingItems(list, d.review) })).filter((d) => d.missing.length > 0);
    if (todo.length === 0) {
      toast({ title: "Nothing new to ask", description: "Every document already has an answer for every question.", tone: "info" });
      return false;
    }
    setAsking(true);
    const ctl = new AbortController();
    askCtl.current = ctl;
    let failed = 0;
    let skipped = 0;
    let firstFound: string | null = null;
    const queue = [...todo];
    const worker = async () => {
      for (let d = queue.shift(); d; d = queue.shift()) {
        const file = jobs.current.files.get(d.name);
        if (!file && !samplesOnlyRef.current && !docIds.current.has(d.name)) {
          skipped++;
          continue;
        }
        try {
          const body = new FormData();
          const savedId = docIds.current.get(d.name);
          if (samplesOnlyRef.current) body.append("sample", d.name);
          else if (savedId) body.append("documentId", savedId); // saved: the server uses the stored text
          else body.append("file", file as File);
          body.append("checklist", JSON.stringify({ ...checklist, items: d.missing }));
          const res = await fetch("/api/review", { method: "POST", body, signal: ctl.signal });
          const data = await readReviewStream(res, () => {});
          const mine = data.review.answers.find((a) => a.itemId === added?.id);
          if (mine?.status === "found" && !firstFound) firstFound = d.name;
          setResults((r) => {
            const cur = r[d.name];
            return cur?.state === "done" ? { ...r, [d.name]: { ...cur, review: mergeReview(cur.review, data.review) } } : r;
          });
        } catch (err) {
          if (ctl.signal.aborted) return;
          failed++;
          toast({ title: `Could not ask ${d.name}`, description: err instanceof Error ? err.message : String(err), tone: "error" });
        }
      }
    };
    await Promise.all([worker(), worker()]);
    // The results now also answer these questions, so they are part of what the results are read against.
    setRunChecklist((rc) => {
      const base = rc ?? checklist;
      const have = new Set(base.items.map((i) => i.id));
      const extra = list.filter((i) => !have.has(i.id));
      return extra.length ? { ...base, id: added ? "custom" : base.id, items: [...base.items, ...extra] } : base;
    });
    askCtl.current = null;
    setAsking(false);
    if (ctl.signal.aborted) return false;
    const parts = [`${todo.length - failed - skipped} of ${todo.length} documents answered`];
    if (skipped) parts.push(`${skipped} need the PDF added again`);
    toast({ title: added ? "Question answered" : "New questions answered", description: parts.join(". ") + ".", tone: failed || skipped ? "info" : "success" });
    if (added && firstFound) setSelected({ file: firstFound, itemId: added.id });
    return true;
  }
  function cancelAsk() {
    askCtl.current?.abort();
  }

  // --- session restore ---------------------------------------------------------
  // The last run is kept in this browser (IndexedDB) so a reload does not lose it.
  useEffect(() => {
    if (demo || auth.user || initial) return;
    const done = Object.entries(results).flatMap(([name, r]) => (r.state === "done" ? [[name, r] as const] : []));
    if (done.length === 0) return;
    const t = setTimeout(async () => {
      const pdfs: Record<string, File> = {};
      for (const f of files) if (results[f.name]?.state === "done") pdfs[f.name] = f;
      const rec: SavedSession = {
        v: SESSION_VERSION,
        savedAt: Date.now(),
        checklist,
        results: Object.fromEntries(done.map(([name, r]) => [name, { review: r.review, pages: r.pages, timings: r.timings, saved: r.saved }])),
        files: filesToKeep(pdfs),
      };
      if (await saveRecord(rec)) {
        writeString(KEYS.hasSession, "1");
        setSavedAt(rec.savedAt);
        setPdfsKept(Object.keys(rec.files).length === done.length);
      }
    }, 700);
    return () => clearTimeout(t);
  }, [results, checklist, files, demo, auth.user, initial]);

  async function restoreSession() {
    try {
      await restore();
    } finally {
      delete document.documentElement.dataset.restoring; // the landing page may show now
    }
  }

  async function restore() {
    const rec = parseSession(await loadRecord());
    const j = jobs.current;
    if (!rec) writeString(KEYS.hasSession, null);
    if (!rec || j.status.size > 0) return; // nothing saved, or a run already started
    const restoredFiles: File[] = [];
    const next: Record<string, FileResult> = {};
    for (const [name, r] of Object.entries(rec.results)) {
      next[name] = { state: "done", review: r.review, pages: r.pages, timings: r.timings, saved: r.saved };
      j.status.set(name, "done");
      const blob = rec.files[name];
      if (blob) {
        const f = new File([blob], name, { type: "application/pdf" });
        j.files.set(name, f);
        restoredFiles.push(f);
      }
    }
    j.checklist = rec.checklist;
    setChecklist(rec.checklist);
    setRunChecklist(rec.checklist);
    setFilesRaw(restoredFiles);
    setResults(next);
    setSavedAt(rec.savedAt);
    setPdfsKept(restoredFiles.length === Object.keys(next).length);
    const first = Object.entries(rec.results).flatMap(([name, r]) => r.review.answers.filter((a) => a.status === "found").map((a) => ({ file: name, itemId: a.itemId })))[0];
    if (first && window.matchMedia("(min-width: 1024px)").matches) setSelected(first);
    const n = Object.keys(next).length;
    toast({
      title: "Restored your last session",
      description: `${n} document${n === 1 ? "" : "s"}, saved in this browser only.${restoredFiles.length === n ? "" : " The PDFs were too large to keep, so add them again to view pages."}`,
      tone: "info",
      durationMs: 9000,
      action: { label: "Clear session", onClick: () => void clearSession() },
    });
  }

  async function clearSession() {
    await deleteRecord();
    writeString(KEYS.hasSession, null);
    const j = jobs.current;
    for (const c of j.controllers.values()) c.abort();
    j.status.clear();
    j.files.clear();
    j.checklist = null;
    setResults({});
    setFilesRaw([]);
    setInspections({});
    setSelected(null);
    setSavedAt(null);
    setRunning(false);
    setRunChecklist(null);
    setRunId((n) => n + 1);
    toast({ title: "Session cleared", description: "The saved results and PDFs were removed from this browser.", tone: "success" });
  }

  // Back to the start page with nothing loaded. Stops anything still running. A saved review stays
  // in History (the account keeps it). Signed out, the copy kept in this browser is replaced too,
  // so a reload does not bring the old one back. The checklist you chose stays.
  async function newReview() {
    const j = jobs.current;
    for (const c of j.controllers.values()) c.abort();
    j.status.clear();
    j.files.clear();
    j.checklist = null;
    docIds.current.clear();
    reviewIdRef.current = null;
    setSavedReviewId(null);
    if (!auth.user && !initial) {
      await deleteRecord();
      writeString(KEYS.hasSession, null);
      setSavedAt(null);
    }
    setResults({});
    setFilesRaw([]);
    setInspections({});
    setSelected(null);
    setRunChecklist(null);
    setRunning(false);
    setRunId((n) => n + 1);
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
    download("verbatim-results.csv", buildCsv(resultItems, doneReviews()), "text/csv");
    toast({ title: "CSV downloaded", tone: "success" });
  }
  function exportJson() {
    const now = new Date();
    download("verbatim-results.json", reportToJson(buildReport(resultsName, resultItems, doneReviews(), now), now), "application/json");
    toast({ title: "JSON downloaded", tone: "success" });
  }
  const report = useMemo(
    () => buildReport(resultsName, resultItems, Object.entries(results).map(([name, r]): [string, DocumentReview | null] => [name, r.state === "done" ? r.review : null])),
    [resultsName, resultItems, results],
  );
  function printReport() {
    window.print();
  }

  const runSummary = useMemo(() => summarizeRun(Object.values(results)), [results]);

  const emptyDocs = Object.entries(results)
    .filter(([, r]) => r.state === "done" && nothingInDocument(r.review))
    .map(([name]) => name);

  // True when the checklist being edited has a question (or a wording) that the results on screen
  // were not made with, which means it was changed or swapped after the run. The results
  // themselves are not affected: they are read against the questions that were asked.
  const checklistChanged =
    runChecklist !== null &&
    Object.values(results).some((r) => r.state === "done") &&
    items.some((it) => !runChecklist.items.some((r) => r.id === it.id && r.question === it.question));

  return {
    checklist,
    items,
    resultItems,
    runId,
    liveLocked,
    newReview,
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
    ask,
    asking,
    cancelAsk,
    savedAt,
    pdfsKept,
    clearSession,
    runLive,
    retentionDays,
    limits,
    reviewId: savedReviewId,
  };
}

export type ReviewSession = ReturnType<typeof useReviewSession>;
