"use client";

import { ChevronDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { useMediaQuery } from "@/components/ui/useMediaQuery";

// The three-zone workspace shown once results exist.
//
// Wide screens (lg and up): setup on the left (collapsible to a rail), the
// results in the middle, and the viewer on the right. The workspace fills the
// viewport under the header and each zone scrolls on its own, so you can click
// through every answer without scrolling the page.
//
// Narrow screens: everything stacks, the setup is collapsed into a disclosure,
// and the viewer opens as a full-screen sheet with a Back button.
export function Workspace({
  setup,
  results,
  viewer,
  viewerWide = false,
  viewerHint = null,
}: {
  setup: ReactNode;
  results: ReactNode;
  viewer: ReactNode | null; // null when nothing is selected
  viewerWide?: boolean; // wider viewer, for side notes
  viewerHint?: ReactNode; // shown in the viewer's place on wide screens when nothing is selected
}) {
  const wide = useMediaQuery("(min-width: 1024px)", true);
  const viewerOpenAtStart = viewer !== null;
  // The workspace only ever renders in the browser (it needs results), so the window size is
  // known here. Starting collapsed on a screen that cannot fit all three zones avoids the setup
  // panel sliding shut right after the results appear.
  const [leftOpen, setLeftOpen] = useState(() => typeof window === "undefined" || window.innerWidth >= 1700 || !viewerOpenAtStart);
  const [setupOpenNarrow, setSetupOpenNarrow] = useState(false);
  const viewerOpen = viewer !== null;
  const wasOpen = useRef(false);

  // When the viewer first opens on a screen that can't fit all three zones
  // comfortably, collapse the setup panel. The user can open it again.
  useEffect(() => {
    if (viewerOpen && !wasOpen.current && wide && window.innerWidth < 1700) {
      setLeftOpen(false);
    }
    wasOpen.current = viewerOpen;
  }, [viewerOpen, wide]);

  // The narrow-screen sheet covers the page: stop the page behind it scrolling.
  useEffect(() => {
    if (wide || !viewerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [wide, viewerOpen]);

  if (!wide) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 pt-4 pb-16">
        <section className="border border-line bg-surface">
          <button
            type="button"
            className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium"
            aria-expanded={setupOpenNarrow}
            onClick={() => setSetupOpenNarrow((o) => !o)}
          >
            Checklist and documents
            <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", setupOpenNarrow && "rotate-180")} aria-hidden />
          </button>
          {setupOpenNarrow && <div className="space-y-4 border-t border-line p-3">{setup}</div>}
        </section>
        <div className="mt-6">{results}</div>
        {viewerOpen && (
          <div role="dialog" aria-modal="true" aria-label="Document viewer" className="fixed inset-0 z-40 animate-fade-in overflow-y-auto bg-paper">
            {viewer}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="grid h-[calc(100dvh-3.5rem-var(--banner-h,0px))] grid-cols-[auto_minmax(0,1fr)_auto]">
      <aside
        aria-label="Checklist and documents"
        className={cn("relative flex flex-col border-r border-rule bg-paper transition-[width] duration-200", leftOpen ? "w-[340px]" : "w-12")}
      >
        {leftOpen ? (
          <>
            <div className="flex items-center justify-between px-4 pt-3">
              <div className="flex items-center gap-2"><span className="label text-ink" aria-hidden>01</span><p className="label font-semibold text-ink">Setup</p></div>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setLeftOpen(false)} aria-label="Collapse checklist and documents">
                <PanelLeftClose className="h-4 w-4" aria-hidden />
              </Button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pt-2 pb-6">{setup}</div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setLeftOpen(true)}
            aria-label="Show checklist and documents"
            className="flex h-full w-full flex-col items-center gap-3 pt-3 text-ink-muted hover:bg-surface-2 hover:text-ink"
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden />
            <span className="text-xs font-medium [writing-mode:vertical-rl]">Checklist and documents</span>
          </button>
        )}
      </aside>

      <section aria-label="Results" className="flex min-w-0 flex-col overflow-hidden">
        {results}
      </section>

      {viewerOpen ? (
        <aside aria-label="Document viewer" className={cn("animate-fade-in overflow-hidden border-l border-rule bg-paper", viewerWide ? "w-[min(58vw,860px)]" : "w-[min(46vw,680px)]")}>
          {viewer}
        </aside>
      ) : (
        viewerHint && (
          <aside aria-label="Document preview" className="w-[min(46vw,680px)] overflow-hidden border-l border-rule bg-surface-2">
            {viewerHint}
          </aside>
        )
      )}
    </div>
  );
}
