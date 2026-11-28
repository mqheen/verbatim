"use client";

import { useEffect, useMemo, useState } from "react";
import { decodeShare } from "@/lib/checklist-io";
import { AppHeader } from "@/components/AppHeader";
import { DemoBanner } from "@/components/DemoBanner";
import { FirstHint } from "@/components/onboarding/FirstHint";
import { HelpMenu } from "@/components/onboarding/HelpMenu";
import { Hero } from "@/components/onboarding/Hero";
import { HowCheckWorks } from "@/components/onboarding/HowCheckWorks";
import { ShortcutsDialog } from "@/components/onboarding/ShortcutsDialog";
import { useHotkey } from "@/components/onboarding/useHotkey";
import { useTips } from "@/components/onboarding/useTips";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { useMediaQuery } from "@/components/ui/useMediaQuery";
import { usageBreakdown } from "@/lib/run-status";
import { HeaderStatus } from "@/components/workspace/HeaderStatus";
import { Workspace } from "@/components/workspace/Workspace";
import { ChecklistPanel } from "./review/ChecklistPanel";
import { DetailPanel } from "./review/DetailPanel";
import { PrintReport } from "./review/PrintReport";
import { ResultsSection } from "./review/ResultsSection";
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
function ReviewAppInner() {
  const session = useReviewSession();
  const tips = useTips();
  const wide = useMediaQuery("(min-width: 1024px)", true);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null); // a row or a quote the pointer is on
  const [inViewIds, setInViewIds] = useState<string[]>([]); // answers whose quote is on screen in the viewer
  const inView = useMemo(() => new Set(inViewIds), [inViewIds]);
  const { selected, results, items, files } = session;
  const hasResults = Object.keys(results).length > 0;
  const hasFound = Object.values(results).some((r) => r.state === "done" && r.review.answers.some((a) => a.status === "found"));

  useHotkey("?", () => setShortcutsOpen(true));
  useHotkey("Escape", () => session.setSelected(null), !shortcutsOpen && selected !== null);

  function select(s: Selected | null) {
    if (s) tips.dismiss();
    session.setSelected(s);
  }
  const view = { ...session, setSelected: select };

  const sel = selected ? results[selected.file] : undefined;
  const viewer =
    selected && sel?.state === "done" ? (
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
      />
    ) : null;

  return (
    <>
      <ShareLinkLoader onLoad={session.replaceChecklist} />
      {session.demo && <DemoBanner />}
      <AppHeader
        status={<HeaderStatus summary={session.runSummary} mock={session.mock} breakdown={usageBreakdown(Object.entries(results))} />}
        help={<HelpMenu onShortcuts={() => setShortcutsOpen(true)} onResetTips={tips.reset} />}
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
            results={<ResultsSection session={view} fill={wide} hoverId={hoverId} onHover={setHoverId} inView={inView} />}
            viewer={viewer}
          />
        </main>
      ) : (
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6 print:hidden">
          <Hero session={view} />
          <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
            <ChecklistPanel session={view} />
            <UploadPanel session={view} />
          </div>
          <HowCheckWorks />
        </main>
      )}

      {tips.showCellHint && hasFound && !selected && <FirstHint onClose={tips.dismiss} />}
      <div className="print-report-root">
        <PrintReport report={session.report} />
      </div>
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </>
  );
}

export default function ReviewApp() {
  return (
    <ToastProvider>
      <ReviewAppInner />
    </ToastProvider>
  );
}
