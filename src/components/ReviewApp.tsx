"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { decodeShare } from "@/lib/checklist-io";
import { findSample, SAMPLES } from "@/lib/samples";
import { TEMPLATES } from "@/lib/templates";
import { stepAnswer } from "@/lib/answer-nav";
import { citation, STATUS_LABELS } from "@/lib/display";
import { copyText } from "@/lib/clipboard";
import { CommandPalette, type Command } from "@/components/CommandPalette";
import { SiteFooter } from "@/components/site/SiteFooter";
import { AuthEffects } from "@/components/account/AuthEffects";
import { AppHeader } from "@/components/AppHeader";
import { DemoBanner } from "@/components/DemoBanner";
import { FirstHint } from "@/components/onboarding/FirstHint";
import { HelpMenu } from "@/components/onboarding/HelpMenu";
import { Hero } from "@/components/onboarding/Hero";
import { HowCheckWorks } from "@/components/onboarding/HowCheckWorks";
import { ScrollPreview } from "@/components/onboarding/ScrollPreview";
import type { HomePreview } from "@/lib/home-preview";
import type { QuoteCheckSetup } from "@/lib/quote-check";
import { ShortcutsDialog } from "@/components/onboarding/ShortcutsDialog";
import { useHotkey } from "@/components/onboarding/useHotkey";
import { useTips } from "@/components/onboarding/useTips";
import { useAuth } from "@/components/account/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { useMediaQuery } from "@/components/ui/useMediaQuery";
import { usageBreakdown } from "@/lib/run-status";
import { HeaderStatus } from "@/components/workspace/HeaderStatus";
import { Workspace } from "@/components/workspace/Workspace";
import { ChecklistPanel } from "./review/ChecklistPanel";
import { DetailPanel } from "./review/DetailPanel";
import { PrintReport } from "./review/PrintReport";
import { ViewerHint } from "./review/ViewerHint";
import { ResultsSection } from "./review/ResultsSection";
import type { SavedWorkspace } from "@/lib/saved-view";
import Link from "next/link";
import { useResultsPrefs } from "./review/useResultsPrefs";
import { useViewOptions } from "./review/useViewOptions";
import { UploadPanel } from "./review/UploadPanel";
import { useReviewSession, type Selected } from "./review/useReviewSession";

