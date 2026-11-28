"use client";

import { useCallback, useMemo, useState } from "react";
import PdfPage from "@/components/PdfPage";
import { locateQuote } from "@/lib/locate";
import { buildCsv, nothingInDocument, oneLine, showExplanation, STATUS_LABELS } from "@/lib/display";
import { SAMPLES, sampleUrl, type Sample } from "@/lib/samples";
import { TEMPLATES } from "@/lib/templates";
import type { Checklist, ChecklistItem, DocumentReview, VerifiedAnswer } from "@/lib/types";

type FileResult =
  | { state: "waiting" | "running" }
  | { state: "done"; review: DocumentReview; pages: string[] }
  | { state: "error"; error: string };

interface Selected {
  file: string;
  itemId: string;
}

function slug(text: string, taken: Set<string>): string {
  const base = text.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "item";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
  return id;
}

function cloneTemplate(id: string): Checklist {
  const t = TEMPLATES.find((x) => x.id === id) ?? TEMPLATES[0];
  return { ...t, items: t.items.map((i) => ({ ...i })) };
}

export default function ReviewApp() {
  const [checklist, setChecklist] = useState<Checklist>(() => cloneTemplate("contracts"));
  const [files, setFiles] = useState<File[]>([]);
  const [results, setResults] = useState<Record<string, FileResult>>({});
  const [running, setRunning] = useState(false);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [mock, setMock] = useState(false);
  const [newQuestion, setNewQuestion] = useState("");
  const [loadingSample, setLoadingSample] = useState<string | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);

  const items = checklist.items;

  function updateItem(idx: number, question: string) {
    setChecklist((c) => ({ ...c, items: c.items.map((it, i) => (i === idx ? { ...it, question } : it)) }));
  }
  function removeItem(idx: number) {
    setChecklist((c) => ({ ...c, items: c.items.filter((_, i) => i !== idx) }));
  }
  function addItem() {
    const q = newQuestion.trim();
    if (q.length < 3) return;
    setChecklist((c) => {
      const id = slug(q, new Set(c.items.map((i) => i.id)));
      return { ...c, id: "custom", items: [...c.items, { id, question: q }] };
    });
    setNewQuestion("");
  }

  // Load one sample PDF and switch to the checklist that fits it. Clears old
  // results, since they were for a different document and checklist.
  async function loadSample(sample: Sample) {
    setLoadingSample(sample.file);
    setSampleError(null);
    try {
      const res = await fetch(sampleUrl(sample));
      if (!res.ok) throw new Error(`Could not load ${sample.file} (${res.status}).`);
      const file = new File([await res.blob()], sample.file, { type: "application/pdf" });
      setChecklist(cloneTemplate(sample.template));
      setFiles([file]);
      setResults({});
      setSelected(null);
    } catch (err) {
      setSampleError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingSample(null);
    }
  }

  async function run() {
    if (files.length === 0 || items.length === 0) return;
    setRunning(true);
    setSelected(null);
    const fresh: Record<string, FileResult> = {};
    for (const f of files) fresh[f.name] = { state: "waiting" };
    setResults(fresh);

    // One file at a time, so results fill in as they finish.
    for (const f of files) {
      setResults((r) => ({ ...r, [f.name]: { state: "running" } }));
      try {
        const body = new FormData();
        body.append("file", f);
        body.append("checklist", JSON.stringify(checklist));
        const res = await fetch("/api/review", { method: "POST", body });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
        setMock(Boolean(data.mock));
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

  const emptyDocs = Object.entries(results)
    .filter(([, r]) => r.state === "done" && nothingInDocument(r.review))
    .map(([name]) => name);

  const sel = selected ? results[selected.file] : undefined;
  const selAnswer = sel?.state === "done" ? sel.review.answers.find((a) => a.itemId === selected!.itemId) : undefined;
  const selItem = selected ? items.find((i) => i.id === selected.itemId) : undefined;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Verbatim</h1>
        <p className="mt-1 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
          Upload documents and a checklist. Every answer comes with a quote, and the app checks that the quote really
          appears in the document. If it doesn&apos;t, the answer is thrown out.
        </p>
      </header>

      {mock && (
        <div className="mb-6 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Mock mode: answers come from a keyword matcher, not Claude. Use it only to try the interface.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <section className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-medium">1. Checklist</h2>
            <select
              className="rounded-md border border-zinc-300 bg-transparent px-2 py-1 text-sm dark:border-zinc-700"
              value={TEMPLATES.some((t) => t.id === checklist.id) ? checklist.id : ""}
              onChange={(e) => e.target.value && setChecklist(cloneTemplate(e.target.value))}
              disabled={running}
            >
              {!TEMPLATES.some((t) => t.id === checklist.id) && <option value="">Custom</option>}
              {TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <ol className="mt-3 space-y-2">
            {items.map((it, idx) => (
              <li key={it.id} className="flex items-center gap-2">
                <span className="w-5 shrink-0 text-right text-xs text-zinc-400">{idx + 1}</span>
                <input
                  className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-transparent px-2 py-1 text-sm dark:border-zinc-700"
                  value={it.question}
                  onChange={(e) => updateItem(idx, e.target.value)}
                  disabled={running}
                  aria-label={`Question ${idx + 1}`}
                />
                <button
                  className="shrink-0 rounded px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  onClick={() => removeItem(idx)}
                  disabled={running}
                  aria-label={`Remove question ${idx + 1}`}
                >
                  Remove
                </button>
              </li>
            ))}
          </ol>
          <div className="mt-3 flex gap-2">
            <input
              className="min-w-0 flex-1 rounded-md border border-dashed border-zinc-300 bg-transparent px-2 py-1 text-sm dark:border-zinc-700"
              placeholder="Add your own question"
              value={newQuestion}
              onChange={(e) => setNewQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addItem()}
              disabled={running || items.length >= 25}
            />
            <button
              className="rounded-md border border-zinc-300 px-3 py-1 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              onClick={addItem}
              disabled={running || items.length >= 25}
            >
              Add
            </button>
          </div>
        </section>

        <section className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          <h2 className="font-medium">2. Documents</h2>
          <label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
            <span>Choose PDFs (text-based, up to 20 MB each)</span>
            <input
              type="file"
              accept="application/pdf"
              multiple
              className="sr-only"
              disabled={running}
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            />
          </label>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {SAMPLES.map((s) => (
              <button
                key={s.file}
                className="text-sm text-zinc-600 underline underline-offset-2 hover:text-zinc-900 disabled:opacity-40 dark:text-zinc-400 dark:hover:text-zinc-100"
                onClick={() => loadSample(s)}
                disabled={running || loadingSample !== null}
              >
                {loadingSample === s.file ? "Loading..." : s.label}
              </button>
            ))}
          </div>
          {sampleError && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{sampleError}</p>}
          {files.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm">
              {files.map((f) => (
                <li key={f.name} className="truncate text-zinc-700 dark:text-zinc-300">
                  {f.name}
                </li>
              ))}
            </ul>
          )}
          <button
            className="mt-4 w-full rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900"
            onClick={run}
            disabled={running || files.length === 0 || items.length === 0}
          >
            {running ? "Reviewing..." : `Review ${files.length || ""} document${files.length === 1 ? "" : "s"}`}
          </button>
          <p className="mt-2 text-xs text-zinc-500">Not legal advice. Always read the quoted passage yourself.</p>
        </section>
      </div>

      {Object.keys(results).length > 0 && (
        <section className="mt-8">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="font-medium">3. Results</h2>
            <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-500">
              <span>{totals.found} verified answers</span>
              <span>{totals.unsupported} thrown out (quote not in document)</span>
              <span>{totals.tokens.toLocaleString()} tokens</span>
              <span>{totals.priced ? `$${totals.cost.toFixed(4)}` : "cost n/a"}</span>
              <span>{(totals.ms / 1000).toFixed(1)}s model time</span>
              <button className="rounded border border-zinc-300 px-2 py-0.5 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800" onClick={exportCsv}>
                Export CSV
              </button>
            </div>
          </div>

          <Legend />

          <div className="mt-3 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-zinc-50 dark:bg-zinc-900">
                  <th className="sticky left-0 z-10 min-w-40 bg-zinc-50 px-3 py-2 text-left font-medium dark:bg-zinc-900">Document</th>
                  {items.map((it) => (
                    <th key={it.id} className="min-w-44 px-3 py-2 text-left align-bottom text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      {it.question}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(results).map(([name, r]) => (
                  <tr key={name} className="border-t border-zinc-200 dark:border-zinc-800">
                    <td className="sticky left-0 z-10 bg-white px-3 py-2 align-top font-medium dark:bg-zinc-950">
                      <div className="max-w-40 truncate" title={name}>{name}</div>
                      {r.state === "done" && (
                        <div className="text-xs font-normal text-zinc-500">{r.review.pageCount} page{r.review.pageCount === 1 ? "" : "s"}</div>
                      )}
                    </td>
                    {r.state === "done" ? (
                      items.map((it) => {
                        const a = r.review.answers.find((x) => x.itemId === it.id);
                        const isSel = selected?.file === name && selected.itemId === it.id;
                        return (
                          <td key={it.id} className="p-1 align-top">
                            <Cell answer={a} selected={isSel} onClick={() => setSelected({ file: name, itemId: it.id })} />
                          </td>
                        );
                      })
                    ) : (
                      <td colSpan={items.length} className="px-3 py-2 text-sm text-zinc-500">
                        {r.state === "error" ? <span className="text-red-700 dark:text-red-400">{r.error}</span> : r.state === "running" ? "Reviewing..." : "Waiting"}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {emptyDocs.length > 0 && (
            <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              Every answer for {emptyDocs.map((n, i) => (
                <span key={n}>{i > 0 && ", "}<span className="font-medium">{n}</span></span>
              ))} was &ldquo;{STATUS_LABELS.not_found}&rdquo;. The checklist may not fit {emptyDocs.length === 1 ? "this document" : "these documents"}. Try a different template or write your own questions.
            </div>
          )}
          {results && Object.values(results).some((r) => r.state === "done") && items.some((it) => !Object.values(results).some((r) => r.state === "done" && r.review.answers.some((a) => a.itemId === it.id))) && (
            <p className="mt-2 text-xs text-zinc-500">You edited the checklist after running. Run again to fill in new questions.</p>
          )}
        </section>
      )}

      {selected && sel?.state === "done" && selAnswer && selItem && (
        <Detail
          key={`${selected.file}:${selected.itemId}`}
          question={selItem}
          answer={selAnswer}
          pages={sel.pages}
          file={files.find((f) => f.name === selected.file)}
          fileName={selected.file}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-zinc-600 dark:text-zinc-400">
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Found, quote verified</span>
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-600" /> {STATUS_LABELS.not_found}</span>
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Thrown out: model&apos;s quote isn&apos;t in the document</span>
    </div>
  );
}

function Cell({ answer, selected, onClick }: { answer?: VerifiedAnswer; selected: boolean; onClick: () => void }) {
  const ring = selected ? "ring-2 ring-zinc-900 dark:ring-zinc-100" : "";
  if (!answer) return <div className="px-2 py-1.5 text-xs text-zinc-400">Not asked</div>;
  if (answer.status === "found") {
    return (
      <button onClick={onClick} className={`w-full rounded-md border-l-4 border-emerald-500 bg-emerald-50 px-2 py-1.5 text-left text-xs hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-950 ${ring}`}>
        <span className="line-clamp-3 text-zinc-800 dark:text-zinc-200">&ldquo;{oneLine(answer.quotes[0].text)}&rdquo;</span>
        <span className="mt-1 block text-zinc-500">p. {answer.quotes[0].page}{answer.quotes.length > 1 ? ` +${answer.quotes.length - 1} more` : ""}</span>
        <Explanation answer={answer} />
      </button>
    );
  }
  if (answer.status === "unsupported") {
    return (
      <button onClick={onClick} className={`w-full rounded-md border-l-4 border-amber-500 bg-amber-50 px-2 py-1.5 text-left text-xs text-amber-900 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200 ${ring}`}>
        {STATUS_LABELS.unsupported}
        <span className="mt-1 block text-amber-700 dark:text-amber-300">quote not in document</span>
      </button>
    );
  }
  return (
    <button onClick={onClick} className={`w-full rounded-md border-l-4 border-zinc-300 px-2 py-1.5 text-left text-xs text-zinc-500 hover:bg-zinc-50 dark:border-zinc-600 dark:hover:bg-zinc-900 ${ring}`}>
      {STATUS_LABELS.not_found}
      <Explanation answer={answer} />
    </button>
  );
}

// The model's explanation, cut to one line. The full text is in the detail view.
function Explanation({ answer }: { answer: VerifiedAnswer }) {
  if (!showExplanation(answer)) return null;
  const text = oneLine(answer.explanation);
  return (
    <span className="mt-1 block truncate text-zinc-500 dark:text-zinc-400" title={text}>
      {text}
    </span>
  );
}

// Build a loose pattern from a quote so it can be highlighted in the page text
// even when line breaks or quote marks differ.
function quotePattern(quote: string): RegExp | null {
  const words = quote.match(/[\p{L}\p{N}]+/gu);
  if (!words || words.length === 0) return null;
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(escaped.join("[^\\p{L}\\p{N}]+"), "iu");
}

// Text view of a page. `ranges` are raw offsets from locateQuote. `loose` are
// quotes that locateQuote could not place, highlighted with the looser word
// pattern as a last resort.
function Highlighted({ text, ranges: located, loose }: { text: string; ranges: [number, number][]; loose: string[] }) {
  const ranges: [number, number][] = [...located];
  for (const q of loose) {
    const re = quotePattern(q);
    const m = re ? re.exec(text) : null;
    if (m) ranges.push([m.index, m.index + m[0].length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const parts: React.ReactNode[] = [];
  let pos = 0;
  ranges.forEach(([s, e], i) => {
    if (s < pos) return;
    parts.push(text.slice(pos, s));
    parts.push(<mark key={i} className="rounded bg-emerald-200 px-0.5 dark:bg-emerald-800 dark:text-white">{text.slice(s, e)}</mark>);
    pos = e;
  });
  parts.push(text.slice(pos));
  return <>{parts}</>;
}

function Detail({
  question,
  answer,
  pages,
  file,
  fileName,
  onClose,
}: {
  question: ChecklistItem;
  answer: VerifiedAnswer;
  pages: string[];
  file?: File; // the original upload, for rendering; missing if the file list changed
  fileName: string;
  onClose: () => void;
}) {
  const firstPage = answer.quotes[0]?.page;
  const [page, setPage] = useState<number>(firstPage ?? 1);
  const [view, setView] = useState<"pdf" | "text">(file ? "pdf" : "text");
  const [pdfError, setPdfError] = useState<string | null>(null);

  // Where each verified quote sits in the raw page text (null if it can't be
  // placed). Display only: the quotes were already accepted by verify.ts.
  const located = useMemo(() => answer.quotes.map((q) => locateQuote(pages, q.text)), [answer.quotes, pages]);
  const rangesOnPage = useMemo(
    () => located.flatMap((rs) => (rs ?? []).filter((r) => r.page === page).map((r) => ({ start: r.start, end: r.end }))),
    [located, page],
  );
  const unplacedOnPage = answer.quotes.filter((q, i) => q.page === page && !located[i]).map((q) => q.text);

  const onPdfFail = useCallback((message: string) => {
    setPdfError(message);
    setView("text");
  }, []);
  const canRender = Boolean(file) && pdfError === null;

  return (
    <section className="mt-6 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs text-zinc-500">{fileName}</p>
          <h3 className="mt-0.5 font-medium">{question.question}</h3>
        </div>
        <button className="rounded px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800" onClick={onClose}>
          Close
        </button>
      </div>

      {answer.status === "found" && showExplanation(answer) && <p className="mt-3 text-sm">{answer.explanation}</p>}
      {answer.status === "not_found" && (
        <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
          {STATUS_LABELS.not_found}: the model did not find an answer in this document.
          {showExplanation(answer) && <span className="mt-1 block">{answer.explanation}</span>}
        </p>
      )}
      {answer.status === "unsupported" && (
        <p className="mt-3 text-sm text-amber-800 dark:text-amber-300">
          The model claimed an answer, but none of its quotes appear in the document, so the answer was thrown out.
        </p>
      )}

      {answer.quotes.length > 0 && (
        <ul className="mt-3 space-y-2">
          {answer.quotes.map((q, i) => (
            <li key={i}>
              <button onClick={() => setPage(q.page)} className="w-full rounded-md border-l-4 border-emerald-500 bg-emerald-50 px-3 py-2 text-left text-sm hover:bg-emerald-100 dark:bg-emerald-950/40">
                &ldquo;{q.text}&rdquo; <span className="text-xs text-zinc-500">(page {q.page})</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {answer.droppedQuotes.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-medium text-amber-800 dark:text-amber-300">Quotes removed because they are not in the document:</p>
          <ul className="mt-1 space-y-1">
            {answer.droppedQuotes.map((q, i) => (
              <li key={i} className="rounded-md bg-amber-50 px-3 py-1.5 text-sm text-amber-900 line-through decoration-amber-600/60 dark:bg-amber-950/40 dark:text-amber-200">
                &ldquo;{q}&rdquo;
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
          <div className="mr-2 inline-flex overflow-hidden rounded border border-zinc-300 dark:border-zinc-700">
            {(["pdf", "text"] as const).map((v) => (
              <button
                key={v}
                className={`px-2 py-0.5 disabled:opacity-40 ${view === v ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : "hover:bg-zinc-100 dark:hover:bg-zinc-800"}`}
                onClick={() => setView(v)}
                disabled={v === "pdf" && !canRender}
              >
                {v === "pdf" ? "PDF page" : "Extracted text"}
              </button>
            ))}
          </div>
          <span>Page</span>
          <select className="rounded border border-zinc-300 bg-transparent px-1 py-0.5 dark:border-zinc-700" value={page} onChange={(e) => setPage(Number(e.target.value))}>
            {pages.map((_, i) => (
              <option key={i} value={i + 1}>{i + 1}</option>
            ))}
          </select>
          <span>of {pages.length}</span>
        </div>
        {pdfError && (
          <p className="mt-2 text-xs text-amber-800 dark:text-amber-300">
            The PDF page could not be rendered ({pdfError}), so the extracted text is shown instead.
          </p>
        )}
        {!file && <p className="mt-2 text-xs text-zinc-500">The original PDF is no longer selected, so only the extracted text is shown.</p>}
        <div className="mt-2">
          {view === "pdf" && file && canRender ? (
            <PdfPage key={page} file={file} pageNumber={page} pageText={pages[page - 1] ?? ""} ranges={rangesOnPage} onFail={onPdfFail} />
          ) : (
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-md bg-zinc-50 p-3 font-sans text-sm leading-relaxed text-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
              <Highlighted text={pages[page - 1] ?? ""} ranges={rangesOnPage.map((r) => [r.start, r.end])} loose={unplacedOnPage} />
            </pre>
          )}
        </div>
      </div>
    </section>
  );
}
