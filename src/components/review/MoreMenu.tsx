"use client";

import { Check, MoreHorizontal } from "lucide-react";
import { Popover } from "@/components/ui/Popover";
import type { ViewOptions } from "./useViewOptions";

// The one menu for everything that is not needed to read the answers: search,
// timings and cost, the replay, and the viewer's extras. Toggles show a check.
export function MoreMenu({
  options,
  onReplay,
  canReplay,
  onCopyCitation,
  canCite,
  onClearSession,
  canClear,
  hasViewer,
  onShare,
}: {
  options: ViewOptions;
  onReplay: () => void;
  canReplay: boolean;
  onCopyCitation: () => void;
  canCite: boolean;
  onClearSession: () => void;
  canClear: boolean;
  hasViewer: boolean;
  onShare?: () => void; // only for a saved review
}) {
  const toggles: { key: string; label: string; on: boolean; set: (v: boolean) => void; viewer?: boolean }[] = [
    { key: "search", label: "Search answers", on: options.searchOpen, set: options.setSearchOpen },
    { key: "timings", label: "Timings and cost", on: options.showTimings, set: options.setShowTimings },
    { key: "skip", label: "Skip “Not in document” when stepping", on: options.skipEmpty, set: options.setSkipEmpty, viewer: true },
    { key: "map", label: "Page map", on: options.minimap, set: options.setMinimap, viewer: true },
    { key: "zoom", label: "Zoom controls", on: options.zoomControls, set: options.setZoomControls, viewer: true },
    { key: "loupe", label: "Magnifier", on: options.loupe, set: options.setLoupe, viewer: true },
    { key: "notes", label: "Side notes", on: options.notes, set: options.setNotes, viewer: true },
    { key: "text", label: "Extracted text instead of the PDF", on: options.textView, set: options.setTextView, viewer: true },
  ];
  const item = "flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm hover:bg-surface-2 disabled:opacity-45";
  return (
    <Popover
      label={
        <>
          <MoreHorizontal className="h-3.5 w-3.5" aria-hidden /> More
        </>
      }
      buttonProps={{ size: "sm", "aria-label": "More options" }}
      panelClassName="w-72"
    >
      {(close) => (
        <div role="menu" aria-label="More options">
          {toggles
            .filter((t) => !t.viewer || hasViewer)
            .map((t) => (
              <button
                key={t.key}
                type="button"
                role="menuitemcheckbox"
                aria-checked={t.on}
                className={item}
                onClick={() => {
                  t.set(!t.on);
                  close();
                }}
              >
                <span className="flex h-4 w-4 shrink-0 items-center justify-center border border-line-strong">{t.on && <Check className="h-3 w-3" aria-hidden />}</span>
                {t.label}
              </button>
            ))}
          <div className="my-1 border-t border-line" />
          <button type="button" role="menuitem" className={item} disabled={!canReplay} onClick={() => (close(), onReplay())}>
            Replay the quote check
          </button>
          <button type="button" role="menuitem" className={item} disabled={!canCite} onClick={() => (close(), onCopyCitation())}>
            Copy a citation for this answer
          </button>
          {onShare && (
            <button type="button" role="menuitem" className={item} onClick={() => (close(), onShare())}>
              Share this review
            </button>
          )}
          {canClear && (
            <button type="button" role="menuitem" className={item} onClick={() => (close(), onClearSession())}>
              Clear the saved session
            </button>
          )}
        </div>
      )}
    </Popover>
  );
}