// Loads a checklist from a share link (#c=...) once, validating it first. The
// hash is removed afterwards so a refresh doesn't load it again.
function ShareLinkLoader({ onLoad }: { onLoad: (c: import("@/lib/types").Checklist) => void }) {
  const toast = useToast();
  useEffect(() => {
    const r = decodeShare(window.location.hash);
    if (!r) return;
    history.replaceState(null, "", window.location.pathname + window.location.search);
    if (r.ok) {
      onLoad(r.checklist);
      toast({ title: "Loaded a shared checklist", description: `"${r.checklist.name}", ${r.checklist.items.length} questions. Read them before you run it.`, tone: "info", durationMs: 9000 });
    } else {
      toast({ title: "Could not load that link", description: r.error, tone: "error" });
    }
    // runs once on load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

// The page shell. Before any run it shows the landing page (hero, setup,
// explainer). Once results exist it switches to the three-zone workspace.
function ReviewAppInner({ saved, preview, quoteCheck }: { saved?: SavedWorkspace; preview?: HomePreview | null; quoteCheck?: QuoteCheckSetup | null }) {
  const session = useReviewSession(saved);
  const toast = useToast();
  const tips = useTips();
  const wide = useMediaQuery("(min-width: 1024px)", true);
  const router = useRouter();
  const prefs = useResultsPrefs();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const options = useViewOptions();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null); // a row or a quote the pointer is on
  const [inViewIds, setInViewIds] = useState<string[]>([]); // answers whose quote is on screen in the viewer
  const inView = useMemo(() => new Set(inViewIds), [inViewIds]);
  const { selected, results, files } = session;
  // The questions the answers on screen were made for (not the checklist being edited in the setup panel).
  const items = session.resultItems;
  const hasResults = Object.keys(results).length > 0;
  const hasFound = Object.values(results).some((r) => r.state === "done" && r.review.answers.some((a) => a.status === "found"));

  useHotkey("?", () => setShortcutsOpen(true));

  // A new run, a new sample or a new review replaces the results, so a filter or search left from
  // the old ones must not carry over and hide the new answers.
  const { setFilter, setQuery } = prefs;
  useEffect(() => {
    setFilter("all");
    setQuery("");
  }, [session.runId, setFilter, setQuery]);

  // Starting over. A saved review lives in History, so signed in there is nothing to lose. Signed
  // out, the review is only kept in this browser, so say so first. A running review would be stopped.
  const auth = useAuth();
  const [confirmNew, setConfirmNew] = useState(false);
  const unsavedWork = !auth.user && Object.values(results).some((r) => r.state === "done" && !r.saved);
  const startNewReview = () => {
    if (saved) {
      router.push("/");
      return;
    }
    if (session.running || unsavedWork) {
      setConfirmNew(true);
      return;
    }
    void session.newReview().then(() => window.scrollTo(0, 0));
  };

  // Ctrl+K or Cmd+K opens the command palette, even while typing in a field.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  useHotkey("Escape", () => session.setSelected(null), !shortcutsOpen && selected !== null);

  function select(s: Selected | null) {
    if (s) tips.dismiss();
    session.setSelected(s);
  }
  const view = { ...session, setSelected: select };

  const doneNames = Object.entries(results).flatMap(([n, r]) => (r.state === "done" ? [n] : []));
  const activeName = selected && results[selected.file]?.state === "done" ? selected.file : (doneNames[0] ?? null);
  const activeResult = activeName ? results[activeName] : undefined;

  // Keyboard-first: j and k step through answers, 1 2 3 filter by state, a asks, c copies a citation.
  const doneReview = activeResult?.state === "done" ? activeResult.review : null;
  const hotkeysOn = hasResults && !shortcutsOpen && !paletteOpen;
  const stepSelection = (dir: 1 | -1) => {
    if (!activeName || !doneReview) return;
    const cur = selected && selected.file === activeName ? selected.itemId : null;
    const next = cur ? stepAnswer(items, doneReview.answers, cur, dir, options.skipEmpty) : (items[dir === 1 ? 0 : items.length - 1]?.id ?? null);
    if (next) select({ file: activeName, itemId: next });
  };
  const copyCitation = async () => {
    const a = selected && doneReview && selected.file === activeName ? doneReview.answers.find((x) => x.itemId === selected.itemId) : undefined;
    const q = a?.quotes[0];
    if (!q || !activeName) return;
    const ok = await copyText(citation(activeName, q.page, q.text));
    toast({ title: ok ? "Citation copied" : "Could not copy", description: ok ? `${activeName}, p. ${q.page}` : "Your browser blocked the clipboard.", tone: ok ? "success" : "error" });
  };
  const toggleFilter = (f: "found" | "not_found" | "unsupported") => prefs.setFilter(prefs.filter === f ? "all" : f);
  useHotkey("j", () => stepSelection(1), hotkeysOn);
  useHotkey("k", () => stepSelection(-1), hotkeysOn);
  useHotkey("/", (e) => {
    e.preventDefault();
    options.setSearchOpen(true);
    setTimeout(() => document.getElementById("search-answers")?.focus(), 0);
  }, hotkeysOn);
  useHotkey("1", () => toggleFilter("found"), hotkeysOn);
  useHotkey("2", () => toggleFilter("not_found"), hotkeysOn);
  useHotkey("3", () => toggleFilter("unsupported"), hotkeysOn);
  useHotkey("c", () => void copyCitation(), hotkeysOn);
  useHotkey("a", (e) => {
    const input = document.getElementById("ask-more");
    if (input) {
      e.preventDefault();
      input.focus();
    }
  }, hotkeysOn);

  const commands: Command[] = [];
  if (activeName && activeResult?.state === "done") {
    const review = activeResult.review;
    items.forEach((it, i) => {
      const a = review.answers.find((x) => x.itemId === it.id);
      if (!a) return;
      const state = a.status === "found" ? "Verified" : STATUS_LABELS[a.status];
      commands.push({ id: `go-${it.id}`, group: "Go to", label: `${i + 1}. ${it.question}`, hint: state, keywords: `question ${i + 1}`, run: () => select({ file: activeName, itemId: it.id }) });
    });
    commands.push(
      { id: "filter-all", group: "Filter", label: "Show all answers", run: () => prefs.setFilter("all") },
      { id: "filter-found", group: "Filter", label: "Show only verified answers", run: () => prefs.setFilter("found") },
      { id: "filter-nf", group: "Filter", label: "Show only not in document", run: () => prefs.setFilter("not_found") },
      { id: "filter-un", group: "Filter", label: "Show only thrown out", run: () => prefs.setFilter("unsupported") },
      { id: "search-clear", group: "Filter", label: "Clear the search", run: () => prefs.setQuery("") },
      { id: "view-ledger", group: "View", label: "Ledger view", run: () => prefs.setView("ledger") },
      { id: "view-table", group: "View", label: "Table view", run: () => prefs.setView("table") },
      { id: "view-matrix", group: "View", label: "Matrix view", run: () => prefs.setView("matrix") },
      ...(doneNames.length >= 2 ? [{ id: "view-compare", group: "View", label: "Compare documents side by side", run: () => prefs.setView("compare") }] : []),
      { id: "dense", group: "View", label: "Compact rows", run: () => prefs.setDensity("compact") },
      { id: "comfy", group: "View", label: "Comfortable rows", run: () => prefs.setDensity("comfortable") },
      { id: "copy-cite", group: "Copy", label: "Copy a citation for the open answer", hint: "c", run: () => void copyCitation() },
      { id: "ask", group: "Run", label: "Ask another question", hint: "a", run: () => document.getElementById("ask-more")?.focus() },
      { id: "replay", group: "Run", label: "Replay the quote check", hint: activeName, run: () => window.dispatchEvent(new CustomEvent("verbatim:replay", { detail: activeName })) },
      { id: "csv", group: "Export", label: "Export CSV", run: session.exportCsv },
      { id: "json", group: "Export", label: "Export JSON", run: session.exportJson },
      { id: "print", group: "Export", label: "Printable report", run: session.printReport },
    );
    commands.push(
      { id: "opt-search", group: "View", label: options.searchOpen ? "Hide search" : "Search answers", hint: "/", run: () => options.setSearchOpen(!options.searchOpen) },
      { id: "opt-timings", group: "View", label: options.showTimings ? "Hide timings and cost" : "Show timings and cost", run: () => options.setShowTimings(!options.showTimings) },
      { id: "opt-map", group: "View", label: options.minimap ? "Hide the page map" : "Show the page map", run: () => options.setMinimap(!options.minimap) },
      { id: "opt-zoom", group: "View", label: options.zoomControls ? "Hide zoom controls" : "Show zoom controls", run: () => options.setZoomControls(!options.zoomControls) },
      { id: "opt-loupe", group: "View", label: options.loupe ? "Turn the magnifier off" : "Turn the magnifier on", run: () => options.setLoupe(!options.loupe) },
      { id: "opt-text", group: "View", label: options.textView ? "Show the PDF" : "Show extracted text instead of the PDF", run: () => options.setTextView(!options.textView) },
      { id: "opt-skip", group: "View", label: options.skipEmpty ? "Stop skipping \u201cNot in document\u201d" : "Skip \u201cNot in document\u201d when stepping", run: () => options.setSkipEmpty(!options.skipEmpty) },
      { id: "notes", group: "View", label: options.notes ? "Hide side notes" : "Show side notes beside the document", run: () => options.setNotes(!options.notes) },
    );
    if (selected) commands.push({ id: "close-viewer", group: "View", label: "Close the document viewer", hint: "Esc", run: () => select(null) });
  }
  if (session.files.length > 0 && !session.running) commands.push({ id: "run", group: "Run", label: `Review ${session.files.length} document${session.files.length === 1 ? "" : "s"}`, run: () => void session.run() });
  if (session.running) commands.push({ id: "cancel", group: "Run", label: "Cancel all running reviews", run: session.cancelAll });
  for (const smp of SAMPLES) commands.push({ id: `sample-${smp.file}`, group: "Run", label: smp.label, keywords: "sample demo", run: () => void session.loadSample(smp, { run: true }) });
  for (const t of TEMPLATES) commands.push({ id: `tpl-${t.id}`, group: "Checklist", label: `Use the ${t.name} checklist`, hint: `${t.items.length} questions`, run: () => session.chooseTemplate(t.id) });
  if (session.savedAt !== null) commands.push({ id: "clear-session", group: "Session", label: "Clear the saved session", hint: "this browser", run: () => void session.clearSession() });
  commands.push(
    { id: "theme-light", group: "Theme", label: "Light theme", run: () => window.dispatchEvent(new CustomEvent("verbatim:theme", { detail: "light" })) },
    { id: "theme-dark", group: "Theme", label: "Dark theme", run: () => window.dispatchEvent(new CustomEvent("verbatim:theme", { detail: "dark" })) },
    { id: "theme-system", group: "Theme", label: "Match the system theme", run: () => window.dispatchEvent(new CustomEvent("verbatim:theme", { detail: "system" })) },
    { id: "help-keys", group: "Help", label: "Keyboard shortcuts", hint: "?", run: () => setShortcutsOpen(true) },
    { id: "help-tips", group: "Help", label: "Show the tips again", run: tips.reset },
    { id: "page-how", group: "Help", label: "How it works", run: () => router.push("/how-it-works") },
    { id: "page-eval", group: "Help", label: "Accuracy", run: () => router.push("/eval") },
  );

  if (hasResults) commands.push({ id: "new-review", group: "Run", label: "Start a new review", run: startNewReview });

  const sel = selected ? results[selected.file] : undefined;
  // A selection that points at a question these results do not have is ignored, so the viewer shows
  // its hint instead of an empty panel.
  const viewer =
    selected && sel?.state === "done" && items.some((i) => i.id === selected.itemId) ? (
      <DetailPanel
        key={selected.file}
        items={items}
        review={sel.review}
        itemId={selected.itemId}
        pages={sel.pages}
        file={files.find((f) => f.name === selected.file)}
        fileName={selected.file}
        onSelect={(itemId) => select({ file: selected.file, itemId })}
        onClose={() => select(null)}
        layout={wide ? "pane" : "sheet"}
        hoverItemId={hoverId}
        onHoverItem={setHoverId}
        onViewItems={setInViewIds}
        options={options}
      />
    ) : null;

  return (
    <>
      <ShareLinkLoader onLoad={session.replaceChecklist} />
      <AuthEffects />
      {session.demo && <DemoBanner />}
      <AppHeader
        quiet={hasResults}
        onHome={(e) => {
          if (!hasResults || saved) return; // a normal link: the start page, or away from a saved review
          e.preventDefault();
          startNewReview();
        }}
        newReview={
          hasResults ? (
            <span className="hidden sm:block">
              <Button size="sm" onClick={startNewReview} data-new-review>
                <Plus className="h-3.5 w-3.5" aria-hidden /> New review
              </Button>
            </span>
          ) : undefined
        }
        status={
          saved ? (
            <p className="flex min-w-0 items-center gap-2 text-sm">
              <Link href="/history" className="shrink-0 text-ink-muted underline-offset-4 hover:text-ink hover:underline">
                History
              </Link>
              <span aria-hidden className="text-ink-faint">/</span>
              <span className="truncate font-medium" title={saved.title}>{saved.title}</span>
            </p>
          ) : (
            <HeaderStatus summary={session.runSummary} mock={session.mock} breakdown={usageBreakdown(Object.entries(results))} savedOnly={Object.values(results).length > 0 && Object.values(results).every((r) => r.state === "done" && Boolean(r.saved))} />
          )
        }
        help={
          <>
            <HelpMenu onShortcuts={() => setShortcutsOpen(true)} onResetTips={tips.reset} onCommands={() => setPaletteOpen(true)} />
          </>
        }
      />

      {hasResults ? (
        <main className="flex-1 print:hidden">
          <Workspace
            setup={
              <>
                <ChecklistPanel session={view} />
                <UploadPanel session={view} />
              </>
            }
            results={<ResultsSection session={view} fill={wide} hoverId={hoverId} onHover={setHoverId} inView={inView} prefs={prefs} options={options} onNewReview={startNewReview} onCopyCitation={() => void copyCitation()} canCite={Boolean(selected && doneReview?.answers.find((x) => x.itemId === selected.itemId)?.quotes.length)} />}
            viewer={viewer}
            viewerHint={<ViewerHint />}
            viewerWide={options.notes && wide}
          />
        </main>
      ) : (
        <main data-landing className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6 print:hidden">
          <Hero session={view} quoteCheck={quoteCheck} />
          {preview && (
            <ScrollPreview
              preview={preview}
              disabled={session.running || session.loadingSample !== null}
              onOpen={() => {
                const sample = findSample(preview.file);
                if (sample) void session.loadSample(sample, { run: true });
              }}
            />
          )}
          <div className="mt-14 grid gap-6 sm:mt-20 lg:grid-cols-[1fr_1fr]">
            <ChecklistPanel session={view} />
            <UploadPanel session={view} />
          </div>
          <HowCheckWorks />
        </main>
      )}

      {!hasResults && <SiteFooter />}

      {tips.showCellHint && hasFound && !selected && <FirstHint onClose={tips.dismiss} />}
      <div className="print-report-root">
        <PrintReport report={session.report} />
      </div>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        commands={commands}
        fallback={doneNames.length > 0 && !session.asking && !session.running && !session.liveLocked ? { label: (q) => `Ask this as a new question: \u201c${q}\u201d`, hint: "Enter", run: (q) => void session.ask(q) } : undefined}
      />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <Dialog
        open={confirmNew}
        onClose={() => setConfirmNew(false)}
        title="Start a new review?"
        description={
          <>
            {session.running && <>A review is still running, and starting a new one stops it. </>}
            {unsavedWork && <>This review is only kept in this browser, and starting a new one replaces it. Export it first if you want to keep it, or sign in to save your reviews.</>}
          </>
        }
        footer={
          <>
            <Button onClick={() => setConfirmNew(false)}>Keep this review</Button>
            <Button
              variant="primary"
              onClick={() => {
                setConfirmNew(false);
                void session.newReview().then(() => window.scrollTo(0, 0));
              }}
            >
              Start a new review
            </Button>
          </>
        }
      />
    </>
  );
}

export default function ReviewApp({ saved, preview, quoteCheck }: { saved?: SavedWorkspace; preview?: HomePreview | null; quoteCheck?: QuoteCheckSetup | null }) {
  return (
    <ToastProvider>
      <ReviewAppInner saved={saved} preview={preview} quoteCheck={quoteCheck} />
    </ToastProvider>
  );
}
