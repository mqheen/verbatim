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
import { ChecklistPanel } from "./review/ChecklistPanel";
import { DetailPanel } from "./review/DetailPanel";
import { ResultsSection } from "./review/ResultsSection";
import { UploadPanel } from "./review/UploadPanel";
import { useReviewSession, type Selected } from "./review/useReviewSession";

// The page shell: it owns the session and lays out the panels.
export default function ReviewApp() {
  const session = useReviewSession();
  const tips = useTips();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const { selected, results, items, files, mock } = session;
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

  return (
    <ToastProvider>
      <AppHeader help={<HelpMenu onShortcuts={() => setShortcutsOpen(true)} onResetTips={tips.reset} />} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
        {!hasResults && <Hero session={view} />}

        {mock && (
          <div className="mt-6 mb-6 rounded-md border border-thrown/40 bg-thrown-soft px-3 py-2 text-sm text-thrown-ink">
            Mock mode: answers come from a keyword matcher, not Claude. Use it only to try the interface.
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <ChecklistPanel session={view} />
          <UploadPanel session={view} />
        </div>

        {hasResults && <ResultsSection session={view} />}

        {selected && sel?.state === "done" && selAnswer && selItem && (
          <DetailPanel
            key={`${selected.file}:${selected.itemId}`}
            question={selItem}
            answer={selAnswer}
            pages={sel.pages}
            file={files.find((f) => f.name === selected.file)}
            fileName={selected.file}
            onClose={() => select(null)}
          />
        )}

        {!hasResults && <HowCheckWorks />}
      </main>

      {tips.showCellHint && hasFound && !selected && <FirstHint onClose={tips.dismiss} />}
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </ToastProvider>
  );
}
