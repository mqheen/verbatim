"use client";

import { useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { FirstHint } from "@/components/onboarding/FirstHint";
import { HelpMenu } from "@/components/onboarding/HelpMenu";
import { Hero } from "@/components/onboarding/Hero";
import { HowCheckWorks } from "@/components/onboarding/HowCheckWorks";
import { ShortcutsDialog } from "@/components/onboarding/ShortcutsDialog";
import { useHotkey } from "@/components/onboarding/useHotkey";
import { useTips } from "@/components/onboarding/useTips";
import { ToastProvider } from "@/components/ui/Toast";
import { useMediaQuery } from "@/components/ui/useMediaQuery";
import { HeaderStatus } from "@/components/workspace/HeaderStatus";
import { Workspace } from "@/components/workspace/Workspace";
import { ChecklistPanel } from "./review/ChecklistPanel";
import { DetailPanel } from "./review/DetailPanel";
import { ResultsSection } from "./review/ResultsSection";
import { UploadPanel } from "./review/UploadPanel";
import { useReviewSession, type Selected } from "./review/useReviewSession";

// The page shell. Before any run it shows the landing page (hero, setup,
// explainer). Once results exist it switches to the three-zone workspace.
export default function ReviewApp() {
  const session = useReviewSession();
  const tips = useTips();
  const wide = useMediaQuery("(min-width: 1024px)", true);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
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
  const selAnswer = sel?.state === "done" ? sel.review.answers.find((a) => a.itemId === selected!.itemId) : undefined;
  const selItem = selected ? items.find((i) => i.id === selected.itemId) : undefined;
  const viewer =
    selected && sel?.state === "done" && selAnswer && selItem ? (
      <DetailPanel
        key={`${selected.file}:${selected.itemId}`}
        question={selItem}
        answer={selAnswer}
        pages={sel.pages}
        file={files.find((f) => f.name === selected.file)}
        fileName={selected.file}
        onClose={() => select(null)}
        layout={wide ? "pane" : "sheet"}
      />
    ) : null;

  return (
    <ToastProvider>
      <AppHeader
        status={<HeaderStatus summary={session.runSummary} mock={session.mock} />}
        help={<HelpMenu onShortcuts={() => setShortcutsOpen(true)} onResetTips={tips.reset} />}
      />

      {hasResults ? (
        <main className="flex-1">
          <Workspace
            setup={
              <>
                <ChecklistPanel session={view} />
                <UploadPanel session={view} />
              </>
            }
            results={<ResultsSection session={view} fill={wide} />}
            viewer={viewer}
          />
        </main>
      ) : (
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
          <Hero session={view} />
          <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
            <ChecklistPanel session={view} />
            <UploadPanel session={view} />
          </div>
          <HowCheckWorks />
        </main>
      )}

      {tips.showCellHint && hasFound && !selected && <FirstHint onClose={tips.dismiss} />}
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </ToastProvider>
  );
}
